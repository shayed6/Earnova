import { auth } from '../lib/firebase';
import {
  AdRewardRecord,
  BusStandProgress,
  CampaignToggles,
  FraudAlert,
  GameCatalogItem,
  GameRewardLedgerEntry,
  GameSessionRecord,
  GameSettings,
  GameUserProgress,
  LeaderboardEntry,
  LiveTvAdvertisement,
  LiveTvAnalyticsSummary,
  LiveTvCategory,
  LiveTvChannel,
  LiveTvDeviceType,
  LiveTvGlobalSettings,
  LiveTvPlaybackEvent,
  LiveTvPlaybackEventType,
  LiveTvAdPlacementId,
  PublicVideoCampaign,
  QuizAttempt,
  ReferralRecord,
  SocialVideoSubmission,
  SocialViewSnapshot,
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

  const data = (await res.json()) as { ok?: boolean; error?: string } & T;
  if (!res.ok || data.ok === false) {
    if (res.status === 401) {
      throw new Error('SESSION_EXPIRED');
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

export interface GameSlicePayload {
  sessionId: string;
  sequence: number;
  idempotencyKey?: string;
  eventType?: 'move' | 'new_game' | 'win' | 'game_over' | 'heartbeat' | 'pause' | 'resume' | 'end';
  boardChanged?: boolean;
  scoreDelta?: number;
  score?: number;
  isVisible: boolean;
  isFocused: boolean;
  isPaused: boolean;
  isGameOver: boolean;
  isShowingAd?: boolean;
}

export interface GameSliceResponse {
  deduplicated?: boolean;
  session: GameSessionRecord;
  progress: GameUserProgress;
  pointsAwarded_x100000: number;
  completedMinutesAwarded: number;
  idlePaused: boolean;
  dailyCapReached?: boolean;
}

export const workersApi = {
  // Public Guest-Accessible Read / Entertainment Endpoints
  getLeaderboard: () =>
    requestWorkersPublic<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard', { method: 'GET' }),
  getPublicVideos: () =>
    requestWorkersPublic<{ videos: PublicVideoCampaign[] }>('/api/public/videos', { method: 'GET' }),
  fetchGamesCatalog: () =>
    requestWorkersPublic<{ games: GameCatalogItem[]; settings: GameSettings }>('/api/games/list', {
      method: 'GET',
    }),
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
    requestWorkers<{ uid: string }>('/api/auth/profile', {
      method: 'POST',
      body: JSON.stringify({ referralCode }),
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
    requestWorkers<{ streakCount: number; rewardPoints_x100000: number; message: string }>('/api/checkin/claim', {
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

  // Games Arcade Endpoints
  fetchGamesRewardsSummary: () =>
    requestWorkers<{
      settings: GameSettings;
      progress: GameUserProgress;
      games: GameCatalogItem[];
      recentLedger: GameRewardLedgerEntry[];
    }>('/api/games/rewards/summary', { method: 'GET' }),
  fetchGamesRewardsHistory: (limit = 25) =>
    requestWorkers<{ ledger: GameRewardLedgerEntry[]; sessions: GameSessionRecord[] }>(
      `/api/games/rewards/history?limit=${limit}`,
      { method: 'GET' }
    ),
  startGameSession: (gameId: string) =>
    requestWorkers<{
      session: GameSessionRecord;
      progress: GameUserProgress;
      settings: GameSettings;
      rewardsActive: boolean;
    }>('/api/games/session/start', {
      method: 'POST',
      body: JSON.stringify({ gameId }),
    }),
  sendGameEvent: (payload: GameSlicePayload) =>
    requestWorkers<GameSliceResponse>('/api/games/session/event', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  sendGameHeartbeat: (payload: GameSlicePayload) =>
    requestWorkers<GameSliceResponse>('/api/games/session/heartbeat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  pauseGameSession: (payload: GameSlicePayload) =>
    requestWorkers<GameSliceResponse>('/api/games/session/pause', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  resumeGameSession: (payload: GameSlicePayload) =>
    requestWorkers<GameSliceResponse>('/api/games/session/resume', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  endGameSession: (payload: GameSlicePayload) =>
    requestWorkers<GameSliceResponse>('/api/games/session/end', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  fetchBusStandProgress: () =>
    requestWorkers<{ progress: BusStandProgress }>('/api/games/bus-stand/progress', {
      method: 'GET',
    }),
  completeBusStandLevel: (payload: {
    level: number;
    moves: number;
    stars: 1 | 2 | 3;
    score: number;
  }) =>
    requestWorkers<{ progress: BusStandProgress }>('/api/games/bus-stand/progress/complete', {
      method: 'POST',
      body: JSON.stringify(payload),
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
      recharges: Array<Record<string, unknown>>;
      giftCards: Array<Record<string, unknown>>;
      giftRedemptions: Array<Record<string, unknown>>;
      campaigns: Array<Record<string, unknown>>;
      auditLogs: Array<Record<string, unknown>>;
      notifications: Array<Record<string, unknown>>;
    }>('/api/admin/overview', { method: 'GET' }),
  adminGetGamesOverview: () =>
    requestWorkers<{
      settings: GameSettings;
      catalog: GameCatalogItem[];
      sessions: GameSessionRecord[];
      ledger: GameRewardLedgerEntry[];
    }>('/api/admin/games/overview', { method: 'GET' }),
  adminSaveGameSettings: (payload: Partial<GameSettings>) =>
    requestWorkers<{ settings: GameSettings; message: string }>('/api/admin/games/settings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adminUpsertGameCatalog: (payload: Partial<GameCatalogItem> & { id: string }) =>
    requestWorkers<{ game: GameCatalogItem }>('/api/admin/games/catalog', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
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
    checkinWeeklyBonus_x100000: number;
    checkinMonthlyBonus_x100000: number;
    minRedemptionPoints_x100000?: number;
    dailyEarnCapPoints_x100000?: number;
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
      totalIssuedPoints_x100000: number;
      breakdown_x100000: Record<string, number>;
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
  adminProcessRecharge: (requestId: string, status: 'completed' | 'rejected', reference?: string, note?: string) =>
    requestWorkers<{ status: string }>(`/api/admin/redemptions/${encodeURIComponent(requestId)}/process`, {
      method: 'POST',
      body: JSON.stringify({ status, reference, note }),
    }),
  adminUpdateGiftCard: (
    giftCardId: string,
    payload: { stockCount: number; pointsRequired_x100000: number; active: boolean }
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
    giftCards: unknown[];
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
  adminUpdateTvAdvertisements: (advertisements: LiveTvAdvertisement[]) =>
    requestWorkers<{ advertisements: LiveTvAdvertisement[] }>('/api/admin/tv/advertisements', {
      method: 'PUT',
      body: JSON.stringify({ advertisements }),
    }),
};
