import test from 'node:test';
import assert from 'node:assert/strict';
import { AtomicWrite, FirestoreStore, WorkersEnv } from '../src/repositories/firestoreRest';
import { handleApiRequest } from '../src/router';
import {
  CONFIRMED_DEFAULTS_X100000,
  getRewardVideoStatus,
  preflightRewardVideoSession,
  processQuizSubmission,
  processRewardVideoCallback,
  signAdCallbackPayload,
} from '../src/services/rewardEngine';
import {
  detectAdBlockStatus,
  evaluateRewardAdAvailability,
} from '../../src/utils/adBlockDetector';
import { AdStatusSummary } from '../../src/types/rewards';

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

const CONFIGURED_ENV: WorkersEnv = {
  FIREBASE_PROJECT_ID: 'isometric-hub-3c62s',
  FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
  AD_PROVIDER_HMAC_SECRET: 'ad-protection-test-secret-2026',
  ADMOB_SSV_ENABLED: 'true',
};

const UNCONFIGURED_ENV: WorkersEnv = {
  FIREBASE_PROJECT_ID: 'isometric-hub-3c62s',
  FIRESTORE_DATABASE_ID: 'ai-studio-20cc26bf-c85e-498e-a146-465915c36306',
};

function makeAdStatus(overrides: Partial<AdStatusSummary> = {}): AdStatusSummary {
  return {
    completedToday: 0,
    remainingToday: 5,
    pointsEarnedToday_x100000: 0,
    dailyLimit: 5,
    dailyMaxPoints_x100000: 2500000,
    rewardPerAd_x100000: 500000,
    dhakaDate: '2026-12-07',
    resetTimezone: 'Asia/Dhaka',
    providerConfigured: true,
    providerName: 'Rewardly SSV Ad Provider',
    campaignEnabled: true,
    ...overrides,
  };
}

async function seedUserAndSettings(db: InMemoryFirestoreStore, uid: string) {
  const now = new Date().toISOString();
  await db.setDoc('app_settings', 'global', {
    ...CONFIRMED_DEFAULTS_X100000,
    updatedAt: now,
  });
  await db.setDoc('users', uid, {
    uid,
    displayName: `User ${uid}`,
    email: `${uid}@example.com`,
    referralCode: `RW${uid.toUpperCase()}`,
    status: 'active',
    role: 'user',
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });
}

test('1. AdBlock enabled: detects likely blocking, disables Reward Video action, and never blocks normal browsing or bans user', async () => {
  const resultBothBlocked = await detectAdBlockStatus({
    isDocumentHidden: () => false,
    isOnline: () => true,
    probeDomBait: async () => true,
    probeNetworkBait: async () => 'blocked',
  });
  assert.equal(resultBothBlocked.status, 'likely_blocked');
  assert.equal(resultBothBlocked.likelyBlocked, true);
  assert.equal(resultBothBlocked.advisoryOnly, true);
  assert.equal(resultBothBlocked.reason, 'bait_and_script_blocked');

  const resultScriptBlocked = await detectAdBlockStatus({
    isDocumentHidden: () => false,
    isOnline: () => true,
    probeDomBait: async () => false,
    probeNetworkBait: async () => 'blocked',
  });
  assert.equal(resultScriptBlocked.status, 'likely_blocked');
  assert.equal(resultScriptBlocked.likelyBlocked, true);
  assert.equal(resultScriptBlocked.reason, 'script_blocked');

  const availability = evaluateRewardAdAvailability({
    adStatus: makeAdStatus({ providerConfigured: true, remainingToday: 5 }),
    adBlockResult: resultBothBlocked,
  });
  assert.equal(availability.canWatchRewardAd, false);
  assert.equal(availability.disabledReason, 'adblock_detected');
  assert.equal(availability.allowNormalBrowsing, true);
  assert.equal(availability.suspendOrBanUser, false);
});

