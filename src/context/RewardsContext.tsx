import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  AccessPermissions,
  AppMode,
  getAccessPermissions,
} from '../lib/accessControl';
import { GameSlicePayload, GameSliceResponse, workersApi } from '../services/workersApi';
import { useLanguage } from './LanguageContext';
import {
  AdminAuditLog,
  AdRewardRecord,
  AdStatusSummary,
  AppSettings,
  BusStandProgress,
  DailyCheckin,
  FraudAlert,
  GameCatalogItem,
  GameRewardLedgerEntry,
  GameSessionRecord,
  GameSettings,
  GameUserProgress,
  GiftCardProduct,
  GiftCardRedemption,
  LeaderboardEntry,
  NotificationItem,
  PublicVideoCampaign,
  QuizAttempt,
  QuizCategory,
  QuizChallenge,
  QuizDifficulty,
  RechargeRequest,
  ReferralRecord,
  RewardCampaign,
  SocialVideoSubmission,
  SocialViewSnapshot,
  TelecomOperator,
  UserProfile,
  Wallet,
  WalletTransaction,
} from '../types/rewards';
import { EMPTY_BUS_STAND_PROGRESS } from '../games/busStand/busStandEngine';
import {
  EMPTY_GAME_PROGRESS,
  EMPTY_WALLET,
  getDhakaDateString,
  INITIAL_APP_SETTINGS,
  INITIAL_CAMPAIGNS,
  INITIAL_GAME_SETTINGS,
  INITIAL_GAMES_CATALOG,
  INITIAL_GIFT_CARDS,
  INITIAL_LEADERBOARD,
  INITIAL_PUBLIC_VIDEOS,
  INITIAL_QUIZ_CATEGORIES,
  INITIAL_QUIZ_CHALLENGES,
  SANDBOX_AD_RECORDS,
  SANDBOX_AUDIT_LOGS,
  SANDBOX_CHECKINS,
  SANDBOX_FRAUD_ALERTS,
  SANDBOX_GAME_LEDGER,
  SANDBOX_GAME_PROGRESS,
  SANDBOX_GIFT_REDEMPTIONS,
  SANDBOX_NOTIFICATIONS,
  SANDBOX_QUIZ_ATTEMPTS,
  SANDBOX_RECHARGES,
  SANDBOX_REFERRALS,
  SANDBOX_SOCIAL_SNAPSHOTS,
  SANDBOX_SOCIAL_VIDEOS,
  SANDBOX_TRANSACTIONS,
  SANDBOX_USER,
  SANDBOX_WALLET,
} from '../data/mockSandbox';
import {
  bdtToRequiredPointsX100000,
  calculateGameMinuteRewards,
  CONFIRMED_REWARDS_X100000,
  formatPointsX100000,
  readPointsUnits,
  resolveEffectiveBdtPer100Pts,
} from '../utils/points';
import { calculateSocialViewRewards, parseSocialVideoUrl } from '../utils/socialParser';

export type { AppMode } from '../lib/accessControl';

interface ActionResult {
  ok: boolean;
  message: string;
}

export interface ConversionPromptState {
  open: boolean;
  targetPath: string;
  featureLabel: string;
}

export interface AuthModalState {
  open: boolean;
  tab: 'login' | 'register' | 'forgot';
  redirectPath: string | null;
}

export interface AdminAnalyticsSummary {
  totalIssuedPoints_x100000: number;
  breakdown_x100000: Record<string, number>;
}

interface RewardsContextValue {
  mode: AppMode;
  permissions: AccessPermissions;
  authReady: boolean;
  authChecking: boolean;
  adminVerificationError: string | null;
  firebaseUser: FirebaseUser | null;
  user: UserProfile | null;
  wallet: Wallet;
  transactions: WalletTransaction[];
  settings: AppSettings;
  categories: QuizCategory[];
  challenges: QuizChallenge[];
  publicVideos: PublicVideoCampaign[];
  quizAttempts: QuizAttempt[];
  checkins: DailyCheckin[];
  referrals: ReferralRecord[];
  myReferralRecord: ReferralRecord | null;
  socialVideos: SocialVideoSubmission[];
  socialSnapshots: SocialViewSnapshot[];
  adRewardRecords: AdRewardRecord[];
  adStatus: AdStatusSummary;
  gamesCatalog: GameCatalogItem[];
  gameSettings: GameSettings;
  gameProgress: GameUserProgress;
  gameLedger: GameRewardLedgerEntry[];
  busStandProgress: BusStandProgress;
  adminGameSessions: GameSessionRecord[];
  recharges: RechargeRequest[];
  giftCards: GiftCardProduct[];
  giftRedemptions: GiftCardRedemption[];
  campaigns: RewardCampaign[];
  fraudAlerts: FraudAlert[];
  notifications: NotificationItem[];
  leaderboard: LeaderboardEntry[];
  auditLogs: AdminAuditLog[];
  adminAnalytics: AdminAnalyticsSummary;
  adminUsersList: UserProfile[];
  adminSessionAuthTime: number | null;
  busyAction: string | null;
  lastError: string | null;
  clearError: () => void;

  // Guest Conversion & Auth Modal State
  conversionPrompt: ConversionPromptState;
  authModal: AuthModalState;
  pendingRedirectPath: string | null;
  requireAuthOrPrompt: (targetPath: string, featureLabel?: string) => boolean;
  openAuthModal: (tab?: 'login' | 'register' | 'forgot', redirectPath?: string | null) => void;
  closeConversionModal: () => void;
  closeAuthModal: () => void;
  consumeRedirectPath: () => string | null;

  // Auth Actions
  enterSandbox: (asAdmin?: boolean) => void;
  exitToAuth: () => Promise<void>;
  signInWithGoogle: () => Promise<ActionResult>;
  loginWithEmail: (email: string, password: string) => Promise<ActionResult>;
  registerWithEmail: (name: string, email: string, password: string, referralCode?: string) => Promise<ActionResult>;
  sendResetPassword: (email: string) => Promise<ActionResult>;
  resendVerificationEmail: () => Promise<ActionResult>;
  reauthenticateAdmin: (password?: string) => Promise<ActionResult>;

  // Guest & User Actions
  checkGuestQuizAnswer: (
    questionId: string,
    selectedIndex: number,
    durationMs: number
  ) => Promise<ActionResult & { isCorrect?: boolean; correctIndex?: number }>;
  updateUserProfileData: (updates: Partial<Pick<UserProfile, 'displayName' | 'phone' | 'country' | 'language'>>) => Promise<ActionResult>;
  submitQuizAnswer: (
    questionId: string,
    selectedIndex: number,
    durationMs: number
  ) => Promise<ActionResult & { isCorrect?: boolean; correctIndex?: number; awarded_x100000?: number }>;
  claimDailyCheckin: () => Promise<ActionResult>;
  preflightRewardAd: () => Promise<ActionResult & { placementId?: string }>;
  registerReferralCode: (referralCode: string) => Promise<ActionResult>;
  submitSocialVideoUrl: (url: string) => Promise<ActionResult & { submission?: SocialVideoSubmission }>;
  syncSocialVideo: (submissionId: string) => Promise<ActionResult>;
  loadSocialFeedPage: (params?: {
    cursor?: string | null;
    limit?: number;
    seenKeys?: string[];
  }) => Promise<{ items: SocialVideoSubmission[]; hasMore: boolean; nextCursor: string | null }>;

  // Games Actions
  refreshGamesSummary: () => Promise<void>;
  refreshBusStandProgress: () => Promise<void>;
  completeBusStandLevel: (payload: {
    level: number;
    moves: number;
    stars: 1 | 2 | 3;
    score: number;
  }) => Promise<void>;
  startGameSession: (
    gameId: string
  ) => Promise<{ ok: boolean; session?: GameSessionRecord; rewardsActive?: boolean; message?: string }>;
  sendGameSlice: (
    action: 'event' | 'heartbeat' | 'pause' | 'resume' | 'end',
    payload: GameSlicePayload
  ) => Promise<(GameSliceResponse & { ok: true }) | { ok: false; message: string }>;

  requestMobileRecharge: (operator: TelecomOperator, phoneNumber: string, amountBdt: number) => Promise<ActionResult>;
  requestGiftCardRedemption: (giftCardId: string) => Promise<ActionResult>;
  markNotificationRead: (notificationId: string) => Promise<void>;

  // Admin Actions
  adminSaveSettings: (next: AppSettings) => Promise<ActionResult>;
  adminUpdateGameSettings: (next: Partial<GameSettings>) => Promise<ActionResult>;
  adminUpsertGameCatalog: (game: Partial<GameCatalogItem> & { id: string }) => Promise<ActionResult>;
  adminAddQuizChallenge: (challenge: Omit<QuizChallenge, 'id'> & { correctIndex: number }) => Promise<ActionResult>;
  adminDeleteQuizChallenge: (questionId: string) => Promise<ActionResult>;
  adminProcessRecharge: (requestId: string, status: 'completed' | 'rejected', reference?: string, note?: string) => Promise<ActionResult>;
  adminProcessGiftRedemption: (redemptionId: string, status: 'fulfilled' | 'rejected', reference?: string) => Promise<ActionResult>;
  adminUpdateGiftCardStock: (giftCardId: string, stockCount: number, pointsRequired_x100000: number, active: boolean) => Promise<ActionResult>;
  adminAdjustUserPoints: (targetUid: string, deltaPoints_x100000: number, reason: string) => Promise<ActionResult>;
  adminUpdateUserStatus: (targetUid: string, status: 'active' | 'suspended' | 'flagged') => Promise<ActionResult>;
  adminResolveFraudAlert: (alertId: string, status: 'resolved' | 'dismissed') => Promise<ActionResult>;
  adminSendNotification: (payload: {
    userId: string;
    title: string;
    body: string;
    type?: 'reward' | 'redemption' | 'system' | 'security';
  }) => Promise<ActionResult>;
  adminSeedInitialData: () => Promise<ActionResult>;
}

const RewardsContext = createContext<RewardsContextValue | undefined>(undefined);

function generateReferralCode(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `RW${clean.slice(0, 6).padEnd(6, 'X')}`;
}

function normalizeSettings(raw?: Record<string, unknown> | Partial<AppSettings>): AppSettings {
  const r = (raw || {}) as Record<string, unknown>;
  const getSettingVal = (v2Key: string, legacyKey: string, fallback: number) => {
    const val = readPointsUnits(r, v2Key, legacyKey);
    return val > 0 || (r[v2Key] !== undefined && Number(r[v2Key]) === 0) ? val : fallback;
  };
  const toggles = (r.campaignToggles as Partial<AppSettings['campaignToggles']> | undefined) || {};
  return {
    ...INITIAL_APP_SETTINGS,
    ...(raw as Partial<AppSettings>),
    minRedemptionPoints_x100000: getSettingVal(
      'minRedemptionPoints_x100000',
      'minRedemptionPoints_x100',
      INITIAL_APP_SETTINGS.minRedemptionPoints_x100000
    ),
    maxDailyRedemptionPoints_x100000: getSettingVal(
      'maxDailyRedemptionPoints_x100000',
      'maxDailyRedemptionPoints_x100',
      INITIAL_APP_SETTINGS.maxDailyRedemptionPoints_x100000
    ),
    dailyEarnCapPoints_x100000: getSettingVal(
      'dailyEarnCapPoints_x100000',
      'dailyEarnCapPoints_x100',
      INITIAL_APP_SETTINGS.dailyEarnCapPoints_x100000
    ),
    quizPointsPerCorrect_x100000: getSettingVal(
      'quizPointsPerCorrect_x100000',
      'quizPointsPerCorrect_x100',
      INITIAL_APP_SETTINGS.quizPointsPerCorrect_x100000
    ),
    adPointsPerCompletion_x100000: getSettingVal(
      'adPointsPerCompletion_x100000',
      'adPointsPerCompletion_x100',
      INITIAL_APP_SETTINGS.adPointsPerCompletion_x100000
    ),
    adDailyMaxPoints_x100000: getSettingVal(
      'adDailyMaxPoints_x100000',
      'adDailyMaxPoints_x100',
      INITIAL_APP_SETTINGS.adDailyMaxPoints_x100000
    ),
    checkinDailyPoints_x100000: getSettingVal(
      'checkinDailyPoints_x100000',
      'checkinDailyPoints_x100',
      INITIAL_APP_SETTINGS.checkinDailyPoints_x100000
    ),
    checkinWeeklyBonus_x100000: getSettingVal(
      'checkinWeeklyBonus_x100000',
      'checkinWeeklyBonus_x100',
      INITIAL_APP_SETTINGS.checkinWeeklyBonus_x100000
    ),
    checkinMonthlyBonus_x100000: getSettingVal(
      'checkinMonthlyBonus_x100000',
      'checkinMonthlyBonus_x100',
      INITIAL_APP_SETTINGS.checkinMonthlyBonus_x100000
    ),
    referralRewardPoints_x100000: getSettingVal(
      'referralRewardPoints_x100000',
      'referralRewardPoints_x100',
      INITIAL_APP_SETTINGS.referralRewardPoints_x100000
    ),
    referralQualificationThreshold_x100000: getSettingVal(
      'referralQualificationThreshold_x100000',
      'referralQualificationThreshold_x100',
      INITIAL_APP_SETTINGS.referralQualificationThreshold_x100000
    ),
    socialPointsPer500Views_x100000: getSettingVal(
      'socialPointsPer500Views_x100000',
      'socialPointsPer500Views_x100',
      INITIAL_APP_SETTINGS.socialPointsPer500Views_x100000
    ),
    conversionRateBdtPer100Pts: resolveEffectiveBdtPer100Pts(
      typeof r.conversionRateBdtPer100Pts === 'number' ? r.conversionRateBdtPer100Pts : undefined,
      r.conversionRateV2
    ),
    campaignToggles: {
      ...INITIAL_APP_SETTINGS.campaignToggles,
      ...toggles,
    },
    socialPlatforms:
      (raw as Partial<AppSettings>)?.socialPlatforms || INITIAL_APP_SETTINGS.socialPlatforms,
  };
}

