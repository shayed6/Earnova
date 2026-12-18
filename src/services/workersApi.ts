import { auth } from '../lib/firebase';
import {
  AdRewardRecord,
  CampaignToggles,
  CashWithdrawalRequest,
  DailyCheckin,
  FraudAlert,
  LeaderboardEntry,
  LiveTvAdPlacementId,
  LiveTvAdvertisement,
  LiveTvAnalyticsSummary,
  LiveTvCategory,
  LiveTvChannel,
  LiveTvDeviceType,
  LiveTvGlobalSettings,
  LiveTvPlaybackEvent,
  LiveTvPlaybackEventType,
  NotificationItem,
  PublicVideoCampaign,
  QuizAttempt,
  QuizCategory,
  QuizChallenge,
  QuizAdPlacementConfig,
  RechargeRequest,
  ReferralRecord,
  SocialVideoSubmission,
  SocialViewSnapshot,
  TelecomOperator,
  TvRewardLedgerEntry,
  TvRewardSummary,
  TvViewingSession,
  UserProfile,
  Wallet,
  WithdrawalMethodConfig,
} from '../types/rewards';

const DEFAULT_WORKERS_API_URL = 'https://earnova.quizze.workers.dev';

function resolveWorkersApiBase(): string {
  const configured = (import.meta.env?.VITE_WORKERS_API_URL || '').trim().replace(/\/$/, '');
  if (configured) return configured;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host === 'earnova.quizze.workers.dev') {
      return '';
    }
  }
  return DEFAULT_WORKERS_API_URL;
}

async function parseWorkersResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('WORKERS_NOT_MOUNTED');
  }

  const data = (await res.json()) as { ok?: boolean; error?: string; missing?: string[] } & T;
  if (!res.ok || data.ok === false) {
    if (res.status === 401) {
      throw new Error('SESSION_EXPIRED');
    }
    if (data.error === 'config_missing') {
      const missingList = Array.isArray(data.missing) ? data.missing.join(', ') : '';
      throw new Error(missingList ? `config_missing: ${missingList}` : 'config_missing');
    }
    if (res.status === 403) {
      throw new Error(data.error || 'UNAUTHORIZED_ACCESS');
    }
    if (res.status === 404) {
      throw new Error(data.error || 'ENDPOINT_NOT_FOUND');
    }
    throw new Error(data.error || `API request failed (${res.status})`);
  }
  return data;
}

