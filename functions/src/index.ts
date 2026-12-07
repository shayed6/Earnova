import * as admin from 'firebase-admin';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { getSocialAdapter, SupportedPlatform } from './adapters/socialAdapters';
import { verifyAdMobSsvCallback } from './adapters/adAdapters';

admin.initializeApp();
const db = admin.firestore();

function getDhakaDate(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

async function assertAdmin(_uid: string, tokenEmail?: string, emailVerified?: boolean) {
  const configured = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!configured || !emailVerified || (tokenEmail || '').trim().toLowerCase() !== configured) {
    throw new HttpsError('permission-denied', 'Authorized Admin privileges required.');
  }
}

/**
 * Atomic idempotent wallet credit/debit helper.
 * Guarantees wallet balance and immutable ledger entry always update together.
 */
async function applyWalletTransaction(params: {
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
}) {
  const txnId = params.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const txnRef = db.collection('wallet_transactions').doc(txnId);
  const walletRef = db.collection('wallets').doc(params.userId);
  const dhakaToday = getDhakaDate();

  return db.runTransaction(async (tx) => {
    const existingTxn = await tx.get(txnRef);
    if (existingTxn.exists) {
      return { duplicate: true, transactionId: txnId };
    }

    const walletSnap = await tx.get(walletRef);
    const current = walletSnap.exists
      ? walletSnap.data()!
      : {
          uid: params.userId,
          availablePoints: 0,
          pendingPoints: 0,
          redeemedPoints: 0,
          lifetimeEarnedPoints: 0,
          todayEarnedPoints: 0,
          lastEarnedDate: dhakaToday,
        };

    const nextAvailable = (current.availablePoints ?? 0) + params.pointsDelta;
    if (nextAvailable < 0) {
      throw new HttpsError('failed-precondition', 'Insufficient available points.');
    }

    const sameDay = current.lastEarnedDate === dhakaToday;
    const todayEarned =
      params.pointsDelta > 0
        ? (sameDay ? current.todayEarnedPoints ?? 0 : 0) + params.pointsDelta
        : sameDay
          ? current.todayEarnedPoints ?? 0
          : 0;

    tx.set(
      walletRef,
      {
        uid: params.userId,
        availablePoints: nextAvailable,
        pendingPoints: (current.pendingPoints ?? 0) + (params.pendingDelta ?? 0),
        redeemedPoints: (current.redeemedPoints ?? 0) + (params.redeemedDelta ?? 0),
        lifetimeEarnedPoints:
          params.pointsDelta > 0
            ? (current.lifetimeEarnedPoints ?? 0) + params.pointsDelta
            : current.lifetimeEarnedPoints ?? 0,
        todayEarnedPoints: todayEarned,
        lastEarnedDate: dhakaToday,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    tx.create(txnRef, {
      transactionId: txnId,
      userId: params.userId,
      type: params.type,
      pointsAmount: params.pointsDelta,
      status: params.status ?? 'completed',
      referenceId: params.referenceId,
      idempotencyKey: params.idempotencyKey,
      description: params.description,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return { duplicate: false, transactionId: txnId };
  });
}

// 1. Initialize User & Wallet
export const initializeUserProfile = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign-in required.');
  const uid = request.auth.uid;
  const walletRef = db.collection('wallets').doc(uid);
  const snap = await walletRef.get();
  if (!snap.exists) {
    await walletRef.set({
      uid,
      availablePoints: 0,
      pendingPoints: 0,
      redeemedPoints: 0,
      lifetimeEarnedPoints: 0,
      todayEarnedPoints: 0,
      lastEarnedDate: getDhakaDate(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  }
  return { ok: true };
});

// 2. Server-Side Quiz Grading & Reward Calculation
export const submitQuizAttempt = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign-in required.');
  const uid = request.auth.uid;
  const { questionId, selectedIndex, durationMs } = request.data as {
    questionId: string;
    selectedIndex: number;
    durationMs: number;
  };

  if (!questionId || typeof selectedIndex !== 'number') {
    throw new HttpsError('invalid-argument', 'Invalid quiz submission payload.');
  }

  const attemptId = `qa_${uid}_${questionId}`;
  const attemptRef = db.collection('quiz_attempts').doc(attemptId);
  if ((await attemptRef.get()).exists) {
    throw new HttpsError('already-exists', 'Duplicate reward claim prevented.');
  }

  const secretSnap = await db.collection('quiz_questions').doc(questionId).get();
  if (!secretSnap.exists) {
    throw new HttpsError('not-found', 'Quiz question not found.');
  }

  const secret = secretSnap.data()!;
  const isCorrect = secret.correctIndex === selectedIndex;
  const pointsAwarded = isCorrect ? Number(secret.points || 0) : 0;

  await attemptRef.set({
    attemptId,
    userId: uid,
    questionId,
    selectedIndex,
    isCorrect,
    pointsAwarded,
    durationMs: Number(durationMs || 0),
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  if (pointsAwarded > 0) {
    await applyWalletTransaction({
      userId: uid,
      type: 'quiz_reward',
      pointsDelta: pointsAwarded,
      referenceId: questionId,
      idempotencyKey: `quiz_${uid}_${questionId}`,
      description: `Quiz Challenge verified reward (${questionId})`,
    });
  }

  return {
    isCorrect,
    pointsAwarded,
    message: isCorrect ? `Verified! +${pointsAwarded} points credited.` : 'Incorrect answer.',
  };
});

// 3. Asia/Dhaka Daily Check-in Validation
export const claimDailyCheckin = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign-in required.');
  const uid = request.auth.uid;
  const dhakaDate = getDhakaDate();
  const checkinId = `chk_${uid}_${dhakaDate}`;
  const checkinRef = db.collection('daily_checkins').doc(checkinId);

  if ((await checkinRef.get()).exists) {
    throw new HttpsError('already-exists', 'Already checked in today (Asia/Dhaka).');
  }

  const settingsSnap = await db.collection('app_settings').doc('global').get();
  const settings = settingsSnap.exists ? settingsSnap.data()! : {};
  const dailyPts = Number(settings.checkinDailyPoints ?? 15);
  const weeklyBonus = Number(settings.checkinWeeklyBonus ?? 60);
  const monthlyBonus = Number(settings.checkinMonthlyBonus ?? 250);

  const yesterdayDate = getDhakaDate(new Date(Date.now() - 86400 * 1000));
  const yesterdaySnap = await db.collection('daily_checkins').doc(`chk_${uid}_${yesterdayDate}`).get();
  const streakCount = yesterdaySnap.exists ? Number(yesterdaySnap.data()!.streakCount || 0) + 1 : 1;

  let rewardPoints = dailyPts;
  let bonusType: 'daily' | 'weekly' | 'monthly' = 'daily';
  if (streakCount % 30 === 0) {
    bonusType = 'monthly';
    rewardPoints += monthlyBonus;
  } else if (streakCount % 7 === 0) {
    bonusType = 'weekly';
    rewardPoints += weeklyBonus;
  }

  await checkinRef.set({
    checkinId,
    userId: uid,
    dhakaDate,
    streakCount,
    rewardPoints,
    bonusType,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await applyWalletTransaction({
    userId: uid,
    type: 'daily_checkin',
    pointsDelta: rewardPoints,
    referenceId: checkinId,
    idempotencyKey: `checkin_${uid}_${dhakaDate}`,
    description: `Daily Check-in Day ${streakCount} (${dhakaDate} Asia/Dhaka)`,
  });

  return {
    rewardPoints,
    streakCount,
    message: `Day ${streakCount} check-in complete! +${rewardPoints} points.`,
  };
});

// 4. Rewarded Video Ad SSV Webhook
export const verifyRewardedAdCallback = onRequest(async (req, res) => {
  const verification = verifyAdMobSsvCallback(req.query as Record<string, string | undefined>);
  if (!verification.valid || !verification.userId || !verification.transactionId) {
    res.status(403).json({ error: verification.reason || 'Forbidden' });
    return;
  }

  const settingsSnap = await db.collection('app_settings').doc('global').get();
  const points = Number(settingsSnap.data()?.adPointsPerCompletion ?? 15);

  await applyWalletTransaction({
    userId: verification.userId,
    type: 'ad_reward',
    pointsDelta: points,
    referenceId: verification.transactionId,
    idempotencyKey: `ad_${verification.provider}_${verification.transactionId}`,
    description: `Verified rewarded ad (${verification.provider})`,
  });

  res.status(200).json({ ok: true });
});

// 5. Social Video View Sync (500 views = 30 pts with remainder carry-forward)
export const syncSocialVideoViews = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign-in required.');
  const { submissionId } = request.data as { submissionId: string };
  const subRef = db.collection('social_video_submissions').doc(submissionId);
  const subSnap = await subRef.get();
  if (!subSnap.exists) throw new HttpsError('not-found', 'Submission not found.');

  const sub = subSnap.data()!;
  if (sub.userId !== request.auth.uid) {
    await assertAdmin(request.auth.uid, request.auth.token.email, request.auth.token.email_verified);
  }

  const adapter = getSocialAdapter(sub.platform as SupportedPlatform);
  const metrics = await adapter.fetchVerifiedMetrics(sub.videoId);
  if (!metrics.verificationSupported || metrics.verifiedViews === null) {
    await subRef.update({
      verificationMode: 'preview_only',
      status: 'preview_only',
      lastSyncedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return { ok: false, message: metrics.reason || 'Preview Available — Reward Verification Unavailable' };
  }

  const verifiedViews = metrics.verifiedViews;
  const creditedViews = Number(sub.creditedViews ?? 0);

  if (verifiedViews < creditedViews) {
    await db.collection('fraud_alerts').add({
      userId: sub.userId,
      alertType: 'social_view_regression',
      severity: 'medium',
      details: `Submission ${submissionId} regressed from ${creditedViews} to ${verifiedViews}.`,
      status: 'open',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    throw new HttpsError('failed-precondition', 'View regression detected; payout paused.');
  }

  const totalBlocks = Math.floor(verifiedViews / 500);
  const priorBlocks = Math.floor(creditedViews / 500);
  const newBlocks = Math.max(0, totalBlocks - priorBlocks);
  const newlyEarnedPoints = newBlocks * 30;
  const newCreditedViews = totalBlocks * 500;
  const remainderViews = verifiedViews - newCreditedViews;

  await subRef.update({
    verificationMode: 'verified_api',
    status: 'tracking',
    title: metrics.title || sub.title,
    creatorName: metrics.creatorName || sub.creatorName,
    verifiedViews,
    creditedViews: newCreditedViews,
    remainderViews,
    pointsEarned: Number(sub.pointsEarned ?? 0) + newlyEarnedPoints,
    lastSyncedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  if (newlyEarnedPoints > 0) {
    await applyWalletTransaction({
      userId: sub.userId,
      type: 'social_video_reward',
      pointsDelta: newlyEarnedPoints,
      referenceId: submissionId,
      idempotencyKey: `social_${submissionId}_${newCreditedViews}`,
      description: `Social video milestone (${newCreditedViews} verified views; ${remainderViews} remainder)`,
    });
  }

  return { ok: true, message: `Synced ${verifiedViews} views (+${newlyEarnedPoints} points).` };
});

// 6. Scheduled Background Sync (YouTube tracking submissions only)
export const scheduledSocialViewSync = onSchedule('every 6 hours', async () => {
  const activeSnap = await db
    .collection('social_video_submissions')
    .where('platform', '==', 'youtube')
    .where('status', '==', 'tracking')
    .limit(50)
    .get();

  const adapter = getSocialAdapter('youtube');
  for (const docSnap of activeSnap.docs) {
    const sub = docSnap.data();
    const res = await adapter.fetchVerifiedMetrics(sub.videoId);
    if (!res.verificationSupported || res.verifiedViews === null) continue;
    const verifiedViews = res.verifiedViews;
    const creditedViews = Number(sub.creditedViews ?? 0);
    if (verifiedViews < creditedViews) continue;

    const totalBlocks = Math.floor(verifiedViews / 500);
    const priorBlocks = Math.floor(creditedViews / 500);
    const newBlocks = Math.max(0, totalBlocks - priorBlocks);
    const newlyEarnedPoints = newBlocks * 30;
    const newCreditedViews = totalBlocks * 500;
    const remainderViews = verifiedViews - newCreditedViews;

    await docSnap.ref.update({
      verifiedViews,
      creditedViews: newCreditedViews,
      remainderViews,
      pointsEarned: Number(sub.pointsEarned ?? 0) + newlyEarnedPoints,
      lastSyncedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    if (newlyEarnedPoints > 0) {
      await applyWalletTransaction({
        userId: sub.userId,
        type: 'social_video_reward',
        pointsDelta: newlyEarnedPoints,
        referenceId: docSnap.id,
        idempotencyKey: `social_${docSnap.id}_${newCreditedViews}`,
        description: `Scheduled social view sync (${newCreditedViews} views)`,
      });
    }
  }
});

// 7. Mobile Recharge Request (Atomic Debit + Pending Fulfillment)
export const requestMobileRecharge = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign-in required.');
  const uid = request.auth.uid;
  const { operator, phoneNumber, amountBdt } = request.data as {
    operator: string;
    phoneNumber: string;
    amountBdt: number;
  };

  if (!['Grameenphone', 'Robi', 'Banglalink', 'Airtel', 'Teletalk'].includes(operator)) {
    throw new HttpsError('invalid-argument', 'Unsupported Bangladesh operator.');
  }
  if (!/^(\+?88)?01[3-9][0-9]{8}$/.test(phoneNumber)) {
    throw new HttpsError('invalid-argument', 'Invalid Bangladesh mobile number.');
  }

  const settingsSnap = await db.collection('app_settings').doc('global').get();
  const rawRate = Number(settingsSnap.data()?.conversionRateBdtPer100Pts ?? 0.5);
  const rate = rawRate === 25 && settingsSnap.data()?.conversionRateV2 !== true ? 0.5 : rawRate;
  const pointsRequired = Math.ceil((amountBdt / rate) * 100);
  const requestId = `RCH_${uid.slice(0, 6)}_${Date.now()}`;

  await applyWalletTransaction({
    userId: uid,
    type: 'mobile_recharge',
    pointsDelta: -pointsRequired,
    pendingDelta: pointsRequired,
    referenceId: requestId,
    idempotencyKey: `rch_${requestId}`,
    description: `${operator} ${amountBdt} BDT recharge (${phoneNumber})`,
    status: 'pending',
  });

  await db.collection('recharge_requests').doc(requestId).set({
    requestId,
    userId: uid,
    operator,
    phoneNumber,
    amountBdt,
    pointsRequired,
    status: 'pending',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { ok: true, message: 'Recharge request submitted in Pending status.' };
});

// 8. Gift Card Redemption Request
export const requestGiftCardRedemption = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign-in required.');
  const uid = request.auth.uid;
  const { giftCardId } = request.data as { giftCardId: string };
  const cardRef = db.collection('gift_cards').doc(giftCardId);
  const cardSnap = await cardRef.get();
  if (!cardSnap.exists) throw new HttpsError('not-found', 'Gift card not found.');
  const card = cardSnap.data()!;
  if (!card.active || Number(card.stockCount ?? 0) <= 0) {
    throw new HttpsError('failed-precondition', 'Gift card is out of stock.');
  }

  const redemptionId = `GCR_${uid.slice(0, 6)}_${Date.now()}`;
  await applyWalletTransaction({
    userId: uid,
    type: 'gift_card_redemption',
    pointsDelta: -Number(card.pointsRequired),
    pendingDelta: Number(card.pointsRequired),
    referenceId: redemptionId,
    idempotencyKey: `gcr_${redemptionId}`,
    description: `${card.title} (${card.valueLabel})`,
    status: 'pending',
  });

  await cardRef.update({ stockCount: admin.firestore.FieldValue.increment(-1) });
  await db.collection('gift_card_redemptions').doc(redemptionId).set({
    redemptionId,
    userId: uid,
    giftCardId,
    title: card.title,
    valueLabel: card.valueLabel,
    pointsRequired: Number(card.pointsRequired),
    status: 'pending',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { ok: true, message: 'Gift card order queued for verified supplier fulfillment.' };
});