function normalizeGameSettings(raw?: Partial<GameSettings> | null): GameSettings {
  if (!raw) return { ...INITIAL_GAME_SETTINGS };
  const rewardPerActiveMinute_x100000 = Math.max(
    0,
    Math.trunc(Number(raw.rewardPerActiveMinute_x100000 ?? CONFIRMED_REWARDS_X100000.GAME_PER_ACTIVE_MINUTE))
  );
  const dailyActiveLimitMinutes = Math.max(
    1,
    Math.trunc(Number(raw.dailyActiveLimitMinutes ?? CONFIRMED_REWARDS_X100000.GAME_DAILY_ACTIVE_MINUTES_LIMIT))
  );
  return {
    rewardEnabled: raw.rewardEnabled !== false,
    rewardPerActiveMinute_x100000,
    dailyActiveLimitMinutes,
    dailyActiveLimitSeconds: dailyActiveLimitMinutes * 60,
    dailyMaxPoints_x100000: dailyActiveLimitMinutes * rewardPerActiveMinute_x100000,
    advertisementEnabled: raw.advertisementEnabled === true,
    adProviderLabel: raw.adProviderLabel || INITIAL_GAME_SETTINGS.adProviderLabel,
    updatedAt: raw.updatedAt || INITIAL_GAME_SETTINGS.updatedAt,
  };
}

