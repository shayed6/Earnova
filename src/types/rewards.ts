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
  referredByUid?: string;
  status: UserStatus;
  role: 'user';
  isAdmin?: boolean;
  emailVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Wallet {
  uid: string;
  availablePoints_x100000: number;
  pendingPoints_x100000: number;
  redeemedPoints_x100000: number;
  lifetimeEarnedPoints_x100000: number;
  /** Lifetime non-referral earned points used for the 5,000-point referral qualification threshold. Never decreases on redemption. */
  qualifyingEarnedPoints_x100000: number;
  todayEarnedPoints_x100000: number;
  lastEarnedDate: string;
  rewardedVideosToday: number;
  rewardedVideoDate: string;
  precisionVersion?: number;
  updatedAt: string;
}

export type TransactionType =
  | 'QUIZ_REWARD'
  | 'REWARD_VIDEO'
  | 'REFERRAL_REWARD'
  | 'SOCIAL_VIDEO_REWARD'
  | 'DAILY_CHECKIN'
  | 'LIVE_TV_REWARD'
  | 'GAME_REWARD'
  | 'REDEMPTION'
  | 'ADMIN_ADJUSTMENT';

export type TransactionStatus = 'completed' | 'pending' | 'reversed' | 'failed';

export interface WalletTransaction {
  transactionId: string;
  userId: string;
  type: TransactionType;
  points_x100000: number;
  status: TransactionStatus;
  source: string;
  referenceId: string;
  idempotencyKey: string;
  description: string;
  descriptionBn?: string;
  createdAt: string;
  metadata: Record<string, unknown>;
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
  points_x100000: number;
  customPointsOverride?: boolean;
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
  pointsAwarded_x100000: number;
  durationMs: number;
  createdAt: string;
}

export interface DailyCheckin {
  checkinId: string;
  userId: string;
  dhakaDate: string;
  streakCount: number;
  rewardPoints_x100000: number;
  bonusType: 'daily';
  createdAt: string;
}

export type ReferralStatus = 'pending' | 'qualified' | 'rewarded' | 'rejected';

export interface ReferralRecord {
  referralId: string;
  referrerUid: string;
  referredUid: string;
  referredEmailMasked: string;
  referredName: string;
  referralCode: string;
  status: ReferralStatus;
  qualifyingPoints_x100000: number;
  qualificationThreshold_x100000: number;
  rewardPoints_x100000: number;
  qualificationReason: string;
  createdAt: string;
  qualifiedAt?: string;
  rewardedAt?: string;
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
  rewardedMilestones: number;
  pointsEarned_x100000: number;
  providerReference?: string;
  lastSyncedAt?: string;
  createdAt: string;
}

export interface SocialViewSnapshot {
  snapshotId: string;
  submissionId: string;
  videoId: string;
  platform: SocialPlatform;
  userId: string;
  previouslyProcessedViews: number;
  newlyVerifiedViews: number;
  rewardedMilestones: number;
  remainingViews: number;
  pointsAwarded_x100000: number;
  providerReference: string;
  verifiedAt: string;
}

export interface SocialRewardRecord {
  rewardId: string;
  submissionId: string;
  videoId: string;
  userId: string;
  platform: SocialPlatform;
  previouslyProcessedViews: number;
  newlyVerifiedViews: number;
  rewardedMilestones: number;
  remainingViews: number;
  viewsCredited: number;
  pointsAwarded_x100000: number;
  transactionId: string;
  providerReference: string;
  verifiedAt: string;
}

export interface AdRewardRecord {
  recordId: string;
  userId: string;
  provider: string;
  placementId: string;
  providerTransactionId: string;
  idempotencyKey: string;
  dhakaDate: string;
  rewardPoints_x100000: number;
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
  pointsRequired_x100000: number;
  status: 'pending' | 'processing' | 'completed' | 'rejected';
  providerReference?: string;
  adminNote?: string;
  createdAt: string;
  processedAt?: string;
}

export interface WithdrawalMethodConfig {
  id: 'bkash' | 'nagad';
  label: string;
  enabled: boolean;
  feeBdt: number;
  accountPlaceholder: string;
  instructions?: string;
}