test('2. AdBlock disabled: returns clear signal and allows Reward Video when provider is configured and under daily cap', async () => {
  const clearResult = await detectAdBlockStatus({
    isDocumentHidden: () => false,
    isOnline: () => true,
    probeDomBait: async () => false,
    probeNetworkBait: async () => 'ok',
  });
  assert.equal(clearResult.status, 'clear');
  assert.equal(clearResult.likelyBlocked, false);
  assert.equal(clearResult.falsePositiveMitigated, false);

  const availability = evaluateRewardAdAvailability({
    adStatus: makeAdStatus({ providerConfigured: true, remainingToday: 3 }),
    adBlockResult: clearResult,
  });
  assert.equal(availability.canWatchRewardAd, true);
  assert.equal(availability.disabledReason, null);
});

test('3. False-positive detection: handles background tabs, offline mode, missing server probe, and layout quirks gracefully', async () => {
  // 3a. Background/hidden tab should skip DOM bait to avoid false positive
  const hiddenTab = await detectAdBlockStatus({
    isDocumentHidden: () => true,
    isOnline: () => true,
    probeDomBait: async () => true,
    probeNetworkBait: async () => 'blocked',
  });
  assert.equal(hiddenTab.status, 'inconclusive');
  assert.equal(hiddenTab.likelyBlocked, false);
  assert.equal(hiddenTab.falsePositiveMitigated, true);
  assert.equal(hiddenTab.reason, 'tab_hidden_skipped');

  // 3b. Browser offline must not accuse user of running AdBlock
  const offline = await detectAdBlockStatus({
    isDocumentHidden: () => false,
    isOnline: () => false,
    probeDomBait: async () => false,
    probeNetworkBait: async () => 'blocked',
  });
  assert.equal(offline.status, 'inconclusive');
  assert.equal(offline.likelyBlocked, false);
  assert.equal(offline.falsePositiveMitigated, true);
  assert.equal(offline.reason, 'offline_skipped');

  // 3c. Server 404/5xx asset unavailable without DOM block -> inconclusive
  const serverMissing = await detectAdBlockStatus({
    isDocumentHidden: () => false,
    isOnline: () => true,
    probeDomBait: async () => false,
    probeNetworkBait: async () => 'asset_unavailable',
  });
  assert.equal(serverMissing.status, 'inconclusive');
  assert.equal(serverMissing.likelyBlocked, false);
  assert.equal(serverMissing.falsePositiveMitigated, true);

  // 3d. DOM layout quirk while /ads.js loaded HTTP 200 OK -> mitigated as inconclusive
  const domGlitchOnly = await detectAdBlockStatus({
    isDocumentHidden: () => false,
    isOnline: () => true,
    probeDomBait: async () => true,
    probeNetworkBait: async () => 'ok',
  });
  assert.equal(domGlitchOnly.status, 'inconclusive');
  assert.equal(domGlitchOnly.likelyBlocked, false);
  assert.equal(domGlitchOnly.falsePositiveMitigated, true);

  // None of the false-positive mitigated states should lock out Reward Video if provider is configured
  const availability = evaluateRewardAdAvailability({
    adStatus: makeAdStatus({ providerConfigured: true, remainingToday: 5 }),
    adBlockResult: domGlitchOnly,
  });
  assert.equal(availability.canWatchRewardAd, true);
});

test('4. Ad provider unavailable: backend status/preflight/SSV reject cleanly with zero fake completions', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUserAndSettings(db, 'u_unconf');

  const status = await getRewardVideoStatus(db, UNCONFIGURED_ENV, 'u_unconf', '2026-12-07');
  assert.equal(status.providerConfigured, false);
  assert.equal(status.providerAvailable, false);

  await assert.rejects(
    () => preflightRewardVideoSession(db, UNCONFIGURED_ENV, 'u_unconf', '2026-12-07'),
    (err: Error) => err.message === 'AD_PROVIDER_NOT_CONFIGURED'
  );

  // HTTP SSV callback without configured secret returns 503 and awards 0 points
  const ssvReq = new Request('https://rewardly.test/api/ads/ssv-callback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: 'u_unconf',
      providerTransactionId: 'tx_unconf_1',
      placementId: 'reward_main',
      timestamp: 1765000001,
      signature: 'a'.repeat(64),
    }),
  });
  const ssvRes = await handleApiRequest(ssvReq, UNCONFIGURED_ENV, db);
  assert.equal(ssvRes.status, 503);
  assert.equal(await db.getDoc('wallets', 'u_unconf'), null);

  // UI availability evaluator marks Reward Video unavailable
  const availability = evaluateRewardAdAvailability({
    adStatus: makeAdStatus({ providerConfigured: false }),
    adBlockResult: { likelyBlocked: false },
  });
  assert.equal(availability.canWatchRewardAd, false);
  assert.equal(availability.disabledReason, 'provider_unavailable');

  // Guest/client preflight without valid auth returns 401
  const guestPreflight = await handleApiRequest(
    new Request('https://rewardly.test/api/ads/preflight', { method: 'POST' }),
    CONFIGURED_ENV,
    db
  );
  assert.equal(guestPreflight.status, 401);
});

