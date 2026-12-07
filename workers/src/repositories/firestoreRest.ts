/**
 * Privileged Firestore REST API Client for Cloudflare Workers.
 * Uses Service Account JWT assertion + Google OAuth 2.0 access token caching.
 * Supports atomic Firestore :commit writes with preconditions (no Blaze plan required).
 */

export interface WorkersEnv {
  ENVIRONMENT?: string;
  FIREBASE_PROJECT_ID: string;
  FIRESTORE_DATABASE_ID: string;
  ALLOWED_ORIGINS?: string;
  FIREBASE_SA_CLIENT_EMAIL?: string;
  FIREBASE_SA_PRIVATE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  YOUTUBE_DATA_API_KEY?: string;
  AD_PROVIDER_HMAC_SECRET?: string;
  ADMOB_SSV_ENABLED?: string;
  ADMIN_EMAIL?: string;
  ASSETS?: { fetch: (req: Request) => Promise<Response> };
}

export interface AtomicWrite {
  collection: string;
  docId: string;
  data: Record<string, unknown>;
  mustNotExist?: boolean;
}

export interface FirestoreStore {
  getDoc(collection: string, docId: string): Promise<Record<string, unknown> | null>;
  setDoc(collection: string, docId: string, data: Record<string, unknown>): Promise<void>;
  deleteDoc(collection: string, docId: string): Promise<void>;
  queryByUser(
    collectionId: string,
    fieldPath: string,
    uid: string,
    limitCount?: number
  ): Promise<Array<Record<string, unknown>>>;
  queryByField(
    collectionId: string,
    fieldPath: string,
    value: string | boolean | number,
    limitCount?: number
  ): Promise<Array<Record<string, unknown>>>;
  queryActive(collectionId: string, limitCount?: number): Promise<Array<Record<string, unknown>>>;
  listCollection(collectionId: string, limitCount?: number): Promise<Array<Record<string, unknown>>>;
  queryPaginatedDesc(
    collectionId: string,
    orderField: string,
    limitCount: number,
    cursorValue?: string
  ): Promise<Array<Record<string, unknown>>>;
  commitAtomic(writes: AtomicWrite[]): Promise<void>;
}

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function base64UrlEncode(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function getGoogleAccessToken(env: WorkersEnv): Promise<string> {
  if (!env.FIREBASE_SA_CLIENT_EMAIL || !env.FIREBASE_SA_PRIVATE_KEY) {
    throw new Error(
      'Service account secrets (FIREBASE_SA_CLIENT_EMAIL, FIREBASE_SA_PRIVATE_KEY) are not configured in Cloudflare Workers.'
    );
  }

  const now = Date.now();
  if (cachedAccessToken && cachedAccessToken.expiresAt > now + 60_000) {
    return cachedAccessToken.token;
  }

  const iat = Math.floor(now / 1000);
  const exp = iat + 3600;
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: env.FIREBASE_SA_CLIENT_EMAIL,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp,
    })
  );

  const signingKey = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(env.FIREBASE_SA_PRIVATE_KEY),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    signingKey,
    new TextEncoder().encode(`${header}.${claim}`)
  );

  const assertion = `${header}.${claim}.${base64UrlEncode(new Uint8Array(signature))}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OAuth token exchange failed: ${errText}`);
  }

  const data = (await res.json()) as { access_token: string; expires_in: number };
  cachedAccessToken = {
    token: data.access_token,
    expiresAt: now + (data.expires_in || 3600) * 1000,
  };
  return data.access_token;
}

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields: Record<string, FirestoreValue> } };

export function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFirestoreValue) } };
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function fromFirestoreFields(fields?: Record<string, FirestoreValue>): Record<string, unknown> {
  if (!fields) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

function fromFirestoreValue(val: FirestoreValue): unknown {
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) return (val.arrayValue.values || []).map(fromFirestoreValue);
  if ('mapValue' in val) return fromFirestoreFields(val.mapValue.fields);
  return null;
}

export class FirestoreRestClient implements FirestoreStore {
  private baseUrl: string;
  private docPrefix: string;

  constructor(private env: WorkersEnv) {
    const dbId = env.FIRESTORE_DATABASE_ID || '(default)';
    this.docPrefix = `projects/${env.FIREBASE_PROJECT_ID}/databases/${dbId}/documents`;
    this.baseUrl = `https://firestore.googleapis.com/v1/${this.docPrefix}`;
  }

