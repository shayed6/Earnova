import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AtomicWrite, FirestoreStore, WorkersEnv } from '../src/repositories/firestoreRest';
import { handleApiRequest } from '../src/router';
import {
  applyAtomicWalletLedger,
  CONFIRMED_DEFAULTS_X100000,
  evaluateReferralQualification,
  getRewardVideoStatus,
  processGuestQuizCheck,
  processQuizSubmission,
  processRewardVideoCallback,
  processSocialSync,
  registerReferralLink,
  signAdCallbackPayload,
  submitSocialVideo,
} from '../src/services/rewardEngine';
import { SocialMetricResult, SupportedPlatform } from '../src/services/socialAdapters';

class InMemoryFirestoreStore implements FirestoreStore {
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
    // Validate preconditions first
    for (const w of writes) {
      if (w.mustNotExist && this.col(w.collection).has(w.docId)) {
        throw new Error('ALREADY_EXISTS');
      }
    }
    // Apply all writes atomically
    for (const w of writes) {
      this.col(w.collection).set(w.docId, structuredClone(w.data));
    }
  }
}

const TEST_ENV: WorkersEnv = {
  FIREBASE_PROJECT_ID: 'isometric-hub-3c62s',
  FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
  AD_PROVIDER_HMAC_SECRET: 'test-ssv-secret-key-2026',
  ADMOB_SSV_ENABLED: 'true',
  YOUTUBE_DATA_API_KEY: 'test-youtube-api-key',
};

async function seedQuizQuestions(db: InMemoryFirestoreStore, count: number) {
  await db.setDoc('app_settings', 'global', {
    ...CONFIRMED_DEFAULTS_X100000,
    updatedAt: new Date().toISOString(),
  });

  for (let i = 1; i <= count; i++) {
    const id = `q_${i}`;
    await db.setDoc('quiz_challenges', id, {
      id,
      categoryId: 'cat_bd',
      difficulty: 'easy',
      prompt: `Sample Question ${i}?`,
      options: ['A', 'B', 'C', 'D'],
      points_x100000: 25000,
      timeLimitSec: 30,
      active: true,
    });
    await db.setDoc('quiz_questions', id, {
      questionId: id,
      correctIndex: 1,
      points_x100000: 25000,
    });
  }
}

async function seedUser(db: InMemoryFirestoreStore, uid: string, referralCode: string, email?: string) {
  const now = new Date().toISOString();
  await db.setDoc('users', uid, {
    uid,
    displayName: `User ${uid}`,
    email: email || `${uid}@example.com`,
    referralCode,
    status: 'active',
    role: 'user',
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });
}

test('1. 1 correct quiz answer awards 0.25 points (25000 in points_x100000)', async () => {
  const db = new InMemoryFirestoreStore();
  await seedQuizQuestions(db, 1);
  await seedUser(db, 'u1', 'RWUSER1');

  const res = await processQuizSubmission(db, 'u1', 'q_1', 1, 2000);
  assert.equal(res.isCorrect, true);
  assert.equal(res.pointsAwarded_x100000, 25000);

  const wallet = await db.getDoc('wallets', 'u1');
  assert.equal(wallet?.availablePoints_x100000, 25000);
});

test('2. 10 correct quiz answers award 2.50 points (250000 in points_x100000)', async () => {
  const db = new InMemoryFirestoreStore();
  await seedQuizQuestions(db, 10);
  await seedUser(db, 'u2', 'RWUSER2');

  for (let i = 1; i <= 10; i++) {
    const res = await processQuizSubmission(db, 'u2', `q_${i}`, 1, 1500);
    assert.equal(res.pointsAwarded_x100000, 25000);
  }

  const wallet = await db.getDoc('wallets', 'u2');
  assert.equal(wallet?.availablePoints_x100000, 250000);
  assert.equal(wallet?.lifetimeEarnedPoints_x100000, 250000);
});