test('5. Provider completion verified: preflight awards 0 pts and authentic HMAC SSV callback awards 5.00 pts (500,000 x100000)', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUserAndSettings(db, 'u_ver');

  const preflight = await preflightRewardVideoSession(db, CONFIGURED_ENV, 'u_ver', '2026-12-07');
  assert.equal(preflight.canLaunchAd, true);
  assert.equal(preflight.pointsCreditedOnPreflight_x100000, 0);
  assert.equal(preflight.requiresSsvCallback, true);
  assert.equal(await db.getDoc('wallets', 'u_ver'), null);

  const ts = 1765000500;
  const sig = await signAdCallbackPayload(CONFIGURED_ENV.AD_PROVIDER_HMAC_SECRET!, {
    providerTransactionId: 'ssv_verified_1',
    userId: 'u_ver',
    placementId: 'reward_main',
    timestamp: ts,
  });

  const req = new Request('https://rewardly.test/api/ads/ssv-callback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: 'u_ver',
      providerTransactionId: 'ssv_verified_1',
      placementId: 'reward_main',
      timestamp: ts,
      signature: sig,
    }),
  });

  const res = await handleApiRequest(req, CONFIGURED_ENV, db);
  assert.equal(res.status, 200);
  const body = (await res.json()) as { ok: boolean; pointsAwarded_x100000: number };
  assert.equal(body.ok, true);
  assert.equal(body.pointsAwarded_x100000, 500000);

  const wallet = await db.getDoc('wallets', 'u_ver');
  assert.equal(wallet?.availablePoints_x100000, 500000);
  const txns = await db.queryByUser('wallet_transactions', 'userId', 'u_ver', 10);
  assert.equal(txns.length, 1);
  assert.equal(txns[0].type, 'REWARD_VIDEO');
});

test('6. Duplicate provider callback: replay with same providerTransactionId returns 409 without duplicate credit', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUserAndSettings(db, 'u_dup');

  const ts = 1765000700;
  const sig = await signAdCallbackPayload(CONFIGURED_ENV.AD_PROVIDER_HMAC_SECRET!, {
    providerTransactionId: 'ssv_dup_tx',
    userId: 'u_dup',
    placementId: 'reward_main',
    timestamp: ts,
  });

  const makeReq = () =>
    new Request('https://rewardly.test/api/ads/ssv-callback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'u_dup',
        providerTransactionId: 'ssv_dup_tx',
        placementId: 'reward_main',
        timestamp: ts,
        signature: sig,
      }),
    });

  const firstRes = await handleApiRequest(makeReq(), CONFIGURED_ENV, db);
  assert.equal(firstRes.status, 200);

  const secondRes = await handleApiRequest(makeReq(), CONFIGURED_ENV, db);
  assert.equal(secondRes.status, 409);
  const errBody = (await secondRes.json()) as { ok: boolean; error: string };
  assert.equal(errBody.ok, false);
  assert.equal(errBody.error, 'DUPLICATE_AD_CALLBACK');

  const wallet = await db.getDoc('wallets', 'u_dup');
  assert.equal(wallet?.availablePoints_x100000, 500000);
  const alerts = await db.listCollection('fraud_alerts', 10);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].alertType, 'duplicate_ad_callback');
});

