import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearGoogleAccessTokenCache,
  FirebaseServiceAccountError,
  FirestoreRestClient,
  getGoogleAccessToken,
  normalizePrivateKeyPem,
  pemToArrayBuffer,
  WorkersEnv,
} from '../src/repositories/firestoreRest';
import { handleApiRequest } from '../src/router';
import { clearFirebaseJwkCache } from '../src/security/firebaseJwt';
import { CONFIRMED_DEFAULTS_X100000, processDailyCheckin } from '../src/services/rewardEngine';
import { AtomicWrite, FirestoreStore } from '../src/repositories/firestoreRest';

class InMemoryCheckinStore implements FirestoreStore {
  public collections = new Map<string, Map<string, Record<string, unknown>>>();

  private col(name: string): Map<string, Record<string, unknown>> {
    let map = this.collections.get(name);
    if (!map) {
      map = new Map();
      this.collections.set(name, map);
    }
    return map;
  }

  async getDoc(collection: string, docId: string): Promise<Record<string, unknown> | null> {
    const doc = this.col(collection).get(docId);
    return doc ? structuredClone(doc) : null;
  }

  async setDoc(collection: string, docId: string, data: Record<string, unknown>): Promise<void> {
    this.col(collection).set(docId, structuredClone(data));
  }

  async deleteDoc(collection: string, docId: string): Promise<void> {
    this.col(collection).delete(docId);
  }

  async queryByUser(collectionId: string, fieldPath: string, uid: string, limitCount = 25) {
    return Array.from(this.col(collectionId).values())
      .filter((d) => d[fieldPath] === uid)
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async queryByField(
    collectionId: string,
    fieldPath: string,
    value: string | boolean | number,
    limitCount = 25
  ) {
    return Array.from(this.col(collectionId).values())
      .filter((d) => d[fieldPath] === value)
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async queryActive(collectionId: string, limitCount = 30) {
    return this.queryByField(collectionId, 'active', true, limitCount);
  }

  async listCollection(collectionId: string, limitCount = 100) {
    return Array.from(this.col(collectionId).values())
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async queryPaginatedDesc(
    collectionId: string,
    orderField: string,
    limitCount: number,
    cursorValue?: string
  ) {
    return Array.from(this.col(collectionId).values())
      .sort((a, b) => String(b[orderField] || '').localeCompare(String(a[orderField] || '')))
      .filter((d) => (cursorValue ? String(d[orderField] || '') < cursorValue : true))
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async commitAtomic(writes: AtomicWrite[]): Promise<void> {
    for (const w of writes) {
      if (w.mustNotExist && this.col(w.collection).has(w.docId)) {
        throw new Error('ALREADY_EXISTS');
      }
    }
    for (const w of writes) {
      this.col(w.collection).set(w.docId, structuredClone(w.data));
    }
  }
}

function toBase64Url(input: Uint8Array | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function generateEphemeralPkcs8Pem(): Promise<string> {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const b64 = Buffer.from(pkcs8).toString('base64');
  const lines = b64.match(/.{1,64}/g)?.join('\n') || b64;
  return `-----BEGIN PRIVATE KEY-----\n${lines}\n-----END PRIVATE KEY-----`;
}

async function createFirebaseJwtSigner(projectId: string) {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
  const jwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as Record<string, unknown>;
  const kid = 'sa-test-kid';
  const jwkResponse = { keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }] };

  async function signUserJwt(uid: string, email: string): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', kid, typ: 'JWT' };
    const payload = {
      iss: `https://securetoken.google.com/${projectId}`,
      aud: projectId,
      sub: uid,
      email,
      email_verified: true,
      auth_time: now,
      iat: now,
      exp: now + 3600,
    };
    const signingInput = `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify(payload))}`;
    const sig = await crypto.subtle.sign(
      'RSASSA-PKCS1-v1_5',
      pair.privateKey,
      new TextEncoder().encode(signingInput)
    );
    return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;
  }

  return { jwkResponse, signUserJwt };
}

test('1. Missing or blank FIREBASE_SA_* secrets fail cleanly with FIREBASE_SA_NOT_CONFIGURED (503)', async () => {
  clearGoogleAccessTokenCache();
  const projectId = 'isometric-hub-3c62s';
  const { jwkResponse, signUserJwt } = await createFirebaseJwtSigner(projectId);
  const userJwt = await signUserJwt('usr_chk_missing', 'user@example.com');
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify(jwkResponse), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
      });
    }
    throw new Error(`Unexpected external fetch: ${urlStr}`);
  }) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        getGoogleAccessToken({
          FIREBASE_PROJECT_ID: projectId,
          FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
          FIREBASE_SA_CLIENT_EMAIL: '   ',
          FIREBASE_SA_PRIVATE_KEY: '',
        }),
      (err: unknown) =>
        err instanceof FirebaseServiceAccountError &&
        err.code === 'FIREBASE_SA_NOT_CONFIGURED' &&
        err.httpStatus === 503
    );

    const res = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/checkin/claim', {
        method: 'POST',
        headers: { Authorization: `Bearer ${userJwt}` },
      }),
      {
        FIREBASE_PROJECT_ID: projectId,
        FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
      }
    );
    assert.equal(res.status, 503);
    const body = (await res.json()) as { ok: boolean; code?: string; error?: string };
    assert.equal(body.ok, false);
    assert.equal(body.code, 'FIREBASE_SA_NOT_CONFIGURED');
    assert.match(body.error || '', /FIREBASE_SA_CLIENT_EMAIL/);
    assert.match(body.error || '', /FIREBASE_SA_PRIVATE_KEY/);
  } finally {
    globalThis.fetch = originalFetch;
    clearGoogleAccessTokenCache();
  }
});