test('3. Wrong quiz answer awards 0 points (no negative points)', async () => {
  const db = new InMemoryFirestoreStore();
  await seedQuizQuestions(db, 1);
  await seedUser(db, 'u3', 'RWUSER3');

  const res = await processQuizSubmission(db, 'u3', 'q_1', 0, 1500);
  assert.equal(res.isCorrect, false);
  assert.equal(res.pointsAwarded_x100000, 0);

  const wallet = await db.getDoc('wallets', 'u3');
  assert.equal(wallet, null);
  const txns = await db.queryByUser('wallet_transactions', 'userId', 'u3', 10);
  assert.equal(txns.length, 0);
});

test('4. Guest quiz check awards 0 points with zero wallet/ledger writes', async () => {
  const db = new InMemoryFirestoreStore();
  await seedQuizQuestions(db, 1);

  const res = await processGuestQuizCheck(db, 'q_1', 1);
  assert.equal(res.isCorrect, true);
  assert.equal(res.guestMode, true);
  assert.equal(res.pointsAwarded_x100000, 0);
  assert.equal((await db.listCollection('wallets')).length, 0);
  assert.equal((await db.listCollection('wallet_transactions')).length, 0);
  assert.equal((await db.listCollection('quiz_attempts')).length, 0);
});

test('5. 1 verified reward video awards 5 points (500000 in points_x100000)', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUser(db, 'u5', 'RWUSER5');

  const ts = 1765000000;
  const sig = await signAdCallbackPayload(TEST_ENV.AD_PROVIDER_HMAC_SECRET!, {
    providerTransactionId: 'ssv_tx_1',
    userId: 'u5',
    placementId: 'reward_main',
    timestamp: ts,
  });

  const res = await processRewardVideoCallback(db, TEST_ENV, {
    userId: 'u5',
    providerTransactionId: 'ssv_tx_1',
    placementId: 'reward_main',
    timestamp: ts,
    signature: sig,
    dhakaDateOverride: '2026-12-07',
  });

  assert.equal(res.pointsAwarded_x100000, 500000);
  assert.equal(res.videosCompletedToday, 1);
  const wallet = await db.getDoc('wallets', 'u5');
  assert.equal(wallet?.availablePoints_x100000, 500000);
});

test('6 & 7. 5 verified reward videos award 25 pts (2500000) max and 6th same Dhaka day is rejected', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUser(db, 'u6', 'RWUSER6');
  const dhakaDate = '2026-12-07';

  for (let i = 1; i <= 5; i++) {
    const txId = `ssv_daily_${i}`;
    const sig = await signAdCallbackPayload(TEST_ENV.AD_PROVIDER_HMAC_SECRET!, {
      providerTransactionId: txId,
      userId: 'u6',
      placementId: 'reward_main',
      timestamp: 1765000000 + i,
    });
    const r = await processRewardVideoCallback(db, TEST_ENV, {
      userId: 'u6',
      providerTransactionId: txId,
      placementId: 'reward_main',
      timestamp: 1765000000 + i,
      signature: sig,
      dhakaDateOverride: dhakaDate,
    });
    assert.equal(r.pointsAwarded_x100000, 500000);
  }

  const wallet = await db.getDoc('wallets', 'u6');
  assert.equal(wallet?.availablePoints_x100000, 2500000);
  assert.equal(wallet?.rewardedVideosToday, 5);

  const status = await getRewardVideoStatus(db, TEST_ENV, 'u6', dhakaDate);
  assert.equal(status.videosCompletedToday, 5);
  assert.equal(status.remainingVideosToday, 0);
  assert.equal(status.pointsEarnedToday_x100000, 2500000);

  // 6th video on the same Asia/Dhaka date must fail
  const sig6 = await signAdCallbackPayload(TEST_ENV.AD_PROVIDER_HMAC_SECRET!, {
    providerTransactionId: 'ssv_daily_6',
    userId: 'u6',
    placementId: 'reward_main',
    timestamp: 1765000006,
  });

  await assert.rejects(
    () =>
      processRewardVideoCallback(db, TEST_ENV, {
        userId: 'u6',
        providerTransactionId: 'ssv_daily_6',
        placementId: 'reward_main',
        timestamp: 1765000006,
        signature: sig6,
        dhakaDateOverride: dhakaDate,
      }),
    /DAILY_AD_LIMIT_REACHED/
  );

  // Confirm wallet remained capped at 2500000
  const finalWallet = await db.getDoc('wallets', 'u6');
  assert.equal(finalWallet?.availablePoints_x100000, 2500000);
});

