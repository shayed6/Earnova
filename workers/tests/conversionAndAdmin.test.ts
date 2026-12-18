import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { WorkersEnv } from '../src/repositories/d1Store';
import { handleApiRequest } from '../src/router';
import { clearFirebaseJwkCache } from '../src/security/firebaseJwt';
import { createTestD1Store } from './helpers/testD1';
import { createFirebaseX509TestSigner } from './helpers/testJwt';
import {
  BDT_PER_100_POINTS,
  BDT_PER_POINT,
  bdtToRequiredPointsX100000 as workerBdtToRequiredPointsX100000,
  CONFIRMED_DEFAULTS_X100000,
  formatBdtFromPointsX100000,
  getGlobalSettings,
  pointsX100000ToBdt as workerPointsX100000ToBdt,
  resolveEffectiveBdtPer100Pts as workerResolveEffectiveRate,
} from '../src/services/rewardEngine';
import {
  BDT_PER_100_POINTS as CLIENT_BDT_PER_100_POINTS,
  BDT_PER_POINT as CLIENT_BDT_PER_POINT,
  bdtToRequiredPointsX100000,
  formatBdtAmount,
  formatPointsX100000,
  formatPointsX100000AsBdt,
  pointsToBdt,
  pointsX100000ToBdt,
  resolveEffectiveBdtPer100Pts,
} from '../../src/utils/points';

const TEST_PROJECT_ID = 'isometric-hub-3c62s';
const ADMIN_SECRET_EMAIL = 'test-owner-admin@example.com';

const ADMIN_ENV: WorkersEnv = {
  FIREBASE_PROJECT_ID: TEST_PROJECT_ID,
  ADMIN_EMAIL: ADMIN_SECRET_EMAIL,
};

test('1. Conversion rate constants and exact BDT examples (frontend + backend)', () => {
  assert.equal(CLIENT_BDT_PER_POINT, 0.005);
  assert.equal(CLIENT_BDT_PER_100_POINTS, 0.5);
  assert.equal(BDT_PER_POINT, 0.005);
  assert.equal(BDT_PER_100_POINTS, 0.5);
  assert.equal(CONFIRMED_DEFAULTS_X100000.conversionRateBdtPer100Pts, 0.5);

  const examples: Array<{
    points: number;
    points_x100000: number;
    expectedBdt: number;
    expectedFormatted: string;
  }> = [
    { points: 100, points_x100000: 10_000_000, expectedBdt: 0.5, expectedFormatted: '0.50' },
    { points: 500, points_x100000: 50_000_000, expectedBdt: 2.5, expectedFormatted: '2.50' },
    { points: 1000, points_x100000: 100_000_000, expectedBdt: 5.0, expectedFormatted: '5.00' },
    { points: 10000, points_x100000: 1_000_000_000, expectedBdt: 50.0, expectedFormatted: '50.00' },
  ];

  for (const ex of examples) {
    assert.equal(pointsToBdt(ex.points), ex.expectedBdt);
    assert.equal(pointsX100000ToBdt(ex.points_x100000), ex.expectedBdt);
    assert.equal(workerPointsX100000ToBdt(ex.points_x100000), ex.expectedBdt);
    assert.equal(formatBdtAmount(pointsX100000ToBdt(ex.points_x100000)), ex.expectedFormatted);
    assert.equal(formatPointsX100000AsBdt(ex.points_x100000), ex.expectedFormatted);
    assert.equal(formatPointsX100000AsBdt(ex.points_x100000, 0.5, true), `৳${ex.expectedFormatted}`);
    assert.equal(formatBdtFromPointsX100000(ex.points_x100000), ex.expectedFormatted);
  }

  // Recharge inverse conversions: BDT 50 = 10,000 pts, BDT 100 = 20,000 pts
  assert.equal(bdtToRequiredPointsX100000(50), 1_000_000_000);
  assert.equal(workerBdtToRequiredPointsX100000(50), 1_000_000_000);
  assert.equal(bdtToRequiredPointsX100000(100), 2_000_000_000);
  assert.equal(workerBdtToRequiredPointsX100000(100), 2_000_000_000);

  // Fractional point examples: 0.05 pts -> 5000 units, 0.025 pts -> 2500 units
  assert.equal(formatPointsX100000(5000), '0.05');
  assert.equal(formatPointsX100000(2500), '0.025');
  assert.equal(formatPointsX100000AsBdt(5000), '0.00');
});

