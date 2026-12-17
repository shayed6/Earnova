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
import { TvSlicePayload, TvSliceResponse, workersApi } from '../services/workersApi';
import { useLanguage } from './LanguageContext';
import {
  AdminAuditLog,
  AdRewardRecord,
  AdStatusSummary,
  AppSettings,
  CashWithdrawalRequest,
  DailyCheckin,
  FraudAlert,
  LeaderboardEntry,
  LiveTvDeviceType,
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
  TvRewardLedgerEntry,
  TvRewardSummary,
  TvViewingSession,
  UserProfile,
  Wallet,
  WalletTransaction,
  WithdrawalMethodConfig,
} from '../types/rewards';
import {
  EMPTY_TV_REWARD_SUMMARY,
  EMPTY_WALLET,
  getDhakaDateString,
  INITIAL_APP_SETTINGS,
  INITIAL_CAMPAIGNS,
  INITIAL_LEADERBOARD,
  INITIAL_PUBLIC_VIDEOS,
  INITIAL_QUIZ_CATEGORIES,
  INITIAL_QUIZ_CHALLENGES,
  SANDBOX_AD_RECORDS,
  SANDBOX_AUDIT_LOGS,
  SANDBOX_CHECKINS,
  SANDBOX_FRAUD_ALERTS,
  SANDBOX_NOTIFICATIONS,
  SANDBOX_QUIZ_ATTEMPTS,
  SANDBOX_RECHARGES,
  SANDBOX_REFERRALS,
  SANDBOX_SOCIAL_SNAPSHOTS,
  SANDBOX_SOCIAL_VIDEOS,
  SANDBOX_TRANSACTIONS,
  SANDBOX_TV_LEDGER,
  SANDBOX_TV_REWARD_SUMMARY,
  SANDBOX_USER,
  SANDBOX_WALLET,
  SANDBOX_WITHDRAWALS,
} from '../data/mockSandbox';
import {
  bdtToRequiredPointsX100000,
  calculateLiveTvBlockRewards,
  CONFIRMED_REWARDS_X100000,
  formatPointsX100000,
  pointsX100000ToBdt,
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
  tvRewardsSummary: TvRewardSummary;
  tvRewardLedger: TvRewardLedgerEntry[];
  tvViewingSessions: TvViewingSession[];
  recharges: RechargeRequest[];
  withdrawals: CashWithdrawalRequest[];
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

  // Live TV Watch Rewards Actions
  refreshTvRewardsSummary: () => Promise<void>;
  startTvWatchSession: (
    channelId: string,
    deviceType?: LiveTvDeviceType
  ) => Promise<{ ok: boolean; session?: TvViewingSession; summary?: TvRewardSummary; message?: string }>;
  sendTvWatchSlice: (
    action: 'heartbeat' | 'pause' | 'resume' | 'end',
    payload: TvSlicePayload
  ) => Promise<(TvSliceResponse & { ok: true }) | { ok: false; message: string }>;

  // Redemptions
  requestMobileRecharge: (operator: TelecomOperator, phoneNumber: string, amountBdt: number) => Promise<ActionResult>;
  requestCashWithdrawal: (payload: {
    methodId: 'bkash' | 'nagad';
    accountNumber: string;
    pointsToRedeem: number;
  }) => Promise<ActionResult>;
  markNotificationRead: (notificationId: string) => Promise<void>;

  // Admin Actions
  adminSaveSettings: (next: AppSettings) => Promise<ActionResult>;
  adminAddQuizChallenge: (challenge: Omit<QuizChallenge, 'id'> & { correctIndex: number }) => Promise<ActionResult>;
  adminDeleteQuizChallenge: (questionId: string) => Promise<ActionResult>;
  adminProcessRecharge: (
    requestId: string,
    status: 'processing' | 'completed' | 'rejected',
    reference?: string,
    note?: string
  ) => Promise<ActionResult>;
  adminProcessWithdrawal: (
    withdrawalId: string,
    status: 'processing' | 'completed' | 'rejected',
    reference?: string,
    note?: string
  ) => Promise<ActionResult>;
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
  const economyVersion = Number(r.economyVersion ?? 0);

  let quizPts = getSettingVal(
    'quizPointsPerCorrect_x100000',
    'quizPointsPerCorrect_x100',
    INITIAL_APP_SETTINGS.quizPointsPerCorrect_x100000
  );
  if (economyVersion < 3 && quizPts === 5000) {
    quizPts = INITIAL_APP_SETTINGS.quizPointsPerCorrect_x100000;
  }

  let checkinPts = getSettingVal(
    'checkinDailyPoints_x100000',
    'checkinDailyPoints_x100',
    INITIAL_APP_SETTINGS.checkinDailyPoints_x100000
  );
  if (economyVersion < 3 && (checkinPts === 1500000 || checkinPts === 5000)) {
    checkinPts = INITIAL_APP_SETTINGS.checkinDailyPoints_x100000;
  }

  const rawMethods = Array.isArray(r.withdrawalMethods)
    ? (r.withdrawalMethods as WithdrawalMethodConfig[])
    : INITIAL_APP_SETTINGS.withdrawalMethods;

  const withdrawalMethods: WithdrawalMethodConfig[] = INITIAL_APP_SETTINGS.withdrawalMethods.map((def) => {
    const match = rawMethods.find((m) => m.id === def.id);
    return match ? { ...def, ...match } : { ...def };
  });

  const enabledRechargeOperators = Array.isArray(r.enabledRechargeOperators)
    ? (r.enabledRechargeOperators.filter((op) =>
        ['Grameenphone', 'Robi', 'Banglalink', 'Airtel', 'Teletalk'].includes(String(op))
      ) as TelecomOperator[])
    : [...INITIAL_APP_SETTINGS.enabledRechargeOperators];

  const minRecharge = Math.max(
    CONFIRMED_REWARDS_X100000.RECHARGE_MIN_POINTS,
    Number(r.minRechargePoints_x100000 ?? INITIAL_APP_SETTINGS.minRechargePoints_x100000)
  );
  const minWithdrawal = Math.max(
    CONFIRMED_REWARDS_X100000.WITHDRAWAL_MIN_POINTS,
    Number(r.minWithdrawalPoints_x100000 ?? INITIAL_APP_SETTINGS.minWithdrawalPoints_x100000)
  );

  return {
    ...INITIAL_APP_SETTINGS,
    ...(raw as Partial<AppSettings>),
    economyVersion: Math.max(3, economyVersion || 3),
    minRedemptionPoints_x100000: minRecharge,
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
    quizPointsPerCorrect_x100000: quizPts,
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
    checkinDailyPoints_x100000: checkinPts,
    rechargeEnabled: r.rechargeEnabled !== false,
    minRechargePoints_x100000: minRecharge,
    enabledRechargeOperators,
    withdrawalEnabled: r.withdrawalEnabled !== false,
    minWithdrawalPoints_x100000: minWithdrawal,
    withdrawalMethods,
    quizAdEveryQuestions: Number.isFinite(Number(r.quizAdEveryQuestions))
      ? Math.max(0, Math.trunc(Number(r.quizAdEveryQuestions)))
      : INITIAL_APP_SETTINGS.quizAdEveryQuestions,
    quizAdPlacement: (r.quizAdPlacement as AppSettings['quizAdPlacement']) ?? null,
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
      quiz: toggles.quiz !== false,
      ads: toggles.ads !== false,
      checkin: toggles.checkin !== false,
      referral: toggles.referral !== false,
      social: toggles.social !== false,
    },
    socialPlatforms:
      (raw as Partial<AppSettings>)?.socialPlatforms || INITIAL_APP_SETTINGS.socialPlatforms,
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

  // Live TV Watch Rewards State
  const [tvRewardsSummary, setTvRewardsSummary] = useState<TvRewardSummary>(EMPTY_TV_REWARD_SUMMARY);
  const [tvRewardLedger, setTvRewardLedger] = useState<TvRewardLedgerEntry[]>([]);
  const [tvViewingSessions, setTvViewingSessions] = useState<TvViewingSession[]>([]);
  const sandboxTvStateRef = useRef<{
    session: TvViewingSession | null;
    lastSliceAtMs: number;
  }>({ session: null, lastSliceAtMs: 0 });

  const [recharges, setRecharges] = useState<RechargeRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<CashWithdrawalRequest[]>([]);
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
      LIVE_TV_REWARD: 0,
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
      if (raw.includes('ALREADY_CHECKED_IN')) {
        return 'Already claimed today (Asia/Dhaka).';
      }
      if (
        raw.includes('FIREBASE_SA_NOT_CONFIGURED') ||
        raw.includes('FIREBASE_SA_CLIENT_EMAIL and FIREBASE_SA_PRIVATE_KEY') ||
        raw.includes('config_missing')
      ) {
        return 'Server configuration required: Set FIREBASE_SA_CLIENT_EMAIL and FIREBASE_SA_PRIVATE_KEY in Cloudflare Workers Secrets (earnova).';
      }
      if (raw.includes('DUPLICATE_QUIZ_ATTEMPT') || raw.includes('ALREADY_EXISTS')) {
        return t.errors.duplicateQuiz;
      }
      if (raw.includes('DUPLICATE_RECHARGE_REQUEST')) {
        return 'Duplicate mobile recharge request detected. Your previous request is already in progress.';
      }
      if (raw.includes('DUPLICATE_WITHDRAWAL_REQUEST')) {
        return 'Duplicate cash withdrawal request detected. Your previous request is already in progress.';
      }
      if (raw.includes('WITHDRAWAL_METHOD_UNAVAILABLE')) {
        return 'Selected cash withdrawal method is currently disabled or pending Admin configuration.';
      }
      if (raw.includes('MIN_RECHARGE_NOT_MET')) {
        return 'Minimum mobile recharge requires at least 10,000 points (BDT 50.00).';
      }
      if (raw.includes('MIN_WITHDRAWAL_NOT_MET')) {
        return 'Minimum cash withdrawal requires at least 100,000 points (BDT 500.00).';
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
    setTvRewardsSummary({ ...EMPTY_TV_REWARD_SUMMARY, dhakaDate: getDhakaDateString() });
    setTvRewardLedger([]);
    setTvViewingSessions([]);
    sandboxTvStateRef.current = { session: null, lastSliceAtMs: 0 };
    setRemoteAnalytics(null);
    setRecharges([]);
    setWithdrawals([]);
    setFraudAlerts([]);
    setNotifications([]);
    setAuditLogs([]);
    setAdminUsersList([]);
    setAdminSessionAuthTime(null);
    setAdminVerificationError(null);
  }, []);

  const loadPublicCatalog = useCallback(async () => {
    try {
      const [catSnap, chalSnap, vidSnap, settingsSnap, lbSnap] =
        await Promise.all([
          getDocs(query(collection(db, 'quiz_categories'), where('active', '==', true), limit(20))),
          getDocs(query(collection(db, 'quiz_challenges'), where('active', '==', true), limit(60))),
          getDocs(query(collection(db, 'video_campaigns'), where('active', '==', true), limit(24))),
          getDoc(doc(db, 'app_settings', 'global')),
          getDoc(doc(db, 'leaderboards', 'weekly')),
        ]);

      let normalizedSettings = INITIAL_APP_SETTINGS;
      if (settingsSnap.exists()) {
        normalizedSettings = normalizeSettings(settingsSnap.data() as Record<string, unknown>);
        setSettings(normalizedSettings);
      }
      if (!catSnap.empty) {
        setCategories(catSnap.docs.map((d) => d.data() as QuizCategory));
      }
      if (!chalSnap.empty) {
        setChallenges(
          chalSnap.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            const customOverride = raw.customPointsOverride === true;
            const rawPts = readPointsUnits(raw, 'points_x100000', 'points_x100');
            return {
              ...(raw as unknown as QuizChallenge),
              points_x100000: customOverride && rawPts > 0
                ? rawPts
                : normalizedSettings.quizPointsPerCorrect_x100000,
            };
          })
        );
      }
      if (!vidSnap.empty) {
        setPublicVideos(vidSnap.docs.map((d) => d.data() as PublicVideoCampaign));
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
    } catch {
      // Fallback to initial public catalog constants until Admin seeds Firestore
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
    setTvRewardsSummary({ ...SANDBOX_TV_REWARD_SUMMARY });
    setTvRewardLedger([...SANDBOX_TV_LEDGER]);
    setTvViewingSessions([]);
    setRemoteAnalytics(null);
    setRecharges([...SANDBOX_RECHARGES]);
    setWithdrawals([...SANDBOX_WITHDRAWALS]);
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
        const [attemptsSnap, checkinsSnap, refSnap, myRefSnap, subSnap, rchSnap, wdrSnap, adSnap] =
          await Promise.all([
            getDocs(query(collection(db, 'quiz_attempts'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(25))),
            getDocs(query(collection(db, 'daily_checkins'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(14))),
            getDocs(query(collection(db, 'referrals'), where('referrerUid', '==', uid), orderBy('createdAt', 'desc'), limit(25))),
            getDoc(doc(db, 'referrals', uid)),
            getDocs(query(collection(db, 'social_video_submissions'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(20))),
            getDocs(query(collection(db, 'recharge_requests'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(20))),
            getDocs(query(collection(db, 'withdrawal_requests'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(20))),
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
              bonusType: 'daily',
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
        setWithdrawals(
          wdrSnap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as CashWithdrawalRequest),
              withdrawalId: String(data.withdrawalId || d.id),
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
        const [remoteStatus, tvSummaryRes, tvHistoryRes] = await Promise.all([
          workersApi.getAdStatus(),
          workersApi.getTvRewardsSummary().catch(() => null),
          workersApi.getTvRewardsHistory(20).catch(() => null),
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
        if (tvSummaryRes?.summary) {
          setTvRewardsSummary(tvSummaryRes.summary);
        }
        if (tvHistoryRes) {
          setTvRewardLedger(tvHistoryRes.ledger || []);
          setTvViewingSessions(tvHistoryRes.sessions || []);
        }
      } catch {
        // Workers optional when mounted separately
      }

      await loadPublicCatalog();

      if (profileData?.isAdmin) {
        try {
          const [analytics, overview] = await Promise.all([
            workersApi.getAdminAnalytics(),
            workersApi.getAdminOverview(),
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
          if (Array.isArray(analytics.tvLedger)) {
            setTvRewardLedger(analytics.tvLedger);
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
          if (Array.isArray(overview.recharges)) {
            setRecharges(overview.recharges);
          }
          if (Array.isArray(overview.withdrawals)) {
            setWithdrawals(overview.withdrawals);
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
        ? 'Email/Password sign-in is not yet enabled in Firebase Console -> Authentication -> Sign-in method.'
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
        ? 'Email/Password registration requires enabling Email/Password in Firebase Console -> Authentication -> Sign-in method.'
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
      const effectivePts = challenge.customPointsOverride
        ? challenge.points_x100000
        : settings.quizPointsPerCorrect_x100000;
      const awarded_x100000 = isCorrect ? effectivePts : 0;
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
      requireAuthOrPrompt('/checkin', 'Daily Login Reward');
      return { ok: false, message: t.errors.unauthorized };
    }
    if (!settings.campaignToggles.checkin) {
      return { ok: false, message: 'Daily Login campaign is currently disabled by Admin.' };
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
        return { ok: false, message: 'Already claimed today (Asia/Dhaka).' };
      }
      const nextStreak = (checkins[0]?.streakCount ?? 0) + 1;
      const reward_x100000 = settings.checkinDailyPoints_x100000;

      const record: DailyCheckin = {
        checkinId: `chk_${Date.now()}`,
        userId: user.uid,
        dhakaDate: todayDhaka,
        streakCount: nextStreak,
        rewardPoints_x100000: reward_x100000,
        bonusType: 'daily',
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
          description: `Daily Login Reward (+${formatPointsX100000(reward_x100000)} pts · Asia/Dhaka)`,
          metadata: { streakCount: nextStreak, dhakaDate: todayDhaka },
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      return {
        ok: true,
        message: `Daily login reward claimed! +${formatPointsX100000(reward_x100000)} points.`,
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

  // --- Live TV Watch Rewards ---
  const refreshTvRewardsSummary = useCallback(async () => {
    if (mode !== 'firebase' || !auth.currentUser) return;
    try {
      const [sumRes, histRes] = await Promise.all([
        workersApi.getTvRewardsSummary(),
        workersApi.getTvRewardsHistory(20).catch(() => null),
      ]);
      setTvRewardsSummary(sumRes.summary);
      if (histRes) {
        setTvRewardLedger(histRes.ledger || []);
        setTvViewingSessions(histRes.sessions || []);
      }
    } catch {
      // Ignore transient offline errors
    }
  }, [mode]);

  const startTvWatchSession = useCallback(
    async (
      channelId: string,
      deviceType: LiveTvDeviceType = 'desktop'
    ): Promise<{ ok: boolean; session?: TvViewingSession; summary?: TvRewardSummary; message?: string }> => {
      if (mode === 'guest' || !user) {
        return { ok: false, message: t.liveTv.guestWatchRewardsNote };
      }
      if (mode === 'firebase') {
        try {
          const res = await workersApi.startTvSession(channelId, deviceType);
          setTvRewardsSummary(res.summary);
          return { ok: true, session: res.session, summary: res.summary };
        } catch (err: unknown) {
          return {
            ok: false,
            message: mapServerError(err instanceof Error ? err.message : 'Unable to start Live TV watch session.'),
          };
        }
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const session: TvViewingSession = {
        sessionId: `tvsess_sandbox_${nowMs}`,
        userId: user.uid,
        channelId,
        channelName: channelId,
        deviceType,
        status: 'active',
        dhakaDate: getDhakaDateString(),
        startedAt: nowIso,
        lastSequence: 0,
        eligibleSeconds: 0,
        pointsEarned_x100000: 0,
        updatedAt: nowIso,
      };
      sandboxTvStateRef.current = { session, lastSliceAtMs: nowMs };
      return { ok: true, session, summary: tvRewardsSummary };
    },
    [mapServerError, mode, t.liveTv.guestWatchRewardsNote, tvRewardsSummary, user]
  );

  const sendTvWatchSlice = useCallback(
    async (
      action: 'heartbeat' | 'pause' | 'resume' | 'end',
      payload: TvSlicePayload
    ): Promise<(TvSliceResponse & { ok: true }) | { ok: false; message: string }> => {
      if (mode === 'guest' || !user) {
        return { ok: false, message: t.liveTv.guestWatchRewardsNote };
      }

      if (mode === 'firebase') {
        try {
          const res = await workersApi.sendTvSessionSlice(action, payload);
          setTvRewardsSummary(res.summary);
          if (res.pointsAwarded_x100000 > 0) {
            setWallet((w) => ({
              ...w,
              availablePoints_x100000: w.availablePoints_x100000 + res.pointsAwarded_x100000,
              lifetimeEarnedPoints_x100000: w.lifetimeEarnedPoints_x100000 + res.pointsAwarded_x100000,
              qualifyingEarnedPoints_x100000: w.qualifyingEarnedPoints_x100000 + res.pointsAwarded_x100000,
              todayEarnedPoints_x100000: w.todayEarnedPoints_x100000 + res.pointsAwarded_x100000,
              updatedAt: new Date().toISOString(),
            }));
            refreshTvRewardsSummary().catch(() => undefined);
          }
          return { ok: true, ...res };
        } catch (err: unknown) {
          return {
            ok: false,
            message: mapServerError(err instanceof Error ? err.message : 'Unable to sync Live TV activity.'),
          };
        }
      }

      const sb = sandboxTvStateRef.current;
      if (!sb.session || sb.session.sessionId !== payload.sessionId) {
        return { ok: false, message: 'Sandbox Live TV session expired.' };
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const rawElapsed = Math.max(0, Math.floor((nowMs - sb.lastSliceAtMs) / 1000));
      const cappedElapsed = Math.min(rawElapsed, 30);
      const isEligible =
        action !== 'pause' &&
        payload.isVisible &&
        payload.isFocused &&
        payload.isPlaying &&
        !payload.isPaused &&
        !payload.isShowingAd &&
        !payload.isBuffering &&
        !payload.hasError &&
        tvRewardsSummary.rewardEnabled &&
        tvRewardsSummary.dailyActiveLimitMinutes > 0;

      const calc = calculateLiveTvBlockRewards({
        previousRemainderSeconds: tvRewardsSummary.remainderSeconds,
        deltaActiveSeconds: isEligible ? cappedElapsed : 0,
        blocksAwardedToday: tvRewardsSummary.blocksAwardedToday,
        pointsAwardedToday_x100000: tvRewardsSummary.pointsAwardedToday_x100000,
        activeSecondsToday: tvRewardsSummary.activeSecondsToday,
        dailyActiveLimitMinutes: tvRewardsSummary.dailyActiveLimitMinutes,
        rewardPointsPerBlock_x100000: tvRewardsSummary.rewardPointsPerBlock_x100000,
        eligibleSecondsPerBlock: tvRewardsSummary.eligibleSecondsPerBlock,
        rewardEnabled: tvRewardsSummary.rewardEnabled,
      });

      const updatedSession: TvViewingSession = {
        ...sb.session,
        status: action === 'end' ? 'ended' : 'active',
        lastSequence: payload.sequence,
        eligibleSeconds: sb.session.eligibleSeconds + calc.acceptedActiveSeconds,
        pointsEarned_x100000: sb.session.pointsEarned_x100000 + calc.pointsAwarded_x100000,
        ...(action === 'end' ? { endedAt: nowIso } : {}),
        updatedAt: nowIso,
      };
      sandboxTvStateRef.current = { session: updatedSession, lastSliceAtMs: nowMs };

      const nextSummary: TvRewardSummary = {
        ...tvRewardsSummary,
        activeSecondsToday: calc.newActiveSecondsToday,
        blocksAwardedToday: calc.newBlocksAwardedToday,
        pointsAwardedToday_x100000: calc.newPointsAwardedToday_x100000,
        remainderSeconds: calc.newRemainderSeconds,
        secondsUntilNextPoint: Math.max(
          1,
          tvRewardsSummary.eligibleSecondsPerBlock -
            (calc.newRemainderSeconds % tvRewardsSummary.eligibleSecondsPerBlock)
        ),
        dailyCapReached: calc.dailyCapReached,
        totalEligibleSeconds: tvRewardsSummary.totalEligibleSeconds + calc.acceptedActiveSeconds,
        totalPointsEarned_x100000: tvRewardsSummary.totalPointsEarned_x100000 + calc.pointsAwarded_x100000,
      };
      setTvRewardsSummary(nextSummary);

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
            type: 'LIVE_TV_REWARD',
            points_x100000: calc.pointsAwarded_x100000,
            status: 'completed',
            source: 'live_tv_watch',
            referenceId: updatedSession.sessionId,
            idempotencyKey: `tv_${updatedSession.sessionId}_${payload.sequence}`,
            description: `Live TV watch reward (+${formatPointsX100000(calc.pointsAwarded_x100000)} pts)`,
            metadata: { channelId: updatedSession.channelId, blocksAwarded: calc.blocksAwarded },
            createdAt: nowIso,
          },
          ...prev,
        ]);
        setTvRewardLedger((prev) => [
          {
            ledgerId: `tvrew_${nowMs}`,
            userId: user.uid,
            sessionId: updatedSession.sessionId,
            channelId: updatedSession.channelId,
            channelName: updatedSession.channelName,
            blocksAwarded: calc.blocksAwarded,
            eligibleSecondsAdded: calc.acceptedActiveSeconds,
            pointsAwarded_x100000: calc.pointsAwarded_x100000,
            dhakaDate: nextSummary.dhakaDate,
            createdAt: nowIso,
          },
          ...prev,
        ]);
      }

      return {
        ok: true,
        acceptedActiveSeconds: calc.acceptedActiveSeconds,
        blocksAwarded: calc.blocksAwarded,
        pointsAwarded_x100000: calc.pointsAwarded_x100000,
        session: updatedSession,
        summary: nextSummary,
      };
    },
    [mapServerError, mode, refreshTvRewardsSummary, t.liveTv.guestWatchRewardsNote, tvRewardsSummary, user]
  );

  // --- Redemptions: Mobile Recharge (>= 10,000 pts) & Cash Withdrawal (>= 100,000 pts) ---
  const requestMobileRecharge = async (
    operator: TelecomOperator,
    phoneNumber: string,
    amountBdt: number
  ): Promise<ActionResult> => {
    if (!user || mode === 'guest') {
      requireAuthOrPrompt('/redeem', 'Redeem Rewards');
      return { ok: false, message: t.errors.unauthorized };
    }
    if (!settings.rechargeEnabled) {
      return { ok: false, message: 'Mobile recharge is currently disabled by Admin.' };
    }
    if (!settings.enabledRechargeOperators.includes(operator)) {
      return { ok: false, message: `${operator} is currently disabled by Admin.` };
    }
    if (!/^(\+?88)?01[3-9][0-9]{8}$/.test(phoneNumber.trim())) {
      return { ok: false, message: 'Enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX).' };
    }

    const pointsRequired_x100000 = bdtToRequiredPointsX100000(amountBdt, settings.conversionRateBdtPer100Pts);
    const minReq = Math.max(CONFIRMED_REWARDS_X100000.RECHARGE_MIN_POINTS, settings.minRechargePoints_x100000);
    if (pointsRequired_x100000 < minReq) {
      return {
        ok: false,
        message: `Minimum mobile recharge is ${formatPointsX100000(minReq)} points (BDT 50.00).`,
      };
    }
    if (wallet.availablePoints_x100000 < pointsRequired_x100000) {
      return { ok: false, message: 'Insufficient available points.' };
    }
    if (busyAction === 'recharge') {
      return { ok: false, message: 'A recharge request is already submitting. Please wait.' };
    }

    setBusyAction('recharge');
    const clientIdemKey = `rch_${user.uid}_${Date.now()}`;
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.requestRecharge(operator, phoneNumber.trim(), amountBdt, clientIdemKey);
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: true, message: res.message };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return { ok: false, message: mapServerError(msg) };
        }
      }

      const activeDup = recharges.find(
        (r) =>
          (r.status === 'pending' || r.status === 'processing') &&
          r.phoneNumber === phoneNumber.trim() &&
          r.amountBdt === amountBdt
      );
      if (activeDup) {
        return { ok: false, message: 'Duplicate mobile recharge request already in progress.' };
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
          idempotencyKey: clientIdemKey,
          description: `${operator} ${amountBdt} BDT recharge (${phoneNumber.trim()})`,
          metadata: { operator, amountBdt },
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      return {
        ok: true,
        message: 'Recharge request submitted as Pending. Admin manual fulfillment required before marking completed.',
      };
    } finally {
      setBusyAction(null);
    }
  };

  const requestCashWithdrawal = async (payload: {
    methodId: 'bkash' | 'nagad';
    accountNumber: string;
    pointsToRedeem: number;
  }): Promise<ActionResult> => {
    if (!user || mode === 'guest') {
      requireAuthOrPrompt('/redeem', 'Cash Withdrawal');
      return { ok: false, message: t.errors.unauthorized };
    }
    if (!settings.withdrawalEnabled) {
      return { ok: false, message: 'Cash withdrawals are currently disabled by Admin.' };
    }
    const methodCfg = settings.withdrawalMethods.find((m) => m.id === payload.methodId);
    if (!methodCfg || !methodCfg.enabled) {
      return {
        ok: false,
        message: 'This cash withdrawal method is currently disabled or pending Admin configuration.',
      };
    }
    if (!/^(\+?88)?01[3-9][0-9]{8}$/.test(payload.accountNumber.trim())) {
      return { ok: false, message: 'Enter a valid Bangladesh mobile wallet number (e.g. 017XXXXXXXX).' };
    }
    const pointsUnits = Math.round(payload.pointsToRedeem * 100000);
    const minReq = Math.max(CONFIRMED_REWARDS_X100000.WITHDRAWAL_MIN_POINTS, settings.minWithdrawalPoints_x100000);
    if (pointsUnits < minReq) {
      return {
        ok: false,
        message: `Minimum cash withdrawal is ${formatPointsX100000(minReq)} points (BDT 500.00).`,
      };
    }
    if (wallet.availablePoints_x100000 < pointsUnits) {
      return { ok: false, message: 'Insufficient available points.' };
    }
    if (busyAction === 'withdrawal') {
      return { ok: false, message: 'A withdrawal request is already submitting. Please wait.' };
    }

    setBusyAction('withdrawal');
    const clientIdemKey = `wdr_${user.uid}_${Date.now()}`;
    try {
      if (mode === 'firebase') {
        try {
          const res = await workersApi.submitCashWithdrawal({
            methodId: payload.methodId,
            accountNumber: payload.accountNumber.trim(),
            pointsToRedeem: payload.pointsToRedeem,
            idempotencyKey: clientIdemKey,
          });
          if (firebaseUser) await loadFirebaseData(firebaseUser);
          return { ok: true, message: res.message };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Workers API unavailable.';
          return { ok: false, message: mapServerError(msg) };
        }
      }

      const activeDup = withdrawals.find(
        (w) =>
          (w.status === 'pending' || w.status === 'processing') &&
          w.accountNumber === payload.accountNumber.trim() &&
          w.pointsRequired_x100000 === pointsUnits
      );
      if (activeDup) {
        return { ok: false, message: 'Duplicate cash withdrawal request already in progress.' };
      }

      const amountBdt = pointsX100000ToBdt(pointsUnits, settings.conversionRateBdtPer100Pts);
      const feeBdt = methodCfg.feeBdt || 0;
      const netAmountBdt = Math.max(0, Math.round((amountBdt - feeBdt) * 100) / 100);
      const withdrawalId = `WDR-${Date.now().toString().slice(-6)}`;
      const newWdr: CashWithdrawalRequest = {
        withdrawalId,
        userId: user.uid,
        methodId: payload.methodId,
        methodLabel: methodCfg.label,
        accountNumber: payload.accountNumber.trim(),
        amountBdt,
        feeBdt,
        netAmountBdt,
        pointsRequired_x100000: pointsUnits,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      setWithdrawals((prev) => [newWdr, ...prev]);
      setWallet((w) => ({
        ...w,
        availablePoints_x100000: w.availablePoints_x100000 - pointsUnits,
        pendingPoints_x100000: w.pendingPoints_x100000 + pointsUnits,
        updatedAt: new Date().toISOString(),
      }));
      setTransactions((prev) => [
        {
          transactionId: `TXN-${Date.now().toString().slice(-6)}`,
          userId: user.uid,
          type: 'REDEMPTION',
          points_x100000: -pointsUnits,
          status: 'pending',
          source: 'cash_withdrawal',
          referenceId: withdrawalId,
          idempotencyKey: clientIdemKey,
          description: `${methodCfg.label} ${amountBdt.toFixed(2)} BDT cash withdrawal (${payload.accountNumber.trim()})`,
          metadata: { methodId: payload.methodId, amountBdt, feeBdt, netAmountBdt },
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      return {
        ok: true,
        message: 'Cash withdrawal submitted as Pending. Admin manual disbursement required.',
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
          minRedemptionPoints_x100000: updated.minRechargePoints_x100000,
          dailyEarnCapPoints_x100000: updated.dailyEarnCapPoints_x100000,
          conversionRateBdtPer100Pts: updated.conversionRateBdtPer100Pts,
          rechargeEnabled: updated.rechargeEnabled,
          minRechargePoints_x100000: updated.minRechargePoints_x100000,
          enabledRechargeOperators: updated.enabledRechargeOperators,
          withdrawalEnabled: updated.withdrawalEnabled,
          minWithdrawalPoints_x100000: updated.minWithdrawalPoints_x100000,
          withdrawalMethods: updated.withdrawalMethods,
          quizAdEveryQuestions: updated.quizAdEveryQuestions,
          quizAdPlacement: updated.quizAdPlacement,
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
    status: 'processing' | 'completed' | 'rejected',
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
              providerReference: reference || r.providerReference,
              adminNote: note ?? r.adminNote,
              processedAt: status === 'completed' || status === 'rejected' ? new Date().toISOString() : r.processedAt,
            }
          : r
      )
    );
    return { ok: true, message: `Recharge request marked ${status}.` };
  };

  const adminProcessWithdrawal = async (
    withdrawalId: string,
    status: 'processing' | 'completed' | 'rejected',
    reference?: string,
    note?: string
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    const target = withdrawals.find((w) => w.withdrawalId === withdrawalId);
    if (!target) return { ok: false, message: 'Withdrawal request not found.' };

    if (mode === 'firebase') {
      try {
        await workersApi.processAdminWithdrawal(withdrawalId, status, reference, note);
        if (firebaseUser) await loadFirebaseData(firebaseUser);
        return { ok: true, message: `Withdrawal request marked ${status}.` };
      } catch (err: unknown) {
        return {
          ok: false,
          message: mapServerError(err instanceof Error ? err.message : 'Unable to process withdrawal.'),
        };
      }
    }

    setWithdrawals((prev) =>
      prev.map((w) =>
        w.withdrawalId === withdrawalId
          ? {
              ...w,
              status,
              providerReference: reference || w.providerReference,
              adminNote: note ?? w.adminNote,
              processedAt: status === 'completed' || status === 'rejected' ? new Date().toISOString() : w.processedAt,
            }
          : w
      )
    );
    return { ok: true, message: `Withdrawal request marked ${status}.` };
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
        tvRewardsSummary,
        tvRewardLedger,
        tvViewingSessions,
        recharges,
        withdrawals,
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
        refreshTvRewardsSummary,
        startTvWatchSession,
        sendTvWatchSlice,
        requestMobileRecharge,
        requestCashWithdrawal,
        markNotificationRead,
        adminSaveSettings,
        adminAddQuizChallenge,
        adminDeleteQuizChallenge,
        adminProcessRecharge,
        adminProcessWithdrawal,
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