test('8. Referral below 5,000 qualifying pts stays pending; referral/admin bonuses do not qualify & redemptions do not reduce qualifying points', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUser(db, 'referrer_8', 'RWREF8');
  await seedUser(db, 'referred_8', 'RWNEW8');

  const initialRef = await registerReferralLink(db, 'referred_8', 'RWREF8');
  assert.equal(initialRef?.status, 'pending');

  // Referred user earns 4,999 qualifying points (499,900,000 x100000)
  await applyAtomicWalletLedger(db, {
    userId: 'referred_8',
    type: 'QUIZ_REWARD',
    pointsDelta_x100000: 499900000,
    source: 'quiz_challenge',
    referenceId: 'bulk_quiz',
    idempotencyKey: 'bulk_quiz_referred_8',
    description: '4999 qualifying pts',
  });

  // Also receives 1,000 pts REFERRAL_REWARD and 1,000 pts ADMIN_ADJUSTMENT (should NOT count toward threshold)
  await applyAtomicWalletLedger(db, {
    userId: 'referred_8',
    type: 'REFERRAL_REWARD',
    pointsDelta_x100000: 100000000,
    source: 'referral_program',
    referenceId: 'other_ref',
    idempotencyKey: 'non_qual_ref_8',
    description: 'Own referral reward',
  });
  await applyAtomicWalletLedger(db, {
    userId: 'referred_8',
    type: 'ADMIN_ADJUSTMENT',
    pointsDelta_x100000: 100000000,
    source: 'admin_console',
    referenceId: 'adm_8',
    idempotencyKey: 'non_qual_adm_8',
    description: 'Admin bonus',
  });

  // Redeems 2,000 pts — should NOT reduce qualifyingEarnedPoints_x100000
  await applyAtomicWalletLedger(db, {
    userId: 'referred_8',
    type: 'REDEMPTION',
    pointsDelta_x100000: -200000000,
    pendingDelta_x100000: 200000000,
    source: 'mobile_recharge',
    referenceId: 'rch_8',
    idempotencyKey: 'redeem_8',
    description: 'Recharge redemption',
  });

  const evalRes = await evaluateReferralQualification(db, 'referred_8');
  assert.equal(evalRes?.status, 'pending');
  assert.equal(evalRes?.qualifyingPoints_x100000, 499900000);

  const referrerWallet = await db.getDoc('wallets', 'referrer_8');
  assert.equal(referrerWallet, null);
});

