import { AtomicWrite, FirestoreStore, WorkersEnv } from '../repositories/firestoreRest';
import { fetchOfficialSocialMetrics, SocialMetricResult, SupportedPlatform } from './socialAdapters';

export type WalletTransactionType =
  | 'QUIZ_REWARD'
  | 'REWARD_VIDEO'
  | 'REFERRAL_REWARD'
  | 'SOCIAL_VIDEO_REWARD'
  | 'DAILY_CHECKIN'
  | 'REDEMPTION'
  | 'ADMIN_ADJUSTMENT';

export const QUALIFYING_REWARD_TYPES = new Set<WalletTransactionType>([
  'QUIZ_REWARD',
  'REWARD_VIDEO',
  'SOCIAL_VIDEO_REWARD',
  'DAILY_CHECKIN',
]);

export interface CampaignToggles {
  quiz: boolean;
  ads: boolean;
  checkin: boolean;
  referral: boolean;
  social: boolean;
}

export interface GlobalRewardSettings {
  quizPointsPerCorrect_x100: number;
  dailyQuizLimit: number;
  adPointsPerCompletion_x100: number;
  dailyAdLimit: number;
  adDailyMaxPoints_x100: number;
  referralRewardPoints_x100: number;
  referralQualificationThreshold_x100: number;
  socialPointsPer500Views_x100: number;
  checkinDailyPoints_x100: number;
  checkinWeeklyBonus_x100: number;
  checkinMonthlyBonus_x100: number;
  conversionRateBdtPer100Pts: number;
  campaignToggles: CampaignToggles;
  socialPlatforms?: Array<{
    platform?: string;
    enabled?: boolean;
    verificationSupported?: boolean;
  }>;
}

export const BDT_PER_POINT = 0.005;
export const BDT_PER_100_POINTS = 0.5;

export const CONFIRMED_DEFAULTS_X100: GlobalRewardSettings = {
  quizPointsPerCorrect_x100: 5, // 0.05 pts
  dailyQuizLimit: 100,
  adPointsPerCompletion_x100: 500, // 5.00 pts
  dailyAdLimit: 5,
  adDailyMaxPoints_x100: 2500, // 25.00 pts
  referralRewardPoints_x100: 50000, // 500.00 pts
  referralQualificationThreshold_x100: 500000, // 5,000.00 pts
  socialPointsPer500Views_x100: 3000, // 30.00 pts
  checkinDailyPoints_x100: 1500, // 15.00 pts
  checkinWeeklyBonus_x100: 6000, // 60.00 pts
  checkinMonthlyBonus_x100: 25000, // 250.00 pts
  conversionRateBdtPer100Pts: BDT_PER_100_POINTS, // 100 pts = 0.50 BDT (1 pt = 0.005 BDT)
  campaignToggles: {
    quiz: true,
    ads: true,
    checkin: true,
    referral: true,
    social: true,
  },
};

export function resolveEffectiveBdtPer100Pts(
  configuredRate: unknown,
  conversionRateV2?: unknown
): number {
  const numeric = Number(configuredRate);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return BDT_PER_100_POINTS;
  }
  if (numeric === 25 && conversionRateV2 !== true) {
    return BDT_PER_100_POINTS;
  }
  return Math.round(numeric * 100) / 100;
}

export function pointsX100ToBdt(
  pointsX100: number,
  bdtPer100Pts: number = BDT_PER_100_POINTS
): number {
  if (!Number.isFinite(pointsX100)) return 0;
  const safeX100 = Math.trunc(pointsX100);
  const ratePoishaPer100Pts = Math.round(resolveEffectiveBdtPer100Pts(bdtPer100Pts, true) * 100);
  const poisha = (safeX100 * ratePoishaPer100Pts) / 10000;
  return Math.round(poisha) / 100;
}

export function formatBdtFromPointsX100(
  pointsX100: number,
  bdtPer100Pts: number = BDT_PER_100_POINTS
): string {
  return pointsX100ToBdt(pointsX100, bdtPer100Pts).toFixed(2);
}

export function bdtToRequiredPointsX100(
  amountBdt: number,
  bdtPer100Pts: number = BDT_PER_100_POINTS
): number {
  if (!Number.isFinite(amountBdt) || amountBdt <= 0) return 0;
  const amountPoisha = Math.round(amountBdt * 100);
  const ratePoishaPer100Pts = Math.round(resolveEffectiveBdtPer100Pts(bdtPer100Pts, true) * 100);
  const requiredWholePoints = Math.ceil((amountPoisha * 100) / ratePoishaPer100Pts);
  return requiredWholePoints * 100;
}

export function formatX100(pointsX100: number): string {
  const safe = Math.round(pointsX100);
  const whole = safe / 100;
  return whole % 1 === 0 ? whole.toLocaleString('en-US') : whole.toFixed(2);
}