test('2. Legacy rate 25 normalizes to 0.50 and legacy x100 settings migrate cleanly to x100000', async () => {
  assert.equal(resolveEffectiveBdtPer100Pts(25), 0.5);
  assert.equal(resolveEffectiveBdtPer100Pts(25, true), 25);
  assert.equal(workerResolveEffectiveRate(25, undefined), 0.5);
  assert.equal(workerResolveEffectiveRate(25, true), 25);

  const { store: db } = createTestD1Store();
  await db.setDoc('app_settings', 'global', {
    conversionRateBdtPer100Pts: 25,
    quizPointsPerCorrect_x100: 5,
  });

  const resolved = await getGlobalSettings(db);
  assert.equal(resolved.conversionRateBdtPer100Pts, 0.5);
  assert.equal(resolved.quizPointsPerCorrect_x100000, 5000);
});

test('3. Static codebase audit: zero hardcoded admin email, zero /admin links, zero 100 pts = 25 BDT', () => {
  const rootDir = path.resolve(process.cwd());
  const srcFiles: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        srcFiles.push(full);
      }
    }
  }
  walk(path.join(rootDir, 'src'));

  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      content.toLowerCase().includes('shayedafride@gmail.com'),
      false,
      `Hardcoded admin email must never appear in frontend source: ${file}`
    );
    assert.equal(
      /100\s*(?:pts|points)\s*=\s*৳?\s*25\b/i.test(content),
      false,
      `Stale 100 points = 25 BDT text found in ${file}`
    );
  }

  const layoutSrc = fs.readFileSync(path.join(rootDir, 'src/components/LayoutShell.tsx'), 'utf8');
  assert.equal(layoutSrc.includes('/admin'), false);
  assert.equal(layoutSrc.includes('/rw-ops-9x4k'), false);

  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  assert.equal(appSrc.includes('path="/admin"'), false);
  assert.equal(appSrc.includes('path="/rw-ops-9x4k"'), true);

  const sandboxSrc = fs.readFileSync(path.join(rootDir, 'src/data/mockSandbox.ts'), 'utf8');
  assert.equal(sandboxSrc.includes('isAdmin: false'), true);

  const securityDoc = fs.readFileSync(path.join(rootDir, 'security_spec.md'), 'utf8');
  assert.equal(securityDoc.toLowerCase().includes('shayedafride@gmail.com'), false);
});