test('9 & 10. Referral reaching 5,000 qualifying pts awards exactly one 500-pt (50,000,000) bonus and duplicate evaluations do not duplicate credits', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUser(db, 'referrer_9', 'RWREF9');
  await seedUser(db, 'referred_9', 'RWNEW9');

  await registerReferralLink(db, 'referred_9', 'RWREF9');

  // Earn 4,900 qualifying pts then redeem 1,000 pts then earn 100 more qualifying pts (= 5,000 qualifying)
  await applyAtomicWalletLedger(db, {
    userId: 'referred_9',
    type: 'SOCIAL_VIDEO_REWARD',
    pointsDelta_x100000: 490000000,
    source: 'social_youtube',
    referenceId: 'sub_9',
    idempotencyKey: 'qual_part1_9',
    description: '4900 pts',
  });
  await applyAtomicWalletLedger(db, {
    userId: 'referred_9',
    type: 'REDEMPTION',
    pointsDelta_x100000: -100000000,
    pendingDelta_x100000: 100000000,
    source: 'mobile_recharge',
    referenceId: 'rch_9',
    idempotencyKey: 'redeem_part_9',
    description: '1000 pts redeemed',
  });
  await applyAtomicWalletLedger(db, {
    userId: 'referred_9',
    type: 'DAILY_CHECKIN',
    pointsDelta_x100000: 10000000,
    source: 'daily_checkin',
    referenceId: 'chk_9',
    idempotencyKey: 'qual_part2_9',
    description: '100 pts checkin reaches 5000 qualifying',
  });

  const referralDoc = await db.getDoc('referrals', 'referred_9');
  assert.equal(referralDoc?.status, 'rewarded');
  assert.equal(referralDoc?.rewardPoints_x100000, 50000000);

  // Duplicate evaluation calls
  await evaluateReferralQualification(db, 'referred_9');
  await evaluateReferralQualification(db, 'referred_9');

  const referrerWallet = await db.getDoc('wallets', 'referrer_9');
  assert.equal(referrerWallet?.availablePoints_x100000, 50000000);

  const refTxns = await db.queryByUser('wallet_transactions', 'userId', 'referrer_9', 10);
  assert.equal(refTxns.length, 1);
  assert.equal(refTxns[0].type, 'REFERRAL_REWARD');
  assert.equal(refTxns[0].points_x100000, 50000000);
});

test('11, 12 & 13. Social Video Sharing: 500 views -> 30 pts; 1,250 views -> 60 pts + 250 remainder; 1,500 views -> +30 pts only + 0 remainder', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUser(db, 'u11', 'RWSOC11');

  // Test 11: 500 views on Video A -> 30 pts (3,000,000)
  const subA = await submitSocialVideo(db, 'u11', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(subA.pointsEarned_x100000, 0); // 0 pts on submission

  const syncA = await processSocialSync(db, TEST_ENV, subA.submissionId, 'u11', false, async () => ({
    verificationSupported: true,
    verifiedViews: 500,
    title: 'Test A',
    creatorName: 'Creator A',
  }));
  assert.equal(syncA.pointsAwarded_x100000, 3000000);
  assert.equal(syncA.remainderViews, 0);

  // Test 12 & 13: Video B reaches 1,250 views -> 60 pts (6,000,000) + 250 remainder; later reaches 1,500 views -> +30 pts (3,000,000) + 0 remainder
  const subB = await submitSocialVideo(db, 'u11', 'https://www.youtube.com/watch?v=M7lc1UVf-VE');
  const syncB1 = await processSocialSync(db, TEST_ENV, subB.submissionId, 'u11', false, async () => ({
    verificationSupported: true,
    verifiedViews: 1250,
    title: 'Test B',
    creatorName: 'Creator B',
  }));
  assert.equal(syncB1.pointsAwarded_x100000, 6000000);
  assert.equal(syncB1.remainderViews, 250);
  assert.equal(syncB1.rewardedMilestones, 2);

  const syncB2 = await processSocialSync(db, TEST_ENV, subB.submissionId, 'u11', false, async () => ({
    verificationSupported: true,
    verifiedViews: 1500,
    title: 'Test B',
    creatorName: 'Creator B',
  }));
  assert.equal(syncB2.pointsAwarded_x100000, 3000000);
  assert.equal(syncB2.remainderViews, 0);
  assert.equal(syncB2.rewardedMilestones, 1);

  const wallet = await db.getDoc('wallets', 'u11');
  // 30 + 60 + 30 = 120 pts (12,000,000 x100000)
  assert.equal(wallet?.availablePoints_x100000, 12000000);

  const records = await db.queryByUser('social_reward_records', 'userId', 'u11', 20);
  assert.equal(records.length, 3);
  const snapshots = await db.queryByUser('social_view_snapshots', 'userId', 'u11', 20);
  assert.equal(snapshots.length, 3);
});

