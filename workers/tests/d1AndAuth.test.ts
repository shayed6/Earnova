import test from 'node:test';
import assert from 'node:assert/strict';
import { WorkersEnv } from '../src/repositories/d1Store';
import { handleApiRequest } from '../src/router';
import { clearFirebaseJwkCache, verifyFirebaseIdToken } from '../src/security/firebaseJwt';
import {
  applyAtomicWalletLedger,
  CONFIRMED_DEFAULTS_X100000,
  processDailyCheckin,
  requestMobileRecharge,
} from '../src/services/rewardEngine';
import { createTestD1Store } from './helpers/testD1';
import { createFirebaseX509TestSigner, toBase64Url } from './helpers/testJwt';

const PROJECT_ID = 'isometric-hub-3c62s';

test('1. Firebase ID token verification rejects wrong aud, wrong iss, expired, alg:none, future auth_time, and unknown kid', async () => {
  clearFirebaseJwkCache();
  const { certsResponse, signToken } = await createFirebaseX509TestSigner(PROJECT_ID, 'd1-auth-kid');
  const originalFetch = globalThis.fetch;

  let fetchCount = 0;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    if (urlStr.includes('securetoken@system.gserviceaccount.com')) {
      fetchCount += 1;
      return new Response(JSON.stringify(certsResponse), {
        status: 200,
        headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' },
      });
    }
    throw new Error(`Unexpected fetch: ${urlStr}`);
  }) as typeof fetch;

  try {
    const now = Math.floor(Date.now() / 1000);

    // Valid RS256 token succeeds and respects Cache-Control key cache
    const validJwt = await signToken({
      sub: 'uid_valid_1',
      email: 'valid@example.com',
      email_verified: true,
      auth_time: now - 5,
    });
    const verified = await verifyFirebaseIdToken(validJwt, PROJECT_ID);
    assert.equal(verified.uid, 'uid_valid_1');
    assert.equal(verified.email, 'valid@example.com');
    assert.equal(verified.emailVerified, true);
    assert.equal(fetchCount, 1);

    // Second call uses cached X.509 certificate
    await verifyFirebaseIdToken(validJwt, PROJECT_ID);
    assert.equal(fetchCount, 1);

    // Wrong aud -> rejected
    const wrongAud = await signToken({ sub: 'uid_1', aud: 'other-firebase-project' });
    await assert.rejects(() => verifyFirebaseIdToken(wrongAud, PROJECT_ID), /Invalid token audience/);

    // Wrong iss -> rejected
    const wrongIss = await signToken({
      sub: 'uid_1',
      iss: 'https://securetoken.google.com/other-firebase-project',
    });
    await assert.rejects(() => verifyFirebaseIdToken(wrongIss, PROJECT_ID), /Invalid token issuer/);

    // Expired -> rejected
    const expired = await signToken({ sub: 'uid_1', iat: now - 7200, exp: now - 10 });
    await assert.rejects(() => verifyFirebaseIdToken(expired, PROJECT_ID), /Token expired/);

    // alg: none -> rejected
    const algNoneHeader = toBase64Url(JSON.stringify({ alg: 'none', kid: 'd1-auth-kid', typ: 'JWT' }));
    const algNonePayload = toBase64Url(
      JSON.stringify({
        iss: `https://securetoken.google.com/${PROJECT_ID}`,
        aud: PROJECT_ID,
        sub: 'uid_1',
        auth_time: now,
        iat: now,
        exp: now + 3600,
      })
    );
    await assert.rejects(
      () => verifyFirebaseIdToken(`${algNoneHeader}.${algNonePayload}.sig`, PROJECT_ID),
      /Unsupported JWT algorithm/
    );

    // Future auth_time -> rejected
    const futureAuth = await signToken({ sub: 'uid_1', auth_time: now + 600 });
    await assert.rejects(
      () => verifyFirebaseIdToken(futureAuth, PROJECT_ID),
      /auth_time is in the future/
    );

    // Unknown kid -> rejected
    const unknownKid = await signToken({ sub: 'uid_1', kid: 'non-existent-kid' });
    await assert.rejects(
      () => verifyFirebaseIdToken(unknownKid, PROJECT_ID),
      /Matching Google public signing key not found/
    );

    // Unconfigured project ID -> rejected
    await assert.rejects(
      () => verifyFirebaseIdToken(validJwt, 'REPLACE_ME'),
      /FIREBASE_PROJECT_ID is not configured/
    );
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwkCache();
  }
});