test('2. Private key newline formatting, JSON quotes, and invalid key errors are handled accurately', async () => {
  clearGoogleAccessTokenCache();
  const realPem = await generateEphemeralPkcs8Pem();

  const escapedNewlines = `"${realPem.replace(/\n/g, '\\n')}"`;
  const doubleEscapedNewlines = realPem.replace(/\n/g, '\\\\n');
  const crlfNewlines = realPem.replace(/\n/g, '\r\n');

  assert.equal(normalizePrivateKeyPem(escapedNewlines), realPem);
  assert.equal(normalizePrivateKeyPem(doubleEscapedNewlines), realPem);
  assert.equal(normalizePrivateKeyPem(crlfNewlines), realPem);
  assert.ok(pemToArrayBuffer(escapedNewlines).byteLength > 0);

  assert.throws(
    () => pemToArrayBuffer('-----BEGIN RSA PRIVATE KEY-----\nABC\n-----END RSA PRIVATE KEY-----'),
    (err: unknown) => err instanceof FirebaseServiceAccountError && err.code === 'FIREBASE_SA_INVALID_KEY'
  );

  assert.throws(
    () => pemToArrayBuffer('not-a-pem-key'),
    (err: unknown) => err instanceof FirebaseServiceAccountError && err.code === 'FIREBASE_SA_INVALID_KEY'
  );

  await assert.rejects(
    () =>
      getGoogleAccessToken({
        FIREBASE_PROJECT_ID: 'isometric-hub-3c62s',
        FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
        FIREBASE_SA_CLIENT_EMAIL: 'invalid-email-format',
        FIREBASE_SA_PRIVATE_KEY: realPem,
      }),
    (err: unknown) => err instanceof FirebaseServiceAccountError && err.code === 'FIREBASE_SA_INVALID_EMAIL'
  );
});