test('4. Single-owner private admin security & API enforcement via Cloudflare Workers router', async () => {
  clearFirebaseJwkCache();
  const { certsResponse, signToken } = await createFirebaseX509TestSigner(TEST_PROJECT_ID, 'test-key-2026');
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify(certsResponse), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
      });
    }
    throw new Error(`Unexpected external fetch in test: ${urlStr}`);
  }) as typeof fetch;

  try {
    const { store: db } = createTestD1Store();
    await db.setDoc('users', 'usr_regular', {
      uid: 'usr_regular',
      displayName: 'Regular User',
      email: 'regular@example.com',
      status: 'active',
      role: 'admin', // Forged user role column must still be ignored by single-owner ADMIN_EMAIL check
    });
    await db.setDoc('wallets', 'usr_regular', {
      uid: 'usr_regular',
      availablePoints_x100000: 50000000,
      pendingPoints_x100000: 0,
      redeemedPoints_x100000: 0,
      lifetimeEarnedPoints_x100000: 50000000,
      qualifyingEarnedPoints_x100000: 50000000,
      todayEarnedPoints_x100000: 0,
    });

    const ownerAdminToken = await signToken({
      sub: 'admin_uid_1',
      email: ADMIN_SECRET_EMAIL,
      email_verified: true,
    });
    const unverifiedAdminToken = await signToken({
      sub: 'admin_uid_2',
      email: ADMIN_SECRET_EMAIL,
      email_verified: false,
    });
    const regularUserToken = await signToken({
      sub: 'usr_regular',
      email: 'regular@example.com',
      email_verified: true,
    });
    const staleAdminToken = await signToken({
      sub: 'admin_uid_1',
      email: ADMIN_SECRET_EMAIL,
      email_verified: true,
      auth_time: Math.floor(Date.now() / 1000) - 3600,
    });

    // A. Unauthenticated direct request -> 401
    const unauthRes = await handleApiRequest(
      new Request('https://rewardly.workers.dev/api/admin/session', { method: 'GET' }),
      ADMIN_ENV,
      db
    );
    assert.equal(unauthRes.status, 401);

    // B. Missing ADMIN_EMAIL secret fails closed -> 503 config_missing
    const unconfiguredRes = await handleApiRequest(
      new Request('https://rewardly.workers.dev/api/admin/session', {
        method: 'GET',
        headers: { Authorization: `Bearer ${ownerAdminToken}` },
      }),
      { ...ADMIN_ENV, ADMIN_EMAIL: '' },
      db
    );
    assert.equal(unconfiguredRes.status, 503);

    // C. Ordinary user (even with forged admin_users doc) -> 403 + audit logged
    const regularRes = await handleApiRequest(
      new Request('https://rewardly.workers.dev/api/admin/overview', {
        method: 'GET',
        headers: { Authorization: `Bearer ${regularUserToken}` },
      }),
      ADMIN_ENV,
      db
    );
    assert.equal(regularRes.status, 403);
    const logsAfterProbe = await db.listCollection('admin_audit_logs', 10);
    assert.equal(
      logsAfterProbe.some((l) => l.action === 'UNAUTHORIZED_ADMIN_ACCESS'),
      true
    );

    // D. Unverified admin email claim -> 403
    const unverifiedRes = await handleApiRequest(
      new Request('https://rewardly.workers.dev/api/admin/session', {
        method: 'GET',
        headers: { Authorization: `Bearer ${unverifiedAdminToken}` },
      }),
      ADMIN_ENV,
      db
    );
    assert.equal(unverifiedRes.status, 403);

    // E. Authorized single owner admin passes session & dashboard without leaking email
    const sessionRes = await handleApiRequest(
      new Request('https://rewardly.workers.dev/api/admin/session', {
        method: 'GET',
        headers: { Authorization: `Bearer ${ownerAdminToken}` },
      }),
      ADMIN_ENV,
      db
    );
    assert.equal(sessionRes.status, 200);
    const sessionBody = (await sessionRes.json()) as Record<string, unknown>;
    assert.equal(sessionBody.authorized, true);
    assert.equal('adminEmail' in sessionBody, false);

    const dashRes = await handleApiRequest(
      new Request('https://rewardly.workers.dev/api/admin/dashboard', {
        method: 'GET',
        headers: { Authorization: `Bearer ${ownerAdminToken}` },
      }),
      ADMIN_ENV,
      db
    );
    assert.equal(dashRes.status, 200);
    const dashBody = (await dashRes.json()) as Record<string, unknown>;
    assert.equal('adminEmail' in dashBody, false);

    // F. Stale admin session blocked from sensitive economy / user mutations -> 403 REAUTH_REQUIRED
    const staleRes = await handleApiRequest(
      new Request('https://rewardly.workers.dev/api/admin/rewards/configure', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${staleAdminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ conversionRateBdtPer100Pts: 0.5 }),
      }),
      ADMIN_ENV,
      db
    );
    assert.equal(staleRes.status, 403);
    const staleBody = (await staleRes.json()) as { error?: string };
    assert.equal(staleBody.error, 'REAUTH_REQUIRED');

    // G. Fresh admin session saves decimal conversion rate 0.50 successfully
    const configRes = await handleApiRequest(
      new Request('https://rewardly.workers.dev/api/admin/rewards/configure', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ownerAdminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ conversionRateBdtPer100Pts: 0.5 }),
      }),
      ADMIN_ENV,
      db
    );
    assert.equal(configRes.status, 200);
    const savedSettings = await db.getDoc('app_settings', 'global');
    assert.equal(savedSettings?.conversionRateBdtPer100Pts, 0.5);
    assert.equal(savedSettings?.conversionRateV2, true);

    // H. Admin cannot suspend self -> 400; updating another user preserves role: 'user'
    const selfSuspendRes = await handleApiRequest(
      new Request('https://rewardly.workers.dev/api/admin/users/admin_uid_1/status', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${ownerAdminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: 'suspended' }),
      }),
      ADMIN_ENV,
      db
    );
    assert.equal(selfSuspendRes.status, 400);

    const statusUpdateRes = await handleApiRequest(
      new Request('https://rewardly.workers.dev/api/admin/users/usr_regular/status', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${ownerAdminToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: 'flagged' }),
      }),
      ADMIN_ENV,
      db
    );
    assert.equal(statusUpdateRes.status, 200);
    const updatedRegular = await db.getDoc('users', 'usr_regular');
    assert.equal(updatedRegular?.status, 'flagged');
    assert.equal(updatedRegular?.role, 'user');
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwkCache();
  }
});