test('2. Duplicate daily check-in over HTTP & service returns existing check-in record with zero second credit', async () => {
  clearFirebaseJwkCache();
  const { certsResponse, signToken } = await createFirebaseX509TestSigner(PROJECT_ID, 'dup-checkin-kid');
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
    const { d1, store: db, sqlite } = createTestD1Store();
    await db.setDoc('app_settings', 'global', {
      ...CONFIRMED_DEFAULTS_X100000,
      updatedAt: new Date().toISOString(),
    });
    await db.setDoc('users', 'uid_dup_chk', {
      uid: 'uid_dup_chk',
      displayName: 'Checkin User',
      email: 'checkin@example.com',
      status: 'active',
      role: 'user',
    });

    const env: WorkersEnv = {
      DB: d1,
      FIREBASE_PROJECT_ID: PROJECT_ID,
      ADMIN_EMAIL: 'admin@example.com',
    };
    const token = await signToken({
      sub: 'uid_dup_chk',
      email: 'checkin@example.com',
      email_verified: true,
    });

    // First claim via HTTP route -> awards 2,000 units (0.02 pts)
    const firstRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/checkin/claim', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }),
      env
    );
    assert.equal(firstRes.status, 200);
    const firstJson = (await firstRes.json()) as {
      ok: boolean;
      checkinId: string;
      pointsAwarded_x100000: number;
      deduplicated?: boolean;
    };
    assert.equal(firstJson.ok, true);
    assert.equal(firstJson.pointsAwarded_x100000, 2000);
    assert.equal(firstJson.deduplicated, false);

    // Second claim same Asia/Dhaka day -> returns existing check-in record, 0 additional credit
    const secondRes = await handleApiRequest(
      new Request('https://earnova.quizze.workers.dev/api/checkin/claim', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }),
      env
    );
    assert.equal(secondRes.status, 200);
    const secondJson = (await secondRes.json()) as {
      ok: boolean;
      checkinId: string;
      pointsAwarded_x100000: number;
      deduplicated?: boolean;
      alreadyClaimed?: boolean;
    };
    assert.equal(secondJson.ok, true);
    assert.equal(secondJson.checkinId, firstJson.checkinId);
    assert.equal(secondJson.pointsAwarded_x100000, 0);
    assert.equal(secondJson.deduplicated, true);
    assert.equal(secondJson.alreadyClaimed, true);

    // Confirm single daily_checkins row, single wallet_transactions row, and 2,000 balance
    const checkinCount = sqlite
      .prepare('SELECT COUNT(*) AS cnt FROM daily_checkins WHERE uid = ?')
      .get('uid_dup_chk') as { cnt: number };
    const txnCount = sqlite
      .prepare('SELECT COUNT(*) AS cnt FROM wallet_transactions WHERE uid = ?')
      .get('uid_dup_chk') as { cnt: number };
    const wallet = await db.getDoc('wallets', 'uid_dup_chk');
    assert.equal(checkinCount.cnt, 1);
    assert.equal(txnCount.cnt, 1);
    assert.equal(wallet?.availablePoints_x100000, 2000);

    // Direct call with same date also returns existing record idempotently
    const directDup = await processDailyCheckin(db, 'uid_dup_chk', '2099-01-01');
    assert.equal(directDup.pointsAwarded_x100000, 2000);
    const directDup2 = await processDailyCheckin(db, 'uid_dup_chk', '2099-01-01');
    assert.equal(directDup2.checkinId, directDup.checkinId);
    assert.equal(directDup2.pointsAwarded_x100000, 0);
    assert.equal(directDup2.deduplicated, true);
  } finally {
    globalThis.fetch = originalFetch;
    clearFirebaseJwkCache();
  }
});

