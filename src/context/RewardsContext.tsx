import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
import { workersApi } from '../services/workersApi';
import { useLanguage } from './LanguageContext';
import {
  AdminAuditLog,
  AdRewardRecord,
  AdStatusSummary,
  AppSettings,
  DailyCheckin,
  FraudAlert,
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
import {
  EMPTY_WALLET,
  getDhakaDateString,
  INITIAL_APP_SETTINGS,
  INITIAL_CAMPAIGNS,
  INITIAL_GIFT_CARDS,
  INITIAL_LEADERBOARD,
  INITIAL_PUBLIC_VIDEOS,
  INITIAL_QUIZ_CATEGORIES,
  INITIAL_QUIZ_CHALLENGES,
  SANDBOX_AD_RECORDS,
  SANDBOX_AUDIT_LOGS,
  SANDBOX_CHECKINS,
  SANDBOX_FRAUD_ALERTS,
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
  bdtToRequiredPointsX100,
  formatPointsX100,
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
  totalIssuedPoints_x100: number;
  breakdown_x100: Record<string, number>;
}

interface RewardsContextValue {
  mode: AppMode;
  permissions: AccessPermissions;
  authReady: boolean;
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
  ) => Promise<ActionResult & { isCorrect?: boolean; correctIndex?: number; awarded_x100?: number }>;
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
  requestMobileRecharge: (operator: TelecomOperator, phoneNumber: string, amountBdt: number) => Promise<ActionResult>;
  requestGiftCardRedemption: (giftCardId: string) => Promise<ActionResult>;
  markNotificationRead: (notificationId: string) => Promise<void>;

  // Admin Actions
  adminSaveSettings: (next: AppSettings) => Promise<ActionResult>;
  adminAddQuizChallenge: (challenge: Omit<QuizChallenge, 'id'> & { correctIndex: number }) => Promise<ActionResult>;
  adminDeleteQuizChallenge: (questionId: string) => Promise<ActionResult>;
  adminProcessRecharge: (requestId: string, status: 'completed' | 'rejected', reference?: string, note?: string) => Promise<ActionResult>;
  adminProcessGiftRedemption: (redemptionId: string, status: 'fulfilled' | 'rejected', reference?: string) => Promise<ActionResult>;
  adminUpdateGiftCardStock: (giftCardId: string, stockCount: number, pointsRequired_x100: number, active: boolean) => Promise<ActionResult>;
  adminAdjustUserPoints: (targetUid: string, deltaPoints_x100: number, reason: string) => Promise<ActionResult>;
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

function normalizeSettings(raw?: Partial<AppSettings> & { conversionRateV2?: boolean }): AppSettings {
  return {
    ...INITIAL_APP_SETTINGS,
    ...(raw || {}),
    conversionRateBdtPer100Pts: resolveEffectiveBdtPer100Pts(
      raw?.conversionRateBdtPer100Pts,
      raw?.conversionRateV2
    ),
    campaignToggles: {
      ...INITIAL_APP_SETTINGS.campaignToggles,
      ...(raw?.campaignToggles || {}),
    },
    socialPlatforms: raw?.socialPlatforms || INITIAL_APP_SETTINGS.socialPlatforms,
  };
}

export const RewardsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useLanguage();

  const [mode, setMode] = useState<AppMode>('guest');
  const [authReady, setAuthReady] = useState(false);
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
    const pointsEarnedToday_x100 = Math.min(
      settings.adDailyMaxPoints_x100,
      completedToday * settings.adPointsPerCompletion_x100
    );
    return {
      completedToday,
      remainingToday,
      pointsEarnedToday_x100,
      dailyLimit: settings.dailyAdLimit,
      dailyMaxPoints_x100: settings.adDailyMaxPoints_x100,
      rewardPerAd_x100: settings.adPointsPerCompletion_x100,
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
    const breakdown_x100: Record<string, number> = {
      QUIZ_REWARD: 0,
      REWARD_VIDEO: 0,
      REFERRAL_REWARD: 0,
      SOCIAL_VIDEO_REWARD: 0,
      DAILY_CHECKIN: 0,
      ADMIN_ADJUSTMENT: 0,
    };
    let totalIssuedPoints_x100 = 0;
    for (const tx of transactions) {
      if (tx.points_x100 > 0 && tx.type !== 'REDEMPTION') {
        totalIssuedPoints_x100 += tx.points_x100;
        breakdown_x100[tx.type] = (breakdown_x100[tx.type] || 0) + tx.points_x100;
      }
    }
    return { totalIssuedPoints_x100, breakdown_x100 };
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
    setRemoteAnalytics(null);
    setRecharges([]);
    setGiftRedemptions([]);
    setFraudAlerts([]);
    setNotifications([]);
    setAuditLogs([]);
    setAdminUsersList([]);
    setAdminSessionAuthTime(null);
  }, []);

  const loadPublicCatalog = useCallback(async () => {
    try {
      const [catSnap, chalSnap, giftSnap, vidSnap, settingsSnap, lbSnap] = await Promise.all([
        getDocs(query(collection(db, 'quiz_categories'), where('active', '==', true), limit(20))),
        getDocs(query(collection(db, 'quiz_challenges'), where('active', '==', true), limit(60))),
        getDocs(query(collection(db, 'gift_cards'), where('active', '==', true), limit(20))),
        getDocs(query(collection(db, 'video_campaigns'), where('active', '==', true), limit(24))),
        getDoc(doc(db, 'app_settings', 'global')),
        getDoc(doc(db, 'leaderboards', 'weekly')),
      ]);

      if (!catSnap.empty) {
        setCategories(catSnap.docs.map((d) => d.data() as QuizCategory));
      }
      if (!chalSnap.empty) {
        setChallenges(chalSnap.docs.map((d) => d.data() as QuizChallenge));
      }
      if (!giftSnap.empty) {
        setGiftCards(giftSnap.docs.map((d) => d.data() as GiftCardProduct));
      }
      if (!vidSnap.empty) {
        setPublicVideos(vidSnap.docs.map((d) => d.data() as PublicVideoCampaign));
      }
      if (settingsSnap.exists()) {
        setSettings(normalizeSettings(settingsSnap.data() as Partial<AppSettings>));
      }
      if (lbSnap.exists()) {
        const entries = lbSnap.data()?.entries;
        if (Array.isArray(entries) && entries.length > 0) {
          setLeaderboard(entries as LeaderboardEntry[]);
        }
      }
    } catch {
      // Fallback to initial public catalog constants until Admin seeds Firestore
    }
  }, []);

  const loadSandboxState = useCallback((_asAdmin = false) => {
    // Sandbox preview must never grant elevated admin privileges.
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
          await setDoc(userRef, {
            uid,
            displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'RewardlyMember',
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
            displayName: fbUser.displayName || 'RewardlyMember',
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

        // Single-owner admin authorization is verified strictly server-side on Cloudflare Workers.
        if (fbUser.emailVerified) {
          try {
            const sessionRes = await workersApi.verifyAdminSession();
            if (sessionRes.authorized) {
              profileData.isAdmin = true;
              setAdminSessionAuthTime(sessionRes.authTime);
            }
          } catch {
            profileData.isAdmin = false;
            setAdminSessionAuthTime(null);
          }
        } else {
          setAdminSessionAuthTime(null);
        }
        setUser(profileData);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }

      try {
        const walletSnap = await getDoc(doc(db, 'wallets', uid));
        if (walletSnap.exists()) {
          const w = walletSnap.data();
          setWallet({
            uid,
            availablePoints_x100: Number(w.availablePoints_x100 ?? 0),
            pendingPoints_x100: Number(w.pendingPoints_x100 ?? 0),
            redeemedPoints_x100: Number(w.redeemedPoints_x100 ?? 0),
            lifetimeEarnedPoints_x100: Number(w.lifetimeEarnedPoints_x100 ?? 0),
            qualifyingEarnedPoints_x100: Number(w.qualifyingEarnedPoints_x100 ?? 0),
            todayEarnedPoints_x100: Number(w.todayEarnedPoints_x100 ?? 0),
            lastEarnedDate: w.lastEarnedDate ?? getDhakaDateString(),
            rewardedVideosToday: Number(w.rewardedVideosToday ?? 0),
            rewardedVideoDate: w.rewardedVideoDate ?? getDhakaDateString(),
            updatedAt: w.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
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
            const data = d.data();
            return {
              ...(data as WalletTransaction),
              transactionId: data.transactionId || d.id,
              points_x100: Number(data.points_x100 ?? 0),
              metadata: (data.metadata as Record<string, unknown>) || {},
              createdAt: data.createdAt?.toDate?.()?.toISOString?.() || String(data.createdAt || new Date().toISOString()),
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
            const data = d.data();
            return {
              ...(data as QuizAttempt),
              attemptId: data.attemptId || d.id,
              pointsAwarded_x100: Number(data.pointsAwarded_x100 ?? 0),
              createdAt: data.createdAt?.toDate?.()?.toISOString?.() || String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        setCheckins(
          checkinsSnap.docs.map((d) => {
            const data = d.data();
            return {
              ...(data as DailyCheckin),
              checkinId: data.checkinId || d.id,
              rewardPoints_x100: Number(data.rewardPoints_x100 ?? 0),
              createdAt: data.createdAt?.toDate?.()?.toISOString?.() || String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        setReferrals(
          refSnap.docs.map((d) => {
            const data = d.data();
            return {
              ...(data as ReferralRecord),
              referralId: data.referralId || d.id,
              qualifyingPoints_x100: Number(data.qualifyingPoints_x100 ?? 0),
              qualificationThreshold_x100: Number(data.qualificationThreshold_x100 ?? 500000),
              rewardPoints_x100: Number(data.rewardPoints_x100 ?? 50000),
              createdAt: data.createdAt?.toDate?.()?.toISOString?.() || String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        setMyReferralRecord(myRefSnap.exists() ? (myRefSnap.data() as ReferralRecord) : null);
        setSocialVideos(
          subSnap.docs.map((d) => {
            const data = d.data();
            return {
              ...(data as SocialVideoSubmission),
              submissionId: data.submissionId || d.id,
              rewardedMilestones: Number(data.rewardedMilestones ?? 0),
              pointsEarned_x100: Number(data.pointsEarned_x100 ?? 0),
              createdAt: data.createdAt?.toDate?.()?.toISOString?.() || String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        setRecharges(
          rchSnap.docs.map((d) => {
            const data = d.data();
            return {
              ...(data as RechargeRequest),
              requestId: data.requestId || d.id,
              pointsRequired_x100: Number(data.pointsRequired_x100 ?? 0),
              createdAt: data.createdAt?.toDate?.()?.toISOString?.() || String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        setGiftRedemptions(
          giftRedSnap.docs.map((d) => {
            const data = d.data();
            return {
              ...(data as GiftCardRedemption),
              redemptionId: data.redemptionId || d.id,
              pointsRequired_x100: Number(data.pointsRequired_x100 ?? 0),
              createdAt: data.createdAt?.toDate?.()?.toISOString?.() || String(data.createdAt || new Date().toISOString()),
            };
          })
        );
        setAdRewardRecords(
          adSnap.docs.map((d) => {
            const data = d.data();
            return {
              ...(data as AdRewardRecord),
              recordId: data.recordId || d.id,
              rewardPoints_x100: Number(data.pointsAwarded_x100 ?? data.rewardPoints_x100 ?? 0),
              createdAt: data.createdAt?.toDate?.()?.toISOString?.() || String(data.createdAt || new Date().toISOString()),
            };
          })
        );
      } catch {
        // Optional index-dependent collections fall back cleanly
      }

      try {
        const remoteStatus = await workersApi.getAdStatus();
        setRemoteAdStatus({
          completedToday: remoteStatus.videosCompletedToday,
          remainingToday: remoteStatus.remainingVideosToday,
          pointsEarnedToday_x100: remoteStatus.pointsEarnedToday_x100,
          dailyLimit: remoteStatus.dailyLimit,
          dailyMaxPoints_x100: remoteStatus.dailyMaxPoints_x100,
          rewardPerAd_x100: remoteStatus.rewardPerVideo_x100,
          dhakaDate: remoteStatus.dhakaDate,
          resetTimezone: 'Asia/Dhaka',
          providerConfigured: remoteStatus.providerConfigured,
          providerName: settings.adProviderName,
          campaignEnabled: remoteStatus.campaignEnabled,
        });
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
            totalIssuedPoints_x100: analytics.totalIssuedPoints_x100,
            breakdown_x100: analytics.breakdown_x100,
          });
          setQuizAttempts(analytics.quizAttempts);
          setAdRewardRecords(analytics.adRecords);
          setReferrals(analytics.referrals);
          setSocialVideos(analytics.socialSubmissions);
          setSocialSnapshots(analytics.socialSnapshots);
          setFraudAlerts(analytics.fraudAlerts);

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
    [loadPublicCatalog, settings.adProviderName]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        setMode('firebase');
        setConversionPrompt((prev) => ({ ...prev, open: false }));
        setAuthModal((prev) => ({ ...prev, open: false }));
        try {
          await loadFirebaseData(fbUser);
        } catch (err) {
          setLastError(mapServerError(err instanceof Error ? err.message : 'Failed to load profile.'));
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
    });
    return unsubscribe;
  }, [loadFirebaseData, loadPublicCatalog, mapServerError, resetPersonalStateForGuest]);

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
      await signInWithPopup(auth, provider);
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
      await signInWithEmailAndPassword(auth, email.trim(), password);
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
  ): Promise<ActionResult & { isCorrect?: boolean; correctIndex?: number; awarded_x100?: number }> => {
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
            awarded_x100: res.pointsAwarded_x100,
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
      const awarded_x100 = isCorrect ? challenge.points_x100 : 0;
      const attemptId = `qa_${Date.now()}`;
      const attempt: QuizAttempt = {
        attemptId,
        userId: user.uid,
        categoryId: challenge.categoryId,
        questionId,
        questionPrompt: challenge.prompt,
        selectedIndex,
        isCorrect,
        pointsAwarded_x100: awarded_x100,
        durationMs,
        createdAt: new Date().toISOString(),
      };
      setQuizAttempts((prev) => [attempt, ...prev]);

      if (awarded_x100 > 0) {
        const txnId = `TXN-${Date.now().toString().slice(-6)}`;
        setWallet((w) => ({
          ...w,
          availablePoints_x100: w.availablePoints_x100 + awarded_x100,
          lifetimeEarnedPoints_x100: w.lifetimeEarnedPoints_x100 + awarded_x100,
          qualifyingEarnedPoints_x100: w.qualifyingEarnedPoints_x100 + awarded_x100,
          todayEarnedPoints_x100: w.todayEarnedPoints_x100 + awarded_x100,
          updatedAt: new Date().toISOString(),
        }));
        setTransactions((prev) => [
          {
            transactionId: txnId,
            userId: user.uid,
            type: 'QUIZ_REWARD',
            points_x100: awarded_x100,
            status: 'completed',
            source: 'quiz_challenge',
            referenceId: questionId,
            idempotencyKey: `quiz_${user.uid}_${questionId}`,
            description: `Quiz Challenge verified reward (+${formatPointsX100(awarded_x100)} pts)`,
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
        awarded_x100,
        message: isCorrect
          ? `Correct! +${formatPointsX100(awarded_x100)} points credited.`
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
      let reward_x100 = settings.checkinDailyPoints_x100;
      if (nextStreak % 30 === 0) {
        bonusType = 'monthly';
        reward_x100 += settings.checkinMonthlyBonus_x100;
      } else if (nextStreak % 7 === 0) {
        bonusType = 'weekly';
        reward_x100 += settings.checkinWeeklyBonus_x100;
      }

      const record: DailyCheckin = {
        checkinId: `chk_${Date.now()}`,
        userId: user.uid,
        dhakaDate: todayDhaka,
        streakCount: nextStreak,
        rewardPoints_x100: reward_x100,
        bonusType,
        createdAt: new Date().toISOString(),
      };
      setCheckins((prev) => [record, ...prev]);
      setWallet((w) => ({
        ...w,
        availablePoints_x100: w.availablePoints_x100 + reward_x100,
        lifetimeEarnedPoints_x100: w.lifetimeEarnedPoints_x100 + reward_x100,
        qualifyingEarnedPoints_x100: w.qualifyingEarnedPoints_x100 + reward_x100,
        todayEarnedPoints_x100: w.todayEarnedPoints_x100 + reward_x100,
        updatedAt: new Date().toISOString(),
      }));
      setTransactions((prev) => [
        {
          transactionId: `TXN-${Date.now().toString().slice(-6)}`,
          userId: user.uid,
          type: 'DAILY_CHECKIN',
          points_x100: reward_x100,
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
        message: `Day ${nextStreak} check-in complete! +${formatPointsX100(reward_x100)} points.`,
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
        qualifyingPoints_x100: wallet.qualifyingEarnedPoints_x100,
        qualificationThreshold_x100: settings.referralQualificationThreshold_x100,
        rewardPoints_x100: settings.referralRewardPoints_x100,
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
        pointsEarned_x100: 0,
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
        settings.socialPointsPer500Views_x100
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
                pointsEarned_x100: item.pointsEarned_x100 + calc.newlyEarnedPoints_x100,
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
          pointsAwarded_x100: calc.newlyEarnedPoints_x100,
          providerReference: providerRef,
          verifiedAt: nowIso,
        },
        ...prev,
      ]);

      if (calc.newlyEarnedPoints_x100 > 0) {
        setWallet((w) => ({
          ...w,
          availablePoints_x100: w.availablePoints_x100 + calc.newlyEarnedPoints_x100,
          lifetimeEarnedPoints_x100: w.lifetimeEarnedPoints_x100 + calc.newlyEarnedPoints_x100,
          qualifyingEarnedPoints_x100: w.qualifyingEarnedPoints_x100 + calc.newlyEarnedPoints_x100,
          todayEarnedPoints_x100: w.todayEarnedPoints_x100 + calc.newlyEarnedPoints_x100,
          updatedAt: nowIso,
        }));
        setTransactions((prev) => [
          {
            transactionId: `TXN-${Date.now().toString().slice(-6)}`,
            userId: user.uid,
            type: 'SOCIAL_VIDEO_REWARD',
            points_x100: calc.newlyEarnedPoints_x100,
            status: 'completed',
            source: `social_${sub.platform}`,
            referenceId: submissionId,
            idempotencyKey: `social_${submissionId}_${calc.newCreditedViews}`,
            description: `${sub.platform} milestone: +${formatPointsX100(calc.newlyEarnedPoints_x100)} pts (${calc.remainderViews} remainder carried forward)`,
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
        message: `Sandbox Sync: ${simulatedApiViews.toLocaleString()} views -> +${formatPointsX100(calc.newlyEarnedPoints_x100)} pts credited, ${calc.remainderViews} views remaining.`,
      };
    } finally {
      setBusyAction(null);
    }
  };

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

    const pointsRequired_x100 = bdtToRequiredPointsX100(amountBdt, settings.conversionRateBdtPer100Pts);
    if (pointsRequired_x100 < settings.minRedemptionPoints_x100) {
      return {
        ok: false,
        message: `Minimum redemption is ${formatPointsX100(settings.minRedemptionPoints_x100)} points.`,
      };
    }
    if (wallet.availablePoints_x100 < pointsRequired_x100) {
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
        pointsRequired_x100,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      setRecharges((prev) => [newReq, ...prev]);
      setWallet((w) => ({
        ...w,
        availablePoints_x100: w.availablePoints_x100 - pointsRequired_x100,
        pendingPoints_x100: w.pendingPoints_x100 + pointsRequired_x100,
        updatedAt: new Date().toISOString(),
      }));
      setTransactions((prev) => [
        {
          transactionId: `TXN-${Date.now().toString().slice(-6)}`,
          userId: user.uid,
          type: 'REDEMPTION',
          points_x100: -pointsRequired_x100,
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
    if (wallet.availablePoints_x100 < card.pointsRequired_x100) {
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
          pointsRequired_x100: card.pointsRequired_x100,
          status: 'pending',
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      setWallet((w) => ({
        ...w,
        availablePoints_x100: w.availablePoints_x100 - card.pointsRequired_x100,
        pendingPoints_x100: w.pendingPoints_x100 + card.pointsRequired_x100,
        updatedAt: new Date().toISOString(),
      }));
      setTransactions((prev) => [
        {
          transactionId: `TXN-${Date.now().toString().slice(-6)}`,
          userId: user.uid,
          type: 'REDEMPTION',
          points_x100: -card.pointsRequired_x100,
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
          quizPointsPerCorrect_x100: updated.quizPointsPerCorrect_x100,
          dailyQuizLimit: updated.dailyQuizLimit,
          adPointsPerCompletion_x100: updated.adPointsPerCompletion_x100,
          dailyAdLimit: updated.dailyAdLimit,
          adDailyMaxPoints_x100: updated.adDailyMaxPoints_x100,
          referralRewardPoints_x100: updated.referralRewardPoints_x100,
          referralQualificationThreshold_x100: updated.referralQualificationThreshold_x100,
          socialPointsPer500Views_x100: updated.socialPointsPer500Views_x100,
          checkinDailyPoints_x100: updated.checkinDailyPoints_x100,
          checkinWeeklyBonus_x100: updated.checkinWeeklyBonus_x100,
          checkinMonthlyBonus_x100: updated.checkinMonthlyBonus_x100,
          minRedemptionPoints_x100: updated.minRedemptionPoints_x100,
          dailyEarnCapPoints_x100: updated.dailyEarnCapPoints_x100,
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
          points_x100: challenge.points_x100,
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
      points_x100: challenge.points_x100,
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
    pointsRequired_x100: number,
    active: boolean
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    const card = giftCards.find((g) => g.id === giftCardId);
    if (!card) return { ok: false, message: 'Gift card not found.' };
    if (mode === 'firebase') {
      try {
        await workersApi.adminUpdateGiftCard(giftCardId, {
          stockCount,
          pointsRequired_x100,
          active,
        });
      } catch (err: unknown) {
        return {
          ok: false,
          message: mapServerError(err instanceof Error ? err.message : 'Unable to update gift card.'),
        };
      }
    }
    const updated = { ...card, stockCount, pointsRequired_x100, active };
    setGiftCards((prev) => prev.map((g) => (g.id === giftCardId ? updated : g)));
    return { ok: true, message: 'Gift card inventory updated.' };
  };

  const adminAdjustUserPoints = async (
    targetUid: string,
    deltaPoints_x100: number,
    reason: string
  ): Promise<ActionResult> => {
    if (!user?.isAdmin) return { ok: false, message: t.errors.unauthorized };
    if (mode !== 'firebase') {
      return { ok: false, message: 'Server-side admin authorization required.' };
    }
    try {
      await workersApi.adminAdjustUserPoints(targetUid, deltaPoints_x100, reason);
      if (firebaseUser) await loadFirebaseData(firebaseUser);
      return {
        ok: true,
        message: `Wallet adjusted by ${formatPointsX100(deltaPoints_x100, { signed: true })} pts.`,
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
        requestMobileRecharge,
        requestGiftCardRedemption,
        markNotificationRead,
        adminSaveSettings,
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
