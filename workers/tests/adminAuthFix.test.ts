import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AtomicWrite, FirestoreStore, WorkersEnv } from '../src/repositories/firestoreRest';
import { handleApiRequest } from '../src/router';
import { verifyTurnstileToken } from '../src/security/turnstile';

class InMemoryStore implements FirestoreStore {
  private collections = new Map<string, Map<string, Record<string, unknown>>>();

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

  async queryByUser(
    collectionId: string,
    fieldPath: string,
    uid: string,
    limitCount = 25
  ): Promise<Array<Record<string, unknown>>> {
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
  ): Promise<Array<Record<string, unknown>>> {
    return Array.from(this.col(collectionId).values())
      .filter((d) => d[fieldPath] === value)
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async queryActive(collectionId: string, limitCount = 30): Promise<Array<Record<string, unknown>>> {
    return this.queryByField(collectionId, 'active', true, limitCount);
  }

  async listCollection(collectionId: string, limitCount = 100): Promise<Array<Record<string, unknown>>> {
    return Array.from(this.col(collectionId).values())
      .slice(0, limitCount)
      .map((d) => structuredClone(d));
  }

  async queryPaginatedDesc(
    collectionId: string,
    orderField: string,
    limitCount: number,
    cursorValue?: string
  ): Promise<Array<Record<string, unknown>>> {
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

const TEST_PROJECT_ID = 'isometric-hub-3c62s';
const ADMIN_SECRET_EMAIL = 'shayedafride@gmail.com';
const ALLOWED_TEST_ORIGINS = [
  'https://crestpoints.pages.dev',
  'https://earnova.quizze.workers.dev',
  'https://ais-dev-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app',
  'https://ais-pre-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app',
  'http://localhost:3000',
].join(',');

const TEST_ENV: WorkersEnv = {
  FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
  FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
  ADMIN_EMAIL: ADMIN_SECRET_EMAIL,
  ALLOWED_ORIGINS: ALLOWED_TEST_ORIGINS,
};

function toBase64Url(input: Uint8Array | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createSigner() {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
  const publicJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as Record<string, unknown>;
  const kid = 'admin-fix-kid';
  const jwkResponse = {
    keys: [{ ...publicJwk, kid, alg: 'RS256', use: 'sig' }],
  };

  async function signToken(claims: {
    sub: string;
    email?: string;
    email_verified?: boolean;
    auth_time?: number;
    iat?: number;
    exp?: number;
  }): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', kid, typ: 'JWT' };
    const payload = {
      iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
      aud: TEST_PROJECT_ID,
      sub: claims.sub,
      email: claims.email,
      email_verified: claims.email_verified ?? false,
      auth_time: claims.auth_time ?? now,
      iat: claims.iat ?? now,
      exp: claims.exp ?? now + 3600,
    };
    const signingInput = `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify(payload))}`;
    const signature = await crypto.subtle.sign(
      'RSASSA-PKCS1-v1_5',
      keyPair.privateKey,
      new TextEncoder().encode(signingInput)
    );
    return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
  }

  return { jwkResponse, signToken };
}

test('CORS preflight OPTIONS returns 204 with empty body and proper Allow-Origin headers', async () => {
  const db = new InMemoryStore();
  for (const origin of [
    'https://ais-dev-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app',
    'https://ais-pre-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app',
    'https://crestpoints.pages.dev',
    'http://localhost:3000',
  ]) {
    const res = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/admin/me', {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'authorization,content-type',
        },
      }),
      TEST_ENV,
      db
    );
    assert.equal(res.status, 204);
    assert.equal(await res.text(), '');
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin);
    assert.match(res.headers.get('Access-Control-Allow-Headers') || '', /Authorization/);
  }

  const disallowedRes = await handleApiRequest(
    new Request('https://earnova.quizze.workers.dev/api/admin/me', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example.com' },
    }),
    TEST_ENV,
    db
  );
  assert.equal(disallowedRes.status, 204);
  assert.equal(disallowedRes.headers.get('Access-Control-Allow-Origin'), null);
});

