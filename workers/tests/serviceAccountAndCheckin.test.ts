import test from 'node:test';
import assert from 'node:assert/strict';
import { WorkersEnv } from '../src/repositories/d1Store';
import { handleApiRequest } from '../src/router';
import { clearFirebaseJwkCache } from '../src/security/firebaseJwt';
import { CONFIRMED_DEFAULTS_X100000, processDailyCheckin } from '../src/services/rewardEngine';
import { createTestD1Store } from './helpers/testD1';
import { createFirebaseX509TestSigner } from './helpers/testJwt';

test('1. Missing DB binding or unconfigured FIREBASE_PROJECT_ID fails safely with 503 config_missing', async () => {
  clearFirebaseJwkCache();
  const projectId = 'isometric-hub-3c62s';
  const { certsResponse, signToken } = await createFirebaseX509TestSigner(projectId, 'cfg-kid');
  const userJwt = await signToken({ sub: 'usr_cfg_1', email: 'user@example.com', email_verified: true });
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify(certsResponse), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
      });
    }
    throw new Error(`Unexpected external fetch: ${urlStr}`);
  }) as typeof fetch;

  try {
    // No DB binding passed (and no injectedDb) -> 503 config_missing
    const noDbRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/wallet', {
        method: 'GET',
        headers: { Authorization: `Bearer ${userJwt}` },
      }),
      {
        FIREBASE_PROJECT_ID: projectId,
      }
    );
    assert.equal(noDbRes.status, 503);
    const noDbJson = (await noDbRes.json()) as { error: string; missing?: string[] };
    assert.equal(noDbJson.error, 'config_missing');
    assert.deepEqual(noDbJson.missing, ['DB']);

    // FIREBASE_PROJECT_ID = "REPLACE_ME" -> 503 config_missing
    const { store: db } = createTestD1Store();
    const replaceMeRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/checkin/claim', {
        method: 'POST',
        headers: { Authorization: `Bearer ${userJwt}` },
      }),
      {
        FIREBASE_PROJECT_ID: 'REPLACE_ME',
      },
      db
    );
    assert.equal(replaceMeRes.status, 503);
    const replaceMeJson = (await replaceMeRes.json()) as { ok: boolean; error: string; missing?: string[] };
    assert.equal(replaceMeJson.ok, false);
    assert.equal(replaceMeJson.error, 'config_missing');
    assert.deepEqual(replaceMeJson.missing, ['FIREBASE_PROJECT_ID']);
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwkCache();
  }
});

test('2. /api/health reports boolean ADMIN_EMAIL, FIREBASE_PROJECT_ID, and DB readiness (no-store, zero leaked values)', async () => {
  const { d1 } = createTestD1Store();
  const secretSentinelAdmin = 'owner-secret-check@example.com';

  // Partial env (no DB binding)
  const missingDbRes = await handleApiRequest(
    new Request('https://earnova.quizze.workers.dev/api/health', { method: 'GET' }),
    {
      FIREBASE_PROJECT_ID: 'isometric-hub-3c62s',
      ADMIN_EMAIL: secretSentinelAdmin,
    }
  );
  assert.equal(missingDbRes.status, 200);
  assert.match(missingDbRes.headers.get('Cache-Control') || '', /no-store/);
  const rawMissingText = await missingDbRes.text();
  assert.equal(rawMissingText.includes(secretSentinelAdmin), false);
  assert.equal(rawMissingText.includes('isometric-hub-3c62s'), false);

  const missingJson = JSON.parse(rawMissingText) as {
    ok: boolean;
    ADMIN_EMAIL: boolean;
    FIREBASE_PROJECT_ID: boolean;
    DB: boolean;
  };
  assert.deepEqual(missingJson, {
    ok: false,
    ADMIN_EMAIL: true,
    FIREBASE_PROJECT_ID: true,
    DB: false,
  });

  // Fully configured D1 + FIREBASE_PROJECT_ID + ADMIN_EMAIL
  const fullRes = await handleApiRequest(
    new Request('https://earnova.quizze.workers.dev/api/health', { method: 'GET' }),
    {
      DB: d1,
      FIREBASE_PROJECT_ID: 'isometric-hub-3c62s',
      ADMIN_EMAIL: secretSentinelAdmin,
    } as WorkersEnv
  );
  assert.equal(fullRes.status, 200);
  const fullJson = (await fullRes.json()) as {
    ok: boolean;
    ADMIN_EMAIL: boolean;
    FIREBASE_PROJECT_ID: boolean;
    DB: boolean;
  };
  assert.deepEqual(fullJson, {
    ok: true,
    ADMIN_EMAIL: true,
    FIREBASE_PROJECT_ID: true,
    DB: true,
  });
});

test('3. Missing ADMIN_EMAIL on /api/admin/* returns config_missing listing ADMIN_EMAIL only', async () => {
  clearFirebaseJwkCache();
  const projectId = 'isometric-hub-3c62s';
  const { certsResponse, signToken } = await createFirebaseX509TestSigner(projectId, 'admin-missing-kid');
  const userJwt = await signToken({ sub: 'usr_admin_probe', email: 'probe@example.com', email_verified: true });
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify(certsResponse), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'max-age=3600' },
      });
    }
    throw new Error(`Unexpected external fetch: ${urlStr}`);
  }) as typeof fetch;

  try {
    const { store: db } = createTestD1Store();
    const adminRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/admin/me', {
        method: 'GET',
        headers: { Authorization: `Bearer ${userJwt}` },
      }),
      {
        FIREBASE_PROJECT_ID: projectId,
        ADMIN_EMAIL: '',
      },
      db
    );
    assert.equal(adminRes.status, 503);
    const adminJson = (await adminRes.json()) as {
      ok: boolean;
      error: string;
      missing?: string[];
    };
    assert.equal(adminJson.ok, false);
    assert.equal(adminJson.error, 'config_missing');
    assert.deepEqual(adminJson.missing, ['ADMIN_EMAIL']);
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwkCache();
  }
});

test('4. Daily Login reward is flat 0.02 pts (2000 units) once per Asia/Dhaka day, duplicate returns existing record idempotently', async () => {
  const { store: db } = createTestD1Store();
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
  assert.equal(day1.pointsAwarded_x100000, 2000);
  assert.equal(day1.deduplicated, false);

  // Duplicate same Asia/Dhaka day -> returns existing check-in record, 0 additional credit
  const dupDay1 = await processDailyCheckin(db, 'usr_chk', '2026-12-01');
  assert.equal(dupDay1.checkinId, day1.checkinId);
  assert.equal(dupDay1.deduplicated, true);
  assert.equal(dupDay1.alreadyClaimed, true);
  assert.equal(dupDay1.pointsAwarded_x100000, 0);
  const walletAfterDup = await db.getDoc('wallets', 'usr_chk');
  assert.equal(walletAfterDup?.availablePoints_x100000, 2000);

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