test('3. Valid Service Account secrets exchange JWT for OAuth token and run Firestore REST operations', async () => {
  clearGoogleAccessTokenCache();
  const projectId = 'isometric-hub-3c62s';
  const dbId = 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306';
  const pem = await generateEphemeralPkcs8Pem();
  const escapedPemWithQuotes = `"${pem.replace(/\n/g, '\\n')}"`;
  const originalFetch = globalThis.fetch;

  let oauthCalled = 0;
  let firestoreCalled = 0;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr === 'https://oauth2.googleapis.com/token') {
      oauthCalled += 1;
      const bodyStr = String(init?.body || '');
      assert.match(bodyStr, /grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer/);
      return new Response(JSON.stringify({ access_token: 'mock_oauth_token_123', expires_in: 3600 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (urlStr.startsWith(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/`)) {
      firestoreCalled += 1;
      const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;
      assert.equal(authHeader, 'Bearer mock_oauth_token_123');
      return new Response(JSON.stringify({ fields: { status: { stringValue: 'active' } } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    throw new Error(`Unexpected fetch: ${urlStr}`);
  }) as typeof fetch;

  try {
    const env: WorkersEnv = {
      FIREBASE_PROJECT_ID: projectId,
      FIRESTORE_DATABASE_ID: dbId,
      FIREBASE_SA_CLIENT_EMAIL: ' "firebase-adminsdk-test@isometric-hub-3c62s.iam.gserviceaccount.com" ',
      FIREBASE_SA_PRIVATE_KEY: escapedPemWithQuotes,
    };

    const client = new FirestoreRestClient(env);
    const doc = await client.getDoc('users', 'usr_sa_test');
    assert.equal(doc?.status, 'active');
    assert.equal(oauthCalled, 1);
    assert.equal(firestoreCalled, 1);

    // Second call reuses scoped cached token
    await client.getDoc('users', 'usr_sa_test');
    assert.equal(oauthCalled, 1);
    assert.equal(firestoreCalled, 2);
  } finally {
    globalThis.fetch = originalFetch;
    clearGoogleAccessTokenCache();
  }
});

test('4. Firestore 403 PERMISSION_DENIED and OAuth rejection surface structured diagnostic errors', async () => {
  clearGoogleAccessTokenCache();
  const projectId = 'isometric-hub-3c62s';
  const dbId = 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306';
  const pem = await generateEphemeralPkcs8Pem();
  const originalFetch = globalThis.fetch;

  const env: WorkersEnv = {
    FIREBASE_PROJECT_ID: projectId,
    FIRESTORE_DATABASE_ID: dbId,
    FIREBASE_SA_CLIENT_EMAIL: 'firebase-adminsdk-test@isometric-hub-3c62s.iam.gserviceaccount.com',
    FIREBASE_SA_PRIVATE_KEY: pem,
  };

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr === 'https://oauth2.googleapis.com/token') {
      return new Response('{"error":"invalid_grant"}', { status: 400 });
    }
    throw new Error(`Unexpected fetch: ${urlStr}`);
  }) as typeof fetch;

  try {
    await assert.rejects(
      () => getGoogleAccessToken(env),
      (err: unknown) => err instanceof FirebaseServiceAccountError && err.code === 'FIREBASE_SA_AUTH_FAILED'
    );

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      if (urlStr === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'tok_403', expires_in: 3600 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ error: { status: 'PERMISSION_DENIED' } }), { status: 403 });
    }) as typeof fetch;

    const client = new FirestoreRestClient(env);
    await assert.rejects(
      () => client.getDoc('users', 'usr_any'),
      (err: unknown) =>
        err instanceof FirebaseServiceAccountError &&
        err.code === 'FIRESTORE_PERMISSION_DENIED' &&
        err.message.includes('roles/datastore.user')
    );
  } finally {
    globalThis.fetch = originalFetch;
    clearGoogleAccessTokenCache();
  }
});

test('5. Daily Login reward is flat 0.02 pts (2000 units) once per Asia/Dhaka day with zero 7-day/30-day streak bonuses and guest 401 protection', async () => {
  const db = new InMemoryCheckinStore();
  await db.setDoc('app_settings', 'global', {
    ...CONFIRMED_DEFAULTS_X100000,
    updatedAt: new Date().toISOString(),
  });
  await db.setDoc('users', 'usr_chk', {
    uid: 'usr_chk',
    displayName: 'Checkin Tester',
    email: 'chk@example.com',
    status: 'active',
    role: 'user',
  });

  // Guest HTTP call rejected cleanly with 401
  const guestRes = await handleApiRequest(
    new Request('https://earnova.quizze.workers.dev/api/checkin/claim', { method: 'POST' }),
    {
      FIREBASE_PROJECT_ID: 'isometric-hub-3c62s',
      FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
    },
    db
  );
  assert.equal(guestRes.status, 401);

  assert.equal(CONFIRMED_DEFAULTS_X100000.checkinDailyPoints_x100000, 2000);

  // Day 1 -> +0.02 pts (2000 in x100000)
  const day1 = await processDailyCheckin(db, 'usr_chk', '2026-12-01');
  assert.equal(day1.streakCount, 1);
  assert.equal(day1.bonusType, 'daily');
  assert.equal(day1.rewardPoints_x100000, 2000);

  // Duplicate same Asia/Dhaka day -> rejected
  await assert.rejects(() => processDailyCheckin(db, 'usr_chk', '2026-12-01'), /ALREADY_CHECKED_IN/);

  // Days 2..7 award flat 0.02 pts (2000) with zero 7-day bonus
  for (let d = 2; d <= 6; d++) {
    const res = await processDailyCheckin(db, 'usr_chk', `2026-12-0${d}`);
    assert.equal(res.rewardPoints_x100000, 2000);
    assert.equal(res.bonusType, 'daily');
  }
  const day7 = await processDailyCheckin(db, 'usr_chk', '2026-12-07');
  assert.equal(day7.streakCount, 7);
  assert.equal(day7.bonusType, 'daily');
  assert.equal(day7.rewardPoints_x100000, 2000);

  // Day 30 also awards flat 0.02 pts (2000) with zero 30-day bonus
  await db.setDoc('daily_checkins', 'chk_usr_chk_2026-12-29', {
    checkinId: 'chk_usr_chk_2026-12-29',
    userId: 'usr_chk',
    dhakaDate: '2026-12-29',
    streakCount: 29,
    rewardPoints_x100000: 2000,
    bonusType: 'daily',
    createdAt: new Date().toISOString(),
  });
  const day30 = await processDailyCheckin(db, 'usr_chk', '2026-12-30');
  assert.equal(day30.streakCount, 30);
  assert.equal(day30.bonusType, 'daily');
  assert.equal(day30.rewardPoints_x100000, 2000);

  // Missed day resets consecutive count cleanly
  const afterGap = await processDailyCheckin(db, 'usr_chk', '2027-01-02');
  assert.equal(afterGap.streakCount, 1);
  assert.equal(afterGap.bonusType, 'daily');
  assert.equal(afterGap.rewardPoints_x100000, 2000);
});

test('6. /api/health reports boolean secret presence (no-store, zero leaked values) and missing secrets fail safely', async () => {
  clearGoogleAccessTokenCache();
  clearFirebaseJwkCache();
  const projectId = 'isometric-hub-3c62s';
  const { jwkResponse, signUserJwt } = await createFirebaseJwtSigner(projectId);
  const userJwt = await signUserJwt('usr_health_1', 'user@example.com');
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify(jwkResponse), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
      });
    }
    throw new Error(`Unexpected external fetch: ${urlStr}`);
  }) as typeof fetch;

  try {
    const secretSentinelEmail = 'firebase-adminsdk-sentinel@isometric-hub-3c62s.iam.gserviceaccount.com';
    const secretSentinelAdmin = 'owner-secret-check@example.com';

    // Partial env -> /api/health returns boolean flags only, zero secret strings, no-store header
    const healthRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/health', { method: 'GET' }),
      {
        FIREBASE_PROJECT_ID: projectId,
        FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
        FIREBASE_SA_CLIENT_EMAIL: secretSentinelEmail,
        ADMIN_EMAIL: secretSentinelAdmin,
      }
    );
    assert.equal(healthRes.status, 200);
    assert.match(healthRes.headers.get('Cache-Control') || '', /no-store/);
    const rawHealthText = await healthRes.text();
    assert.equal(rawHealthText.includes(secretSentinelEmail), false);
    assert.equal(rawHealthText.includes(secretSentinelAdmin), false);
    assert.equal(rawHealthText.includes(projectId), false);

    const healthJson = JSON.parse(rawHealthText) as {
      ok: boolean;
      ADMIN_EMAIL: boolean;
      FIREBASE_SA_CLIENT_EMAIL: boolean;
      FIREBASE_SA_PRIVATE_KEY: boolean;
      FIREBASE_PROJECT_ID: boolean;
      FIRESTORE_DATABASE_ID: boolean;
      ALLOWED_ORIGINS: boolean;
      ENVIRONMENT: boolean;
      missing: string[];
    };
    assert.equal(healthJson.ok, false);
    assert.equal(healthJson.ADMIN_EMAIL, true);
    assert.equal(healthJson.FIREBASE_SA_CLIENT_EMAIL, true);
    assert.equal(healthJson.FIREBASE_SA_PRIVATE_KEY, false);
    assert.equal(healthJson.FIREBASE_PROJECT_ID, true);
    assert.equal(healthJson.FIRESTORE_DATABASE_ID, true);
    assert.equal(healthJson.ALLOWED_ORIGINS, false);
    assert.equal(healthJson.ENVIRONMENT, false);
    assert.deepEqual(healthJson.missing, ['FIREBASE_SA_PRIVATE_KEY']);

    // /api/wallet with only FIREBASE_SA_PRIVATE_KEY missing -> 503 listing only FIREBASE_SA_PRIVATE_KEY
    const walletRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/wallet', {
        method: 'GET',
        headers: { Authorization: `Bearer ${userJwt}` },
      }),
      {
        FIREBASE_PROJECT_ID: projectId,
        FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
        FIREBASE_SA_CLIENT_EMAIL: secretSentinelEmail,
      }
    );
    assert.equal(walletRes.status, 503);
    const walletJson = (await walletRes.json()) as {
      ok: boolean;
      error: string;
      missing?: string[];
    };
    assert.equal(walletJson.ok, false);
    assert.match(walletJson.error, /config_missing/);
    assert.deepEqual(walletJson.missing, ['FIREBASE_SA_PRIVATE_KEY']);

    // /api/admin/me with missing ADMIN_EMAIL -> 403 listing ADMIN_EMAIL
    const adminRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/admin/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${userJwt}` },
      }),
      {
        FIREBASE_PROJECT_ID: projectId,
        FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
        ADMIN_EMAIL: '',
      },
      new InMemoryCheckinStore()
    );
    assert.equal(adminRes.status, 403);
    const adminJson = (await adminRes.json()) as {
      ok: boolean;
      error: string;
      missing?: string[];
    };
    assert.equal(adminJson.ok, false);
    assert.match(adminJson.error, /config_missing/);
    assert.deepEqual(adminJson.missing, ['ADMIN_EMAIL']);
  } finally {
    globalThis.fetch = originalFetch;
    clearGoogleAccessTokenCache();
  }
});
