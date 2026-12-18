import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { WorkersEnv } from '../src/repositories/d1Store';
import { handleApiRequest } from '../src/router';
import { clearFirebaseJwkCache } from '../src/security/firebaseJwt';
import { verifyTurnstileToken } from '../src/security/turnstile';
import { createTestD1Store } from './helpers/testD1';
import { createFirebaseX509TestSigner } from './helpers/testJwt';

const TEST_PROJECT_ID = 'isometric-hub-3c62s';
const ADMIN_SECRET_EMAIL = 'test-owner-admin@example.com';
const ALLOWED_TEST_ORIGINS = [
  'https://crestpoints.pages.dev',
  'https://earnova.quizze.workers.dev',
  'https://ais-dev-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app',
  'https://ais-pre-42jktaeikb7fkwviwxqrsr-764349238795.asia-northeast1.run.app',
  'http://localhost:3000',
].join(',');

const TEST_ENV: WorkersEnv = {
  FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
  ADMIN_EMAIL: ADMIN_SECRET_EMAIL,
  ALLOWED_ORIGINS: ALLOWED_TEST_ORIGINS,
};

test('CORS preflight OPTIONS returns 204 with empty body and proper Allow-Origin headers', async () => {
  const { store: db } = createTestD1Store();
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
  clearFirebaseJwkCache();
  const { certsResponse, signToken } = await createFirebaseX509TestSigner(TEST_PROJECT_ID, 'admin-fix-kid');
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify(certsResponse), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
      });
    }
    throw new Error(`Unexpected fetch: ${urlStr}`);
  }) as typeof fetch;

  try {
    const { store: db } = createTestD1Store();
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
    clearFirebaseJwkCache();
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
  const { store: db } = createTestD1Store();
  const envWithoutOrigins: WorkersEnv = {
    FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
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