export function getDhakaDate(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export async function getGlobalSettings(db: FirestoreStore): Promise<GlobalRewardSettings> {
  const doc = (await db.getDoc('app_settings', 'global')) || {};
  const rawToggles = (doc.campaignToggles as Partial<CampaignToggles> | undefined) || {};
  return {
    quizPointsPerCorrect_x100: Number(doc.quizPointsPerCorrect_x100 ?? CONFIRMED_DEFAULTS_X100.quizPointsPerCorrect_x100),
    dailyQuizLimit: Number(doc.dailyQuizLimit ?? CONFIRMED_DEFAULTS_X100.dailyQuizLimit),
    adPointsPerCompletion_x100: Number(doc.adPointsPerCompletion_x100 ?? CONFIRMED_DEFAULTS_X100.adPointsPerCompletion_x100),
    dailyAdLimit: Number(doc.dailyAdLimit ?? CONFIRMED_DEFAULTS_X100.dailyAdLimit),
    adDailyMaxPoints_x100: Number(doc.adDailyMaxPoints_x100 ?? CONFIRMED_DEFAULTS_X100.adDailyMaxPoints_x100),
    referralRewardPoints_x100: Number(doc.referralRewardPoints_x100 ?? CONFIRMED_DEFAULTS_X100.referralRewardPoints_x100),
    referralQualificationThreshold_x100: Number(
      doc.referralQualificationThreshold_x100 ?? CONFIRMED_DEFAULTS_X100.referralQualificationThreshold_x100
    ),
    socialPointsPer500Views_x100: Number(
      doc.socialPointsPer500Views_x100 ?? CONFIRMED_DEFAULTS_X100.socialPointsPer500Views_x100
    ),
    checkinDailyPoints_x100: Number(doc.checkinDailyPoints_x100 ?? CONFIRMED_DEFAULTS_X100.checkinDailyPoints_x100),
    checkinWeeklyBonus_x100: Number(doc.checkinWeeklyBonus_x100 ?? CONFIRMED_DEFAULTS_X100.checkinWeeklyBonus_x100),
    checkinMonthlyBonus_x100: Number(doc.checkinMonthlyBonus_x100 ?? CONFIRMED_DEFAULTS_X100.checkinMonthlyBonus_x100),
    conversionRateBdtPer100Pts: resolveEffectiveBdtPer100Pts(
      doc.conversionRateBdtPer100Pts,
      doc.conversionRateV2
    ),
    campaignToggles: {
      quiz: rawToggles.quiz ?? true,
      ads: rawToggles.ads ?? true,
      checkin: rawToggles.checkin ?? true,
      referral: rawToggles.referral ?? true,
      social: rawToggles.social ?? true,
    },
    ...(Array.isArray(doc.socialPlatforms)
      ? {
          socialPlatforms: doc.socialPlatforms as GlobalRewardSettings['socialPlatforms'],
        }
      : {}),
  };
}

export async function applyAtomicWalletLedger(
  db: FirestoreStore,
  params: {
    userId: string;
    type: WalletTransactionType;
    pointsDelta_x100: number;
    pendingDelta_x100?: number;
    redeemedDelta_x100?: number;
    source: string;
    referenceId: string;
    idempotencyKey: string;
    description: string;
    descriptionBn?: string;
    status?: 'completed' | 'pending' | 'reversed' | 'failed';
    metadata?: Record<string, unknown>;
    extraWrites?: AtomicWrite[];
    adCountIncrement?: number;
    dhakaDateOverride?: string;
    skipReferralEvaluation?: boolean;
  }
) {
  if (!Number.isInteger(params.pointsDelta_x100)) {
    throw new Error('INVALID_INTEGER_POINTS_X100');
  }

  const txnId = params.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const existingWallet = await db.getDoc('wallets', params.userId);
  const dhakaToday = params.dhakaDateOverride || getDhakaDate();

  const current = existingWallet || {
    uid: params.userId,
    availablePoints_x100: 0,
    pendingPoints_x100: 0,
    redeemedPoints_x100: 0,
    lifetimeEarnedPoints_x100: 0,
    qualifyingEarnedPoints_x100: 0,
    todayEarnedPoints_x100: 0,
    lastEarnedDate: dhakaToday,
    rewardedVideosToday: 0,
    rewardedVideoDate: dhakaToday,
  };

  const availablePoints_x100 = Number(current.availablePoints_x100 ?? 0) + params.pointsDelta_x100;
  if (availablePoints_x100 < 0) {
    throw new Error('INSUFFICIENT_POINTS');
  }

  const sameEarnDay = current.lastEarnedDate === dhakaToday;
  const todayEarnedPoints_x100 =
    params.pointsDelta_x100 > 0
      ? (sameEarnDay ? Number(current.todayEarnedPoints_x100 ?? 0) : 0) + params.pointsDelta_x100
      : sameEarnDay
        ? Number(current.todayEarnedPoints_x100 ?? 0)
        : 0;

  const sameAdDay = current.rewardedVideoDate === dhakaToday;
  const rewardedVideosToday =
    (sameAdDay ? Number(current.rewardedVideosToday ?? 0) : 0) + (params.adCountIncrement ?? 0);

  const isQualifyingCredit = params.pointsDelta_x100 > 0 && QUALIFYING_REWARD_TYPES.has(params.type);
  const qualifyingEarnedPoints_x100 =
    Number(current.qualifyingEarnedPoints_x100 ?? 0) + (isQualifyingCredit ? params.pointsDelta_x100 : 0);

  const lifetimeEarnedPoints_x100 =
    Number(current.lifetimeEarnedPoints_x100 ?? 0) + (params.pointsDelta_x100 > 0 ? params.pointsDelta_x100 : 0);

  const nowIso = new Date().toISOString();

  const writes: AtomicWrite[] = [
    ...(params.extraWrites || []),
    {
      collection: 'wallet_transactions',
      docId: txnId,
      mustNotExist: true,
      data: {
        transactionId: txnId,
        userId: params.userId,
        type: params.type,
        points_x100: params.pointsDelta_x100,
        status: params.status || 'completed',
        source: params.source,
        referenceId: params.referenceId,
        idempotencyKey: params.idempotencyKey,
        description: params.description,
        descriptionBn: params.descriptionBn || params.description,
        metadata: params.metadata || {},
        createdAt: nowIso,
      },
    },
    {
      collection: 'wallets',
      docId: params.userId,
      data: {
        uid: params.userId,
        availablePoints_x100,
        pendingPoints_x100: Math.max(0, Number(current.pendingPoints_x100 ?? 0) + (params.pendingDelta_x100 ?? 0)),
        redeemedPoints_x100: Math.max(0, Number(current.redeemedPoints_x100 ?? 0) + (params.redeemedDelta_x100 ?? 0)),
        lifetimeEarnedPoints_x100,
        qualifyingEarnedPoints_x100,
        todayEarnedPoints_x100,
        lastEarnedDate: dhakaToday,
        rewardedVideosToday,
        rewardedVideoDate: dhakaToday,
        updatedAt: nowIso,
      },
    },
  ];

  await db.commitAtomic(writes);

  if (!params.skipReferralEvaluation && isQualifyingCredit) {
    await evaluateReferralQualification(db, params.userId);
  }

  return {
    transactionId: txnId,
    availablePoints_x100,
    qualifyingEarnedPoints_x100,
    rewardedVideosToday,
  };
}

export async function processGuestQuizCheck(
  db: FirestoreStore,
  questionId: string,
  selectedIndex: number
) {
  const challenge = await db.getDoc('quiz_challenges', questionId);
  if (!challenge || challenge.active === false) {
    throw new Error('QUESTION_NOT_FOUND');
  }

  const secret = await db.getDoc('quiz_questions', questionId);
  if (!secret) {
    throw new Error('QUESTION_NOT_FOUND');
  }

  const correctIndex = Number(secret.correctIndex);
  const isCorrect = correctIndex === selectedIndex;

  // Guest mode NEVER awards points or creates wallet/ledger/attempt documents.
  return {
    isCorrect,
    correctIndex,
    pointsAwarded_x100: 0,
    guestMode: true,
  };
}

export async function processQuizSubmission(
  db: FirestoreStore,
  uid: string,
  questionId: string,
  selectedIndex: number,
  durationMs: number
) {
  const settings = await getGlobalSettings(db);
  if (!settings.campaignToggles.quiz) {
    throw new Error('CAMPAIGN_DISABLED');
  }

  const userDoc = await db.getDoc('users', uid);
  if (userDoc && userDoc.status === 'suspended') {
    throw new Error('ACCOUNT_SUSPENDED');
  }

  const attemptId = `qa_${uid}_${questionId}`;
  const existingAttempt = await db.getDoc('quiz_attempts', attemptId);
  if (existingAttempt) {
    throw new Error('DUPLICATE_QUIZ_ATTEMPT');
  }

  const challenge = await db.getDoc('quiz_challenges', questionId);
  if (!challenge || challenge.active === false) {
    throw new Error('QUESTION_NOT_FOUND');
  }

  const secret = await db.getDoc('quiz_questions', questionId);
  if (!secret) {
    throw new Error('QUESTION_NOT_FOUND');
  }

  const dailyQuizLimit = settings.dailyQuizLimit;
  const recentAttempts = await db.queryByUser('quiz_attempts', 'userId', uid, Math.max(150, dailyQuizLimit + 10));
  const dhakaToday = getDhakaDate();
  const todayCount = recentAttempts.filter((a) => {
    const raw = typeof a.createdAt === 'string' ? a.createdAt : '';
    return raw ? getDhakaDate(new Date(raw)) === dhakaToday : false;
  }).length;
  if (todayCount >= dailyQuizLimit) {
    throw new Error('DAILY_QUIZ_LIMIT_REACHED');
  }

  const timeLimitMs = Number(challenge?.timeLimitSec ?? 30) * 1000 + 3000;
  if (durationMs > timeLimitMs) {
    throw new Error('QUIZ_TIME_EXPIRED');
  }

  const correctIndex = Number(secret.correctIndex);
  const isCorrect = correctIndex === selectedIndex;
  const rewardPerCorrect_x100 = Number(
    secret.points_x100 ?? challenge.points_x100 ?? settings.quizPointsPerCorrect_x100
  );
  const pointsAwarded_x100 = isCorrect ? rewardPerCorrect_x100 : 0;
  const nowIso = new Date().toISOString();

  const attemptWrite: AtomicWrite = {
    collection: 'quiz_attempts',
    docId: attemptId,
    mustNotExist: true,
    data: {
      attemptId,
      userId: uid,
      categoryId: challenge.categoryId || '',
      questionId,
      questionPrompt: challenge.prompt || '',
      selectedIndex,
      isCorrect,
      pointsAwarded_x100,
      durationMs,
      createdAt: nowIso,
    },
  };

  if (pointsAwarded_x100 > 0) {
    const ledgerRes = await applyAtomicWalletLedger(db, {
      userId: uid,
      type: 'QUIZ_REWARD',
      pointsDelta_x100: pointsAwarded_x100,
      source: 'quiz_challenge',
      referenceId: questionId,
      idempotencyKey: `quiz_${uid}_${questionId}`,
      description: `Quiz Challenge verified reward (+${formatX100(pointsAwarded_x100)} pts)`,
      metadata: {
        questionId,
        categoryId: challenge.categoryId || '',
        attemptId,
      },
      extraWrites: [attemptWrite],
      dhakaDateOverride: dhakaToday,
    });
    return {
      isCorrect,
      correctIndex,
      pointsAwarded_x100,
      transactionId: ledgerRes.transactionId,
    };
  }

  await db.commitAtomic([attemptWrite]);
  return { isCorrect, correctIndex, pointsAwarded_x100: 0 };
}

export async function signAdCallbackPayload(
  secret: string,
  params: {
    providerTransactionId: string;
    userId: string;
    placementId: string;
    timestamp: string | number;
  }
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const message = `${params.providerTransactionId}:${params.userId}:${params.placementId}:${params.timestamp}`;
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyHmacSha256Hex(
  secret: string,
  message: string,
  signatureHex: string
): Promise<boolean> {
  if (!/^[a-fA-F0-9]{64}$/.test(signatureHex)) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const expectedBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  const expectedBytes = new Uint8Array(expectedBuf);
  const providedBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    providedBytes[i] = parseInt(signatureHex.slice(i * 2, i * 2 + 2), 16);
  }
  let diff = 0;
  for (let i = 0; i < 32; i++) {
    diff |= expectedBytes[i] ^ providedBytes[i];
  }
  return diff === 0;
}

export async function getRewardVideoStatus(
  db: FirestoreStore,
  env: WorkersEnv,
  uid: string,
  dhakaDateOverride?: string
) {
  const settings = await getGlobalSettings(db);
  const wallet = await db.getDoc('wallets', uid);
  const dhakaDate = dhakaDateOverride || getDhakaDate();
  const sameDay = wallet?.rewardedVideoDate === dhakaDate;
  const videosCompletedToday = sameDay ? Number(wallet?.rewardedVideosToday ?? 0) : 0;
  const remainingVideosToday = Math.max(0, settings.dailyAdLimit - videosCompletedToday);
  const pointsEarnedToday_x100 = Math.min(
    settings.adDailyMaxPoints_x100,
    videosCompletedToday * settings.adPointsPerCompletion_x100
  );
  const providerConfigured = Boolean(
    env.AD_PROVIDER_HMAC_SECRET && env.ADMOB_SSV_ENABLED !== 'false'
  );
  const dailyLimitReached = remainingVideosToday <= 0;

  return {
    providerConfigured,
    providerAvailable: providerConfigured && settings.campaignToggles.ads && !dailyLimitReached,
    campaignEnabled: settings.campaignToggles.ads,
    dailyLimitReached,
    rewardPerVideo_x100: settings.adPointsPerCompletion_x100,
    dailyLimit: settings.dailyAdLimit,
    dailyMaxPoints_x100: settings.adDailyMaxPoints_x100,
    videosCompletedToday,
    remainingVideosToday,
    pointsEarnedToday_x100,
    dhakaDate,
    resetNotice: 'Resets daily at 00:00 Asia/Dhaka',
  };
}

export async function preflightRewardVideoSession(
  db: FirestoreStore,
  env: WorkersEnv,
  uid: string,
  dhakaDateOverride?: string
) {
  const userDoc = await db.getDoc('users', uid);
  if (userDoc && userDoc.status === 'suspended') {
    throw new Error('ACCOUNT_SUSPENDED');
  }

  const status = await getRewardVideoStatus(db, env, uid, dhakaDateOverride);
  if (!status.providerConfigured) {
    throw new Error('AD_PROVIDER_NOT_CONFIGURED');
  }
  if (!status.campaignEnabled) {
    throw new Error('CAMPAIGN_DISABLED');
  }
  if (status.remainingVideosToday <= 0) {
    throw new Error('DAILY_AD_LIMIT_REACHED');
  }

  return {
    canLaunchAd: true,
    placementId: 'reward_main',
    dhakaDate: status.dhakaDate,
    remainingVideosToday: status.remainingVideosToday,
    rewardPerVideo_x100: status.rewardPerVideo_x100,
    pointsCreditedOnPreflight_x100: 0,
    requiresSsvCallback: true,
  };
}

export async function processRewardVideoCallback(
  db: FirestoreStore,
  env: WorkersEnv,
  payload: {
    userId: string;
    providerTransactionId: string;
    placementId: string;
    timestamp: string | number;
    signature: string;
    providerName?: string;
    dhakaDateOverride?: string;
  }
) {
  if (!env.AD_PROVIDER_HMAC_SECRET) {
    throw new Error('AD_PROVIDER_NOT_CONFIGURED');
  }

  const settings = await getGlobalSettings(db);
  if (!settings.campaignToggles.ads) {
    throw new Error('CAMPAIGN_DISABLED');
  }

  const { userId, providerTransactionId, placementId, timestamp, signature } = payload;
  if (!userId || !providerTransactionId || !placementId || !signature) {
    throw new Error('INVALID_AD_CALLBACK_PAYLOAD');
  }

  const message = `${providerTransactionId}:${userId}:${placementId}:${timestamp}`;
  const validSig = await verifyHmacSha256Hex(env.AD_PROVIDER_HMAC_SECRET, message, signature);
  if (!validSig) {
    await db.setDoc('fraud_alerts', `fa_ad_sig_${Date.now()}`, {
      alertId: `fa_ad_sig_${Date.now()}`,
      userId,
      alertType: 'invalid_ad_ssv_signature',
      severity: 'high',
      details: `Invalid HMAC signature on SSV callback ${providerTransactionId} for placement ${placementId}.`,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    throw new Error('INVALID_AD_SIGNATURE');
  }

  const adRecordId = `ad_${providerTransactionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100)}`;
  const existingRecord = await db.getDoc('ad_reward_records', adRecordId);
  if (existingRecord) {
    await db.setDoc('fraud_alerts', `fa_ad_dup_${Date.now()}`, {
      alertId: `fa_ad_dup_${Date.now()}`,
      userId,
      alertType: 'duplicate_ad_callback',
      severity: 'medium',
      details: `Duplicate ad SSV callback received for providerTransactionId ${providerTransactionId}.`,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    throw new Error('DUPLICATE_AD_CALLBACK');
  }

  const userDoc = await db.getDoc('users', userId);
  if (userDoc && userDoc.status === 'suspended') {
    throw new Error('ACCOUNT_SUSPENDED');
  }

  const dhakaToday = payload.dhakaDateOverride || getDhakaDate();
  const wallet = await db.getDoc('wallets', userId);
  const sameDay = wallet?.rewardedVideoDate === dhakaToday;
  const videosCompletedToday = sameDay ? Number(wallet?.rewardedVideosToday ?? 0) : 0;

  if (videosCompletedToday >= settings.dailyAdLimit) {
    throw new Error('DAILY_AD_LIMIT_REACHED');
  }

  const reward_x100 = settings.adPointsPerCompletion_x100;
  if ((videosCompletedToday + 1) * reward_x100 > settings.adDailyMaxPoints_x100) {
    throw new Error('DAILY_AD_LIMIT_REACHED');
  }

  const nowIso = new Date().toISOString();
  const adWrite: AtomicWrite = {
    collection: 'ad_reward_records',
    docId: adRecordId,
    mustNotExist: true,
    data: {
      recordId: adRecordId,
      userId,
      provider: payload.providerName || 'ssv_network',
      providerTransactionId,
      placementId,
      pointsAwarded_x100: reward_x100,
      dhakaDate: dhakaToday,
      status: 'verified',
      createdAt: nowIso,
    },
  };

  const ledger = await applyAtomicWalletLedger(db, {
    userId,
    type: 'REWARD_VIDEO',
    pointsDelta_x100: reward_x100,
    source: payload.providerName || 'reward_video_ssv',
    referenceId: providerTransactionId,
    idempotencyKey: `ad_ssv_${providerTransactionId}`,
    description: `Verified Reward Video Ad (+${formatX100(reward_x100)} pts)`,
    metadata: {
      placementId,
      providerTransactionId,
      dhakaDate: dhakaToday,
    },
    extraWrites: [adWrite],
    adCountIncrement: 1,
    dhakaDateOverride: dhakaToday,
  });

  return {
    recordId: adRecordId,
    transactionId: ledger.transactionId,
    pointsAwarded_x100: reward_x100,
    videosCompletedToday: ledger.rewardedVideosToday,
    remainingVideosToday: Math.max(0, settings.dailyAdLimit - ledger.rewardedVideosToday),
    dhakaDate: dhakaToday,
  };
}

export async function registerReferralLink(
  db: FirestoreStore,
  referredUid: string,
  referralCode: string
) {
  const settings = await getGlobalSettings(db);
  if (!settings.campaignToggles.referral) {
    throw new Error('CAMPAIGN_DISABLED');
  }

  const cleanCode = referralCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,24}$/.test(cleanCode)) {
    throw new Error('INVALID_REFERRAL_CODE');
  }

  const referredUser = await db.getDoc('users', referredUid);
  if (!referredUser) {
    throw new Error('USER_NOT_FOUND');
  }
  if (referredUser.status === 'suspended') {
    throw new Error('ACCOUNT_SUSPENDED');
  }

  const existingReferral = await db.getDoc('referrals', referredUid);
  if (existingReferral || referredUser.referredByUid) {
    throw new Error('REFERRAL_ALREADY_BOUND');
  }

  const matches = await db.queryByField('users', 'referralCode', cleanCode, 2);
  const referrerUser = matches[0];
  if (!referrerUser) {
    throw new Error('REFERRAL_CODE_NOT_FOUND');
  }

  const referrerUid = String(referrerUser.uid);
  const referredEmail = String(referredUser.email || '').trim().toLowerCase();
  const referrerEmail = String(referrerUser.email || '').trim().toLowerCase();

  if (referrerUid === referredUid || (referredEmail && referrerEmail && referredEmail === referrerEmail)) {
    await db.setDoc('fraud_alerts', `fa_self_ref_${Date.now()}`, {
      alertId: `fa_self_ref_${Date.now()}`,
      userId: referredUid,
      alertType: 'self_referral_attempt',
      severity: 'high',
      details: `User ${referredUid} attempted self-referral with code ${cleanCode}.`,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    throw new Error('SELF_REFERRAL_NOT_ALLOWED');
  }

  if (referrerUser.referredByUid === referredUid) {
    await db.setDoc('fraud_alerts', `fa_ref_loop_${Date.now()}`, {
      alertId: `fa_ref_loop_${Date.now()}`,
      userId: referredUid,
      alertType: 'referral_loop_attempt',
      severity: 'high',
      details: `Circular referral loop detected between ${referredUid} and ${referrerUid}.`,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    throw new Error('REFERRAL_LOOP_DETECTED');
  }

  const wallet = await db.getDoc('wallets', referredUid);
  const qualifyingPoints_x100 = Number(wallet?.qualifyingEarnedPoints_x100 ?? 0);
  const nowIso = new Date().toISOString();

  await db.commitAtomic([
    {
      collection: 'referrals',
      docId: referredUid,
      mustNotExist: true,
      data: {
        referralId: referredUid,
        referrerUid,
        referredUid,
        referredName: String(referredUser.displayName || 'Member'),
        referralCodeUsed: cleanCode,
        status: 'pending',
        qualifyingPoints_x100,
        thresholdPoints_x100: settings.referralQualificationThreshold_x100,
        rewardPoints_x100: settings.referralRewardPoints_x100,
        createdAt: nowIso,
      },
    },
    {
      collection: 'users',
      docId: referredUid,
      data: {
        ...referredUser,
        referredBy: cleanCode,
        referredByUid: referrerUid,
        updatedAt: nowIso,
      },
    },
  ]);

  return evaluateReferralQualification(db, referredUid);
}

export async function evaluateReferralQualification(db: FirestoreStore, referredUid: string) {
  const referral = await db.getDoc('referrals', referredUid);
  if (!referral) {
    return null;
  }

  if (referral.status === 'rewarded' || referral.status === 'rejected') {
    return referral;
  }

  const settings = await getGlobalSettings(db);
  const wallet = await db.getDoc('wallets', referredUid);
  const qualifyingPoints_x100 = Number(wallet?.qualifyingEarnedPoints_x100 ?? 0);
  const threshold_x100 = Number(referral.thresholdPoints_x100 ?? settings.referralQualificationThreshold_x100);
  const bonus_x100 = Number(referral.rewardPoints_x100 ?? settings.referralRewardPoints_x100);

  if (qualifyingPoints_x100 < threshold_x100) {
    const updated = {
      ...referral,
      status: 'pending',
      qualifyingPoints_x100,
      thresholdPoints_x100: threshold_x100,
    };
    await db.setDoc('referrals', referredUid, updated);
    return updated;
  }

  const nowIso = new Date().toISOString();
  if (!settings.campaignToggles.referral) {
    const qualifiedDoc = {
      ...referral,
      status: 'qualified',
      qualifyingPoints_x100,
      qualifiedAt: referral.qualifiedAt || nowIso,
    };
    await db.setDoc('referrals', referredUid, qualifiedDoc);
    return qualifiedDoc;
  }

  const referrerUid = String(referral.referrerUid);
  const idempotencyKey = `referral_bonus_${referredUid}`;
  const rewardedDoc = {
    ...referral,
    status: 'rewarded',
    qualifyingPoints_x100,
    thresholdPoints_x100: threshold_x100,
    rewardPoints_x100: bonus_x100,
    qualifiedAt: referral.qualifiedAt || nowIso,
    rewardedAt: nowIso,
  };

  try {
    await applyAtomicWalletLedger(db, {
      userId: referrerUid,
      type: 'REFERRAL_REWARD',
      pointsDelta_x100: bonus_x100,
      source: 'referral_program',
      referenceId: referredUid,
      idempotencyKey,
      description: `Referral bonus unlocked (${referral.referredName || referredUid} reached ${formatX100(threshold_x100)} qualifying pts)`,
      metadata: {
        referredUid,
        qualifyingPoints_x100,
        thresholdPoints_x100: threshold_x100,
      },
      extraWrites: [
        {
          collection: 'referrals',
          docId: referredUid,
          data: rewardedDoc,
        },
      ],
      skipReferralEvaluation: true,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_EXISTS') {
      const latest = await db.getDoc('referrals', referredUid);
      return latest || rewardedDoc;
    }
    throw err;
  }

  return rewardedDoc;
}

export async function processDailyCheckin(db: FirestoreStore, uid: string, dhakaDateOverride?: string) {
  const settings = await getGlobalSettings(db);
  if (!settings.campaignToggles.checkin) {
    throw new Error('CAMPAIGN_DISABLED');
  }

  const userDoc = await db.getDoc('users', uid);
  if (userDoc && userDoc.status === 'suspended') {
    throw new Error('ACCOUNT_SUSPENDED');
  }

  const dhakaDate = dhakaDateOverride || getDhakaDate();
  const checkinId = `chk_${uid}_${dhakaDate}`;
  const existing = await db.getDoc('daily_checkins', checkinId);
  if (existing) {
    throw new Error('ALREADY_CHECKED_IN');
  }

  const dailyPts_x100 = settings.checkinDailyPoints_x100;
  const weeklyBonus_x100 = settings.checkinWeeklyBonus_x100;
  const monthlyBonus_x100 = settings.checkinMonthlyBonus_x100;

  const baseDate = dhakaDateOverride ? new Date(`${dhakaDateOverride}T12:00:00Z`) : new Date();
  const yesterday = getDhakaDate(new Date(baseDate.getTime() - 86400 * 1000));
  const yDoc = await db.getDoc('daily_checkins', `chk_${uid}_${yesterday}`);
  const streakCount = yDoc ? Number(yDoc.streakCount ?? 0) + 1 : 1;

  let rewardPoints_x100 = dailyPts_x100;
  let bonusType: 'daily' | 'weekly' | 'monthly' = 'daily';
  if (streakCount % 30 === 0) {
    bonusType = 'monthly';
    rewardPoints_x100 += monthlyBonus_x100;
  } else if (streakCount % 7 === 0) {
    bonusType = 'weekly';
    rewardPoints_x100 += weeklyBonus_x100;
  }

  const nowIso = new Date().toISOString();
  const checkinWrite: AtomicWrite = {
    collection: 'daily_checkins',
    docId: checkinId,
    mustNotExist: true,
    data: {
      checkinId,
      userId: uid,
      dhakaDate,
      streakCount,
      rewardPoints_x100,
      bonusType,
      createdAt: nowIso,
    },
  };

  const ledger = await applyAtomicWalletLedger(db, {
    userId: uid,
    type: 'DAILY_CHECKIN',
    pointsDelta_x100: rewardPoints_x100,
    source: 'daily_checkin',
    referenceId: checkinId,
    idempotencyKey: `checkin_${uid}_${dhakaDate}`,
    description: `Daily Check-in Day ${streakCount} (${dhakaDate} Asia/Dhaka)`,
    metadata: {
      dhakaDate,
      streakCount,
      bonusType,
    },
    extraWrites: [checkinWrite],
    dhakaDateOverride: dhakaDate,
  });

  return {
    dhakaDate,
    streakCount,
    rewardPoints_x100,
    bonusType,
    transactionId: ledger.transactionId,
  };
}

export function detectSocialPlatformAndId(rawUrl: string): {
  platform: SupportedPlatform;
  videoId: string;
  canonicalUrl: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('INVALID_SOCIAL_URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('INVALID_SOCIAL_URL');
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/shorts/')[1]?.split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/embed/')[1]?.split('/')[0] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      throw new Error('INVALID_YOUTUBE_ID');
    }
    return {
      platform: 'youtube',
      videoId,
      canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
    };
  }

  if (host === 'tiktok.com' || host === 'vm.tiktok.com' || host === 'm.tiktok.com') {
    const match = parsed.pathname.match(/\/video\/([0-9]{6,30})/);
    const videoId =
      match?.[1] || parsed.pathname.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'tiktok_clip';
    return {
      platform: 'tiktok',
      videoId,
      canonicalUrl: match?.[1] ? `https://www.tiktok.com/video/${videoId}` : parsed.toString(),
    };
  }

  if (host === 'facebook.com' || host === 'm.facebook.com' || host === 'fb.watch') {
    const reelMatch = parsed.pathname.match(/\/(?:reel|videos)\/([0-9]{6,30})/);
    const vParam = parsed.searchParams.get('v');
    const slug = host === 'fb.watch' ? parsed.pathname.split('/').filter(Boolean)[0] || '' : '';
    const videoId =
      reelMatch?.[1] ||
      (vParam && /^[0-9]{6,30}$/.test(vParam) ? vParam : '') ||
      (/^[a-zA-Z0-9_-]{5,32}$/.test(slug) ? slug : '') ||
      parsed.pathname.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) ||
      'fb_clip';
    return {
      platform: 'facebook',
      videoId,
      canonicalUrl: `https://www.facebook.com/watch/?v=${videoId}`,
    };
  }

  if (host === 'instagram.com' || host === 'm.instagram.com') {
    const match = parsed.pathname.match(/^\/(?:reel|p|tv)\/([a-zA-Z0-9_-]{5,32})/);
    const videoId =
      match?.[1] || parsed.pathname.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'ig_clip';
    return {
      platform: 'instagram',
      videoId,
      canonicalUrl: match?.[1] ? `https://www.instagram.com/reel/${videoId}/` : parsed.toString(),
    };
  }

  throw new Error('UNSUPPORTED_SOCIAL_URL');
}

export async function submitSocialVideo(
  db: FirestoreStore,
  uid: string,
  originalUrl: string
) {
  const settings = await getGlobalSettings(db);
  if (!settings.campaignToggles.social) {
    throw new Error('CAMPAIGN_DISABLED');
  }

  const userDoc = await db.getDoc('users', uid);
  if (userDoc && userDoc.status === 'suspended') {
    throw new Error('ACCOUNT_SUSPENDED');
  }

  const { platform, videoId, canonicalUrl } = detectSocialPlatformAndId(originalUrl);
  const safeVideoKey = videoId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const submissionId = `sub_${platform}_${safeVideoKey}`;

  const existing = await db.getDoc('social_video_submissions', submissionId);
  if (existing) {
    if (existing.userId !== uid) {
      await db.setDoc('fraud_alerts', `fa_soc_dup_${Date.now()}`, {
        alertId: `fa_soc_dup_${Date.now()}`,
        userId: uid,
        alertType: 'duplicate_social_video_claim',
        severity: 'medium',
        details: `User ${uid} attempted to claim ${platform}:${videoId} already registered by ${existing.userId}.`,
        status: 'open',
        createdAt: new Date().toISOString(),
      });
    }
    throw new Error('DUPLICATE_SOCIAL_VIDEO');
  }

  const nowIso = new Date().toISOString();
  const doc = {
    submissionId,
    userId: uid,
    platform,
    originalUrl: canonicalUrl,
    videoId,
    title: `${platform.toUpperCase()} Video (${videoId})`,
    creatorName: 'Public Creator',
    verificationMode: 'preview_only',
    status: 'preview_only',
    verifiedViews: 0,
    creditedViews: 0,
    remainderViews: 0,
    rewardedMilestones: 0,
    pointsEarned_x100: 0,
    createdAt: nowIso,
  };

  await db.commitAtomic([
    {
      collection: 'social_video_submissions',
      docId: submissionId,
      mustNotExist: true,
      data: doc,
    },
  ]);

  return doc;
}

export async function getSocialVideoFeed(
  db: FirestoreStore,
  params: { limit?: number; cursor?: string; seenKeys?: string[] } = {}
) {
  const pageSize = Math.min(10, Math.max(1, Math.floor(Number(params.limit ?? 4))));
  const fetchLimit = pageSize * 2 + 2;
  const rows = await db.queryPaginatedDesc(
    'social_video_submissions',
    'createdAt',
    fetchLimit,
    params.cursor
  );

  const seen = new Set<string>(params.seenKeys || []);
  const collected: Array<Record<string, unknown>> = [];

  for (const row of rows) {
    if (row.status === 'paused') {
      continue;
    }
    const platform = String(row.platform || '');
    const videoId = String(row.videoId || '');
    const submissionId = String(row.submissionId || '');
    const canonicalKey = `${platform}:${videoId}`;
    if (!submissionId || seen.has(submissionId) || seen.has(canonicalKey)) {
      continue;
    }
    seen.add(submissionId);
    seen.add(canonicalKey);

    collected.push({
      submissionId,
      userId: String(row.userId || ''),
      platform,
      originalUrl: String(row.originalUrl || ''),
      videoId,
      title: String(row.title || `${platform.toUpperCase()} Video`),
      creatorName: String(row.creatorName || 'Public Creator'),
      verificationMode: row.verificationMode === 'verified_api' ? 'verified_api' : 'preview_only',
      status: String(row.status || 'preview_only'),
      verifiedViews: Number(row.verifiedViews ?? 0),
      creditedViews: Number(row.creditedViews ?? 0),
      remainderViews: Number(row.remainderViews ?? 0),
      rewardedMilestones: Number(row.rewardedMilestones ?? 0),
      pointsEarned_x100: Number(row.pointsEarned_x100 ?? 0),
      providerReference: row.providerReference ? String(row.providerReference) : undefined,
      lastSyncedAt: row.lastSyncedAt ? String(row.lastSyncedAt) : undefined,
      createdAt: String(row.createdAt || ''),
    });

    if (collected.length > pageSize) {
      break;
    }
  }

  const hasMore = collected.length > pageSize;
  const items = collected.slice(0, pageSize);
  const nextCursor =
    hasMore && items.length > 0 ? String(items[items.length - 1].createdAt || '') || null : null;

  return {
    items,
    hasMore: Boolean(hasMore && nextCursor),
    nextCursor,
  };
}

export async function processSocialSync(
  db: FirestoreStore,
  env: WorkersEnv,
  submissionId: string,
  requesterUid: string,
  isAdmin: boolean,
  metricsFetcher: (
    platform: SupportedPlatform,
    videoId: string,
    env: WorkersEnv
  ) => Promise<SocialMetricResult> = fetchOfficialSocialMetrics
) {
  const settings = await getGlobalSettings(db);
  if (!settings.campaignToggles.social) {
    throw new Error('CAMPAIGN_DISABLED');
  }

  const sub = await db.getDoc('social_video_submissions', submissionId);
  if (!sub) throw new Error('SUBMISSION_NOT_FOUND');
  if (sub.userId !== requesterUid && !isAdmin) throw new Error('FORBIDDEN');

  // Check if platform rewards are explicitly disabled or incentivized views prohibited
  const platformKey = String(sub.platform || '');
  const platformPolicies = Array.isArray((settings as Record<string, unknown>).socialPlatforms)
    ? ((settings as Record<string, unknown>).socialPlatforms as Array<{
        platform?: string;
        enabled?: boolean;
        verificationSupported?: boolean;
      }>)
    : null;
  const platformPolicy = platformPolicies?.find((p) => p.platform === platformKey);
  if (platformPolicy && (!platformPolicy.enabled || !platformPolicy.verificationSupported)) {
    const nowIso = new Date().toISOString();
    await db.setDoc('social_video_submissions', submissionId, {
      ...sub,
      verificationMode: 'preview_only',
      status: 'preview_only',
      lastSyncedAt: nowIso,
    });
    return {
      ok: false,
      verificationSupported: false,
      pointsAwarded_x100: 0,
      remainderViews: Number(sub.remainderViews ?? 0),
      message: 'Rewards disabled for this platform: verification unavailable or prohibited.',
    };
  }

  const metrics = await metricsFetcher(sub.platform as SupportedPlatform, String(sub.videoId), env);

  if (!metrics.verificationSupported || metrics.verifiedViews === null) {
    const nowIso = new Date().toISOString();
    await db.setDoc('social_video_submissions', submissionId, {
      ...sub,
      verificationMode: 'preview_only',
      status: 'preview_only',
      lastSyncedAt: nowIso,
    });
    return {
      ok: false,
      verificationSupported: false,
      pointsAwarded_x100: 0,
      remainderViews: Number(sub.remainderViews ?? 0),
      message: metrics.reason || 'Preview Available — Reward Verification Unavailable',
    };
  }

  const verifiedViews = Math.floor(metrics.verifiedViews);
  const creditedViews = Number(sub.creditedViews ?? 0);
  const nowIso = new Date().toISOString();

  if (verifiedViews < creditedViews) {
    await db.setDoc('social_video_submissions', submissionId, {
      ...sub,
      status: 'paused',
      lastSyncedAt: nowIso,
    });
    await db.setDoc('fraud_alerts', `fa_reg_${submissionId}_${Date.now()}`, {
      alertId: `fa_reg_${Date.now()}`,
      userId: sub.userId,
      alertType: 'social_view_regression',
      severity: 'medium',
      details: `Video ${submissionId} regressed from ${creditedViews} to ${verifiedViews}.`,
      status: 'open',
      createdAt: nowIso,
    });
    throw new Error('VIEW_REGRESSION_DETECTED');
  }

  const totalBlocks = Math.floor(verifiedViews / 500);
  const priorBlocks = Math.floor(creditedViews / 500);
  const newBlocks = Math.max(0, totalBlocks - priorBlocks);
  const newlyEarned_x100 = newBlocks * settings.socialPointsPer500Views_x100;
  const newCreditedViews = totalBlocks * 500;
  const remainderViews = verifiedViews - newCreditedViews;
  const providerReference = `${sub.platform}_api_${verifiedViews}_${Date.now()}`;
  const snapshotId = `svs_${submissionId}_${newCreditedViews}_${Date.now()}`;

  const snapshotWrite: AtomicWrite = {
    collection: 'social_view_snapshots',
    docId: snapshotId,
    mustNotExist: true,
    data: {
      snapshotId,
      videoId: sub.videoId,
      platform: sub.platform,
      userId: sub.userId,
      submissionId,
      previouslyProcessedViews: creditedViews,
      newlyVerifiedViews: verifiedViews,
      rewardedMilestones: newBlocks,
      remainingViews: remainderViews,
      pointsAwarded_x100: newlyEarned_x100,
      verifiedAt: nowIso,
      providerReference,
    },
  };

  const updatedSubmission = {
    ...sub,
    verificationMode: 'verified_api',
    status: 'tracking',
    title: metrics.title || sub.title,
    creatorName: metrics.creatorName || sub.creatorName,
    verifiedViews,
    creditedViews: newCreditedViews,
    remainderViews,
    rewardedMilestones: totalBlocks,
    pointsEarned_x100: Number(sub.pointsEarned_x100 ?? 0) + newlyEarned_x100,
    providerReference,
    lastSyncedAt: nowIso,
  };

  if (newlyEarned_x100 > 0) {
    const rewardId = `srr_${submissionId}_${newCreditedViews}`;
    const rewardRecordWrite: AtomicWrite = {
      collection: 'social_reward_records',
      docId: rewardId,
      mustNotExist: true,
      data: {
        rewardId,
        submissionId,
        videoId: sub.videoId,
        platform: sub.platform,
        userId: sub.userId,
        previouslyProcessedViews: creditedViews,
        newlyVerifiedViews: verifiedViews,
        rewardedMilestones: newBlocks,
        remainingViews: remainderViews,
        pointsAwarded_x100: newlyEarned_x100,
        verifiedAt: nowIso,
        providerReference,
      },
    };

    const ledger = await applyAtomicWalletLedger(db, {
      userId: String(sub.userId),
      type: 'SOCIAL_VIDEO_REWARD',
      pointsDelta_x100: newlyEarned_x100,
      source: `social_${sub.platform}`,
      referenceId: submissionId,
      idempotencyKey: `social_${submissionId}_${newCreditedViews}`,
      description: `Social video milestone (${newCreditedViews} verified views; ${remainderViews} remaining)`,
      metadata: {
        videoId: sub.videoId,
        platform: sub.platform,
        previouslyProcessedViews: creditedViews,
        newlyVerifiedViews: verifiedViews,
        rewardedMilestones: newBlocks,
        remainingViews: remainderViews,
        providerReference,
      },
      extraWrites: [
        snapshotWrite,
        rewardRecordWrite,
        {
          collection: 'social_video_submissions',
          docId: submissionId,
          data: updatedSubmission,
        },
      ],
    });

    return {
      ok: true,
      verificationSupported: true,
      verifiedViews,
      creditedViews: newCreditedViews,
      remainderViews,
      rewardedMilestones: newBlocks,
      pointsAwarded_x100: newlyEarned_x100,
      transactionId: ledger.transactionId,
      providerReference,
      message: `Synced ${verifiedViews} views (+${formatX100(newlyEarned_x100)} pts credited).`,
    };
  }

  await db.commitAtomic([
    snapshotWrite,
    {
      collection: 'social_video_submissions',
      docId: submissionId,
      data: updatedSubmission,
    },
  ]);

  return {
    ok: true,
    verificationSupported: true,
    verifiedViews,
    creditedViews: newCreditedViews,
    remainderViews,
    rewardedMilestones: 0,
    pointsAwarded_x100: 0,
    providerReference,
    message: `Synced ${verifiedViews} views (${remainderViews}/500 toward next 30-pt milestone).`,
  };
}