async function requestWorkersPublic<T>(path: string, init: RequestInit = {}): Promise<T> {
  const apiBase = resolveWorkersApiBase();
  const res = await fetch(`${apiBase}${path}`, {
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
    throw new Error('SESSION_EXPIRED');
  }

  const apiBase = resolveWorkersApiBase();
  const sendWithToken = async (token: string) =>
    fetch(`${apiBase}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(init.headers || {}),
      },
    });

  let idToken = await user.getIdToken();
  let res = await sendWithToken(idToken);

  if (res.status === 401) {
    idToken = await user.getIdToken(true);
    res = await sendWithToken(idToken);
  }

  return parseWorkersResponse<T>(res);
}

async function fetchAdminMe(): Promise<{
  ok: boolean;
  isAdmin: boolean;
  authorized: boolean;
  authTime: number;
}> {
  try {
    const res = await requestWorkers<{
      ok: boolean;
      isAdmin?: boolean;
      authorized?: boolean;
      authTime: number;
    }>('/api/admin/me', { method: 'GET' });
    return {
      ok: Boolean(res.ok),
      isAdmin: Boolean(res.isAdmin ?? res.authorized),
      authorized: Boolean(res.authorized ?? res.isAdmin),
      authTime: res.authTime,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'ENDPOINT_NOT_FOUND') {
      const legacy = await requestWorkers<{
        ok: boolean;
        authorized: boolean;
        authTime: number;
      }>('/api/admin/session', { method: 'GET' });
      return {
        ok: Boolean(legacy.ok),
        isAdmin: Boolean(legacy.authorized),
        authorized: Boolean(legacy.authorized),
        authTime: legacy.authTime,
      };
    }
    throw err;
  }
}

export interface TvSlicePayload {
  sessionId: string;
  sequence: number;
  idempotencyKey?: string;
  isVisible: boolean;
  isFocused: boolean;
  isPlaying: boolean;
  isPaused: boolean;
  isShowingAd?: boolean;
  isBuffering?: boolean;
  hasError?: boolean;
}

export interface TvSliceResponse {
  deduplicated?: boolean;
  acceptedActiveSeconds: number;
  blocksAwarded: number;
  pointsAwarded_x100000: number;
  transactionId?: string;
  session: TvViewingSession;
  summary: TvRewardSummary;
}

export const workersApi = {
  // Public Guest-Accessible Read / Entertainment Endpoints
  getPublicCatalog: () =>
    requestWorkersPublic<{
      categories: QuizCategory[];
      challenges: QuizChallenge[];
      videos: PublicVideoCampaign[];
      leaderboard: LeaderboardEntry[];
      settings: Record<string, unknown>;
    }>('/api/public/catalog', { method: 'GET' }),
  getLeaderboard: () =>
    requestWorkersPublic<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard', { method: 'GET' }),
  getPublicVideos: () =>
    requestWorkersPublic<{ videos: PublicVideoCampaign[] }>('/api/public/videos', { method: 'GET' }),
  fetchLiveTvCatalog: (params?: { category?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.category && params.category !== 'all') qs.set('category', params.category);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestWorkersPublic<{
      channels: LiveTvChannel[];
      categories: LiveTvCategory[];
      advertisements: LiveTvAdvertisement[];
      settings: LiveTvGlobalSettings;
    }>(`/api/tv/channels${suffix}`, { method: 'GET' });
  },
  fetchLiveTvCategories: () =>
    requestWorkersPublic<{ categories: LiveTvCategory[]; settings: LiveTvGlobalSettings }>('/api/tv/categories', {
      method: 'GET',
    }),
  fetchLiveTvFeatured: () =>
    requestWorkersPublic<{ channels: LiveTvChannel[] }>('/api/tv/featured', { method: 'GET' }),
  fetchLiveTvChannelById: (channelId: string) =>
    requestWorkersPublic<{ channel: LiveTvChannel }>(`/api/tv/channels/${encodeURIComponent(channelId)}`, {
      method: 'GET',
    }),
  recordLiveTvEvent: (payload: {
    channelId: string;
    deviceType: LiveTvDeviceType;
    eventType: LiveTvPlaybackEventType;
    placementId?: LiveTvAdPlacementId;
    errorReason?: string;
    sessionId: string;
  }) =>
    requestWorkersPublic<{ eventId: string }>('/api/tv/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  checkGuestQuiz: (questionId: string, selectedIndex: number, durationMs: number) =>
    requestWorkersPublic<{
      isCorrect: boolean;
      correctIndex: number;
      pointsAwarded_x100000: number;
      guestMode: boolean;
      message: string;
    }>('/api/quiz/guest-check', {
      method: 'POST',
      body: JSON.stringify({ questionId, selectedIndex, durationMs }),
    }),

  // Authenticated Registered User Endpoints
  syncProfile: (referralCode?: string) =>
    requestWorkers<{ uid: string; user?: Record<string, unknown>; wallet?: Wallet }>('/api/auth/profile', {
      method: 'POST',
      body: JSON.stringify({ referralCode }),
    }),
  updateProfile: (updates: Partial<Pick<UserProfile, 'displayName' | 'phone' | 'country' | 'language'>>) =>
    requestWorkers<{ user: Record<string, unknown> }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),
  getDashboard: () =>
    requestWorkers<{
      user: Record<string, unknown> | null;
      wallet: Wallet | null;
      transactions: Array<Record<string, unknown>>;
      quizAttempts: QuizAttempt[];
      checkins: DailyCheckin[];
      referrals: ReferralRecord[];
      myReferralRecord: ReferralRecord | null;
      socialVideos: SocialVideoSubmission[];
      recharges: RechargeRequest[];
      withdrawals: CashWithdrawalRequest[];
      adRewardRecords: AdRewardRecord[];
      notifications: NotificationItem[];
      settings: Record<string, unknown>;
      adStatus: {
        providerConfigured: boolean;
        providerAvailable?: boolean;
        campaignEnabled: boolean;
        dailyLimitReached?: boolean;
        rewardPerVideo_x100000: number;
        dailyLimit: number;
        dailyMaxPoints_x100000: number;
        videosCompletedToday: number;
        remainingVideosToday: number;
        pointsEarnedToday_x100000: number;
        dhakaDate: string;
        resetNotice: string;
      };
      tvRewardsSummary: TvRewardSummary;
    }>('/api/dashboard', { method: 'GET' }),
  markNotificationRead: (notificationId: string) =>
    requestWorkers<{ notificationId: string }>(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'POST',
    }),
  submitQuiz: (questionId: string, selectedIndex: number, durationMs: number) =>
    requestWorkers<{
      isCorrect: boolean;
      correctIndex?: number;
      pointsAwarded_x100000: number;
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
      rewardPerVideo_x100000: number;
      dailyLimit: number;
      dailyMaxPoints_x100000: number;
      videosCompletedToday: number;
      remainingVideosToday: number;
      pointsEarnedToday_x100000: number;
      dhakaDate: string;
      resetNotice: string;
    }>('/api/ads/status', { method: 'GET' }),
  preflightRewardAd: () =>
    requestWorkers<{
      canLaunchAd: boolean;
      placementId: string;
      dhakaDate: string;
      remainingVideosToday: number;
      rewardPerVideo_x100000: number;
      pointsCreditedOnPreflight_x100000: number;
      requiresSsvCallback: boolean;
    }>('/api/ads/preflight', { method: 'POST' }),
  claimCheckin: () =>
    requestWorkers<{
      streakCount: number;
      rewardPoints_x100000: number;
      pointsAwarded_x100000?: number;
      deduplicated?: boolean;
      alreadyClaimed?: boolean;
      message: string;
    }>('/api/checkin/claim', {
      method: 'POST',
    }),
  getReferrals: () =>
    requestWorkers<{
      referrals: ReferralRecord[];
      myReferralDoc: ReferralRecord | null;
      rewardPoints_x100000: number;
      qualificationThreshold_x100000: number;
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
      pointsAwarded_x100000?: number;
      remainderViews?: number;
      message: string;
    }>('/api/social/sync', {
      method: 'POST',
      body: JSON.stringify({ submissionId }),
    }),

  // Live TV Active Watch Rewards Endpoints
  getTvRewardsSummary: () =>
    requestWorkers<{ summary: TvRewardSummary }>('/api/tv/rewards/summary', { method: 'GET' }),
  getTvRewardsHistory: (limit = 25) =>
    requestWorkers<{ ledger: TvRewardLedgerEntry[]; sessions: TvViewingSession[] }>(
      `/api/tv/rewards/history?limit=${limit}`,
      { method: 'GET' }
    ),
  startTvSession: (channelId: string, deviceType: LiveTvDeviceType = 'desktop') =>
    requestWorkers<{ session: TvViewingSession; summary: TvRewardSummary }>('/api/tv/session/start', {
      method: 'POST',
      body: JSON.stringify({ channelId, deviceType }),
    }),
  sendTvSessionSlice: (
    action: 'heartbeat' | 'pause' | 'resume' | 'end',
    payload: TvSlicePayload
  ) =>
    requestWorkers<TvSliceResponse>(`/api/tv/session/${action}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Redemptions: Mobile Recharge (>= 10,000 pts) & Cash Withdrawal (>= 100,000 pts)
  requestRecharge: (operator: TelecomOperator, phoneNumber: string, amountBdt: number, idempotencyKey?: string) =>
    requestWorkers<{ requestId: string; recharge: RechargeRequest; message: string }>('/api/redeem', {
      method: 'POST',
      body: JSON.stringify({ kind: 'recharge', operator, phoneNumber, amountBdt, idempotencyKey }),
    }),
  submitCashWithdrawal: (payload: {
    methodId: 'bkash' | 'nagad';
    accountNumber: string;
    pointsToRedeem?: number;
    amountBdt?: number;
    idempotencyKey?: string;
  }) =>
    requestWorkers<{ withdrawalId: string; withdrawal: CashWithdrawalRequest; message: string }>('/api/withdraw', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getWithdrawals: () =>
    requestWorkers<{ withdrawals: CashWithdrawalRequest[] }>('/api/withdrawals', { method: 'GET' }),

  // Single-Owner Private Admin Endpoints
  getAdminMe: fetchAdminMe,
  verifyAdminSession: fetchAdminMe,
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
      recharges: RechargeRequest[];
      withdrawals: CashWithdrawalRequest[];
      campaigns: Array<Record<string, unknown>>;
      auditLogs: Array<Record<string, unknown>>;
      notifications: Array<Record<string, unknown>>;
    }>('/api/admin/overview', { method: 'GET' }),
  configureAdminRewards: (payload: {
    quizPointsPerCorrect_x100000: number;
    dailyQuizLimit: number;
    adPointsPerCompletion_x100000: number;
    dailyAdLimit: number;
    adDailyMaxPoints_x100000: number;
    referralRewardPoints_x100000: number;
    referralQualificationThreshold_x100000: number;
    socialPointsPer500Views_x100000: number;
    checkinDailyPoints_x100000: number;
    minRedemptionPoints_x100000?: number;
    dailyEarnCapPoints_x100000?: number;
    conversionRateBdtPer100Pts: number;
    rechargeEnabled?: boolean;
    minRechargePoints_x100000?: number;
    enabledRechargeOperators?: TelecomOperator[];
    withdrawalEnabled?: boolean;
    minWithdrawalPoints_x100000?: number;
    withdrawalMethods?: WithdrawalMethodConfig[];
    quizAdEveryQuestions?: number;
    quizAdPlacement?: QuizAdPlacementConfig | null;
    campaignToggles: CampaignToggles;
    socialPlatforms?: unknown[];
  }) =>
    requestWorkers<{ message: string }>('/api/admin/rewards/configure', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAdminAnalytics: () =>
    requestWorkers<{
      totalIssuedPoints_x100000: number;
      breakdown_x100000: Record<string, number>;
      quizAttempts: QuizAttempt[];
      adRecords: AdRewardRecord[];
      referrals: ReferralRecord[];
      socialSubmissions: SocialVideoSubmission[];
      socialSnapshots: SocialViewSnapshot[];
      fraudAlerts: FraudAlert[];
      tvLedger?: TvRewardLedgerEntry[];
    }>('/api/admin/analytics', { method: 'GET' }),
  addAdminQuiz: (payload: {
    id?: string;
    categoryId: string;
    difficulty: string;
    prompt: string;
    promptBn?: string;
    options: string[];
    optionsBn?: string[];
    points_x100000: number;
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
  adminProcessRecharge: (
    requestId: string,
    status: 'processing' | 'completed' | 'rejected',
    reference?: string,
    note?: string
  ) =>
    requestWorkers<{ status: string; recharge?: RechargeRequest }>(
      `/api/admin/redemptions/${encodeURIComponent(requestId)}/process`,
      {
        method: 'POST',
        body: JSON.stringify({ status, reference, note }),
      }
    ),
  processAdminWithdrawal: (
    withdrawalId: string,
    status: 'processing' | 'completed' | 'rejected',
    reference?: string,
    note?: string
  ) =>
    requestWorkers<{ status: string; withdrawal?: CashWithdrawalRequest }>(
      `/api/admin/withdrawals/${encodeURIComponent(withdrawalId)}/process`,
      {
        method: 'POST',
        body: JSON.stringify({ status, reference, note }),
      }
    ),
  adminAdjustUserPoints: (targetUid: string, deltaPoints_x100000: number, reason: string) =>
    requestWorkers<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(targetUid)}/adjust-points`, {
      method: 'POST',
      body: JSON.stringify({ deltaPoints_x100000, reason }),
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
    videos: unknown[];
    leaderboard: unknown[];
    settings: unknown;
  }) =>
    requestWorkers<{ message: string }>('/api/admin/seed', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Single-Owner Private Admin Live TV Endpoints
  adminGetTvOverview: () =>
    requestWorkers<{
      channels: LiveTvChannel[];
      categories: LiveTvCategory[];
      advertisements: LiveTvAdvertisement[];
      settings: LiveTvGlobalSettings;
      analytics: LiveTvAnalyticsSummary;
      recentEvents: LiveTvPlaybackEvent[];
      recentSessions: TvViewingSession[];
      recentRewardLedger: TvRewardLedgerEntry[];
    }>('/api/admin/tv/overview', { method: 'GET' }),
  adminCreateTvChannel: (payload: Partial<LiveTvChannel>) =>
    requestWorkers<{ channel: LiveTvChannel }>('/api/admin/tv/channels', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpdateTvChannel: (channelId: string, payload: Partial<LiveTvChannel>) =>
    requestWorkers<{ channel: LiveTvChannel }>(`/api/admin/tv/channels/${encodeURIComponent(channelId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  adminDeleteTvChannel: (channelId: string) =>
    requestWorkers<{ channelId: string }>(`/api/admin/tv/channels/${encodeURIComponent(channelId)}`, {
      method: 'DELETE',
    }),
  adminVerifyTvChannel: (channelId: string) =>
    requestWorkers<{
      channel: LiveTvChannel;
      reachable: boolean;
      httpStatus: number | null;
      note: string;
    }>(`/api/admin/tv/channels/${encodeURIComponent(channelId)}/verify`, {
      method: 'POST',
    }),
  adminUpdateTvSettings: (payload: Partial<LiveTvGlobalSettings>) =>
    requestWorkers<{ settings: LiveTvGlobalSettings }>('/api/admin/tv/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateAdminTvRewardSettings: (payload: {
    rewardEnabled?: boolean;
    dailyActiveLimitMinutes?: number;
    rewardPointsPerBlock_x100000?: number;
    eligibleSecondsPerBlock?: number;
  }) =>
    requestWorkers<{ settings: LiveTvGlobalSettings }>('/api/admin/tv/reward-settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  adminUpdateTvAdvertisements: (advertisements: LiveTvAdvertisement[]) =>
    requestWorkers<{ advertisements: LiveTvAdvertisement[] }>('/api/admin/tv/advertisements', {
      method: 'PUT',
      body: JSON.stringify({ advertisements }),
    }),
};
