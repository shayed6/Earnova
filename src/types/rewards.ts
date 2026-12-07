export type Language = 'en' | 'bn';

export type UserStatus = 'active' | 'suspended' | 'flagged';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  country?: string;
  language: Language;
  referralCode: string;
  referredBy?: string;
  status: UserStatus;
  role: 'user';
  isAdmin?: boolean;
  emailVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Wallet {
  uid: string;
  availablePoints: number;
  pendingPoints: number;
  redeemedPoints: number;
  lifetimeEarnedPoints: number;
  todayEarnedPoints: number;
  lastEarnedDate: string;
  updatedAt: string;
}

export type TransactionType =
  | 'quiz_reward'
  | 'ad_reward'
  | 'daily_checkin'
  | 'referral_reward'
  | 'social_video_reward'
  | 'mobile_recharge'
  | 'gift_card_redemption'
  | 'admin_adjustment';

export type TransactionStatus = 'completed' | 'pending' | 'reversed' | 'failed';

export interface WalletTransaction {
  transactionId: string;
  userId: string;
  type: TransactionType;
  pointsAmount: number;
  status: TransactionStatus;
  referenceId: string;
  idempotencyKey: string;
  description: string;
  descriptionBn?: string;
  createdAt: string;
}

export interface QuizCategory {
  id: string;
  name: string;
  nameBn: string;
  description: string;
  descriptionBn?: string;
  active: boolean;
  sortOrder: number;
}

export type QuizDifficulty = 'easy' | 'medium' | 'hard';

export interface QuizChallenge {
  id: string;
  categoryId: string;
  difficulty: QuizDifficulty;
  prompt: string;
  promptBn: string;
  options: string[];
  optionsBn: string[];
  points: number;
  timeLimitSec: number;
  active: boolean;
  /** Only populated in local sandbox mode or admin editor; never exposed in production client reads */
  correctIndex?: number;
}

export interface QuizAttempt {
  attemptId: string;
  userId: string;
  categoryId: string;
  questionId: string;
  questionPrompt: string;
  selectedIndex: number;
  isCorrect: boolean;
  pointsAwarded: number;
  durationMs: number;
  createdAt: string;
}

export interface DailyCheckin {
  checkinId: string;
  userId: string;
  dhakaDate: string;
  streakCount: number;
  rewardPoints: number;
  bonusType: 'daily' | 'weekly' | 'monthly';
  createdAt: string;
}

export interface ReferralRecord {
  referralId: string;
  referrerUid: string;
  referredUid: string;
  referredEmailMasked: string;
  referredName: string;
  referralCode: string;
  status: 'pending' | 'qualified' | 'rejected';
  rewardPoints: number;
  qualificationReason: string;
  createdAt: string;
  qualifiedAt?: string;
}

export type SocialPlatform = 'youtube' | 'facebook' | 'tiktok' | 'instagram';

export interface SocialVideoSubmission {
  submissionId: string;
  userId: string;
  platform: SocialPlatform;
  originalUrl: string;
  videoId: string;
  title: string;
  creatorName: string;
  verificationMode: 'verified_api' | 'preview_only';
  status: 'tracking' | 'preview_only' | 'paused';
  verifiedViews: number;
  creditedViews: number;
  remainderViews: number;
  pointsEarned: number;
  lastSyncedAt?: string;
  createdAt: string;
}

export interface SocialRewardRecord {
  rewardId: string;
  submissionId: string;
  userId: string;
  platform: SocialPlatform;
  viewsCredited: number;
  pointsAwarded: number;
  transactionId: string;
  createdAt: string;
}

export interface AdRewardRecord {
  recordId: string;
  userId: string;
  provider: string;
  placementId: string;
  rewardPoints: number;
  status: 'verified' | 'rejected';
  transactionId?: string;
  createdAt: string;
}

export type TelecomOperator = 'Grameenphone' | 'Robi' | 'Banglalink' | 'Airtel' | 'Teletalk';

export interface RechargeRequest {
  requestId: string;
  userId: string;
  operator: TelecomOperator;
  phoneNumber: string;
  amountBdt: number;
  pointsRequired: number;
  status: 'pending' | 'processing' | 'completed' | 'rejected';
  providerReference?: string;
  adminNote?: string;
  createdAt: string;
  processedAt?: string;
}

export type GiftCardCategory = 'Google Play' | 'Amazon' | 'Steam' | 'Other';

export interface GiftCardProduct {
  id: string;
  category: GiftCardCategory;
  title: string;
  titleBn: string;
  valueLabel: string;
  pointsRequired: number;
  stockCount: number;
  imageKey: 'google_play' | 'amazon' | 'steam' | 'other';
  active: boolean;
  supplierMode: 'manual_supplier' | 'api_partner';
}

export interface GiftCardRedemption {
  redemptionId: string;
  userId: string;
  giftCardId: string;
  title: string;
  valueLabel: string;
  pointsRequired: number;
  status: 'pending' | 'fulfilled' | 'rejected';
  deliveryReference?: string;
  createdAt: string;
  fulfilledAt?: string;
}

export interface RewardCampaign {
  id: string;
  title: string;
  type: 'quiz' | 'ads' | 'checkin' | 'referral' | 'social';
  totalBudgetPoints: number;
  issuedPoints: number;
  active: boolean;
}

export interface SocialPlatformConfig {
  platform: SocialPlatform;
  label: string;
  enabled: boolean;
  verificationSupported: boolean;
  apiConfigured: boolean;
  policySummary: string;
}

export interface AppSettings {
  conversionRateBdtPer100Pts: number;
  minRedemptionPoints: number;
  maxDailyRedemptionPoints: number;
  dailyEarnCapPoints: number;
  dailyQuizLimit: number;
  dailyAdLimit: number;
  adPointsPerCompletion: number;
  adProviderConfigured: boolean;
  adProviderName: string;
  rechargeProviderConfigured: boolean;
  rechargeProviderName: string;
  checkinDailyPoints: number;
  checkinWeeklyBonus: number;
  checkinMonthlyBonus: number;
  referralRewardPoints: number;
  referralQualificationRule: string;
  socialPointsPer500Views: number;
  socialPlatforms: SocialPlatformConfig[];
  updatedAt: string;
}

export interface FraudAlert {
  alertId: string;
  userId: string;
  alertType: string;
  severity: 'low' | 'medium' | 'high';
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface NotificationItem {
  notificationId: string;
  userId: string;
  title: string;
  titleBn: string;
  body: string;
  bodyBn: string;
  read: boolean;
  type: 'reward' | 'redemption' | 'system' | 'security';
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  uid: string;
  displayName: string;
  country: string;
  points: number;
  quizzesWon: number;
}

export interface AdminAuditLog {
  logId: string;
  adminUid: string;
  adminEmail: string;
  action: string;
  targetPath: string;
  summary: string;
  createdAt: string;
}