test('7. Daily reward limit reached: 5/5 Dhaka day blocks 6th preflight & SSV callback while quizzes still work', async () => {
  const db = new InMemoryFirestoreStore();
  await seedUserAndSettings(db, 'u_cap');
  await db.setDoc('quiz_challenges', 'q_cap', {
    id: 'q_cap',
    categoryId: 'cat_bd',
    prompt: 'Sample?',
    options: ['A', 'B'],
    points_x100000: 25000,
    timeLimitSec: 30,
    active: true,
  });
  await db.setDoc('quiz_questions', 'q_cap', {
    questionId: 'q_cap',
    correctIndex: 0,
    points_x100000: 25000,
  });

  const dhakaDate = '2026-12-07';
  for (let i = 1; i <= 5; i++) {
    const sig = await signAdCallbackPayload(CONFIGURED_ENV.AD_PROVIDER_HMAC_SECRET!, {
      providerTransactionId: `ssv_cap_${i}`,
      userId: 'u_cap',
      placementId: 'reward_main',
      timestamp: 1765001000 + i,
    });
    const res = await processRewardVideoCallback(db, CONFIGURED_ENV, {
      userId: 'u_cap',
      providerTransactionId: `ssv_cap_${i}`,
      placementId: 'reward_main',
      timestamp: 1765001000 + i,
      signature: sig,
      dhakaDateOverride: dhakaDate,
    });
    assert.equal(res.pointsAwarded_x100000, 500000);
  }

  // Preflight rejects 6th video on same Asia/Dhaka day
  await assert.rejects(
    () => preflightRewardVideoSession(db, CONFIGURED_ENV, 'u_cap', dhakaDate),
    (err: Error) => err.message === 'DAILY_AD_LIMIT_REACHED'
  );

  // 6th SSV callback also rejected
  const sig6 = await signAdCallbackPayload(CONFIGURED_ENV.AD_PROVIDER_HMAC_SECRET!, {
    providerTransactionId: 'ssv_cap_6',
    userId: 'u_cap',
    placementId: 'reward_main',
    timestamp: 1765001006,
  });
  await assert.rejects(
    () =>
      processRewardVideoCallback(db, CONFIGURED_ENV, {
        userId: 'u_cap',
        providerTransactionId: 'ssv_cap_6',
        placementId: 'reward_main',
        timestamp: 1765001006,
        signature: sig6,
        dhakaDateOverride: dhakaDate,
      }),
    (err: Error) => err.message === 'DAILY_AD_LIMIT_REACHED'
  );

  // UI availability evaluator disables Reward Video button with daily_limit_reached
  const status = await getRewardVideoStatus(db, CONFIGURED_ENV, 'u_cap', dhakaDate);
  assert.equal(status.dailyLimitReached, true);
  const availability = evaluateRewardAdAvailability({
    adStatus: makeAdStatus({
      providerConfigured: status.providerConfigured,
      completedToday: status.videosCompletedToday,
      remainingToday: status.remainingVideosToday,
      campaignEnabled: status.campaignEnabled,
    }),
    adBlockResult: { likelyBlocked: false },
  });
  assert.equal(availability.canWatchRewardAd, false);
  assert.equal(availability.disabledReason, 'daily_limit_reached');

  // Access rule: user's other Rewardly features (e.g. Quiz Challenge) remain fully usable
  const quizRes = await processQuizSubmission(db, 'u_cap', 'q_cap', 0, 1000);
  assert.equal(quizRes.isCorrect, true);
  assert.equal(quizRes.pointsAwarded_x100000, 25000);

  const wallet = await db.getDoc('wallets', 'u_cap');
  assert.equal(wallet?.availablePoints_x100000, 2525000);

  // Next Asia/Dhaka day resets quota cleanly
  const nextDayPreflight = await preflightRewardVideoSession(db, CONFIGURED_ENV, 'u_cap', '2026-12-08');
  assert.equal(nextDayPreflight.canLaunchAd, true);
  assert.equal(nextDayPreflight.remainingVideosToday, 5);
});