export interface CashWithdrawalRequest {
  withdrawalId: string;
  userId: string;
  methodId: 'bkash' | 'nagad';
  methodLabel: string;
  accountNumber: string;
  amountBdt: number;
  feeBdt: number;
  netAmountBdt: number;
  pointsRequired_x100000: number;
  status: 'pending' | 'processing' | 'completed' | 'rejected';
  providerReference?: string;
  adminNote?: string;
  createdAt: string;
  processedAt?: string;
}

export interface RewardCampaign {
  id: string;
  title: string;
  type: 'quiz' | 'ads' | 'checkin' | 'referral' | 'social' | 'live_tv';
  totalBudgetPoints_x100000: number;
  issuedPoints_x100000: number;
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

export interface CampaignToggles {
  quiz: boolean;
  ads: boolean;
  checkin: boolean;
  referral: boolean;
  social: boolean;
}

export interface QuizAdPlacementConfig {
  provider: 'adsterra' | 'unconfigured';
  key?: string;
  scriptSrc?: string;
  width?: number;
  height?: number;
}

export interface AppSettings {
  economyVersion?: number;
  conversionRateBdtPer100Pts: number;
  minRedemptionPoints_x100000: number;
  maxDailyRedemptionPoints_x100000: number;
  dailyEarnCapPoints_x100000: number;
  dailyQuizLimit: number;
  quizPointsPerCorrect_x100000: number;
  dailyAdLimit: number;
  adPointsPerCompletion_x100000: number;
  adDailyMaxPoints_x100000: number;
  adProviderConfigured: boolean;
  adProviderName: string;
  rechargeEnabled: boolean;
  minRechargePoints_x100000: number;
  enabledRechargeOperators: TelecomOperator[];
  rechargeProviderConfigured: boolean;
  rechargeProviderName: string;
  withdrawalEnabled: boolean;
  minWithdrawalPoints_x100000: number;
  withdrawalMethods: WithdrawalMethodConfig[];
  quizAdEveryQuestions: number;
  quizAdPlacement: QuizAdPlacementConfig | null;
  checkinDailyPoints_x100000: number;
  referralRewardPoints_x100000: number;
  referralQualificationThreshold_x100000: number;
  referralQualificationRule: string;
  socialPointsPer500Views_x100000: number;
  socialPlatforms: SocialPlatformConfig[];
  campaignToggles: CampaignToggles;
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
  points_x100000: number;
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

export interface PublicVideoCampaign {
  id: string;
  title: string;
  titleBn: string;
  platform: 'youtube';
  originalUrl: string;
  videoId: string;
  creatorName: string;
  category: string;
  categoryBn: string;
  durationLabel: string;
  active: boolean;
  createdAt: string;
}

export interface GuestQuizAnswerRecord {
  questionId: string;
  prompt: string;
  promptBn: string;
  selectedIndex: number;
  correctIndex: number;
  options: string[];
  optionsBn: string[];
  isCorrect: boolean;
  durationMs: number;
  answeredAt: string;
}

export interface GuestQuizSession {
  totalPlayed: number;
  correctCount: number;
  records: GuestQuizAnswerRecord[];
  updatedAt: string;
}

export interface AdStatusSummary {
  completedToday: number;
  remainingToday: number;
  pointsEarnedToday_x100000: number;
  dailyLimit: number;
  dailyMaxPoints_x100000: number;
  rewardPerAd_x100000: number;
  dhakaDate: string;
  resetTimezone: 'Asia/Dhaka';
  providerConfigured: boolean;
  providerName: string;
  campaignEnabled?: boolean;
}

export type LiveTvCategoryName =
  | 'Bangladesh TV'
  | 'International TV'
  | 'Sports TV'
  | 'News'
  | 'Entertainment'
  | 'Documentary'
  | 'Music'
  | 'Educational'
  | 'Other';

export type LiveTvStreamType =
  | 'youtube_live'
  | 'broadcaster_embed'
  | 'hls_stream'
  | 'external_only';

export type LiveTvPermissionStatus =
  | 'verified'
  | 'pending_verification'
  | 'permission_required'
  | 'rejected'
  | 'broken_unavailable';

export type LiveTvDeviceType = 'desktop' | 'mobile' | 'tv';

export interface LiveTvCategory {
  id: string;
  name: LiveTvCategoryName | string;
  nameBn?: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
}

export interface LiveTvChannel {
  id: string;
  name: string;
  slug: string;
  logoUrl: string;
  country: string;
  language: string;
  category: LiveTvCategoryName | string;
  streamType: LiveTvStreamType;
  officialWebsite: string;
  authorizedEmbedUrl: string;
  rightsReference?: string;
  permissionStatus: LiveTvPermissionStatus;
  allowedTerritories: string[];
  supportedDevices: LiveTvDeviceType[];
  isActive: boolean;
  isFeatured: boolean;
  sortOrder: number;
  lastVerifiedAt?: string;
  lastCheckStatus?: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export type LiveTvAdPlacementId =
  | 'LIVE_TV_RIGHT_SIDEBAR'
  | 'LIVE_TV_BELOW_PLAYER'
  | 'LIVE_TV_BELOW_CHANNEL_LIST'
  | 'LIVE_TV_MOBILE_BELOW_PLAYER'
  | 'LIVE_TV_CATEGORY_PAGE'
  | 'LIVE_TV_CHANNEL_GRID';

export interface LiveTvAdConfiguration {
  mode: 'iframe' | 'native';
  key: string;
  scriptSrc: string;
  format?: 'iframe';
  width: number;
  height: number;
  params?: Record<string, unknown>;
}

export interface LiveTvAdvertisement {
  placementId: LiveTvAdPlacementId;
  label: string;
  provider: 'adsterra' | 'unconfigured';
  configuration: LiveTvAdConfiguration | null;
  width: number;
  height: number;
  isEnabled: boolean;
  displayPriority: number;
  tvSafeNonIntrusive: boolean;
  updatedAt: string;
}

export type LiveTvPlaybackEventType =
  | 'view'
  | 'playback_error'
  | 'retry'
  | 'ad_slot_impression';

export interface LiveTvPlaybackEvent {
  eventId: string;
  channelId: string;
  deviceType: LiveTvDeviceType;
  eventType: LiveTvPlaybackEventType;
  placementId?: LiveTvAdPlacementId;
  errorReason?: string;
  userId?: string;
  sessionId: string;
  timestamp: string;
}

export interface LiveTvGlobalSettings {
  enabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  defaultCategory: string;
  enabledCategories: string[];
  featuredChannelIds: string[];
  rewardEnabled: boolean;
  rewardPointsPerBlock_x100000: number;
  eligibleSecondsPerBlock: number;
  dailyActiveLimitMinutes: number;
  updatedAt: string;
}

export interface TvRewardSummary {
  dhakaDate: string;
  rewardEnabled: boolean;
  rewardConfigPending: boolean;
  rewardsActive: boolean;
  dailyCapReached: boolean;
  rewardPointsPerBlock_x100000: number;
  eligibleSecondsPerBlock: number;
  dailyActiveLimitMinutes: number;
  dailyActiveLimitSeconds: number;
  dailyMaxPoints_x100000: number;
  activeSecondsToday: number;
  blocksAwardedToday: number;
  pointsAwardedToday_x100000: number;
  remainderSeconds: number;
  secondsUntilNextPoint: number;
  totalEligibleSeconds: number;
  totalPointsEarned_x100000: number;
}

export interface TvViewingSession {
  sessionId: string;
  userId: string;
  channelId: string;
  channelName: string;
  deviceType: LiveTvDeviceType;
  status: 'active' | 'ended';
  dhakaDate: string;
  startedAt: string;
  lastSequence: number;
  eligibleSeconds: number;
  pointsEarned_x100000: number;
  endedAt?: string;
  updatedAt: string;
}

export interface TvRewardLedgerEntry {
  ledgerId: string;
  userId: string;
  sessionId: string;
  channelId: string;
  channelName: string;
  blocksAwarded: number;
  eligibleSecondsAdded: number;
  pointsAwarded_x100000: number;
  dhakaDate: string;
  createdAt: string;
}

export interface LiveTvAnalyticsSummary {
  totalViews: number;
  totalErrors: number;
  viewsByChannel: Record<string, number>;
  errorsByChannel: Record<string, number>;
  deviceBreakdown: Record<LiveTvDeviceType, number>;
  adPlacementViews: Record<string, number>;
}
