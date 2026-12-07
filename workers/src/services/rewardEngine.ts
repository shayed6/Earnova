import { FirestoreRestClient, WorkersEnv } from '../repositories/firestoreRest';
import { fetchOfficialSocialMetrics, SupportedPlatform } from './socialAdapters';

export function getDhakaDate(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export async function applyAtomicWalletLedger(
  db: FirestoreRestClient,
  params: {
    userId: string;
    type:
      | 'quiz_reward'
      | 'ad_reward'
      | 'daily_checkin'
      | 'referral_reward'
      | 'social_video_reward'
      | 'mobile_recharge'
      | 'gift_card_redemption'
      | 'admin_adjustment';
    pointsDelta: number;
    pendingDelta?: number;
    redeemedDelta?: number;
    referenceId: string;
    idempotencyKey: string;
    description: string;
    status?: 'completed' | 'pending' | 'reversed' | 'failed';
  }
) {
  const txnId = params.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const existingWallet = await db.getDoc('wallets', params.userId);
  const dhakaToday = getDhakaDate();

  const current = existingWallet || {
    uid: params.userId,
    availablePoints: 0,
    pendingPoints: 0,
    redeemedPoints: 0,
    lifetimeEarnedPoints: 0,
    todayEarnedPoints: 0,
    lastEarnedDate: dhakaToday,
  };

  const availablePoints = Number(current.availablePoints ?? 0) + params.pointsDelta;
  if (availablePoints < 0) {
    throw new Error('INSUFFICIENT_POINTS');
  }

  const sameDay = current.lastEarnedDate === dhakaToday;
  const todayEarnedPoints =
    params.pointsDelta > 0
      ? (sameDay ? Number(current.todayEarnedPoints ?? 0) : 0) + params.pointsDelta
      : sameDay
        ? Number(current.todayEarnedPoints ?? 0)
        : 0;

  const nowIso = new Date().toISOString();

  await db.commitAtomic([
    {
      collection: 'wallet_transactions',
      docId: txnId,
      mustNotExist: true,
      data: {
        transactionId: txnId,
        userId: params.userId,
        type: params.type,
        pointsAmount: params.pointsDelta,
        status: params.status || 'completed',
        referenceId: params.referenceId,
        idempotencyKey: params.idempotencyKey,
        description: params.description,
        createdAt: nowIso,
      },
    },
    {
      collection: 'wallets',
      docId: params.userId,
      data: {
        uid: params.userId,
        availablePoints,
        pendingPoints: Math.max(0, Number(current.pendingPoints ?? 0) + (params.pendingDelta ?? 0)),
        redeemedPoints: Math.max(0, Number(current.redeemedPoints ?? 0) + (params.redeemedDelta ?? 0)),
        lifetimeEarnedPoints:
          params.pointsDelta > 0
            ? Number(current.lifetimeEarnedPoints ?? 0) + params.pointsDelta
            : Number(current.lifetimeEarnedPoints ?? 0),
        todayEarnedPoints,
        lastEarnedDate: dhakaToday,
        updatedAt: nowIso,
      },
    },
  ]);

  return { transactionId: txnId, availablePoints };
}

export async function processQuizSubmission(
  db: FirestoreRestClient,
  uid: string,
  questionId: string,
  selectedIndex: number,
  durationMs: number
) {
  const attemptId = `qa_${uid}_${questionId}`;
  const existingAttempt = await db.getDoc('quiz_attempts', attemptId);
  if (existingAttempt) {
    throw new Error('DUPLICATE_QUIZ_ATTEMPT');
  }

  const secret = await db.getDoc('quiz_questions', questionId);
  if (!secret) {
    throw new Error('QUESTION_NOT_FOUND');
  }

  const challenge = await db.getDoc('quiz_challenges', questionId);
  const timeLimitMs = Number(challenge?.timeLimitSec ?? 30) * 1000 + 3000;
  if (durationMs > timeLimitMs) {
    throw new Error('QUIZ_TIME_EXPIRED');
  }

  const isCorrect = Number(secret.correctIndex) === selectedIndex;
  const pointsAwarded = isCorrect ? Number(secret.points ?? 0) : 0;
  const nowIso = new Date().toISOString();

  await db.setDoc('quiz_attempts', attemptId, {
    attemptId,
    userId: uid,
    questionId,
    selectedIndex,
    isCorrect,
    pointsAwarded,
    durationMs,
    createdAt: nowIso,
  });

  if (pointsAwarded > 0) {
    await applyAtomicWalletLedger(db, {
      userId: uid,
      type: 'quiz_reward',
      pointsDelta: pointsAwarded,
      referenceId: questionId,
      idempotencyKey: `quiz_${uid}_${questionId}`,
      description: `Quiz Challenge verified reward (${questionId})`,
    });
  }

  return { isCorrect, pointsAwarded };
}

export async function processDailyCheckin(db: FirestoreRestClient, uid: string) {
  const dhakaDate = getDhakaDate();
  const checkinId = `chk_${uid}_${dhakaDate}`;
  const existing = await db.getDoc('daily_checkins', checkinId);
  if (existing) {
    throw new Error('ALREADY_CHECKED_IN');
  }

  const settings = (await db.getDoc('app_settings', 'global')) || {};
  const dailyPts = Number(settings.checkinDailyPoints ?? 15);
  const weeklyBonus = Number(settings.checkinWeeklyBonus ?? 60);
  const monthlyBonus = Number(settings.checkinMonthlyBonus ?? 250);

  const yesterday = getDhakaDate(new Date(Date.now() - 86400 * 1000));
  const yDoc = await db.getDoc('daily_checkins', `chk_${uid}_${yesterday}`);
  const streakCount = yDoc ? Number(yDoc.streakCount ?? 0) + 1 : 1;

  let rewardPoints = dailyPts;
  let bonusType: 'daily' | 'weekly' | 'monthly' = 'daily';
  if (streakCount % 30 === 0) {
    bonusType = 'monthly';
    rewardPoints += monthlyBonus;
  } else if (streakCount % 7 === 0) {
    bonusType = 'weekly';
    rewardPoints += weeklyBonus;
  }

  await db.setDoc('daily_checkins', checkinId, {
    checkinId,
    userId: uid,
    dhakaDate,
    streakCount,
    rewardPoints,
    bonusType,
    createdAt: new Date().toISOString(),
  });

  await applyAtomicWalletLedger(db, {
    userId: uid,
    type: 'daily_checkin',
    pointsDelta: rewardPoints,
    referenceId: checkinId,
    idempotencyKey: `checkin_${uid}_${dhakaDate}`,
    description: `Daily Check-in Day ${streakCount} (${dhakaDate} Asia/Dhaka)`,
  });

  return { dhakaDate, streakCount, rewardPoints, bonusType };
}

export async function processSocialSync(
  db: FirestoreRestClient,
  env: WorkersEnv,
  submissionId: string,
  requesterUid: string,
  isAdmin: boolean
) {
  const sub = await db.getDoc('social_video_submissions', submissionId);
  if (!sub) throw new Error('SUBMISSION_NOT_FOUND');
  if (sub.userId !== requesterUid && !isAdmin) throw new Error('FORBIDDEN');

  const metrics = await fetchOfficialSocialMetrics(
    sub.platform as SupportedPlatform,
    String(sub.videoId),
    env
  );

  if (!metrics.verificationSupported || metrics.verifiedViews === null) {
    await db.setDoc('social_video_submissions', submissionId, {
      ...sub,
      verificationMode: 'preview_only',
      status: 'preview_only',
      lastSyncedAt: new Date().toISOString(),
    });
    return { ok: false, message: metrics.reason || 'Preview Available — Reward Verification Unavailable' };
  }

  const verifiedViews = metrics.verifiedViews;
  const creditedViews = Number(sub.creditedViews ?? 0);
  if (verifiedViews < creditedViews) {
    await db.setDoc('fraud_alerts', `fa_reg_${submissionId}_${Date.now()}`, {
      alertId: `fa_reg_${Date.now()}`,
      userId: sub.userId,
      alertType: 'social_view_regression',
      severity: 'medium',
      details: `Video ${submissionId} regressed from ${creditedViews} to ${verifiedViews}.`,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    throw new Error('VIEW_REGRESSION_DETECTED');
  }

  const totalBlocks = Math.floor(verifiedViews / 500);
  const priorBlocks = Math.floor(creditedViews / 500);
  const newBlocks = Math.max(0, totalBlocks - priorBlocks);
  const newlyEarnedPoints = newBlocks * 30;
  const newCreditedViews = totalBlocks * 500;
  const remainderViews = verifiedViews - newCreditedViews;

  await db.setDoc('social_video_submissions', submissionId, {
    ...sub,
    verificationMode: 'verified_api',
    status: 'tracking',
    title: metrics.title || sub.title,
    creatorName: metrics.creatorName || sub.creatorName,
    verifiedViews,
    creditedViews: newCreditedViews,
    remainderViews,
    pointsEarned: Number(sub.pointsEarned ?? 0) + newlyEarnedPoints,
    lastSyncedAt: new Date().toISOString(),
  });

  if (newlyEarnedPoints > 0) {
    await applyAtomicWalletLedger(db, {
      userId: String(sub.userId),
      type: 'social_video_reward',
      pointsDelta: newlyEarnedPoints,
      referenceId: submissionId,
      idempotencyKey: `social_${submissionId}_${newCreditedViews}`,
      description: `Social video milestone (${newCreditedViews} verified views; ${remainderViews} remainder)`,
    });
  }

  return {
    ok: true,
    verifiedViews,
    newlyEarnedPoints,
    remainderViews,
    message: `Synced ${verifiedViews} views (+${newlyEarnedPoints} pts credited).`,
  };
}
