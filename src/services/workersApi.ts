import { auth } from '../lib/firebase';
import {
  AdRewardRecord,
  CampaignToggles,
  FraudAlert,
  LeaderboardEntry,
  PublicVideoCampaign,
  QuizAttempt,
  ReferralRecord,
  SocialVideoSubmission,
  SocialViewSnapshot,
} from '../types/rewards';

const API_BASE = (import.meta.env.VITE_WORKERS_API_URL || '').replace(/\/$/, '');

async function parseWorkersResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('WORKERS_NOT_MOUNTED');
  }

  const data = (await res.json()) as { ok?: boolean; error?: string } & T;
  if (!res.ok || data.ok === false) {
    if (res.status === 401) {
      throw new Error('SESSION_EXPIRED');
    }
    if (res.status === 403) {
      throw new Error(data.error || 'UNAUTHORIZED_ACCESS');
    }
    throw new Error(data.error || `API request failed (${res.status})`);
  }
  return data;
}

async function requestWorkersPublic<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  return parseWorkersResponse<T>(res);
}

async function requestWorkers<T>(path: string, init: RequestInit = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required for Cloudflare Workers API.');
  }

  const idToken = await user.getIdToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(init.headers || {}),
    },
  });

  return parseWorkersResponse<T>(res);
}