export const RewardsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useLanguage();

  const [mode, setMode] = useState<AppMode>('guest');
  const [authReady, setAuthReady] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [adminVerificationError, setAdminVerificationError] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [wallet, setWallet] = useState<Wallet>(EMPTY_WALLET);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_APP_SETTINGS);
  const [categories, setCategories] = useState<QuizCategory[]>(INITIAL_QUIZ_CATEGORIES);
  const [challenges, setChallenges] = useState<QuizChallenge[]>(INITIAL_QUIZ_CHALLENGES);
  const [publicVideos, setPublicVideos] = useState<PublicVideoCampaign[]>(INITIAL_PUBLIC_VIDEOS);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [checkins, setCheckins] = useState<DailyCheckin[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [myReferralRecord, setMyReferralRecord] = useState<ReferralRecord | null>(null);
  const [socialVideos, setSocialVideos] = useState<SocialVideoSubmission[]>([]);
  const [socialSnapshots, setSocialSnapshots] = useState<SocialViewSnapshot[]>([]);
  const [adRewardRecords, setAdRewardRecords] = useState<AdRewardRecord[]>([]);
  const [remoteAdStatus, setRemoteAdStatus] = useState<AdStatusSummary | null>(null);

  // Games Arcade State
  const [gamesCatalog, setGamesCatalog] = useState<GameCatalogItem[]>(INITIAL_GAMES_CATALOG);
  const [gameSettings, setGameSettings] = useState<GameSettings>(INITIAL_GAME_SETTINGS);
  const [gameProgress, setGameProgress] = useState<GameUserProgress>(EMPTY_GAME_PROGRESS);
  const [gameLedger, setGameLedger] = useState<GameRewardLedgerEntry[]>([]);
  const [busStandProgress, setBusStandProgress] = useState<BusStandProgress>(EMPTY_BUS_STAND_PROGRESS);
  const [adminGameSessions, setAdminGameSessions] = useState<GameSessionRecord[]>([]);
  const sandboxGameStateRef = useRef<{
    session: GameSessionRecord | null;
    lastAccountedMs: number;
    lastInteractionMs: number;
  }>({ session: null, lastAccountedMs: 0, lastInteractionMs: 0 });

  const [recharges, setRecharges] = useState<RechargeRequest[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCardProduct[]>(INITIAL_GIFT_CARDS);
  const [giftRedemptions, setGiftRedemptions] = useState<GiftCardRedemption[]>([]);
  const [campaigns, setCampaigns] = useState<RewardCampaign[]>(INITIAL_CAMPAIGNS);
  const [fraudAlerts, setFraudAlerts] = useState<FraudAlert[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(INITIAL_LEADERBOARD);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [remoteAnalytics, setRemoteAnalytics] = useState<AdminAnalyticsSummary | null>(null);
  const [adminUsersList, setAdminUsersList] = useState<UserProfile[]>([]);
  const [adminSessionAuthTime, setAdminSessionAuthTime] = useState<number | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const [conversionPrompt, setConversionPrompt] = useState<ConversionPromptState>({
    open: false,
    targetPath: '/dashboard',
    featureLabel: '',
  });
  const [authModal, setAuthModal] = useState<AuthModalState>({
    open: false,
    tab: 'login',
    redirectPath: null,
  });
  const [pendingRedirectPath, setPendingRedirectPath] = useState<string | null>(null);

  const permissions = getAccessPermissions(mode, user);

  const clearError = () => setLastError(null);

  const adStatus = useMemo<AdStatusSummary>(() => {
    if (mode === 'firebase' && remoteAdStatus) {
      return remoteAdStatus;
    }
    const dhakaToday = getDhakaDateString();
    const completedToday =
      wallet.rewardedVideoDate === dhakaToday ? Number(wallet.rewardedVideosToday ?? 0) : 0;
    const remainingToday = Math.max(0, settings.dailyAdLimit - completedToday);
    const pointsEarnedToday_x100000 = Math.min(
      settings.adDailyMaxPoints_x100000,
      completedToday * settings.adPointsPerCompletion_x100000
    );
    return {
      completedToday,
      remainingToday,
      pointsEarnedToday_x100000,
      dailyLimit: settings.dailyAdLimit,
      dailyMaxPoints_x100000: settings.adDailyMaxPoints_x100000,
      rewardPerAd_x100000: settings.adPointsPerCompletion_x100000,
      dhakaDate: dhakaToday,
      resetTimezone: 'Asia/Dhaka',
      providerConfigured: settings.adProviderConfigured,
      providerName: settings.adProviderName,
      campaignEnabled: settings.campaignToggles.ads,
    };
  }, [mode, remoteAdStatus, settings, wallet.rewardedVideoDate, wallet.rewardedVideosToday]);

  const adminAnalytics = useMemo<AdminAnalyticsSummary>(() => {
    if (mode === 'firebase' && remoteAnalytics) {
      return remoteAnalytics;
    }
    const breakdown_x100000: Record<string, number> = {
      QUIZ_REWARD: 0,
      REWARD_VIDEO: 0,
      REFERRAL_REWARD: 0,
      SOCIAL_VIDEO_REWARD: 0,
      DAILY_CHECKIN: 0,
      GAME_REWARD: 0,
      ADMIN_ADJUSTMENT: 0,
    };
    let totalIssuedPoints_x100000 = 0;
    for (const tx of transactions) {
      if (tx.points_x100000 > 0 && tx.type !== 'REDEMPTION') {
        totalIssuedPoints_x100000 += tx.points_x100000;
        breakdown_x100000[tx.type] = (breakdown_x100000[tx.type] || 0) + tx.points_x100000;
      }
    }
    return { totalIssuedPoints_x100000, breakdown_x100000 };
  }, [mode, remoteAnalytics, transactions]);

  const mapServerError = useCallback(
    (raw: string): string => {
      if (raw.includes('SESSION_EXPIRED') || raw.includes('Token expired') || raw.includes('auth/user-token-expired')) {
        return t.errors.sessionExpired;
      }
      if (raw.includes('QUOTA') || raw.includes('Quota exceeded')) {
        return t.errors.quotaExceeded;
      }
      if (raw.includes('DUPLICATE_QUIZ_ATTEMPT') || raw.includes('ALREADY_EXISTS')) {
        return t.errors.duplicateQuiz;
      }
      if (raw.includes('DAILY_AD_LIMIT_REACHED')) {
        return 'Daily Reward Video cap reached (max 5 videos / 25 pts per Asia/Dhaka day).';
      }
      if (raw.includes('SELF_REFERRAL_NOT_ALLOWED')) {
        return 'Self-referral is blocked.';
      }
      if (raw.includes('REFERRAL_LOOP_DETECTED')) {
        return 'Circular referral loops are not permitted.';
      }
      if (raw.includes('DUPLICATE_SOCIAL_VIDEO')) {
        return 'Duplicate video URL blocked. This video is already registered.';
      }
      if (raw.includes('CAMPAIGN_DISABLED')) {
        return 'This reward campaign is currently paused by Admin.';
      }
      if (raw.includes('REAUTH_REQUIRED')) {
        return 'REAUTH_REQUIRED: Please re-authenticate your session before modifying sensitive settings or user balances.';
      }
      if (raw.includes('UNAUTHORIZED_ACCESS') || raw.includes('Forbidden')) {
        return t.errors.unauthorized;
      }
      if (raw.includes('WORKERS_NOT_MOUNTED')) {
        return t.errors.workersNotMounted;
      }
      if (raw.includes('Failed to fetch') || raw.includes('NetworkError')) {
        return t.errors.networkError;
      }
      return raw;
    },
    [t]
  );

  const resetPersonalStateForGuest = useCallback(() => {
    setUser(null);
    setWallet({ ...EMPTY_WALLET, lastEarnedDate: getDhakaDateString(), rewardedVideoDate: getDhakaDateString() });
    setTransactions([]);
    setQuizAttempts([]);
    setCheckins([]);
    setReferrals([]);
    setMyReferralRecord(null);
    setSocialVideos([]);
    setSocialSnapshots([]);
    setAdRewardRecords([]);
    setRemoteAdStatus(null);
    setGameProgress({ ...EMPTY_GAME_PROGRESS, dhakaDate: getDhakaDateString() });
    setGameLedger([]);
    setBusStandProgress({ ...EMPTY_BUS_STAND_PROGRESS });
    setAdminGameSessions([]);
    sandboxGameStateRef.current = { session: null, lastAccountedMs: 0, lastInteractionMs: 0 };
    setRemoteAnalytics(null);
    setRecharges([]);
    setGiftRedemptions([]);
    setFraudAlerts([]);
    setNotifications([]);
    setAuditLogs([]);
    setAdminUsersList([]);
    setAdminSessionAuthTime(null);
    setAdminVerificationError(null);
  }, []);

  const loadPublicCatalog = useCallback(async () => {
    try {
      const [catSnap, chalSnap, giftSnap, vidSnap, settingsSnap, lbSnap, gamesSnap, gameSettingsSnap] =
        await Promise.all([
          getDocs(query(collection(db, 'quiz_categories'), where('active', '==', true), limit(20))),
          getDocs(query(collection(db, 'quiz_challenges'), where('active', '==', true), limit(60))),
          getDocs(query(collection(db, 'gift_cards'), where('active', '==', true), limit(20))),
          getDocs(query(collection(db, 'video_campaigns'), where('active', '==', true), limit(24))),
          getDoc(doc(db, 'app_settings', 'global')),
          getDoc(doc(db, 'leaderboards', 'weekly')),
          getDocs(query(collection(db, 'games'), where('active', '==', true), limit(24))),
          getDoc(doc(db, 'game_settings', 'global')),
        ]);

      if (!catSnap.empty) {
        setCategories(catSnap.docs.map((d) => d.data() as QuizCategory));
      }
      if (!chalSnap.empty) {
        setChallenges(
          chalSnap.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            return {
              ...(raw as unknown as QuizChallenge),
              points_x100000:
                readPointsUnits(raw, 'points_x100000', 'points_x100') ||
                CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
            };
          })
        );
      }
      if (!giftSnap.empty) {
        setGiftCards(
          giftSnap.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            return {
              ...(raw as unknown as GiftCardProduct),
              pointsRequired_x100000: readPointsUnits(
                raw,
                'pointsRequired_x100000',
                'pointsRequired_x100'
              ),
            };
          })
        );
      }
      if (!vidSnap.empty) {
        setPublicVideos(vidSnap.docs.map((d) => d.data() as PublicVideoCampaign));
      }
      if (settingsSnap.exists()) {
        setSettings(normalizeSettings(settingsSnap.data() as Record<string, unknown>));
      }
      if (lbSnap.exists()) {
        const entries = lbSnap.data()?.entries;
        if (Array.isArray(entries) && entries.length > 0) {
          setLeaderboard(
            entries.map((entry) => {
              const e = entry as Record<string, unknown>;
              return {
                ...(e as unknown as LeaderboardEntry),
                points_x100000: readPointsUnits(e, 'points_x100000', 'points_x100'),
              };
            })
          );
        }
      }
      if (!gamesSnap.empty) {
        const byId = new Map<string, GameCatalogItem>();
        for (const d of gamesSnap.docs) {
          const item = d.data() as GameCatalogItem;
          if (item.id) byId.set(item.id, item);
        }
        for (const def of INITIAL_GAMES_CATALOG) {
          if (def.status === 'playable' && !byId.has(def.id)) {
            byId.set(def.id, def);
          }
        }
        const items = Array.from(byId.values()).sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
        setGamesCatalog(items);
      }
      if (gameSettingsSnap.exists()) {
        setGameSettings(normalizeGameSettings(gameSettingsSnap.data() as Partial<GameSettings>));
      }
    } catch {
      // Fallback to initial public catalog constants until Admin seeds Firestore
    }

    try {
      const publicGames = await workersApi.fetchGamesCatalog();
      if (Array.isArray(publicGames.games) && publicGames.games.length > 0) {
        setGamesCatalog(publicGames.games);
      }
      if (publicGames.settings) {
        setGameSettings(normalizeGameSettings(publicGames.settings));
      }
    } catch {
      // Workers optional when mounted standalone
    }
  }, []);

  const loadSandboxState = useCallback((_asAdmin = false) => {
    setUser({ ...SANDBOX_USER, isAdmin: false });
    setWallet({ ...SANDBOX_WALLET });
    setTransactions([...SANDBOX_TRANSACTIONS]);
    setSettings(normalizeSettings(INITIAL_APP_SETTINGS));
    setCategories([...INITIAL_QUIZ_CATEGORIES]);
    setChallenges([...INITIAL_QUIZ_CHALLENGES]);
    setPublicVideos([...INITIAL_PUBLIC_VIDEOS]);
    setQuizAttempts([...SANDBOX_QUIZ_ATTEMPTS]);
    setCheckins([...SANDBOX_CHECKINS]);
    setReferrals([...SANDBOX_REFERRALS]);
    setMyReferralRecord(null);
    setSocialVideos([...SANDBOX_SOCIAL_VIDEOS]);
    setSocialSnapshots([...SANDBOX_SOCIAL_SNAPSHOTS]);
    setAdRewardRecords([...SANDBOX_AD_RECORDS]);
    setRemoteAdStatus(null);
    setGamesCatalog([...INITIAL_GAMES_CATALOG]);
    setGameSettings({ ...INITIAL_GAME_SETTINGS });
    setGameProgress({ ...SANDBOX_GAME_PROGRESS });
    setGameLedger([...SANDBOX_GAME_LEDGER]);
    try {
      const savedBus = localStorage.getItem('rewardly_sandbox_bus_stand_progress');
      if (savedBus) {
        const parsed = JSON.parse(savedBus) as BusStandProgress;
        if (typeof parsed?.unlockedLevel === 'number' && parsed?.completedLevels) {
          setBusStandProgress(parsed);
        } else {
          setBusStandProgress({ ...EMPTY_BUS_STAND_PROGRESS });
        }
      } else {
        setBusStandProgress({ ...EMPTY_BUS_STAND_PROGRESS });
      }
    } catch {
      setBusStandProgress({ ...EMPTY_BUS_STAND_PROGRESS });
    }
    setAdminGameSessions([]);
    setRemoteAnalytics(null);
    setRecharges([...SANDBOX_RECHARGES]);
    setGiftCards([...INITIAL_GIFT_CARDS]);
    setGiftRedemptions([...SANDBOX_GIFT_REDEMPTIONS]);
    setCampaigns([...INITIAL_CAMPAIGNS]);
    setFraudAlerts([...SANDBOX_FRAUD_ALERTS]);
    setNotifications([...SANDBOX_NOTIFICATIONS]);
    setLeaderboard([...INITIAL_LEADERBOARD]);
    setAuditLogs([...SANDBOX_AUDIT_LOGS]);
    setAdminUsersList([]);
    setAdminSessionAuthTime(null);
  }, []);

  const loadFirebaseData = useCallback(
    async (fbUser: FirebaseUser) => {
      const uid = fbUser.uid;
      let profileData: UserProfile | null = null;
      try {
        const userRef = doc(db, 'users', uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const d = userSnap.data();
          profileData = {
            uid,
            displayName: d.displayName || fbUser.displayName || 'Member',
            email: d.email || fbUser.email || '',
            phone: d.phone || '',
            country: d.country || 'Bangladesh',
            language: d.language === 'bn' ? 'bn' : 'en',
            referralCode: d.referralCode || generateReferralCode(uid),
            referredBy: d.referredBy || '',
            referredByUid: d.referredByUid || '',
            status: d.status || 'active',
            role: 'user',
            isAdmin: false,
            emailVerified: fbUser.emailVerified,
            createdAt: d.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
            updatedAt: d.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          };
        } else {
          const refCode = generateReferralCode(uid);
          const safeName = (
            fbUser.displayName ||
            fbUser.email?.split('@')[0] ||
            'RewardlyMember'
          ).slice(0, 80);
          await setDoc(userRef, {
            uid,
            displayName: safeName,
            email: fbUser.email || '',
            phone: '',
            country: 'Bangladesh',
            language: 'en',
            referralCode: refCode,
            referredBy: '',
            status: 'active',
            role: 'user',
            emailVerified: fbUser.emailVerified,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          profileData = {
            uid,
            displayName: safeName,
            email: fbUser.email || '',
            phone: '',
            country: 'Bangladesh',
            language: 'en',
            referralCode: refCode,
            status: 'active',
            role: 'user',
            isAdmin: false,
            emailVerified: fbUser.emailVerified,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        }

        if (!fbUser.emailVerified) {
          try {
            await fbUser.reload();
            if (auth.currentUser?.emailVerified) {
              await auth.currentUser.getIdToken(true);
            }
          } catch {
            // Keep existing verification state if reload is temporarily offline
          }
        }

        const effectiveEmailVerified = Boolean(auth.currentUser?.emailVerified ?? fbUser.emailVerified);
        if (profileData) {
          profileData.emailVerified = effectiveEmailVerified;
        }

        if (effectiveEmailVerified) {
          try {
            const sessionRes = await workersApi.getAdminMe();
            if (sessionRes.isAdmin && sessionRes.authorized) {
              profileData.isAdmin = true;
              setAdminSessionAuthTime(sessionRes.authTime);
              setAdminVerificationError(null);
            } else {
              profileData.isAdmin = false;
              setAdminSessionAuthTime(null);
              setAdminVerificationError(null);
            }
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : '';
            if (msg === 'SESSION_EXPIRED') {
              throw new Error('SESSION_EXPIRED');
            }
            profileData.isAdmin = false;
            setAdminSessionAuthTime(null);
            if (msg.includes('UNAUTHORIZED_ACCESS') || msg.includes('Forbidden')) {
              setAdminVerificationError(null);
            } else if (msg.includes('Admin access is not configured')) {
              setAdminVerificationError(
                'Cloudflare Worker secret ADMIN_EMAIL is not configured yet on earnova.'
              );
            } else {
              setAdminVerificationError(mapServerError(msg || 'Unable to verify admin session.'));
            }
          }
        } else {
          setAdminSessionAuthTime(null);
          setAdminVerificationError(
            'Email address is not verified yet. Verify your email or sign in with Google to activate admin verification.'
          );
        }
        setUser(profileData);
        setMode('firebase');
      } catch (err) {
        if (err instanceof Error && err.message === 'SESSION_EXPIRED') {
          throw err;
        }
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }

      try {
        const walletSnap = await getDoc(doc(db, 'wallets', uid));
        if (walletSnap.exists()) {
          const w = walletSnap.data() as Record<string, unknown>;
          setWallet({
            uid,
            availablePoints_x100000: readPointsUnits(w, 'availablePoints_x100000', 'availablePoints_x100'),
            pendingPoints_x100000: readPointsUnits(w, 'pendingPoints_x100000', 'pendingPoints_x100'),
            redeemedPoints_x100000: readPointsUnits(w, 'redeemedPoints_x100000', 'redeemedPoints_x100'),
            lifetimeEarnedPoints_x100000: readPointsUnits(
              w,
              'lifetimeEarnedPoints_x100000',
              'lifetimeEarnedPoints_x100'
            ),
            qualifyingEarnedPoints_x100000: readPointsUnits(
              w,
              'qualifyingEarnedPoints_x100000',
              'qualifyingEarnedPoints_x100'
            ),
            todayEarnedPoints_x100000: readPointsUnits(
              w,
              'todayEarnedPoints_x100000',
              'todayEarnedPoints_x100'
            ),
            lastEarnedDate: String(w.lastEarnedDate ?? getDhakaDateString()),
            rewardedVideosToday: Number(w.rewardedVideosToday ?? 0),
            rewardedVideoDate: String(w.rewardedVideoDate ?? getDhakaDateString()),
            precisionVersion: Number(w.precisionVersion ?? 2),
            updatedAt:
              (w.updatedAt as { toDate?: () => Date } | undefined)?.toDate?.()?.toISOString?.() ||
              String(w.updatedAt || new Date().toISOString()),
          });
        } else {
          setWallet({
            ...EMPTY_WALLET,
            uid,
            lastEarnedDate: getDhakaDateString(),
            rewardedVideoDate: getDhakaDateString(),
            updatedAt: new Date().toISOString(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `wallets/${uid}`);
      }

      try {
        const txSnap = await getDocs(
          query(
            collection(db, 'wallet_transactions'),
            where('userId', '==', uid),
            orderBy('createdAt', 'desc'),
            limit(25)
          )
        );
        setTransactions(
          txSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as WalletTransaction),
              transactionId: String(data.transactionId || d.id),
              points_x100000: readPointsUnits(data, 'points_x100000', 'points_x100'),
              metadata: (data.metadata as Record<string, unknown>) || {},
              createdAt:
                (data.createdAt as { toDate?: () => Date } | undefined)?.toDate?.()?.toISOString?.() ||
                String(data.createdAt || new Date().toISOString()),
            };
          })
        );
      } catch {
        setTransactions([]);
      }

      try {
        const [attemptsSnap, checkinsSnap, refSnap, myRefSnap, subSnap, rchSnap, giftRedSnap, adSnap] =
          await Promise.all([
            getDocs(query(collection(db, 'quiz_attempts'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(25))),
            getDocs(query(collection(db, 'daily_checkins'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(14))),
            getDocs(query(collection(db, 'referrals'), where('referrerUid', '==', uid), orderBy('createdAt', 'desc'), limit(25))),
            getDoc(doc(db, 'referrals', uid)),
            getDocs(query(collection(db, 'social_video_submissions'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(20))),
            getDocs(query(collection(db, 'recharge_requests'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(20))),
            getDocs(query(collection(db, 'gift_card_redemptions'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(20))),
            getDocs(query(collection(db, 'ad_reward_records'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(20))),
          ]);

        setQuizAttempts(
          attemptsSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as QuizAttempt),
              attemptId: String(data.attemptId || d.id),
              pointsAwarded_x100000: readPointsUnits(data, 'pointsAwarded_x100000', 'pointsAwarded_x100'),
              createdAt:
                (data.createdAt as { toDate?: () => Date } | undefined)?.toDate?.()?.toISOString?.() ||
                String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        setCheckins(
          checkinsSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as DailyCheckin),
              checkinId: String(data.checkinId || d.id),
              rewardPoints_x100000: readPointsUnits(data, 'rewardPoints_x100000', 'rewardPoints_x100'),
              createdAt:
                (data.createdAt as { toDate?: () => Date } | undefined)?.toDate?.()?.toISOString?.() ||
                String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        setReferrals(
          refSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as ReferralRecord),
              referralId: String(data.referralId || d.id),
              qualifyingPoints_x100000: readPointsUnits(
                data,
                'qualifyingPoints_x100000',
                'qualifyingPoints_x100'
              ),
              qualificationThreshold_x100000:
                readPointsUnits(data, 'qualificationThreshold_x100000', 'qualificationThreshold_x100') ||
                CONFIRMED_REWARDS_X100000.REFERRAL_THRESHOLD,
              rewardPoints_x100000:
                readPointsUnits(data, 'rewardPoints_x100000', 'rewardPoints_x100') ||
                CONFIRMED_REWARDS_X100000.REFERRAL_BONUS,
              createdAt:
                (data.createdAt as { toDate?: () => Date } | undefined)?.toDate?.()?.toISOString?.() ||
                String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        if (myRefSnap.exists()) {
          const mr = myRefSnap.data() as Record<string, unknown>;
          setMyReferralRecord({
            ...(mr as unknown as ReferralRecord),
            qualifyingPoints_x100000: readPointsUnits(
              mr,
              'qualifyingPoints_x100000',
              'qualifyingPoints_x100'
            ),
            qualificationThreshold_x100000:
              readPointsUnits(mr, 'qualificationThreshold_x100000', 'qualificationThreshold_x100') ||
              CONFIRMED_REWARDS_X100000.REFERRAL_THRESHOLD,
            rewardPoints_x100000:
              readPointsUnits(mr, 'rewardPoints_x100000', 'rewardPoints_x100') ||
              CONFIRMED_REWARDS_X100000.REFERRAL_BONUS,
          });
        } else {
          setMyReferralRecord(null);
        }
        setSocialVideos(
          subSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as SocialVideoSubmission),
              submissionId: String(data.submissionId || d.id),
              rewardedMilestones: Number(data.rewardedMilestones ?? 0),
              pointsEarned_x100000: readPointsUnits(data, 'pointsEarned_x100000', 'pointsEarned_x100'),
              createdAt:
                (data.createdAt as { toDate?: () => Date } | undefined)?.toDate?.()?.toISOString?.() ||
                String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        setRecharges(
          rchSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as RechargeRequest),
              requestId: String(data.requestId || d.id),
              pointsRequired_x100000: readPointsUnits(data, 'pointsRequired_x100000', 'pointsRequired_x100'),
              createdAt:
                (data.createdAt as { toDate?: () => Date } | undefined)?.toDate?.()?.toISOString?.() ||
                String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        setGiftRedemptions(
          giftRedSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as GiftCardRedemption),
              redemptionId: String(data.redemptionId || d.id),
              pointsRequired_x100000: readPointsUnits(data, 'pointsRequired_x100000', 'pointsRequired_x100'),
              createdAt:
                (data.createdAt as { toDate?: () => Date } | undefined)?.toDate?.()?.toISOString?.() ||
                String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        setAdRewardRecords(
          adSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as AdRewardRecord),
              recordId: String(data.recordId || d.id),
              rewardPoints_x100000:
                readPointsUnits(data, 'pointsAwarded_x100000', 'pointsAwarded_x100') ||
                readPointsUnits(data, 'rewardPoints_x100000', 'rewardPoints_x100'),
              createdAt:
                (data.createdAt as { toDate?: () => Date } | undefined)?.toDate?.()?.toISOString?.() ||
                String(data.createdAt || new Date().toISOString()),
            };
          })
        );
      } catch {
        // Optional index-dependent collections fall back cleanly
      }

      try {
        const [remoteStatus, gamesSummary, busProgressRes] = await Promise.all([
          workersApi.getAdStatus(),
          workersApi.fetchGamesRewardsSummary(),
          workersApi.fetchBusStandProgress().catch(() => null),
        ]);
        setRemoteAdStatus({
          completedToday: remoteStatus.videosCompletedToday,
          remainingToday: remoteStatus.remainingVideosToday,
          pointsEarnedToday_x100000: remoteStatus.pointsEarnedToday_x100000,
          dailyLimit: remoteStatus.dailyLimit,
          dailyMaxPoints_x100000: remoteStatus.dailyMaxPoints_x100000,
          rewardPerAd_x100000: remoteStatus.rewardPerVideo_x100000,
          dhakaDate: remoteStatus.dhakaDate,
          resetTimezone: 'Asia/Dhaka',
          providerConfigured: remoteStatus.providerConfigured,
          providerName: settings.adProviderName,
          campaignEnabled: remoteStatus.campaignEnabled,
        });
        setGameSettings(normalizeGameSettings(gamesSummary.settings));
        setGameProgress(gamesSummary.progress);
        setGamesCatalog(gamesSummary.games);
        setGameLedger(gamesSummary.recentLedger);
        if (busProgressRes?.progress) {
          setBusStandProgress(busProgressRes.progress);
        }
      } catch {
        // Workers optional when mounted separately
      }

      await loadPublicCatalog();

      if (profileData?.isAdmin) {
        try {
          const [analytics, overview, gamesOverview] = await Promise.all([
            workersApi.getAdminAnalytics(),
            workersApi.getAdminOverview(),
            workersApi.adminGetGamesOverview().catch(() => null),
          ]);
          setRemoteAnalytics({
            totalIssuedPoints_x100000: analytics.totalIssuedPoints_x100000,
            breakdown_x100000: analytics.breakdown_x100000,
          });
          setQuizAttempts(analytics.quizAttempts);
          setAdRewardRecords(analytics.adRecords);
          setReferrals(analytics.referrals);
          setSocialVideos(analytics.socialSubmissions);
          setSocialSnapshots(analytics.socialSnapshots);
          setFraudAlerts(analytics.fraudAlerts);

          if (gamesOverview) {
            setGameSettings(normalizeGameSettings(gamesOverview.settings));
            setGamesCatalog(gamesOverview.catalog);
            setAdminGameSessions(gamesOverview.sessions);
            setGameLedger(gamesOverview.ledger);
          }

          setAdminUsersList(
            overview.users.map((u) => ({
              uid: u.uid,
              displayName: u.displayName || 'Member',
              email: u.email || '',
              phone: u.phone || '',
              country: u.country || 'Bangladesh',
              language: u.language === 'bn' ? 'bn' : 'en',
              referralCode: u.referralCode || '',
              referredBy: u.referredBy || '',
              referredByUid: u.referredByUid || '',
              status: u.status || 'active',
              role: 'user',
              isAdmin: false,
              emailVerified: Boolean(u.emailVerified),
              createdAt: String(u.createdAt || ''),
              updatedAt: String(u.updatedAt || ''),
            }))
          );
          if (Array.isArray(overview.recharges) && overview.recharges.length > 0) {
            setRecharges(overview.recharges as unknown as RechargeRequest[]);
          }
          if (Array.isArray(overview.giftRedemptions) && overview.giftRedemptions.length > 0) {
            setGiftRedemptions(overview.giftRedemptions as unknown as GiftCardRedemption[]);
          }
          if (Array.isArray(overview.auditLogs)) {
            setAuditLogs(overview.auditLogs as unknown as AdminAuditLog[]);
          }
          if (Array.isArray(overview.notifications) && overview.notifications.length > 0) {
            setNotifications(overview.notifications as unknown as NotificationItem[]);
          }
        } catch {
          setFraudAlerts([]);
        }
      }
    },
    [loadPublicCatalog, mapServerError, settings.adProviderName]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setAuthChecking(true);
      setFirebaseUser(fbUser);
      if (fbUser) {
        setConversionPrompt((prev) => ({ ...prev, open: false }));
        setAuthModal((prev) => ({ ...prev, open: false }));
        try {
          await loadFirebaseData(fbUser);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to load profile.';
          if (msg === 'SESSION_EXPIRED') {
            await signOut(auth).catch(() => undefined);
            setFirebaseUser(null);
            resetPersonalStateForGuest();
            setMode('guest');
            setLastError(t.errors.sessionExpired);
          } else {
            setLastError(mapServerError(msg));
          }
        }
      } else {
        setMode((prev) => {
          if (prev === 'sandbox') return 'sandbox';
          resetPersonalStateForGuest();
          return 'guest';
        });
        await loadPublicCatalog();
      }
      setAuthReady(true);
      setAuthChecking(false);
    });
    return unsubscribe;
  }, [loadFirebaseData, loadPublicCatalog, mapServerError, resetPersonalStateForGuest, t.errors.sessionExpired]);

  const requireAuthOrPrompt = useCallback(
    (targetPath: string, featureLabel = ''): boolean => {
      if (mode !== 'guest' && user) {
        return true;
      }
      setPendingRedirectPath(targetPath);
      setConversionPrompt({
        open: true,
        targetPath,
        featureLabel,
      });
      return false;
    },
    [mode, user]
  );

  const openAuthModal = useCallback(
    (tab: 'login' | 'register' | 'forgot' = 'login', redirectPath: string | null = null) => {
      if (redirectPath) {
        setPendingRedirectPath(redirectPath);
      }
      setConversionPrompt((prev) => ({ ...prev, open: false }));
      setAuthModal({ open: true, tab, redirectPath });
    },
    []
  );

  const closeConversionModal = useCallback(() => {
    setConversionPrompt((prev) => ({ ...prev, open: false }));
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModal((prev) => ({ ...prev, open: false }));
  }, []);

  const consumeRedirectPath = useCallback(() => {
    const target = pendingRedirectPath;
    setPendingRedirectPath(null);
    return target;
  }, [pendingRedirectPath]);

  const enterSandbox = (_asAdmin = false) => {
    loadSandboxState(false);
    setMode('sandbox');
    setConversionPrompt((prev) => ({ ...prev, open: false }));
    setAuthModal((prev) => ({ ...prev, open: false }));
    setLastError(null);
  };

  const exitToAuth = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    resetPersonalStateForGuest();
    setPendingRedirectPath(null);
    setMode('guest');
  };

  const signInWithGoogle = async (): Promise<ActionResult> => {
    setBusyAction('auth');
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      await cred.user.getIdToken(true);
      return { ok: true, message: 'Signed in with Google.' };
    } catch (err: unknown) {
      const msg = mapServerError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      setLastError(msg);
      return { ok: false, message: msg };
    } finally {
      setBusyAction(null);
    }
  };

  const loginWithEmail = async (email: string, password: string): Promise<ActionResult> => {
    setBusyAction('auth');
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await cred.user.getIdToken(true);
      return { ok: true, message: 'Signed in successfully.' };
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'Login failed.';
      const friendly = raw.includes('operation-not-allowed')
        ? 'Email/Password sign-in is not yet enabled in Firebase Console -> Authentication -> Sign-in method. Enable Email/Password there or use Google Sign-In.'
        : mapServerError(raw);
      setLastError(friendly);
      return { ok: false, message: friendly };
    } finally {
      setBusyAction(null);
    }
  };

  const registerWithEmail = async (
    name: string,
    email: string,
    password: string,
    referralCode?: string
  ): Promise<ActionResult> => {
    setBusyAction('auth');
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: name.trim() });
      await sendEmailVerification(cred.user);
      if (referralCode?.trim()) {
        await workersApi.syncProfile(referralCode.trim().toUpperCase()).catch(() => undefined);
      }
      return { ok: true, message: 'Account created. Verification email sent.' };
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : 'Registration failed.';
      const friendly = raw.includes('operation-not-allowed')
        ? 'Email/Password registration requires enabling Email/Password in Firebase Console -> Authentication -> Sign-in method. Google Sign-In is ready right now.'
        : mapServerError(raw);
      setLastError(friendly);
      return { ok: false, message: friendly };
    } finally {
      setBusyAction(null);
    }
  };

  const sendResetPassword = async (email: string): Promise<ActionResult> => {
    setBusyAction('auth');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { ok: true, message: 'Password reset link sent to your email.' };
    } catch (err: unknown) {
      const msg = mapServerError(err instanceof Error ? err.message : 'Could not send reset email.');
      return { ok: false, message: msg };
    } finally {
      setBusyAction(null);
    }
  };

  const resendVerificationEmail = async (): Promise<ActionResult> => {
    if (!auth.currentUser) return { ok: false, message: 'Not signed in.' };
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true, message: 'Verification email sent.' };
    } catch (err: unknown) {
      return { ok: false, message: mapServerError(err instanceof Error ? err.message : 'Failed to send verification email.') };
    }
  };

  const reauthenticateAdmin = async (password?: string): Promise<ActionResult> => {
    const current = auth.currentUser;
    if (!current || !user?.isAdmin) {
      return { ok: false, message: t.errors.unauthorized };
    }
    setBusyAction('reauth');
    try {
      if (password?.trim() && current.email) {
        const credential = EmailAuthProvider.credential(current.email, password);
        await reauthenticateWithCredential(current, credential);
      } else {
        await reauthenticateWithPopup(current, new GoogleAuthProvider());
      }
      await current.getIdToken(true);
      const sessionRes = await workersApi.verifyAdminSession();
      setAdminSessionAuthTime(sessionRes.authTime);
      return { ok: true, message: 'Admin session re-authenticated.' };
    } catch (err: unknown) {
      return {
        ok: false,
        message: mapServerError(err instanceof Error ? err.message : 'Re-authentication failed.'),
      };
    } finally {
      setBusyAction(null);
    }
  };

  // Guest Entertainment Quiz Check (Zero Points, Zero Wallet/Ledger Writes)
  const checkGuestQuizAnswer = async (
    questionId: string,
    selectedIndex: number,
    durationMs: number
  ): Promise<ActionResult & { isCorrect?: boolean; correctIndex?: number }> => {
    setBusyAction('quiz_guest');
    try {
      try {
        const res = await workersApi.checkGuestQuiz(questionId, selectedIndex, durationMs);
        return {
          ok: true,
          isCorrect: res.isCorrect,
          correctIndex: res.correctIndex,
          message: res.message,
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'WORKERS_NOT_MOUNTED') {
          const challenge = challenges.find((c) => c.id === questionId);
          if (!challenge || challenge.correctIndex === undefined) {
            return {
              ok: false,
              message: t.errors.workersNotMounted,
            };
          }
          const isCorrect = challenge.correctIndex === selectedIndex;
          return {
            ok: true,
            isCorrect,
            correctIndex: challenge.correctIndex,
            message: isCorrect
              ? 'Correct! Guest mode awards 0 points.'
              : 'Incorrect answer.',
          };
        }
        return { ok: false, message: mapServerError(msg || 'Unable to verify quiz answer.') };
      }
    } finally {
      setBusyAction(null);
    }
  };

  const updateUserProfileData = async (
    updates: Partial<Pick<UserProfile, 'displayName' | 'phone' | 'country' | 'language'>>
  ): Promise<ActionResult> => {
    if (!user || mode === 'guest') return { ok: false, message: t.errors.unauthorized };
    if (mode === 'sandbox') {
      setUser({ ...user, ...updates, updatedAt: new Date().toISOString() });
      return { ok: true, message: 'Profile updated in sandbox.' };
    }

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: updates.displayName ?? user.displayName,
        phone: updates.phone ?? user.phone ?? '',
        country: updates.country ?? user.country ?? 'Bangladesh',
        language: updates.language ?? user.language,
        updatedAt: serverTimestamp(),
      });
      setUser({ ...user, ...updates, updatedAt: new Date().toISOString() });
      return { ok: true, message: 'Profile saved to Firestore.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const submitQuizAnswer = async (
    questionId: string,
    selectedIndex: number,
    durationMs: number
  ): Promise<ActionResult & { isCorrect?: boolean; correctIndex?: number; awarded_x100000?: number }> => {
    if (!user || mode === 'guest') {
      requireAuthOrPrompt('/quiz', 'Earn Quiz Points');
      return { ok: false, message: t.errors.unauthorized };
    }
    if (!settings.campaignToggles.quiz) {
      return { ok: false, message: 'Quiz Challenge campaign is currently disabled by Admin.' };
    }
    setBusyAction('quiz');
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.submitQuiz(questionId, selectedIndex, durationMs);
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return {
            ok: true,
            isCorrect: res.isCorrect,
            correctIndex: res.correctIndex,
            awarded_x100000: res.pointsAwarded_x100000,
            message: res.message,
          };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return {
            ok: false,
            message: mapServerError(msg),
          };
        }
      }

      const challenge = challenges.find((c) => c.id === questionId);
      if (!challenge) return { ok: false, message: 'Question not found.' };
      if (quizAttempts.some((a) => a.questionId === questionId)) {
        return { ok: false, message: t.errors.duplicateQuiz };
      }
      const todayAttempts = quizAttempts.filter(
        (a) => getDhakaDateString(new Date(a.createdAt)) === getDhakaDateString()
      );
      if (todayAttempts.length >= settings.dailyQuizLimit) {
        return { ok: false, message: 'Daily quiz attempt limit reached.' };
      }

      const isCorrect = challenge.correctIndex === selectedIndex;
      const awarded_x100000 = isCorrect ? challenge.points_x100000 : 0;
      const attemptId = `qa_${Date.now()}`;
      const attempt: QuizAttempt = {
        attemptId,
        userId: user.uid,
        categoryId: challenge.categoryId,
        questionId,
        questionPrompt: challenge.prompt,
        selectedIndex,
        isCorrect,
        pointsAwarded_x100000: awarded_x100000,
        durationMs,
        createdAt: new Date().toISOString(),
      };
      setQuizAttempts((prev) => [attempt, ...prev]);

      if (awarded_x100000 > 0) {
        const txnId = `TXN-${Date.now().toString().slice(-6)}`;
        setWallet((w) => ({
          ...w,
          availablePoints_x100000: w.availablePoints_x100000 + awarded_x100000,
          lifetimeEarnedPoints_x100000: w.lifetimeEarnedPoints_x100000 + awarded_x100000,
          qualifyingEarnedPoints_x100000: w.qualifyingEarnedPoints_x100000 + awarded_x100000,
          todayEarnedPoints_x100000: w.todayEarnedPoints_x100000 + awarded_x100000,
          updatedAt: new Date().toISOString(),
        }));
        setTransactions((prev) => [
          {
            transactionId: txnId,
            userId: user.uid,
            type: 'QUIZ_REWARD',
            points_x100000: awarded_x100000,
            status: 'completed',
            source: 'quiz_challenge',
            referenceId: questionId,
            idempotencyKey: `quiz_${user.uid}_${questionId}`,
            description: `Quiz Challenge verified reward (+${formatPointsX100000(awarded_x100000)} pts)`,
            metadata: { questionId, categoryId: challenge.categoryId },
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }

      return {
        ok: true,
        isCorrect,
        correctIndex: challenge.correctIndex,
        awarded_x100000,
        message: isCorrect
          ? `Correct! +${formatPointsX100000(awarded_x100000)} points credited.`
          : 'Incorrect answer (0 points).',
      };
    } finally {
      setBusyAction(null);
    }
  };

  const claimDailyCheckin = async (): Promise<ActionResult> => {
    if (!user || mode === 'guest') {
      requireAuthOrPrompt('/checkin', 'Daily Check-in');
      return { ok: false, message: t.errors.unauthorized };
    }
    if (!settings.campaignToggles.checkin) {
      return { ok: false, message: 'Daily Check-in campaign is currently disabled by Admin.' };
    }
    setBusyAction('checkin');
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.claimCheckin();
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: true, message: res.message };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return { ok: false, message: mapServerError(msg) };
        }
      }

      const todayDhaka = getDhakaDateString();
      if (checkins.some((c) => c.dhakaDate === todayDhaka)) {
        return { ok: false, message: 'Already checked in today (Asia/Dhaka).' };
      }
      const nextStreak = (checkins[0]?.streakCount ?? 0) + 1;
      let bonusType: DailyCheckin['bonusType'] = 'daily';
      let reward_x100000 = settings.checkinDailyPoints_x100000;
      if (nextStreak % 30 === 0) {
        bonusType = 'monthly';
        reward_x100000 += settings.checkinMonthlyBonus_x100000;
      } else if (nextStreak % 7 === 0) {
        bonusType = 'weekly';
        reward_x100000 += settings.checkinWeeklyBonus_x100000;
      }

      const record: DailyCheckin = {
        checkinId: `chk_${Date.now()}`,
        userId: user.uid,
        dhakaDate: todayDhaka,
        streakCount: nextStreak,
        rewardPoints_x100000: reward_x100000,
        bonusType,
        createdAt: new Date().toISOString(),
      };
      setCheckins((prev) => [record, ...prev]);
      setWallet((w) => ({
        ...w,
        availablePoints_x100000: w.availablePoints_x100000 + reward_x100000,
        lifetimeEarnedPoints_x100000: w.lifetimeEarnedPoints_x100000 + reward_x100000,
        qualifyingEarnedPoints_x100000: w.qualifyingEarnedPoints_x100000 + reward_x100000,
        todayEarnedPoints_x100000: w.todayEarnedPoints_x100000 + reward_x100000,
        updatedAt: new Date().toISOString(),
      }));
      setTransactions((prev) => [
        {
          transactionId: `TXN-${Date.now().toString().slice(-6)}`,
          userId: user.uid,
          type: 'DAILY_CHECKIN',
          points_x100000: reward_x100000,
          status: 'completed',
          source: 'daily_checkin',
          referenceId: record.checkinId,
          idempotencyKey: `checkin_${user.uid}_${todayDhaka}`,
          description: `Daily Check-in (Streak Day ${nextStreak} · Asia/Dhaka)`,
          metadata: { streakCount: nextStreak, dhakaDate: todayDhaka },
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      return {
        ok: true,
        message: `Day ${nextStreak} check-in complete! +${formatPointsX100000(reward_x100000)} points.`,
      };
    } finally {
      setBusyAction(null);
    }
  };

  const preflightRewardAd = async (): Promise<ActionResult & { placementId?: string }> => {
    if (!user || mode === 'guest') {
      requireAuthOrPrompt('/watch-ads', t.nav.watchAds);
      return { ok: false, message: t.errors.unauthorized };
    }
    setBusyAction('reward_ad_preflight');
    try {
      if (mode === 'firebase') {
        try {
          const preflight = await workersApi.preflightRewardAd();
          return {
            ok: preflight.canLaunchAd,
            placementId: preflight.placementId,
            message:
              'Provider session verified. Points (+5.00) are credited only after authentic server-to-server (SSV) completion verification.',
          };
        } catch (err: unknown) {
          return {
            ok: false,
            message: mapServerError(err instanceof Error ? err.message : t.ads.unavailableTitle),
          };
        }
      }

      if (!adStatus.providerConfigured) {
        return { ok: false, message: t.ads.unavailableTitle };
      }
      if (!settings.campaignToggles.ads) {
        return { ok: false, message: t.ads.campaignDisabledNotice };
      }
      if (adStatus.remainingToday <= 0) {
        return { ok: false, message: 'Daily Limit Reached (5/5 videos today).' };
      }
      return {
        ok: true,
        placementId: 'reward_main',
        message: 'Provider preflight ready. Sandbox never simulates fake SSV completions.',
      };
    } finally {
      setBusyAction(null);
    }
  };

  const registerReferralCode = async (referralCode: string): Promise<ActionResult> => {
    if (!user || mode === 'guest') {
      requireAuthOrPrompt('/referrals', 'Referral Program');
      return { ok: false, message: t.errors.unauthorized };
    }
    const clean = referralCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,24}$/.test(clean)) {
      return { ok: false, message: 'Enter a valid referral code.' };
    }
    if (clean === user.referralCode.toUpperCase()) {
      return { ok: false, message: 'Self-referral is blocked.' };
    }
    setBusyAction('referral');
    try {
      if (mode === 'firebase') {
        try {
          await workersApi.registerReferral(clean);
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: true, message: 'Referral code linked! Bonus unlocks once you earn 5,000 qualifying points.' };
        } catch (err: unknown) {
          return { ok: false, message: mapServerError(err instanceof Error ? err.message : 'Unable to register referral.') };
        }
      }

      if (user.referredBy) {
        return { ok: false, message: 'A referral code is already linked to your account.' };
      }
      setUser({ ...user, referredBy: clean });
      setMyReferralRecord({
        referralId: user.uid,
        referrerUid: 'referrer_sandbox',
        referredUid: user.uid,
        referredEmailMasked: user.email,
        referredName: user.displayName,
        referralCode: clean,
        status: 'pending',
        qualifyingPoints_x100000: wallet.qualifyingEarnedPoints_x100000,
        qualificationThreshold_x100000: settings.referralQualificationThreshold_x100000,
        rewardPoints_x100000: settings.referralRewardPoints_x100000,
        qualificationReason: 'Awaiting 5,000 qualifying earned points',
        createdAt: new Date().toISOString(),
      });
      return { ok: true, message: 'Referral code bound in sandbox (Pending until 5,000 qualifying pts).' };
    } finally {
      setBusyAction(null);
    }
  };

  const submitSocialVideoUrl = async (
    rawUrl: string
  ): Promise<ActionResult & { submission?: SocialVideoSubmission }> => {
    if (!user || mode === 'guest') {
      requireAuthOrPrompt('/social-video', 'Social Video Sharing');
      return { ok: false, message: t.errors.unauthorized };
    }
    if (!settings.campaignToggles.social) {
      return { ok: false, message: 'Social Video campaign is currently disabled by Admin.' };
    }
    const parsed = parseSocialVideoUrl(rawUrl);
    if (!parsed.valid || !parsed.platform || !parsed.videoId || !parsed.canonicalUrl) {
      return { ok: false, message: parsed.error || 'Invalid video URL.' };
    }

    const platformCfg = settings.socialPlatforms.find((p) => p.platform === parsed.platform);
    if (!platformCfg?.enabled) {
      return { ok: false, message: `${parsed.platform} submissions are currently disabled by Admin.` };
    }

    if (socialVideos.some((v) => v.platform === parsed.platform && v.videoId === parsed.videoId)) {
      return { ok: false, message: 'Duplicate video submission blocked. This video is already tracked.' };
    }

    setBusyAction('social_submit');
    try {
      const submissionId = `sub_${parsed.platform}_${parsed.videoId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
      const isVerifiedCapable = platformCfg.verificationSupported && platformCfg.apiConfigured;

      if (mode === 'firebase') {
        try {
          const res = await workersApi.submitSocialVideo(parsed.canonicalUrl);
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: true, message: res.message, submission: res.submission };
        } catch (err: unknown) {
          return {
            ok: false,
            message: mapServerError(err instanceof Error ? err.message : 'Unable to submit video.'),
          };
        }
      }

      const newSub: SocialVideoSubmission = {
        submissionId,
        userId: user.uid,
        platform: parsed.platform,
        originalUrl: parsed.canonicalUrl,
        videoId: parsed.videoId,
        title: `${platformCfg.label} Public Video (${parsed.videoId})`,
        creatorName: 'Public Creator',
        verificationMode: isVerifiedCapable ? 'verified_api' : 'preview_only',
        status: isVerifiedCapable ? 'tracking' : 'preview_only',
        verifiedViews: 0,
        creditedViews: 0,
        remainderViews: 0,
        rewardedMilestones: 0,
        pointsEarned_x100000: 0,
        createdAt: new Date().toISOString(),
      };
      setSocialVideos((prev) => [newSub, ...prev]);
      return {
        ok: true,
        submission: newSub,
        message: isVerifiedCapable
          ? 'Video submitted (0 points on link submit). Ready for official API view sync.'
          : 'Preview Available — Reward Verification Unavailable for this platform without creator API authorization.',
      };
    } finally {
      setBusyAction(null);
    }
  };

  const loadSocialFeedPage = useCallback(
    async (params: { cursor?: string | null; limit?: number; seenKeys?: string[] } = {}) => {
      const pageLimit = Math.min(10, Math.max(1, params.limit ?? 4));
      const seenSet = new Set(params.seenKeys || []);

      if (mode === 'firebase') {
        try {
          return await workersApi.getSocialFeed(
            pageLimit,
            params.cursor || undefined,
            params.seenKeys || []
          );
        } catch {
          // Graceful fallback to loaded owner submissions if Workers isn't mounted
        }
      }

      const sorted = [...socialVideos]
        .filter((item) => item.status !== 'paused')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const afterCursor = params.cursor
        ? sorted.filter((item) => item.createdAt < params.cursor!)
        : sorted;

      const unique: SocialVideoSubmission[] = [];
      for (const item of afterCursor) {
        const canonical = `${item.platform}:${item.videoId}`;
        if (seenSet.has(item.submissionId) || seenSet.has(canonical)) continue;
        seenSet.add(item.submissionId);
        seenSet.add(canonical);
        unique.push(item);
        if (unique.length > pageLimit) break;
      }

      const hasMore = unique.length > pageLimit;
      const items = unique.slice(0, pageLimit);
      const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].createdAt : null;

      return { items, hasMore, nextCursor };
    },
    [mode, socialVideos]
  );

  const syncSocialVideo = async (submissionId: string): Promise<ActionResult> => {
    if (!user || mode === 'guest') {
      requireAuthOrPrompt('/social-video', 'Social Video Sync');
      return { ok: false, message: t.errors.unauthorized };
    }
    const sub = socialVideos.find((s) => s.submissionId === submissionId);
    if (!sub && mode !== 'firebase') return { ok: false, message: 'Submission not found.' };

    if (sub) {
      const platformCfg = settings.socialPlatforms.find((p) => p.platform === sub.platform);
      if (!platformCfg?.enabled || !platformCfg.verificationSupported || !platformCfg.apiConfigured) {
        return {
          ok: false,
          message:
            'Rewards disabled for this platform: official API view verification is unavailable or incentivized views are prohibited.',
        };
      }
    }

    setBusyAction(`sync_${submissionId}`);
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.syncSocialVideo(submissionId);
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: res.ok, message: res.message };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return { ok: false, message: mapServerError(msg) };
        }
      }

      if (!sub) return { ok: false, message: 'Submission not found.' };

      const simulatedApiViews = sub.verifiedViews === 0 ? 1250 : sub.verifiedViews + 250;
      const calc = calculateSocialViewRewards(
        simulatedApiViews,
        sub.creditedViews,
        settings.socialPointsPer500Views_x100000
      );

      const nowIso = new Date().toISOString();
      const providerRef = `sandbox_yt_${simulatedApiViews}`;

      setSocialVideos((prev) =>
        prev.map((item) =>
          item.submissionId === submissionId
            ? {
                ...item,
                verifiedViews: simulatedApiViews,
                creditedViews: calc.newCreditedViews,
                remainderViews: calc.remainderViews,
                rewardedMilestones: item.rewardedMilestones + calc.eligibleNewBlocks,
                pointsEarned_x100000: item.pointsEarned_x100000 + calc.newlyEarnedPoints_x100000,
                providerReference: providerRef,
                lastSyncedAt: nowIso,
              }
            : item
        )
      );

      setSocialSnapshots((prev) => [
        {
          snapshotId: `svs_${Date.now()}`,
          submissionId,
          videoId: sub.videoId,
          platform: sub.platform,
          userId: user.uid,
          previouslyProcessedViews: sub.creditedViews,
          newlyVerifiedViews: simulatedApiViews,
          rewardedMilestones: calc.eligibleNewBlocks,
          remainingViews: calc.remainderViews,
          pointsAwarded_x100000: calc.newlyEarnedPoints_x100000,
          providerReference: providerRef,
          verifiedAt: nowIso,
        },
        ...prev,
      ]);

      if (calc.newlyEarnedPoints_x100000 > 0) {
        setWallet((w) => ({
          ...w,
          availablePoints_x100000: w.availablePoints_x100000 + calc.newlyEarnedPoints_x100000,
          lifetimeEarnedPoints_x100000: w.lifetimeEarnedPoints_x100000 + calc.newlyEarnedPoints_x100000,
          qualifyingEarnedPoints_x100000: w.qualifyingEarnedPoints_x100000 + calc.newlyEarnedPoints_x100000,
          todayEarnedPoints_x100000: w.todayEarnedPoints_x100000 + calc.newlyEarnedPoints_x100000,
          updatedAt: nowIso,
        }));
        setTransactions((prev) => [
          {
            transactionId: `TXN-${Date.now().toString().slice(-6)}`,
            userId: user.uid,
            type: 'SOCIAL_VIDEO_REWARD',
            points_x100000: calc.newlyEarnedPoints_x100000,
            status: 'completed',
            source: `social_${sub.platform}`,
            referenceId: submissionId,
            idempotencyKey: `social_${submissionId}_${calc.newCreditedViews}`,
            description: `${sub.platform} milestone: +${formatPointsX100000(calc.newlyEarnedPoints_x100000)} pts (${calc.remainderViews} remainder carried forward)`,
            metadata: {
              videoId: sub.videoId,
              rewardedMilestones: calc.eligibleNewBlocks,
              remainingViews: calc.remainderViews,
            },
            createdAt: nowIso,
          },
          ...prev,
        ]);
      }

      return {
        ok: true,
        message: `Sandbox Sync: ${simulatedApiViews.toLocaleString()} views -> +${formatPointsX100000(calc.newlyEarnedPoints_x100000)} pts credited, ${calc.remainderViews} views remaining.`,
      };
    } finally {
      setBusyAction(null);
    }
  };

  // --- Games Arcade Actions ---
  const refreshGamesSummary = useCallback(async () => {
    if (mode !== 'firebase' || !auth.currentUser) return;
    try {
      const summary = await workersApi.fetchGamesRewardsSummary();
      setGameSettings(normalizeGameSettings(summary.settings));
      setGameProgress(summary.progress);
      setGamesCatalog(summary.games);
      setGameLedger(summary.recentLedger);
    } catch {
      // Ignore transient offline errors
    }
  }, [mode]);

  const refreshBusStandProgress = useCallback(async () => {
    if (mode !== 'firebase' || !auth.currentUser) return;
    try {
      const res = await workersApi.fetchBusStandProgress();
      setBusStandProgress(res.progress);
    } catch {
      // Ignore transient offline errors
    }
  }, [mode]);

  const completeBusStandLevel = useCallback(
    async (payload: { level: number; moves: number; stars: 1 | 2 | 3; score: number }) => {
      if (mode === 'firebase' && auth.currentUser) {
        try {
          const res = await workersApi.completeBusStandLevel(payload);
          setBusStandProgress(res.progress);
          return;
        } catch {
          // Do not spoof completion if locked/rejected by backend
          return;
        }
      }

      setBusStandProgress((prev) => {
        const key = String(payload.level);
        if (payload.level > prev.unlockedLevel && !prev.completedLevels[key]) {
          return prev;
        }
        const nowIso = new Date().toISOString();
        const existing = prev.completedLevels[key];
        const next: BusStandProgress = {
          unlockedLevel: Math.min(30, Math.max(prev.unlockedLevel, payload.level + 1)),
          completedLevels: {
            ...prev.completedLevels,
            [key]: {
              level: payload.level,
              stars: Math.max(existing?.stars ?? 1, payload.stars) as 1 | 2 | 3,
              bestMoves: existing ? Math.min(existing.bestMoves, payload.moves) : payload.moves,
              bestScore: Math.max(existing?.bestScore ?? 0, payload.score),
              completedAt: nowIso,
            },
          },
          updatedAt: nowIso,
        };
        if (mode === 'sandbox') {
          try {
            localStorage.setItem('rewardly_sandbox_bus_stand_progress', JSON.stringify(next));
          } catch {
            // Ignore storage quota errors
          }
        }
        return next;
      });
    },
    [mode]
  );

  const startGameSession = useCallback(
    async (
      gameId: string
    ): Promise<{ ok: boolean; session?: GameSessionRecord; rewardsActive?: boolean; message?: string }> => {
      if (mode === 'guest' || !user) {
        // Guests play 2048 freely in the browser without creating server reward sessions.
        return { ok: false, rewardsActive: false, message: t.games.guestPlayNote };
      }

      if (mode === 'firebase') {
        try {
          const res = await workersApi.startGameSession(gameId);
          setGameSettings(normalizeGameSettings(res.settings));
          setGameProgress(res.progress);
          return {
            ok: true,
            session: res.session,
            rewardsActive: res.rewardsActive,
          };
        } catch (err: unknown) {
          return {
            ok: false,
            message: mapServerError(err instanceof Error ? err.message : 'Unable to start game session.'),
          };
        }
      }

      // Sandbox Mode Session Simulation
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const dhakaDate = getDhakaDateString();
      const session: GameSessionRecord = {
        sessionId: `gsess_sandbox_${nowMs}`,
        userId: user.uid,
        gameId,
        status: 'active',
        dhakaDate,
        startedAt: nowIso,
        lastInteractionAt: nowIso,
        lastHeartbeatAt: nowIso,
        lastSequence: 0,
        verifiedActiveSeconds: 0,
        awardedMinutes: 0,
        awardedPoints_x100000: 0,
        bestScore: 0,
        moveCount: 0,
      };
      sandboxGameStateRef.current = {
        session,
        lastAccountedMs: nowMs,
        lastInteractionMs: nowMs,
      };
      setGameProgress((prev) => ({
        ...prev,
        dhakaDate,
        activeSessionId: session.sessionId,
        updatedAt: nowIso,
      }));
      return {
        ok: true,
        session,
        rewardsActive: settings.campaignToggles.games && gameSettings.rewardEnabled,
      };
    },
    [gameSettings.rewardEnabled, mapServerError, mode, settings.campaignToggles.games, t.games.guestPlayNote, user]
  );

  const sendGameSlice = useCallback(
    async (
      action: 'event' | 'heartbeat' | 'pause' | 'resume' | 'end',
      payload: GameSlicePayload
    ): Promise<(GameSliceResponse & { ok: true }) | { ok: false; message: string }> => {
      if (mode === 'guest' || !user) {
        return { ok: false, message: t.games.guestPlayNote };
      }

      if (mode === 'firebase') {
        try {
          let res: GameSliceResponse;
          if (action === 'heartbeat') res = await workersApi.sendGameHeartbeat(payload);
          else if (action === 'pause') res = await workersApi.pauseGameSession(payload);
          else if (action === 'resume') res = await workersApi.resumeGameSession(payload);
          else if (action === 'end') res = await workersApi.endGameSession(payload);
          else res = await workersApi.sendGameEvent(payload);

          setGameProgress(res.progress);
          if (res.pointsAwarded_x100000 > 0) {
            setWallet((w) => ({
              ...w,
              availablePoints_x100000: w.availablePoints_x100000 + res.pointsAwarded_x100000,
              lifetimeEarnedPoints_x100000: w.lifetimeEarnedPoints_x100000 + res.pointsAwarded_x100000,
              qualifyingEarnedPoints_x100000: w.qualifyingEarnedPoints_x100000 + res.pointsAwarded_x100000,
              todayEarnedPoints_x100000: w.todayEarnedPoints_x100000 + res.pointsAwarded_x100000,
              updatedAt: new Date().toISOString(),
            }));
            refreshGamesSummary().catch(() => undefined);
          }
          return { ok: true, ...res };
        } catch (err: unknown) {
          return {
            ok: false,
            message: mapServerError(err instanceof Error ? err.message : 'Unable to sync game activity.'),
          };
        }
      }

      // Sandbox Mode Verification Simulation
      const sb = sandboxGameStateRef.current;
      if (!sb.session || sb.session.sessionId !== payload.sessionId) {
        return { ok: false, message: 'Sandbox game session expired.' };
      }
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const rawElapsedSec = Math.max(0, Math.floor((nowMs - sb.lastAccountedMs) / 1000));
      const genuineMove = payload.eventType === 'move' && payload.boardChanged === true && !payload.isPaused && !payload.isGameOver;
      const rewardsActive = settings.campaignToggles.games && gameSettings.rewardEnabled;
      const isPlayable =
        rewardsActive &&
        (sb.session.status === 'active' || action === 'resume') &&
        payload.isVisible &&
        payload.isFocused &&
        !payload.isPaused &&
        !payload.isGameOver &&
        !payload.isShowingAd;

      let eligibleSec = 0;
      let idlePaused = false;
      if (isPlayable && rawElapsedSec > 0 && !gameProgress.dailyCapReached) {
        if (genuineMove) {
          eligibleSec = Math.min(rawElapsedSec, 25);
        } else if (action !== 'event' || payload.eventType !== 'move') {
          if (nowMs - sb.lastInteractionMs <= 35000) {
            eligibleSec = Math.min(rawElapsedSec, 25);
          } else {
            idlePaused = true;
          }
        }
      }

      const calc = calculateGameMinuteRewards({
        previousRemainderSeconds: gameProgress.remainderSeconds,
        deltaActiveSeconds: eligibleSec,
        minutesAwardedToday: gameProgress.minutesAwardedToday,
        pointsAwardedToday_x100000: gameProgress.pointsAwardedToday_x100000,
        activeSecondsToday: gameProgress.activeSecondsToday,
        dailyMinutesLimit: gameSettings.dailyActiveLimitMinutes,
        rewardPerMinute_x100000: gameSettings.rewardPerActiveMinute_x100000,
      });

      const nextStatus: GameSessionRecord['status'] =
        action === 'end' ? 'ended' : action === 'pause' || payload.isPaused ? 'paused' : 'active';
      const updatedSession: GameSessionRecord = {
        ...sb.session,
        status: nextStatus,
        lastSequence: payload.sequence,
        lastHeartbeatAt: nowIso,
        lastInteractionAt: genuineMove ? nowIso : sb.session.lastInteractionAt,
        verifiedActiveSeconds: sb.session.verifiedActiveSeconds + calc.addedEligibleSeconds,
        awardedMinutes: sb.session.awardedMinutes + calc.completedMinutesAwarded,
        awardedPoints_x100000: sb.session.awardedPoints_x100000 + calc.pointsAwarded_x100000,
        bestScore: Math.max(sb.session.bestScore, Number(payload.score ?? 0)),
        moveCount: sb.session.moveCount + (genuineMove ? 1 : 0),
        ...(nextStatus === 'ended' ? { endedAt: nowIso } : {}),
      };
      sandboxGameStateRef.current = {
        session: updatedSession,
        lastAccountedMs: nowMs,
        lastInteractionMs: genuineMove ? nowMs : sb.lastInteractionMs,
      };

      const nextProgress: GameUserProgress = {
        ...gameProgress,
        activeSecondsToday: calc.newActiveSecondsToday,
        minutesAwardedToday: calc.newMinutesAwardedToday,
        pointsAwardedToday_x100000: calc.newPointsAwardedToday_x100000,
        remainderSeconds: calc.newRemainderSeconds,
        dailyCapReached: calc.dailyCapReached,
        activeSessionId: nextStatus === 'ended' ? null : updatedSession.sessionId,
        updatedAt: nowIso,
      };
      setGameProgress(nextProgress);

      if (calc.pointsAwarded_x100000 > 0) {
        const txnId = `TXN-${nowMs.toString().slice(-6)}`;
        setWallet((w) => ({
          ...w,
          availablePoints_x100000: w.availablePoints_x100000 + calc.pointsAwarded_x100000,
          lifetimeEarnedPoints_x100000: w.lifetimeEarnedPoints_x100000 + calc.pointsAwarded_x100000,
          qualifyingEarnedPoints_x100000: w.qualifyingEarnedPoints_x100000 + calc.pointsAwarded_x100000,
          todayEarnedPoints_x100000: w.todayEarnedPoints_x100000 + calc.pointsAwarded_x100000,
          updatedAt: nowIso,
        }));
        setTransactions((prev) => [
          {
            transactionId: txnId,
            userId: user.uid,
            type: 'GAME_REWARD',
            points_x100000: calc.pointsAwarded_x100000,
            status: 'completed',
            source: `games_${updatedSession.gameId}`,
            referenceId: updatedSession.sessionId,
            idempotencyKey: `game_${updatedSession.sessionId}_${calc.newMinutesAwardedToday}`,
            description: `${gamesCatalog.find((g) => g.id === updatedSession.gameId)?.title || 'Games Arcade'} active gameplay reward (${calc.completedMinutesAwarded} verified min · +${formatPointsX100000(calc.pointsAwarded_x100000)} pts)`,
            metadata: { gameId: updatedSession.gameId, minutesAwarded: calc.completedMinutesAwarded },
            createdAt: nowIso,
          },
          ...prev,
        ]);
        setGameLedger((prev) => [
          {
            ledgerId: `gled_${nowMs}`,
            userId: user.uid,
            gameId: updatedSession.gameId,
            sessionId: updatedSession.sessionId,
            dhakaDate: nextProgress.dhakaDate,
            minutesAwarded: calc.completedMinutesAwarded,
            pointsAwarded_x100000: calc.pointsAwarded_x100000,
            transactionId: txnId,
            createdAt: nowIso,
          },
          ...prev,
        ]);
      }

      return {
        ok: true,
        session: updatedSession,
        progress: nextProgress,
        pointsAwarded_x100000: calc.pointsAwarded_x100000,
        completedMinutesAwarded: calc.completedMinutesAwarded,
        idlePaused,
        dailyCapReached: calc.dailyCapReached,
      };
    },
    [
      gameProgress,
      gameSettings.dailyActiveLimitMinutes,
      gameSettings.rewardEnabled,
      gameSettings.rewardPerActiveMinute_x100000,
      mapServerError,
      mode,
      refreshGamesSummary,
      settings.campaignToggles.games,
      t.games.guestPlayNote,
      user,
    ]
  );

  const requestMobileRecharge = async (
    operator: TelecomOperator,
    phoneNumber: string,
    amountBdt: number
  ): Promise<ActionResult> => {
    if (!user || mode === 'guest') {
      requireAuthOrPrompt('/redeem', 'Redeem Rewards');
      return { ok: false, message: t.errors.unauthorized };
    }
    if (!/^(\+?88)?01[3-9][0-9]{8}$/.test(phoneNumber.trim())) {
      return { ok: false, message: 'Enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX).' };
    }

    const pointsRequired_x100000 = bdtToRequiredPointsX100000(amountBdt, settings.conversionRateBdtPer100Pts);
    if (pointsRequired_x100000 < settings.minRedemptionPoints_x100000) {
      return {
        ok: false,
        message: `Minimum redemption is ${formatPointsX100000(settings.minRedemptionPoints_x100000)} points.`,
      };
    }
    if (wallet.availablePoints_x100000 < pointsRequired_x100000) {
      return { ok: false, message: 'Insufficient available points.' };
    }

    setBusyAction('recharge');
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.requestRecharge(operator, phoneNumber.trim(), amountBdt);
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: true, message: res.message };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return { ok: false, message: mapServerError(msg) };
        }
      }

      const requestId = `RCH-${Date.now().toString().slice(-6)}`;
      const newReq: RechargeRequest = {
        requestId,
        userId: user.uid,
        operator,
        phoneNumber: phoneNumber.trim(),
        amountBdt,
        pointsRequired_x100000,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      setRecharges((prev) => [newReq, ...prev]);
      setWallet((w) => ({
        ...w,
        availablePoints_x100000: w.availablePoints_x100000 - pointsRequired_x100000,
        pendingPoints_x100000: w.pendingPoints_x100000 + pointsRequired_x100000,
        updatedAt: new Date().toISOString(),
      }));
      setTransactions((prev) => [
        {
          transactionId: `TXN-${Date.now().toString().slice(-6)}`,
          userId: user.uid,
          type: 'REDEMPTION',
          points_x100000: -pointsRequired_x100000,
          status: 'pending',
          source: 'mobile_recharge',
          referenceId: requestId,
          idempotencyKey: `rch_${requestId}`,
          description: `${operator} ${amountBdt} BDT recharge (${phoneNumber.trim()})`,
          metadata: { operator, amountBdt },
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      return {
        ok: true,
        message: 'Recharge request submitted as Pending. Admin fulfillment required before marking completed.',
      };
    } finally {
      setBusyAction(null);
    }
  };

  const requestGiftCardRedemption = async (giftCardId: string): Promise<ActionResult> => {
    if (!user || mode === 'guest') {
      requireAuthOrPrompt('/redeem', 'Redeem Rewards');
      return { ok: false, message: t.errors.unauthorized };
    }
    const card = giftCards.find((g) => g.id === giftCardId);
    if (!card || !card.active) return { ok: false, message: 'Gift card unavailable.' };
    if (card.stockCount <= 0) return { ok: false, message: 'Out of stock.' };
    if (wallet.availablePoints_x100000 < card.pointsRequired_x100000) {
      return { ok: false, message: 'Insufficient available points.' };
    }

    setBusyAction(`gift_${giftCardId}`);
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.requestGiftCard(giftCardId);
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: true, message: res.message };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return { ok: false, message: mapServerError(msg) };
        }
      }

      const redemptionId = `GCR-${Date.now().toString().slice(-6)}`;
      setGiftCards((prev) =>
        prev.map((g) => (g.id === giftCardId ? { ...g, stockCount: g.stockCount - 1 } : g))
      );
      setGiftRedemptions((prev) => [
        {
          redemptionId,
          userId: user.uid,
          giftCardId,
          title: card.title,
          valueLabel: card.valueLabel,
          pointsRequired_x100000: card.pointsRequired_x100000,
          status: 'pending',
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      setWallet((w) => ({
        ...w,
        availablePoints_x100000: w.availablePoints_x100000 - card.pointsRequired_x100000,
        pendingPoints_x100000: w.pendingPoints_x100000 + card.pointsRequired_x100000,
        updatedAt: new Date().toISOString(),
      }));
      setTransactions((prev) => [
        {
          transactionId: `TXN-${Date.now().toString().slice(-6)}`,
          userId: user.uid,
          type: 'REDEMPTION',
          points_x100000: -card.pointsRequired_x100000,
          status: 'pending',
          source: 'gift_card_redemption',
          referenceId: redemptionId,
          idempotencyKey: `gcr_${redemptionId}`,
          description: `${card.title} (${card.valueLabel})`,
          metadata: { giftCardId },
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      return {
        ok: true,
        message: 'Gift card order placed in Pending queue for verified supplier delivery.',
      };
    } finally {
      setBusyAction(null);
    }
  };

  const markNotificationRead = async (notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.notificationId === notificationId ? { ...n, read: true } : n))
    );
    if (mode === 'firebase' && user) {
      try {
        await updateDoc(doc(db, 'notifications', notificationId), { read: true });
      } catch {
        // Ignore if sandbox-only notification
      }
    }
  };

  // --- Single-Owner Private Admin Operations (Server-Verified) ---
  const adminSaveSettings = async (next: AppSettings): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    const updated = normalizeSettings({ ...next, updatedAt: new Date().toISOString() });
    if (mode === 'firebase') {
      try {
        await workersApi.configureAdminRewards({
          quizPointsPerCorrect_x100000: updated.quizPointsPerCorrect_x100000,
          dailyQuizLimit: updated.dailyQuizLimit,
          adPointsPerCompletion_x100000: updated.adPointsPerCompletion_x100000,
          dailyAdLimit: updated.dailyAdLimit,
          adDailyMaxPoints_x100000: updated.adDailyMaxPoints_x100000,
          referralRewardPoints_x100000: updated.referralRewardPoints_x100000,
          referralQualificationThreshold_x100000: updated.referralQualificationThreshold_x100000,
          socialPointsPer500Views_x100000: updated.socialPointsPer500Views_x100000,
          checkinDailyPoints_x100000: updated.checkinDailyPoints_x100000,
          checkinWeeklyBonus_x100000: updated.checkinWeeklyBonus_x100000,
          checkinMonthlyBonus_x100000: updated.checkinMonthlyBonus_x100000,
          minRedemptionPoints_x100000: updated.minRedemptionPoints_x100000,
          dailyEarnCapPoints_x100000: updated.dailyEarnCapPoints_x100000,
          conversionRateBdtPer100Pts: updated.conversionRateBdtPer100Pts,
          campaignToggles: updated.campaignToggles,
          socialPlatforms: updated.socialPlatforms,
        });
        if (firebaseUser) await loadFirebaseData(firebaseUser);
      } catch (err: unknown) {
        return {
          ok: false,
          message: mapServerError(err instanceof Error ? err.message : 'Failed to save platform configuration.'),
        };
      }
    }
    setSettings(updated);
    return { ok: true, message: 'Platform configuration saved & logged.' };
  };

  const adminUpdateGameSettings = async (next: Partial<GameSettings>): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    if (mode === 'firebase') {
      try {
        const res = await workersApi.adminSaveGameSettings(next);
        setGameSettings(normalizeGameSettings(res.settings));
        if (firebaseUser) await loadFirebaseData(firebaseUser);
        return { ok: true, message: res.message };
      } catch (err: unknown) {
        return {
          ok: false,
          message: mapServerError(err instanceof Error ? err.message : 'Unable to save Games configuration.'),
        };
      }
    }
    setGameSettings((prev) => normalizeGameSettings({ ...prev, ...next, updatedAt: new Date().toISOString() }));
    return { ok: true, message: 'Games settings updated.' };
  };

  const adminUpsertGameCatalog = async (
    game: Partial<GameCatalogItem> & { id: string }
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    if (mode === 'firebase') {
      try {
        const res = await workersApi.adminUpsertGameCatalog(game);
        setGamesCatalog((prev) =>
          prev.some((g) => g.id === res.game.id)
            ? prev.map((g) => (g.id === res.game.id ? res.game : g))
            : [...prev, res.game]
        );
        return { ok: true, message: `Updated ${res.game.title}.` };
      } catch (err: unknown) {
        return {
          ok: false,
          message: mapServerError(err instanceof Error ? err.message : 'Unable to update game catalog.'),
        };
      }
    }
    setGamesCatalog((prev) => prev.map((g) => (g.id === game.id ? { ...g, ...game } : g)));
    return { ok: true, message: 'Game catalog updated.' };
  };

  const adminAddQuizChallenge = async (
    challenge: Omit<QuizChallenge, 'id'> & { correctIndex: number }
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    let id = `q_${Date.now()}`;
    if (mode === 'firebase') {
      try {
        const res = await workersApi.addAdminQuiz({
          categoryId: challenge.categoryId,
          difficulty: challenge.difficulty,
          prompt: challenge.prompt,
          promptBn: challenge.promptBn,
          options: challenge.options,
          optionsBn: challenge.optionsBn,
          points_x100000: challenge.points_x100000,
          timeLimitSec: challenge.timeLimitSec,
          correctIndex: challenge.correctIndex ?? 0,
        });
        id = res.questionId;
      } catch (err: unknown) {
        return {
          ok: false,
          message: mapServerError(err instanceof Error ? err.message : 'Unable to add quiz question.'),
        };
      }
    }
    const publicChallenge: QuizChallenge = {
      id,
      categoryId: challenge.categoryId,
      difficulty: challenge.difficulty as QuizDifficulty,
      prompt: challenge.prompt,
      promptBn: challenge.promptBn,
      options: challenge.options,
      optionsBn: challenge.optionsBn,
      points_x100000: challenge.points_x100000,
      timeLimitSec: challenge.timeLimitSec,
      active: challenge.active,
      correctIndex: challenge.correctIndex,
    };
    setChallenges((prev) => [publicChallenge, ...prev]);
    return { ok: true, message: 'Quiz question added (answer key isolated server-side).' };
  };

  const adminDeleteQuizChallenge = async (questionId: string): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    if (mode === 'firebase') {
      try {
        await workersApi.deleteAdminQuiz(questionId);
      } catch (err: unknown) {
        return {
          ok: false,
          message: mapServerError(err instanceof Error ? err.message : 'Unable to delete quiz question.'),
        };
      }
    }
    setChallenges((prev) => prev.filter((c) => c.id !== questionId));
    return { ok: true, message: 'Quiz question deleted.' };
  };

  const adminProcessRecharge = async (
    requestId: string,
    status: 'completed' | 'rejected',
    reference?: string,
    note?: string
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    const target = recharges.find((r) => r.requestId === requestId);
    if (!target) return { ok: false, message: 'Recharge request not found.' };

    if (mode === 'firebase') {
      try {
        await workersApi.adminProcessRecharge(requestId, status, reference, note);
        if (firebaseUser) await loadFirebaseData(firebaseUser);
        return { ok: true, message: `Recharge request marked ${status}.` };
      } catch (err: unknown) {
        return {
          ok: false,
          message: mapServerError(err instanceof Error ? err.message : 'Unable to process recharge.'),
        };
      }
    }

    setRecharges((prev) =>
      prev.map((r) =>
        r.requestId === requestId
          ? {
              ...r,
              status,
              providerReference: reference || `MAN-${Date.now().toString().slice(-4)}`,
              adminNote: note,
              processedAt: new Date().toISOString(),
            }
          : r
      )
    );
    return { ok: true, message: `Recharge request marked ${status}.` };
  };

  const adminProcessGiftRedemption = async (
    redemptionId: string,
    status: 'fulfilled' | 'rejected',
    reference?: string
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    if (mode === 'firebase') {
      try {
        await workersApi.adminProcessGiftRedemption(redemptionId, status, reference);
        if (firebaseUser) await loadFirebaseData(firebaseUser);
        return { ok: true, message: `Gift card redemption marked ${status}.` };
      } catch (err: unknown) {
        return {
          ok: false,
          message: mapServerError(err instanceof Error ? err.message : 'Unable to process gift redemption.'),
        };
      }
    }
    setGiftRedemptions((prev) =>
      prev.map((g) =>
        g.redemptionId === redemptionId
          ? {
              ...g,
              status,
              deliveryReference: reference || `SUP-${Date.now().toString().slice(-5)}`,
              fulfilledAt: new Date().toISOString(),
            }
          : g
      )
    );
    return { ok: true, message: `Gift card redemption marked ${status}.` };
  };

  const adminUpdateGiftCardStock = async (
    giftCardId: string,
    stockCount: number,
    pointsRequired_x100000: number,
    active: boolean
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    const card = giftCards.find((g) => g.id === giftCardId);
    if (!card) return { ok: false, message: 'Gift card not found.' };
    if (mode === 'firebase') {
      try {
        await workersApi.adminUpdateGiftCard(giftCardId, {
          stockCount,
          pointsRequired_x100000,
          active,
        });
      } catch (err: unknown) {
        return {
          ok: false,
          message: mapServerError(err instanceof Error ? err.message : 'Unable to update gift card.'),
        };
      }
    }
    const updated = { ...card, stockCount, pointsRequired_x100000, active };
    setGiftCards((prev) => prev.map((g) => (g.id === giftCardId ? updated : g)));
    return { ok: true, message: 'Gift card inventory updated.' };
  };

  const adminAdjustUserPoints = async (
    targetUid: string,
    deltaPoints_x100000: number,
    reason: string
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    if (mode !== 'firebase') {
      return { ok: false, message: 'Server-side admin authorization required.' };
    }
    try {
      await workersApi.adminAdjustUserPoints(targetUid, deltaPoints_x100000, reason);
      if (firebaseUser) await loadFirebaseData(firebaseUser);
      return {
        ok: true,
        message: `Wallet adjusted by ${formatPointsX100000(deltaPoints_x100000, { signed: true })} pts.`,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        message: mapServerError(err instanceof Error ? err.message : 'Unable to adjust points.'),
      };
    }
  };

  const adminUpdateUserStatus = async (
    targetUid: string,
    status: 'active' | 'suspended' | 'flagged'
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    if (mode !== 'firebase') {
      return { ok: false, message: 'Server-side admin authorization required.' };
    }
    try {
      await workersApi.adminUpdateUserStatus(targetUid, status);
      setAdminUsersList((prev) =>
        prev.map((u) => (u.uid === targetUid ? { ...u, status } : u))
      );
      return { ok: true, message: `User ${targetUid} marked ${status}.` };
    } catch (err: unknown) {
      return {
        ok: false,
        message: mapServerError(err instanceof Error ? err.message : 'Unable to update user status.'),
      };
    }
  };

  const adminResolveFraudAlert = async (
    alertId: string,
    status: 'resolved' | 'dismissed'
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    if (mode === 'firebase') {
      try {
        await workersApi.adminResolveFraudAlert(alertId, status);
      } catch (err: unknown) {
        return {
          ok: false,
          message: mapServerError(err instanceof Error ? err.message : 'Unable to resolve fraud alert.'),
        };
      }
    }
    setFraudAlerts((prev) => prev.map((a) => (a.alertId === alertId ? { ...a, status } : a)));
    return { ok: true, message: `Fraud alert ${alertId} marked ${status}.` };
  };

  const adminSendNotification = async (payload: {
    userId: string;
    title: string;
    body: string;
    type?: 'reward' | 'redemption' | 'system' | 'security';
  }): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    if (mode !== 'firebase') {
      return { ok: false, message: 'Server-side admin authorization required.' };
    }
    try {
      await workersApi.adminSendNotification(payload);
      if (firebaseUser) await loadFirebaseData(firebaseUser);
      return { ok: true, message: 'Notification sent and logged.' };
    } catch (err: unknown) {
      return {
        ok: false,
        message: mapServerError(err instanceof Error ? err.message : 'Unable to send notification.'),
      };
    }
  };

  const adminSeedInitialData = async (): Promise<ActionResult> => {
    if (!user?.isAdmin || mode !== 'firebase') {
      return { ok: false, message: 'Requires authenticated Admin in Live Firebase mode.' };
    }
    try {
      const res = await workersApi.adminSeedCatalog({
        categories: INITIAL_QUIZ_CATEGORIES,
        challenges: INITIAL_QUIZ_CHALLENGES,
        giftCards: INITIAL_GIFT_CARDS,
        videos: INITIAL_PUBLIC_VIDEOS,
        leaderboard: INITIAL_LEADERBOARD,
        settings: INITIAL_APP_SETTINGS,
      });
      if (firebaseUser) await loadFirebaseData(firebaseUser);
      return { ok: true, message: res.message };
    } catch (err: unknown) {
      return {
        ok: false,
        message: mapServerError(err instanceof Error ? err.message : 'Unable to seed Firestore catalog.'),
      };
    }
  };

  return (
    <RewardsContext.Provider
      value={{
        mode,
        permissions,
        authReady,
        authChecking,
        adminVerificationError,
        firebaseUser,
        user,
        wallet,
        transactions,
        settings,
        categories,
        challenges,
        publicVideos,
        quizAttempts,
        checkins,
        referrals,
        myReferralRecord,
        socialVideos,
        socialSnapshots,
        adRewardRecords,
        adStatus,
        gamesCatalog,
        gameSettings,
        gameProgress,
        gameLedger,
        busStandProgress,
        adminGameSessions,
        recharges,
        giftCards,
        giftRedemptions,
        campaigns,
        fraudAlerts,
        notifications,
        leaderboard,
        auditLogs,
        adminAnalytics,
        adminUsersList,
        adminSessionAuthTime,
        busyAction,
        lastError,
        clearError,
        conversionPrompt,
        authModal,
        pendingRedirectPath,
        requireAuthOrPrompt,
        openAuthModal,
        closeConversionModal,
        closeAuthModal,
        consumeRedirectPath,
        enterSandbox,
        exitToAuth,
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        sendResetPassword,
        resendVerificationEmail,
        reauthenticateAdmin,
        checkGuestQuizAnswer,
        updateUserProfileData,
        submitQuizAnswer,
        claimDailyCheckin,
        preflightRewardAd,
        registerReferralCode,
        submitSocialVideoUrl,
        syncSocialVideo,
        loadSocialFeedPage,
        refreshGamesSummary,
        refreshBusStandProgress,
        completeBusStandLevel,
        startGameSession,
        sendGameSlice,
        requestMobileRecharge,
        requestGiftCardRedemption,
        markNotificationRead,
        adminSaveSettings,
        adminUpdateGameSettings,
        adminUpsertGameCatalog,
        adminAddQuizChallenge,
        adminDeleteQuizChallenge,
        adminProcessRecharge,
        adminProcessGiftRedemption,
        adminUpdateGiftCardStock,
        adminAdjustUserPoints,
        adminUpdateUserStatus,
        adminResolveFraudAlert,
        adminSendNotification,
        adminSeedInitialData,
      }}
    >
      {children}
    </RewardsContext.Provider>
  );
};

export function useRewards() {
  const ctx = useContext(RewardsContext);
  if (!ctx) throw new Error('useRewards must be used within a RewardsProvider');
  return ctx;
}