test('/api/admin/me enforces 401 on missing/invalid/expired tokens, 403 on non-admin, 200 for authorized admin, and rate limits brute force', async () => {
  const { jwkResponse, signToken } = await createSigner();
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify(jwkResponse), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
      });
    }
    throw new Error(`Unexpected fetch: ${urlStr}`);
  }) as typeof fetch;

  try {
    const db = new InMemoryStore();
    const now = Math.floor(Date.now() / 1000);

    const adminToken = await signToken({
      sub: 'admin_uid_live',
      email: ADMIN_SECRET_EMAIL,
      email_verified: true,
    });
    const expiredAdminToken = await signToken({
      sub: 'admin_uid_live',
      email: ADMIN_SECRET_EMAIL,
      email_verified: true,
      iat: now - 7200,
      exp: now - 60,
    });
    const normalUserToken = await signToken({
      sub: 'normal_user_uid',
      email: 'user@example.com',
      email_verified: true,
    });

    // Missing token -> 401
    const missingRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/admin/me', { method: 'GET' }),
      TEST_ENV,
      db
    );
    assert.equal(missingRes.status, 401);

    // Invalid token -> 401
    const invalidRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/admin/me', {
        method: 'GET',
        headers: { Authorization: 'Bearer not.a.jwt', 'CF-Connecting-IP': '203.0.113.10' },
      }),
      TEST_ENV,
      db
    );
    assert.equal(invalidRes.status, 401);

    // Expired token -> 401
    const expiredRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/admin/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${expiredAdminToken}`, 'CF-Connecting-IP': '203.0.113.11' },
      }),
      TEST_ENV,
      db
    );
    assert.equal(expiredRes.status, 401);

    // Normal user -> 403
    const userRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/admin/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${normalUserToken}`, 'CF-Connecting-IP': '203.0.113.12' },
      }),
      TEST_ENV,
      db
    );
    assert.equal(userRes.status, 403);

    // Authorized Admin -> 200 with isAdmin: true and NO adminEmail leaked
    const okRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/admin/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}`, 'CF-Connecting-IP': '203.0.113.13' },
      }),
      TEST_ENV,
      db
    );
    assert.equal(okRes.status, 200);
    const okBody = (await okRes.json()) as Record<string, unknown>;
    assert.equal(okBody.ok, true);
    assert.equal(okBody.isAdmin, true);
    assert.equal(okBody.authorized, true);
    assert.equal('adminEmail' in okBody, false);

    // Missing Turnstile Secret Key does not block auth/profile or verification
    const turnstileCheck = await verifyTurnstileToken(undefined, null, undefined);
    assert.equal(turnstileCheck.ok, true);

    const profileRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/auth/profile', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${normalUserToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      }),
      TEST_ENV,
      db
    );
    assert.equal(profileRes.status, 200);

    // Repeated invalid Bearer attempts from same IP hit 429 rate limit
    let hit429 = false;
    for (let i = 0; i < 35; i++) {
      const r = await handleApiRequest(
        new Request('https://earnova.quizze.workers.dev/api/admin/me', {
          method: 'GET',
          headers: { Authorization: 'Bearer invalid.jwt.token', 'CF-Connecting-IP': '198.51.100.99' },
        }),
        TEST_ENV,
        db
      );
      if (r.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Frontend route guard, login redirects, and worker API client wiring cover all 10 security & UX scenarios', () => {
  const rootDir = path.resolve(process.cwd());
  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  const guardSrc = fs.readFileSync(path.join(rootDir, 'src/components/AdminRouteGuard.tsx'), 'utf8');
  const authGateSrc = fs.readFileSync(path.join(rootDir, 'src/components/AuthGate.tsx'), 'utf8');
  const modalSrc = fs.readFileSync(path.join(rootDir, 'src/components/ConversionModal.tsx'), 'utf8');
  const apiSrc = fs.readFileSync(path.join(rootDir, 'src/services/workersApi.ts'), 'utf8');

  // App gating & routes
  assert.equal(appSrc.includes('!authReady || authChecking'), true);
  assert.equal(appSrc.includes('<AdminRouteGuard />'), true);
  assert.equal(appSrc.includes("permissions.isAdmin ? (\n                    <Navigate to=\"/rw-ops-9x4k\" replace />"), true);

  // AdminRouteGuard handles loading, guest login required, and unauthorized access back to /dashboard
  assert.equal(guardSrc.includes('!authReady || authChecking'), true);
  assert.equal(guardSrc.includes('Administrator Login Required'), true);
  assert.equal(guardSrc.includes('Access Denied'), true);
  assert.equal(guardSrc.includes('to="/dashboard"'), true);

  // AuthGate & ConversionModal redirect admin to /rw-ops-9x4k only after authChecking settles
  assert.equal(authGateSrc.includes('!authChecking && permissions.isRegistered'), true);
  assert.equal(authGateSrc.includes("navigate('/rw-ops-9x4k', { replace: true })"), true);
  assert.equal(modalSrc.includes('!authChecking && permissions.isRegistered'), true);
  assert.equal(modalSrc.includes("navigate('/rw-ops-9x4k', { replace: true })"), true);

  // Workers API client defaults to production worker URL and refreshes token once on 401
  assert.equal(apiSrc.includes('https://earnova.quizze.workers.dev'), true);
  assert.equal(apiSrc.includes('/api/admin/me'), true);
  assert.equal(apiSrc.includes('getIdToken(true)'), true);
  assert.equal(apiSrc.includes("throw new Error('SESSION_EXPIRED')"), true);

  // Wrangler config matches authoritative production Worker "earnova" and never crestpoints-rewards
  const wranglerSrc = fs.readFileSync(path.join(rootDir, 'wrangler.toml'), 'utf8');
  assert.match(wranglerSrc, /^name\s*=\s*"earnova"/m);
  assert.equal(wranglerSrc.includes('crestpoints-rewards'), false);
  assert.equal(wranglerSrc.includes('https://earnova.quizze.workers.dev'), true);
  assert.equal(wranglerSrc.includes('https://ais-dev-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app'), true);
  assert.equal(wranglerSrc.includes('https://ais-pre-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app'), true);
});

test('CORS allows PUT method and uses Rewardly default origin allowlist when ALLOWED_ORIGINS is omitted', async () => {
  const db = new InMemoryStore();
  const envWithoutOrigins: WorkersEnv = {
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
    FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
    ADMIN_EMAIL: ADMIN_SECRET_EMAIL,
  };

  const allowedRes = await handleApiRequest(
    new Request('https://earnova.quizze.workers.dev/api/admin/tv/settings', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://ais-pre-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app',
        'Access-Control-Request-Method': 'PUT',
      },
    }),
    envWithoutOrigins,
    db
  );
  assert.equal(allowedRes.status, 204);
  assert.equal(
    allowedRes.headers.get('Access-Control-Allow-Origin'),
    'https://ais-pre-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app'
  );
  assert.match(allowedRes.headers.get('Access-Control-Allow-Methods') || '', /\bPUT\b/);

  const blockedRes = await handleApiRequest(
    new Request('https://earnova.quizze.workers.dev/api/admin/tv/settings', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example.com' },
    }),
    envWithoutOrigins,
    db
  );
  assert.equal(blockedRes.status, 204);
  assert.equal(blockedRes.headers.get('Access-Control-Allow-Origin'), null);
});
