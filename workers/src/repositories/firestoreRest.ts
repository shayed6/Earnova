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

export class FirebaseServiceAccountError extends Error {
  constructor(
    public readonly code:
      | 'FIREBASE_SA_NOT_CONFIGURED'
      | 'FIREBASE_SA_INVALID_EMAIL'
      | 'FIREBASE_SA_INVALID_KEY'
      | 'FIREBASE_SA_AUTH_FAILED'
      | 'FIRESTORE_PERMISSION_DENIED',
    message: string,
    public readonly httpStatus = 503,
    public readonly missing: string[] = []
  ) {
    super(message);
    this.name = 'FirebaseServiceAccountError';
  }
}

let cachedAccessToken: { cacheKey: string; token: string; expiresAt: number } | null = null;

export function clearGoogleAccessTokenCache(): void {
  cachedAccessToken = null;
}

function normalizeSecretValue(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function base64UrlEncode(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function normalizePrivateKeyPem(rawPem: string): string {
  const unquoted = normalizeSecretValue(rawPem);
  return unquoted
    .replace(/\\\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
}

export function pemToArrayBuffer(pem: string): ArrayBuffer {
  const normalized = normalizePrivateKeyPem(pem);
  if (!normalized) {
    throw new FirebaseServiceAccountError(
      'FIREBASE_SA_NOT_CONFIGURED',
      'Service account secrets (FIREBASE_SA_CLIENT_EMAIL, FIREBASE_SA_PRIVATE_KEY) are not configured in Cloudflare Workers.',
      503
    );
  }
  if (normalized.includes('BEGIN RSA PRIVATE KEY')) {
    throw new FirebaseServiceAccountError(
      'FIREBASE_SA_INVALID_KEY',
      'FIREBASE_SA_PRIVATE_KEY must be in PKCS#8 PEM format (-----BEGIN PRIVATE KEY-----) from your Firebase Service Account JSON.',
      500
    );
  }
  if (
    !normalized.includes('-----BEGIN PRIVATE KEY-----') ||
    !normalized.includes('-----END PRIVATE KEY-----')
  ) {
    throw new FirebaseServiceAccountError(
      'FIREBASE_SA_INVALID_KEY',
      'FIREBASE_SA_PRIVATE_KEY is missing valid PEM headers (-----BEGIN PRIVATE KEY----- / -----END PRIVATE KEY-----).',
      500
    );
  }

  const body = normalized
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s+/g, '');

  if (!body || !/^[A-Za-z0-9+/=]+$/.test(body)) {
    throw new FirebaseServiceAccountError(
      'FIREBASE_SA_INVALID_KEY',
      'FIREBASE_SA_PRIVATE_KEY contains invalid base64 content. Paste the full private_key value from your Firebase Service Account JSON.',
      500
    );
  }

  try {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  } catch {
    throw new FirebaseServiceAccountError(
      'FIREBASE_SA_INVALID_KEY',
      'FIREBASE_SA_PRIVATE_KEY could not be base64-decoded. Check newline formatting and ensure the full key is configured.',
      500
    );
  }
}

export async function getGoogleAccessToken(env: WorkersEnv): Promise<string> {
  const projectId = normalizeSecretValue(env.FIREBASE_PROJECT_ID);
  const clientEmail = normalizeSecretValue(env.FIREBASE_SA_CLIENT_EMAIL);
  const privateKey = normalizePrivateKeyPem(env.FIREBASE_SA_PRIVATE_KEY || '');

  const missing: string[] = [];
  if (!projectId) missing.push('FIREBASE_PROJECT_ID');
  if (!clientEmail) missing.push('FIREBASE_SA_CLIENT_EMAIL');
  if (!privateKey) missing.push('FIREBASE_SA_PRIVATE_KEY');

  if (missing.length > 0) {
    throw new FirebaseServiceAccountError(
      'FIREBASE_SA_NOT_CONFIGURED',
      `${missing.join(' and ')} ${missing.length === 1 ? 'is' : 'are'} not configured in Cloudflare Workers.`,
      503,
      missing
    );
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) {
    throw new FirebaseServiceAccountError(
      'FIREBASE_SA_INVALID_EMAIL',
      'FIREBASE_SA_CLIENT_EMAIL is not a valid service account email address.',
      500
    );
  }

  const cacheKey = `${clientEmail}::${projectId}`;
  const now = Date.now();
  if (cachedAccessToken && cachedAccessToken.cacheKey === cacheKey && cachedAccessToken.expiresAt > now + 60_000) {
    return cachedAccessToken.token;
  }

  let signingKey: CryptoKey;
  try {
    signingKey = await crypto.subtle.importKey(
      'pkcs8',
      pemToArrayBuffer(privateKey),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    );
  } catch (err) {
    if (err instanceof FirebaseServiceAccountError) {
      throw err;
    }
    throw new FirebaseServiceAccountError(
      'FIREBASE_SA_INVALID_KEY',
      'FIREBASE_SA_PRIVATE_KEY failed PKCS#8 key import. Ensure the complete private_key value (with \\n newlines) is stored in Cloudflare Secrets.',
      500
    );
  }

  const iat = Math.floor(now / 1000);
  const exp = iat + 3600;
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      sub: clientEmail,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp,
    })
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
    cachedAccessToken = null;
    const errText = await res.text().catch(() => '');
    throw new FirebaseServiceAccountError(
      'FIREBASE_SA_AUTH_FAILED',
      `Firebase Service Account OAuth exchange failed (HTTP ${res.status}). Verify FIREBASE_SA_CLIENT_EMAIL and FIREBASE_SA_PRIVATE_KEY belong to an active service account in project ${projectId}. ${errText.slice(0, 180)}`.trim(),
      502
    );
  }

  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    cachedAccessToken = null;
    throw new FirebaseServiceAccountError(
      'FIREBASE_SA_AUTH_FAILED',
      'Google OAuth2 response did not include an access_token.',
      502
    );
  }
  cachedAccessToken = {
    cacheKey,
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
  private projectId: string;

  constructor(private env: WorkersEnv) {
    this.projectId = normalizeSecretValue(env.FIREBASE_PROJECT_ID);
    const dbId = normalizeSecretValue(env.FIRESTORE_DATABASE_ID) || '(default)';
    this.docPrefix = `projects/${this.projectId}/databases/${dbId}/documents`;
    this.baseUrl = `https://firestore.googleapis.com/v1/${this.docPrefix}`;
  }

  private async handleFirestoreErrorResponse(res: Response, operation: string): Promise<never> {
    if (res.status === 401) {
      cachedAccessToken = null;
    }
    const errText = await res.text().catch(() => '');
    if (res.status === 403 || errText.includes('PERMISSION_DENIED')) {
      throw new FirebaseServiceAccountError(
        'FIRESTORE_PERMISSION_DENIED',
        `Firestore access denied (403) during ${operation}. Grant Cloud Datastore User (roles/datastore.user) to your service account on project ${this.projectId}.`,
        503
      );
    }
    throw new Error(`Firestore ${operation} failed (${res.status}): ${errText}`);
  }

  async getDoc(collection: string, docId: string): Promise<Record<string, unknown> | null> {
    const token = await getGoogleAccessToken(this.env);
    const res = await fetch(`${this.baseUrl}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) return null;
    if (!res.ok) await this.handleFirestoreErrorResponse(res, 'GET');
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
      await this.handleFirestoreErrorResponse(res, 'SET');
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
      await this.handleFirestoreErrorResponse(res, 'DELETE');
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
      if (res.status === 409) {
        throw new Error('ALREADY_EXISTS');
      }
      const resClone = res.clone();
      const errText = await resClone.text().catch(() => '');
      if (errText.includes('ALREADY_EXISTS')) {
        throw new Error('ALREADY_EXISTS');
      }
      await this.handleFirestoreErrorResponse(res, 'COMMIT');
    }
  }
}