test('14. Duplicate provider callbacks (SSV replay & repeated same-view social sync) do not award duplicate points', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUser(db, 'u14', 'RWDUP14');

  const sig = await signAdCallbackPayload(TEST_ENV.AD_PROVIDER_HMAC_SECRET!, {
    providerTransactionId: 'ssv_replay_tx',
    userId: 'u14',
    placementId: 'reward_main',
    timestamp: 1765000999,
  });

  await processRewardVideoCallback(db, TEST_ENV, {
    userId: 'u14',
    providerTransactionId: 'ssv_replay_tx',
    placementId: 'reward_main',
    timestamp: 1765000999,
    signature: sig,
    dhakaDateOverride: '2026-12-07',
  });

  await assert.rejects(
    () =>
      processRewardVideoCallback(db, TEST_ENV, {
        userId: 'u14',
        providerTransactionId: 'ssv_replay_tx',
        placementId: 'reward_main',
        timestamp: 1765000999,
        signature: sig,
        dhakaDateOverride: '2026-12-07',
      }),
    /DUPLICATE_AD_CALLBACK/
  );

  // Repeated social sync at exact same 500 views gives 0 extra pts
  const sub = await submitSocialVideo(db, 'u14', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  const first = await processSocialSync(db, TEST_ENV, sub.submissionId, 'u14', false, async () => ({
    verificationSupported: true,
    verifiedViews: 500,
  }));
  const repeat = await processSocialSync(db, TEST_ENV, sub.submissionId, 'u14', false, async () => ({
    verificationSupported: true,
    verifiedViews: 500,
  }));

  assert.equal(first.pointsAwarded_x100000, 3000000);
  assert.equal(repeat.pointsAwarded_x100000, 0);

  const wallet = await db.getDoc('wallets', 'u14');
  assert.equal(wallet?.availablePoints_x100000, 3500000);
});

test('15. Unsupported social platforms (TikTok, Facebook, Instagram) remain preview_only with 0 points', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUser(db, 'u15', 'RWP15');

  const urls = [
    'https://www.tiktok.com/@creator/video/7281920192831029',
    'https://www.facebook.com/watch/?v=10293847561234',
    'https://www.instagram.com/reel/Cx12345AbCd/',
  ];

  const noopFetcher = async (platform: SupportedPlatform): Promise<SocialMetricResult> => ({
    verificationSupported: false,
    verifiedViews: null,
    reason: `Preview Available — ${platform} Reward Verification Unavailable`,
  });

  for (const url of urls) {
    const sub = await submitSocialVideo(db, 'u15', url);
    assert.equal(sub.verificationMode, 'preview_only');
    assert.equal(sub.pointsEarned_x100000, 0);

    const sync = await processSocialSync(db, TEST_ENV, sub.submissionId, 'u15', false, noopFetcher);
    assert.equal(sync.verificationSupported, false);
    assert.equal(sync.pointsAwarded_x100000, 0);
  }

  const wallet = await db.getDoc('wallets', 'u15');
  assert.equal(wallet, null);
});

test('16. Guest HTTP requests to protected endpoints return 401 Unauthorized', async () => {
  const db = new InMemoryFirestoreStore();
  const protectedPaths: Array<{ method: string; path: string; body?: unknown }> = [
    { method: 'GET', path: '/api/wallet' },
    { method: 'POST', path: '/api/checkin/claim', body: {} },
    { method: 'POST', path: '/api/quiz/submit', body: { questionId: 'q_1', selectedIndex: 1, durationMs: 1000 } },
    { method: 'POST', path: '/api/redeem', body: { kind: 'recharge', operator: 'Robi', phoneNumber: '01812345678', amountBdt: 50 } },
  ];

  for (const ep of protectedPaths) {
    const req = new Request(`https://rewardly.test${ep.path}`, {
      method: ep.method,
      headers: { 'Content-Type': 'application/json' },
      body: ep.body ? JSON.stringify(ep.body) : undefined,
    });
    const res = await handleApiRequest(req, TEST_ENV, db);
    assert.equal(res.status, 401, `${ep.method} ${ep.path} should return 401 for guests`);
  }
});