export const workersApi = {
  // Public Guest-Accessible Read / Entertainment Endpoints
  getLeaderboard: () =>
    requestWorkersPublic<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard', { method: 'GET' }),
  getPublicVideos: () =>
    requestWorkersPublic<{ videos: PublicVideoCampaign[] }>('/api/public/videos', { method: 'GET' }),
  checkGuestQuiz: (questionId: string, selectedIndex: number, durationMs: number) =>
    requestWorkersPublic<{
      isCorrect: boolean;
      correctIndex: number;
      pointsAwarded_x100: number;
      guestMode: boolean;
      message: string;
    }>('/api/quiz/guest-check', {
      method: 'POST',
      body: JSON.stringify({ questionId, selectedIndex, durationMs }),
    }),

  // Authenticated Registered User Endpoints
  syncProfile: (referralCode?: string) =>
    requestWorkers<{ uid: string }>('/api/auth/profile', {
      method: 'POST',
      body: JSON.stringify({ referralCode }),
    }),
  submitQuiz: (questionId: string, selectedIndex: number, durationMs: number) =>
    requestWorkers<{
      isCorrect: boolean;
      correctIndex?: number;
      pointsAwarded_x100: number;
      message: string;
    }>('/api/quiz/submit', {
      method: 'POST',
      body: JSON.stringify({ questionId, selectedIndex, durationMs }),
    }),
  getAdStatus: () =>
    requestWorkers<{
      providerConfigured: boolean;
      providerAvailable?: boolean;
      campaignEnabled: boolean;
      dailyLimitReached?: boolean;
      rewardPerVideo_x100: number;
      dailyLimit: number;
      dailyMaxPoints_x100: number;
      videosCompletedToday: number;
      remainingVideosToday: number;
      pointsEarnedToday_x100: number;
      dhakaDate: string;
      resetNotice: string;
    }>('/api/ads/status', { method: 'GET' }),
  preflightRewardAd: () =>
    requestWorkers<{
      canLaunchAd: boolean;
      placementId: string;
      dhakaDate: string;
      remainingVideosToday: number;
      rewardPerVideo_x100: number;
      pointsCreditedOnPreflight_x100: number;
      requiresSsvCallback: boolean;
    }>('/api/ads/preflight', { method: 'POST' }),
  claimCheckin: () =>
    requestWorkers<{ streakCount: number; rewardPoints_x100: number; message: string }>('/api/checkin/claim', {
      method: 'POST',
    }),
  getReferrals: () =>
    requestWorkers<{
      referrals: ReferralRecord[];
      myReferralDoc: ReferralRecord | null;
      rewardPoints_x100: number;
      qualificationThreshold_x100: number;
    }>('/api/referral', { method: 'GET' }),
  registerReferral: (referralCode: string) =>
    requestWorkers<{ referral: ReferralRecord }>('/api/referral/register', {
      method: 'POST',
      body: JSON.stringify({ referralCode }),
    }),
  evaluateReferrals: (referredUid?: string) =>
    requestWorkers<{ referral: ReferralRecord | null }>('/api/referral/evaluate', {
      method: 'POST',
      body: JSON.stringify({ referredUid }),
    }),
  getSocialFeed: (limit = 4, cursor?: string, seenKeys: string[] = []) => {
    const qs = new URLSearchParams();
    qs.set('limit', String(limit));
    if (cursor) qs.set('cursor', cursor);
    if (seenKeys.length > 0) qs.set('seen', seenKeys.slice(0, 40).join(','));
    return requestWorkers<{
      items: SocialVideoSubmission[];
      hasMore: boolean;
      nextCursor: string | null;
    }>(`/api/social/feed?${qs.toString()}`, { method: 'GET' });
  },
  submitSocialVideo: (originalUrl: string) =>
    requestWorkers<{ submission: SocialVideoSubmission; message: string }>('/api/social/submit', {
      method: 'POST',
      body: JSON.stringify({ originalUrl }),
    }),
  syncSocialVideo: (submissionId: string) =>
    requestWorkers<{
      ok: boolean;
      verificationSupported?: boolean;
      pointsAwarded_x100?: number;
      remainderViews?: number;
      message: string;
    }>('/api/social/sync', {
      method: 'POST',
      body: JSON.stringify({ submissionId }),
    }),
  requestRecharge: (operator: string, phoneNumber: string, amountBdt: number) =>
    requestWorkers<{ requestId: string; message: string }>('/api/redeem', {
      method: 'POST',
      body: JSON.stringify({ kind: 'recharge', operator, phoneNumber, amountBdt }),
    }),
  requestGiftCard: (giftCardId: string) =>
    requestWorkers<{ redemptionId: string; message: string }>('/api/redeem', {
      method: 'POST',
      body: JSON.stringify({ kind: 'gift_card', giftCardId }),
    }),

  // Single-Owner Private Admin Endpoints
  verifyAdminSession: () =>
    requestWorkers<{ ok: boolean; authorized: boolean; authTime: number }>('/api/admin/session', {
      method: 'GET',
    }),
  getAdminOverview: () =>
    requestWorkers<{
      users: Array<{
        uid: string;
        displayName?: string;
        email?: string;
        phone?: string;
        country?: string;
        language?: 'en' | 'bn';
        referralCode?: string;
        referredBy?: string;
        referredByUid?: string;
        status?: 'active' | 'suspended' | 'flagged';
        role?: 'user';
        emailVerified?: boolean;
        createdAt?: string;
        updatedAt?: string;
      }>;
      recharges: Array<Record<string, unknown>>;
      giftCards: Array<Record<string, unknown>>;
      giftRedemptions: Array<Record<string, unknown>>;
      campaigns: Array<Record<string, unknown>>;
      auditLogs: Array<Record<string, unknown>>;
      notifications: Array<Record<string, unknown>>;
    }>('/api/admin/overview', { method: 'GET' }),
  configureAdminRewards: (payload: {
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
    minRedemptionPoints_x100?: number;
    dailyEarnCapPoints_x100?: number;
    conversionRateBdtPer100Pts: number;
    campaignToggles: CampaignToggles;
    socialPlatforms?: unknown[];
  }) =>
    requestWorkers<{ message: string }>('/api/admin/rewards/configure', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAdminAnalytics: () =>
    requestWorkers<{
      totalIssuedPoints_x100: number;
      breakdown_x100: Record<string, number>;
      quizAttempts: QuizAttempt[];
      adRecords: AdRewardRecord[];
      referrals: ReferralRecord[];
      socialSubmissions: SocialVideoSubmission[];
      socialSnapshots: SocialViewSnapshot[];
      fraudAlerts: FraudAlert[];
    }>('/api/admin/analytics', { method: 'GET' }),
  addAdminQuiz: (payload: {
    id?: string;
    categoryId: string;
    difficulty: string;
    prompt: string;
    promptBn?: string;
    options: string[];
    optionsBn?: string[];
    points_x100: number;
    timeLimitSec: number;
    correctIndex: number;
  }) =>
    requestWorkers<{ questionId: string }>('/api/admin/quiz', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteAdminQuiz: (questionId: string) =>
    requestWorkers<{ questionId: string }>(`/api/admin/quiz/${encodeURIComponent(questionId)}`, {
      method: 'DELETE',
    }),
  adminProcessRecharge: (requestId: string, status: 'completed' | 'rejected', reference?: string, note?: string) =>
    requestWorkers<{ status: string }>(`/api/admin/redemptions/${encodeURIComponent(requestId)}/process`, {
      method: 'POST',
      body: JSON.stringify({ status, reference, note }),
    }),
  adminUpdateGiftCard: (
    giftCardId: string,
    payload: { stockCount: number; pointsRequired_x100: number; active: boolean }
  ) =>
    requestWorkers<{ ok: boolean }>(`/api/admin/gift-cards/${encodeURIComponent(giftCardId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminProcessGiftRedemption: (redemptionId: string, status: 'fulfilled' | 'rejected', reference?: string) =>
    requestWorkers<{ status: string }>(`/api/admin/gift-redemptions/${encodeURIComponent(redemptionId)}/process`, {
      method: 'POST',
      body: JSON.stringify({ status, reference }),
    }),
  adminAdjustUserPoints: (targetUid: string, deltaPoints_x100: number, reason: string) =>
    requestWorkers<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(targetUid)}/adjust-points`, {
      method: 'POST',
      body: JSON.stringify({ deltaPoints_x100, reason }),
    }),
  adminUpdateUserStatus: (targetUid: string, status: 'active' | 'suspended' | 'flagged') =>
    requestWorkers<{ status: string }>(`/api/admin/users/${encodeURIComponent(targetUid)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  adminResolveFraudAlert: (alertId: string, status: 'resolved' | 'dismissed') =>
    requestWorkers<{ status: string }>(`/api/admin/fraud/${encodeURIComponent(alertId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),
  adminSendNotification: (payload: {
    userId: string;
    title: string;
    titleBn?: string;
    body: string;
    bodyBn?: string;
    type?: 'reward' | 'redemption' | 'system' | 'security';
  }) =>
    requestWorkers<{ ok: boolean }>('/api/admin/notifications', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminSeedCatalog: (payload: {
    categories: unknown[];
    challenges: unknown[];
    giftCards: unknown[];
    videos: unknown[];
    leaderboard: unknown[];
    settings: unknown;
  }) =>
    requestWorkers<{ message: string }>('/api/admin/seed', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