test('3. Wallet balance never goes negative and failed db.batch() rolls back transaction and request rows completely', async () => {
  const { store: db, sqlite } = createTestD1Store();
  await db.setDoc('app_settings', 'global', {
    ...CONFIRMED_DEFAULTS_X100000,
    updatedAt: new Date().toISOString(),
  });
  await db.setDoc('users', 'uid_neg', {
    uid: 'uid_neg',
    displayName: 'Neg Test',
    email: 'neg@example.com',
    status: 'active',
    role: 'user',
  });

  // Seed 50,000,000 units (500 pts) — well below 1,000,000,000 recharge minimum
  await applyAtomicWalletLedger(db, {
    userId: 'uid_neg',
    type: 'QUIZ_REWARD',
    pointsDelta_x100000: 50_000_000,
    source: 'quiz_challenge',
    referenceId: 'q_seed',
    idempotencyKey: 'seed_neg_1',
    description: 'Initial balance',
    skipReferralEvaluation: true,
  });

  // Attempt recharge exceeding balance -> rejected AND rolls back any recharge/ledger writes
  await assert.rejects(
    () =>
      requestMobileRecharge(db, 'uid_neg', {
        operator: 'Grameenphone',
        phoneNumber: '01712345678',
        amountBdt: 50,
        idempotencyKey: 'rch_fail_1',
      }),
    /INSUFFICIENT_POINTS/
  );

  // Attempt direct negative ledger debit exceeding balance -> SQLite CHECK rolls back whole batch
  await assert.rejects(
    () =>
      applyAtomicWalletLedger(db, {
        userId: 'uid_neg',
        type: 'REDEMPTION',
        pointsDelta_x100000: -60_000_000,
        pendingDelta_x100000: 60_000_000,
        source: 'mobile_recharge',
        referenceId: 'rch_overdraw',
        idempotencyKey: 'overdraw_txn_1',
        description: 'Overdraw attempt',
        skipReferralEvaluation: true,
      }),
    /INSUFFICIENT_POINTS/
  );

  const wallet = await db.getDoc('wallets', 'uid_neg');
  assert.equal(wallet?.availablePoints_x100000, 50_000_000);
  assert.equal(wallet?.pendingPoints_x100000, 0);

  // Verify failed batch left ZERO orphan rows in wallet_transactions or recharge_requests
  const txnCount = sqlite
    .prepare('SELECT COUNT(*) AS cnt FROM wallet_transactions WHERE uid = ?')
    .get('uid_neg') as { cnt: number };
  const rchCount = sqlite
    .prepare('SELECT COUNT(*) AS cnt FROM recharge_requests WHERE uid = ?')
    .get('uid_neg') as { cnt: number };
  assert.equal(txnCount.cnt, 1);
  assert.equal(rchCount.cnt, 0);
});

test('4. Idempotent credit: duplicate idempotencyKey rejects double credit and preserves single wallet balance', async () => {
  const { store: db, sqlite } = createTestD1Store();
  await db.setDoc('users', 'uid_idem', {
    uid: 'uid_idem',
    displayName: 'Idem User',
    email: 'idem@example.com',
    status: 'active',
    role: 'user',
  });

  const first = await applyAtomicWalletLedger(db, {
    userId: 'uid_idem',
    type: 'QUIZ_REWARD',
    pointsDelta_x100000: 25_000,
    source: 'quiz_challenge',
    referenceId: 'q_idem_1',
    idempotencyKey: 'idem_credit_key_1',
    description: 'Quiz credit #1',
    skipReferralEvaluation: true,
  });
  assert.equal(first.availablePoints_x100000, 25_000);

  // Replaying exact same idempotencyKey throws ALREADY_EXISTS and does not increment balance
  await assert.rejects(
    () =>
      applyAtomicWalletLedger(db, {
        userId: 'uid_idem',
        type: 'QUIZ_REWARD',
        pointsDelta_x100000: 25_000,
        source: 'quiz_challenge',
        referenceId: 'q_idem_1',
        idempotencyKey: 'idem_credit_key_1',
        description: 'Duplicate quiz credit #1',
        skipReferralEvaluation: true,
      }),
    /ALREADY_EXISTS/
  );

  const wallet = await db.getDoc('wallets', 'uid_idem');
  assert.equal(wallet?.availablePoints_x100000, 25_000);
  const txnCount = sqlite
    .prepare('SELECT COUNT(*) AS cnt FROM wallet_transactions WHERE uid = ?')
    .get('uid_idem') as { cnt: number };
  assert.equal(txnCount.cnt, 1);
});