  async getDoc(collection: string, docId: string): Promise<Record<string, unknown> | null> {
    const token = await getGoogleAccessToken(this.env);
    const res = await fetch(`${this.baseUrl}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Firestore GET failed (${res.status})`);
    const json = (await res.json()) as { fields?: Record<string, FirestoreValue> };
    return fromFirestoreFields(json.fields);
  }

  async setDoc(collection: string, docId: string, data: Record<string, unknown>): Promise<void> {
    const token = await getGoogleAccessToken(this.env);
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    const res = await fetch(`${this.baseUrl}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Firestore SET failed (${res.status}): ${txt}`);
    }
  }

  async deleteDoc(collection: string, docId: string): Promise<void> {
    const token = await getGoogleAccessToken(this.env);
    const res = await fetch(`${this.baseUrl}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) return;
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Firestore DELETE failed (${res.status}): ${txt}`);
    }
  }

  async queryByUser(
    collectionId: string,
    fieldPath: string,
    uid: string,
    limitCount = 25
  ): Promise<Array<Record<string, unknown>>> {
    const token = await getGoogleAccessToken(this.env);
    const res = await fetch(`${this.baseUrl}:runQuery`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath },
              op: 'EQUAL',
              value: { stringValue: uid },
            },
          },
          orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
          limit: limitCount,
        },
      }),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ document?: { fields?: Record<string, FirestoreValue> } }>;
    return rows.filter((r) => r.document).map((r) => fromFirestoreFields(r.document!.fields));
  }

  async queryByField(
    collectionId: string,
    fieldPath: string,
    value: string | boolean | number,
    limitCount = 25
  ): Promise<Array<Record<string, unknown>>> {
    const token = await getGoogleAccessToken(this.env);
    const res = await fetch(`${this.baseUrl}:runQuery`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath },
              op: 'EQUAL',
              value: toFirestoreValue(value),
            },
          },
          limit: limitCount,
        },
      }),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ document?: { fields?: Record<string, FirestoreValue> } }>;
    return rows.filter((r) => r.document).map((r) => fromFirestoreFields(r.document!.fields));
  }

  async queryActive(collectionId: string, limitCount = 30): Promise<Array<Record<string, unknown>>> {
    return this.queryByField(collectionId, 'active', true, limitCount);
  }

  async listCollection(collectionId: string, limitCount = 100): Promise<Array<Record<string, unknown>>> {
    const token = await getGoogleAccessToken(this.env);
    const res = await fetch(`${this.baseUrl}:runQuery`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          limit: limitCount,
        },
      }),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ document?: { fields?: Record<string, FirestoreValue> } }>;
    return rows.filter((r) => r.document).map((r) => fromFirestoreFields(r.document!.fields));
  }

  async queryPaginatedDesc(
    collectionId: string,
    orderField: string,
    limitCount: number,
    cursorValue?: string
  ): Promise<Array<Record<string, unknown>>> {
    const token = await getGoogleAccessToken(this.env);
    const structuredQuery: Record<string, unknown> = {
      from: [{ collectionId }],
      orderBy: [{ field: { fieldPath: orderField }, direction: 'DESCENDING' }],
      limit: limitCount,
    };
    if (cursorValue) {
      structuredQuery.startAt = {
        values: [{ stringValue: cursorValue }],
        before: false,
      };
    }

    const res = await fetch(`${this.baseUrl}:runQuery`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ structuredQuery }),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ document?: { fields?: Record<string, FirestoreValue> } }>;
    return rows.filter((r) => r.document).map((r) => fromFirestoreFields(r.document!.fields));
  }

  /**
   * Atomic Firestore :commit executing multiple writes with preconditions
   * (e.g., creating an idempotent ledger entry + updating wallet balance together).
   */
  async commitAtomic(writes: AtomicWrite[]): Promise<void> {
    const token = await getGoogleAccessToken(this.env);
    const formattedWrites = writes.map((w) => {
      const fields: Record<string, FirestoreValue> = {};
      for (const [k, v] of Object.entries(w.data)) {
        if (v !== undefined) fields[k] = toFirestoreValue(v);
      }
      return {
        update: {
          name: `${this.docPrefix}/${w.collection}/${w.docId}`,
          fields,
        },
        ...(w.mustNotExist ? { currentDocument: { exists: false } } : {}),
      };
    });

    const res = await fetch(`${this.baseUrl}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes: formattedWrites }),
    });

    if (!res.ok) {
      const errText = await res.text();
      if (res.status === 409 || errText.includes('ALREADY_EXISTS')) {
        throw new Error('ALREADY_EXISTS');
      }
      throw new Error(`Firestore atomic commit failed (${res.status}): ${errText}`);
    }
  }
}