test('17. Client manipulation attempts (tampered SSV signature / client wallet writes in firestore.rules) are rejected', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUser(db, 'u17', 'RWTAMP17');

  // Forged SSV callback over HTTP without valid HMAC signature must return 403
  const tamperedReq = new Request('https://rewardly.test/api/ads/ssv-callback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: 'u17',
      providerTransactionId: 'forged_tx_1',
      placementId: 'reward_main',
      timestamp: 1765000100,
      signature: '0000000000000000000000000000000000000000000000000000000000000000',
      rewardPoints_x100000: 99999900000,
    }),
  });
  const res = await handleApiRequest(tamperedReq, TEST_ENV, db);
  assert.equal(res.status, 403);
  const wallet = await db.getDoc('wallets', 'u17');
  assert.equal(wallet, null);

  // Verify firestore.rules forbids regular client writes/updates/deletes to wallets and wallet_transactions
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(
    rulesText,
    /match \/wallets\/\{uid\}[\s\S]*?allow create:\s*if isValidId\(uid\) && isAdmin\(\) && isValidWallet\(incoming\(\)\);[\s\S]*?allow update:\s*if isValidId\(uid\) && isAdmin\(\) && isValidWallet\(incoming\(\)\);[\s\S]*?allow delete:\s*if false;/
  );
  assert.match(
    rulesText,
    /match \/wallet_transactions\/\{transactionId\}[\s\S]*?allow create:\s*if isValidId\(transactionId\) && isAdmin\(\) && isValidWalletTransaction\(incoming\(\)\);[\s\S]*?allow update:\s*if false;[\s\S]*?allow delete:\s*if false;/
  );
});

test('18. Every successful reward produces a wallet_transactions ledger entry reconciling exactly with wallet balances', async () => {
  const db = new InMemoryFirestoreStore();
  await seedQuizQuestions(db, 2);
  await seedUser(db, 'u18', 'RWLEDGER18');

  // 2 correct quizzes (+10,000 in x100000) + 1 reward video (+500,000) + 500 social views (+3,000,000)
  await processQuizSubmission(db, 'u18', 'q_1', 1, 1000);
  await processQuizSubmission(db, 'u18', 'q_2', 1, 1000);

  const sig = await signAdCallbackPayload(TEST_ENV.AD_PROVIDER_HMAC_SECRET!, {
    providerTransactionId: 'ssv_ledger_18',
    userId: 'u18',
    placementId: 'reward_main',
    timestamp: 1765000888,
  });
  await processRewardVideoCallback(db, TEST_ENV, {
    userId: 'u18',
    providerTransactionId: 'ssv_ledger_18',
    placementId: 'reward_main',
    timestamp: 1765000888,
    signature: sig,
    dhakaDateOverride: '2026-12-07',
  });

  const sub = await submitSocialVideo(db, 'u18', 'https://www.youtube.com/watch?v=jNQXAC9IVRw');
  await processSocialSync(db, TEST_ENV, sub.submissionId, 'u18', false, async () => ({
    verificationSupported: true,
    verifiedViews: 500,
  }));

  const wallet = await db.getDoc('wallets', 'u18');
  const txns = await db.queryByUser('wallet_transactions', 'userId', 'u18', 20);
  assert.equal(txns.length, 4);

  const ledgerSum = txns.reduce((sum, tx) => sum + Number(tx.points_x100000 ?? 0), 0);
  assert.equal(ledgerSum, 3550000); // 0.25 + 0.25 + 5.00 + 30.00 = 35.50 pts
  assert.equal(wallet?.availablePoints_x100000, ledgerSum);
  assert.equal(wallet?.lifetimeEarnedPoints_x100000, ledgerSum);
  assert.equal(wallet?.qualifyingEarnedPoints_x100000, ledgerSum);

  for (const tx of txns) {
    assert.ok(tx.transactionId);
    assert.ok(tx.source);
    assert.ok(tx.referenceId);
    assert.ok(tx.idempotencyKey);
    assert.ok(tx.createdAt);
  }
});
