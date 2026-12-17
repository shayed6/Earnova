import {
  AdminAuditLog,
  AdRewardRecord,
  AppSettings,
  CashWithdrawalRequest,
  DailyCheckin,
  FraudAlert,
  LeaderboardEntry,
  NotificationItem,
  PublicVideoCampaign,
  QuizAttempt,
  QuizCategory,
  QuizChallenge,
  RechargeRequest,
  ReferralRecord,
  RewardCampaign,
  SocialVideoSubmission,
  SocialViewSnapshot,
  TvRewardLedgerEntry,
  TvRewardSummary,
  UserProfile,
  Wallet,
  WalletTransaction,
} from '../types/rewards';
import { BDT_PER_100_POINTS, CONFIRMED_REWARDS_X100000 } from '../utils/points';

export const SANDBOX_AVATAR_URL = '/src/assets/images/avatar_member_dhaka_1796655544234.jpg';
export const HERO_CRYSTAL_URL = '/src/assets/images/hero_rewards_crystal_1796655542998.jpg';

export function getDhakaDateString(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export const INITIAL_APP_SETTINGS: AppSettings = {
  economyVersion: 3,
  conversionRateBdtPer100Pts: BDT_PER_100_POINTS, // 100 pts = 0.50 BDT (1 pt = 0.005 BDT)
  minRedemptionPoints_x100000: CONFIRMED_REWARDS_X100000.RECHARGE_MIN_POINTS, // 10,000 pts
  maxDailyRedemptionPoints_x100000: 100000000000, // 1,000,000 pts
  dailyEarnCapPoints_x100000: 100000000, // 1,000 pts
  dailyQuizLimit: 100,
  quizPointsPerCorrect_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT, // 0.25 pts
  dailyAdLimit: CONFIRMED_REWARDS_X100000.REWARD_VIDEO_DAILY_LIMIT, // 5 videos/day
  adPointsPerCompletion_x100000: CONFIRMED_REWARDS_X100000.REWARD_VIDEO, // 5 pts/video
  adDailyMaxPoints_x100000: CONFIRMED_REWARDS_X100000.REWARD_VIDEO_DAILY_MAX, // 25 pts/day
  adProviderConfigured: false,
  adProviderName: 'Google AdMob / AppLovin MAX SSV (Provider Secret Required)',
  rechargeEnabled: true,
  minRechargePoints_x100000: CONFIRMED_REWARDS_X100000.RECHARGE_MIN_POINTS, // 10,000 pts = 50 BDT
  enabledRechargeOperators: ['Grameenphone', 'Robi', 'Banglalink', 'Airtel', 'Teletalk'],
  rechargeProviderConfigured: false,
  rechargeProviderName: 'Manual Admin Fulfillment (No Telecom API Connected)',
  withdrawalEnabled: true,
  minWithdrawalPoints_x100000: CONFIRMED_REWARDS_X100000.WITHDRAWAL_MIN_POINTS, // 100,000 pts = 500 BDT
  withdrawalMethods: [
    {
      id: 'bkash',
      label: 'bKash',
      enabled: false,
      feeBdt: 0,
      accountPlaceholder: '01XXXXXXXXX',
      instructions: 'Manual bKash disbursement verified by Admin.',
    },
    {
      id: 'nagad',
      label: 'Nagad',
      enabled: false,
      feeBdt: 0,
      accountPlaceholder: '01XXXXXXXXX',
      instructions: 'Manual Nagad disbursement verified by Admin.',
    },
  ],
  quizAdEveryQuestions: 10,
  quizAdPlacement: null,
  checkinDailyPoints_x100000: CONFIRMED_REWARDS_X100000.DAILY_LOGIN, // 0.02 pts
  referralRewardPoints_x100000: CONFIRMED_REWARDS_X100000.REFERRAL_BONUS, // 500 pts
  referralQualificationThreshold_x100000: CONFIRMED_REWARDS_X100000.REFERRAL_THRESHOLD, // 5,000 qualifying pts
  referralQualificationRule:
    'Referred friend must earn 5,000 qualifying points from quizzes, Live TV watch rewards, reward videos, daily login check-ins, or social views (referral bonuses excluded; redemptions do not reduce qualifying points).',
  socialPointsPer500Views_x100000: CONFIRMED_REWARDS_X100000.SOCIAL_PER_500_VIEWS, // 30 pts / 500 views
  socialPlatforms: [
    {
      platform: 'youtube',
      label: 'YouTube',
      enabled: true,
      verificationSupported: true,
      apiConfigured: true,
      policySummary: 'YouTube Data API v3 read-only view count adapter. Never incentivize artificial views or likes.',
    },
    {
      platform: 'facebook',
      label: 'Facebook',
      enabled: true,
      verificationSupported: false,
      apiConfigured: false,
      policySummary: 'Public video embed preview only; view verification requires approved Page/Creator Graph API.',
    },
    {
      platform: 'tiktok',
      label: 'TikTok',
      enabled: true,
      verificationSupported: false,
      apiConfigured: false,
      policySummary: 'Embed preview only; public view verification requires approved TikTok Display/Research API.',
    },
    {
      platform: 'instagram',
      label: 'Instagram',
      enabled: true,
      verificationSupported: false,
      apiConfigured: false,
      policySummary: 'Embed preview only; Instagram Graph API requires creator OAuth for insights.',
    },
  ],
  campaignToggles: {
    quiz: true,
    ads: true,
    checkin: true,
    referral: true,
    social: true,
  },
  updatedAt: new Date().toISOString(),
};

export const EMPTY_TV_REWARD_SUMMARY: TvRewardSummary = {
  dhakaDate: getDhakaDateString(),
  rewardEnabled: true,
  rewardConfigPending: true,
  rewardsActive: false,
  dailyCapReached: false,
  rewardPointsPerBlock_x100000: CONFIRMED_REWARDS_X100000.LIVE_TV_PER_10_MIN, // 1.00 pt
  eligibleSecondsPerBlock: CONFIRMED_REWARDS_X100000.LIVE_TV_SECONDS_PER_BLOCK, // 600s
  dailyActiveLimitMinutes: 0,
  dailyActiveLimitSeconds: 0,
  dailyMaxPoints_x100000: 0,
  activeSecondsToday: 0,
  blocksAwardedToday: 0,
  pointsAwardedToday_x100000: 0,
  remainderSeconds: 0,
  secondsUntilNextPoint: 600,
  totalEligibleSeconds: 0,
  totalPointsEarned_x100000: 0,
};

export const SANDBOX_TV_REWARD_SUMMARY: TvRewardSummary = {
  dhakaDate: getDhakaDateString(),
  rewardEnabled: true,
  rewardConfigPending: false,
  rewardsActive: true,
  dailyCapReached: false,
  rewardPointsPerBlock_x100000: CONFIRMED_REWARDS_X100000.LIVE_TV_PER_10_MIN,
  eligibleSecondsPerBlock: CONFIRMED_REWARDS_X100000.LIVE_TV_SECONDS_PER_BLOCK,
  dailyActiveLimitMinutes: 120,
  dailyActiveLimitSeconds: 7200,
  dailyMaxPoints_x100000: 1200000, // 12 pts
  activeSecondsToday: 900, // 15 min active
  blocksAwardedToday: 1,
  pointsAwardedToday_x100000: 100000, // 1.00 pt
  remainderSeconds: 300, // 5 min carried forward
  secondsUntilNextPoint: 300,
  totalEligibleSeconds: 2700,
  totalPointsEarned_x100000: 400000,
};

export const SANDBOX_TV_LEDGER: TvRewardLedgerEntry[] = [
  {
    ledgerId: 'tvrew_demo_1',
    userId: 'demo_user_dhaka_01',
    sessionId: 'tvsess_demo_1',
    channelId: 'ch_bd_jamuna',
    channelName: 'Jamuna TV Live',
    blocksAwarded: 1,
    eligibleSecondsAdded: 600,
    pointsAwarded_x100000: 100000,
    dhakaDate: getDhakaDateString(),
    createdAt: new Date(Date.now() - 35 * 60 * 1000).toISOString(),
  },
];

export const INITIAL_QUIZ_CATEGORIES: QuizCategory[] = [
  {
    id: 'cat_bd_general',
    name: 'Bangladesh & Heritage',
    nameBn: 'বাংলাদেশ ও ঐতিহ্য',
    description: 'History, geography, economy, and digital landmarks of Bangladesh.',
    active: true,
    sortOrder: 1,
  },
  {
    id: 'cat_tech_fintech',
    name: 'Technology & FinTech',
    nameBn: 'প্রযুক্তি ও ফিনটেক',
    description: 'Cloud engineering, mobile payments, and cybersecurity basics.',
    active: true,
    sortOrder: 2,
  },
  {
    id: 'cat_global_iq',
    name: 'Global Science & IQ',
    nameBn: 'বিজ্ঞান ও সাধারণ জ্ঞান',
    description: 'World geography, math reasoning, and digital literacy.',
    active: true,
    sortOrder: 3,
  },
];

export const INITIAL_QUIZ_CHALLENGES: QuizChallenge[] = [
  {
    id: 'q_bd_1',
    categoryId: 'cat_bd_general',
    difficulty: 'easy',
    prompt: 'Which timezone is officially observed across Bangladesh?',
    promptBn: 'বাংলাদেশে আনুষ্ঠানিকভাবে কোন টাইমজোন ব্যবহৃত হয়?',
    options: ['UTC+5 (Asia/Karachi)', 'UTC+6 (Asia/Dhaka)', 'UTC+7 (Asia/Bangkok)', 'UTC+5:30 (Asia/Kolkata)'],
    optionsBn: ['UTC+5 (করাচি)', 'UTC+6 (এশিয়া/ঢাকা)', 'UTC+7 (ব্যাংকক)', 'UTC+5:30 (কলকাতা)'],
    points_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
    timeLimitSec: 25,
    active: true,
    correctIndex: 1,
  },
  {
    id: 'q_bd_2',
    categoryId: 'cat_bd_general',
    difficulty: 'medium',
    prompt: 'Which major bridge connects Munshiganj and Shariatpur over the Padma River?',
    promptBn: 'পদ্মা নদীর ওপর মুন্সীগঞ্জ ও শরীয়তপুরকে সংযুক্ত করেছে কোন সেতু?',
    options: ['Bangabandhu Bridge', 'Padma Multipurpose Bridge', 'Meghna Bridge', 'Karnaphuli Tunnel'],
    optionsBn: ['বঙ্গবন্ধু সেতু', 'পদ্মা বহুমুখী সেতু', 'মেঘনা সেতু', 'কর্ণফুলী টানেল'],
    points_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
    timeLimitSec: 25,
    active: true,
    correctIndex: 1,
  },
  {
    id: 'q_bd_3',
    categoryId: 'cat_bd_general',
    difficulty: 'easy',
    prompt: 'What is the official currency of Bangladesh?',
    promptBn: 'বাংলাদেশের সরকারি মুদ্রার নাম কী?',
    options: ['Rupee', 'Taka (BDT)', 'Dinar', 'Ringgit'],
    optionsBn: ['রুপি', 'টাকা (BDT)', 'দিনার', 'রিংগিত'],
    points_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
    timeLimitSec: 20,
    active: true,
    correctIndex: 1,
  },
  {
    id: 'q_bd_4',
    categoryId: 'cat_bd_general',
    difficulty: 'easy',
    prompt: 'Which city is the largest seaport of Bangladesh?',
    promptBn: 'বাংলাদেশের বৃহত্তম সমুদ্রবন্দর কোন শহরে অবস্থিত?',
    options: ['Khulna', 'Sylhet', 'Chattogram', 'Rajshahi'],
    optionsBn: ['খুলনা', 'সিলেট', 'চট্টগ্রাম', 'রাজশাহী'],
    points_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
    timeLimitSec: 20,
    active: true,
    correctIndex: 2,
  },
  {
    id: 'q_tech_1',
    categoryId: 'cat_tech_fintech',
    difficulty: 'medium',
    prompt: 'Why should wallet balances never be updated directly from client-side JavaScript?',
    promptBn: 'ক্লায়েন্ট-সাইড জাভাস্ক্রিপ্ট থেকে সরাসরি ওয়ালেট ব্যালেন্স পরিবর্তন করা উচিত নয় কেন?',
    options: [
      'It slows down CSS animations',
      'Users can tamper with client requests to forge points',
      'Browsers cannot store integers',
      'It disables Bangla fonts',
    ],
    optionsBn: [
      'এতে সিএসএস অ্যানিমেশন ধীর হয়',
      'ব্যবহারকারীরা অনুরোধ পরিবর্তন করে ভুয়া পয়েন্ট যোগ করতে পারে',
      'ব্রাউজার সংখ্যা সংরক্ষণ করতে পারে না',
      'এতে বাংলা ফন্ট কাজ করে না',
    ],
    points_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
    timeLimitSec: 30,
    active: true,
    correctIndex: 1,
  },
  {
    id: 'q_tech_2',
    categoryId: 'cat_tech_fintech',
    difficulty: 'hard',
    prompt: 'What ensures a reward transaction cannot be credited twice if a network request is retried?',
    promptBn: 'নেটওয়ার্ক রিট্রাই হলে একই রিওয়ার্ড দুইবার ক্রেডিট হওয়া আটকায় কোন পদ্ধতি?',
    options: [
      'Idempotency key inside an atomic transaction',
      'Clearing browser cookies',
      'Using inline styles',
      'Increasing font weight',
    ],
    optionsBn: [
      'অ্যাটমিক ট্রানজ্যাকশনের ভেতর আইডেমপোটেন্সি কী',
      'ব্রাউজার কুকি মুছে ফেলা',
      'ইনলাইন স্টাইল ব্যবহার করা',
      'ফন্ট ওয়েট বাড়ানো',
    ],
    points_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
    timeLimitSec: 30,
    active: true,
    correctIndex: 0,
  },
  {
    id: 'q_tech_3',
    categoryId: 'cat_tech_fintech',
    difficulty: 'medium',
    prompt: 'Why does Rewardly store fractional points as fixed-point integers (points_x100000)?',
    promptBn: 'ভগ্নাংশ পয়েন্ট ফিক্সড-পয়েন্ট পূর্ণসংখ্যায় (points_x100000) সংরক্ষণ করা হয় কেন?',
    options: [
      'To avoid IEEE-754 floating-point rounding drift in ledgers',
      'To hide points from mobile browsers',
      'Because JSON only supports negative numbers',
      'To replace timestamps',
    ],
    optionsBn: [
      'ফ্লোটিং-পয়েন্ট রাউন্ডিং ত্রুটি এড়িয়ে নির্ভুল হিসাব রাখতে',
      'মোবাইল ব্রাউজারে পয়েন্ট লুকিয়ে রাখতে',
      'JSON শুধু ঋণাত্মক সংখ্যা সমর্থন করে',
      'টাইমস্ট্যাম্প বাতিল করতে',
    ],
    points_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
    timeLimitSec: 25,
    active: true,
    correctIndex: 0,
  },
  {
    id: 'q_global_1',
    categoryId: 'cat_global_iq',
    difficulty: 'easy',
    prompt: 'If 500 verified views earn 30 points, how many points do 1,500 verified views earn?',
    promptBn: 'প্রতি ৫০০ যাচাইকৃত ভিউতে ৩০ পয়েন্ট হলে ১,৫০০ ভিউতে কত পয়েন্ট হবে?',
    options: ['60 points', '75 points', '90 points', '120 points'],
    optionsBn: ['৬০ পয়েন্ট', '৭৫ পয়েন্ট', '৯০ পয়েন্ট', '১২০ পয়েন্ট'],
    points_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
    timeLimitSec: 20,
    active: true,
    correctIndex: 2,
  },
  {
    id: 'q_global_2',
    categoryId: 'cat_global_iq',
    difficulty: 'easy',
    prompt: 'If 1 correct quiz answer earns 0.25 points, how many points do 4 correct answers earn?',
    promptBn: 'প্রতিটি সঠিক কুইজ উত্তরে ০.২৫ পয়েন্ট হলে ৪টি সঠিক উত্তরে কত পয়েন্ট হবে?',
    options: ['0.25 points', '0.50 points', '1.00 point', '2.50 points'],
    optionsBn: ['০.২৫ পয়েন্ট', '০.৫০ পয়েন্ট', '১.০০ পয়েন্ট', '২.৫০ পয়েন্ট'],
    points_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
    timeLimitSec: 20,
    active: true,
    correctIndex: 2,
  },
  {
    id: 'q_global_3',
    categoryId: 'cat_global_iq',
    difficulty: 'medium',
    prompt: 'At 5 points per verified Reward Video (max 5/day), what is the daily Reward Video cap?',
    promptBn: 'প্রতি যাচাইকৃত রিওয়ার্ড ভিডিওতে ৫ পয়েন্ট (দৈনিক সর্বোচ্চ ৫টি) হলে দৈনিক সর্বোচ্চ সীমা কত?',
    options: ['15 points', '20 points', '25 points', '50 points'],
    optionsBn: ['১৫ পয়েন্ট', '২০ পয়েন্ট', '২৫ পয়েন্ট', '৫০ পয়েন্ট'],
    points_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
    timeLimitSec: 20,
    active: true,
    correctIndex: 2,
  },
];

export const SANDBOX_USER: UserProfile = {
  uid: 'demo_user_dhaka_01',
  displayName: 'Nusrat Jahan',
  email: 'nusrat.dhaka@example.com',
  phone: '01712345678',
  country: 'Bangladesh',
  language: 'en',
  referralCode: 'RW8842',
  status: 'active',
  role: 'user',
  isAdmin: false,
  emailVerified: true,
  createdAt: '2026-11-01T08:00:00.000Z',
  updatedAt: new Date().toISOString(),
};

export const EMPTY_WALLET: Wallet = {
  uid: '',
  availablePoints_x100000: 0,
  pendingPoints_x100000: 0,
  redeemedPoints_x100000: 0,
  lifetimeEarnedPoints_x100000: 0,
  qualifyingEarnedPoints_x100000: 0,
  todayEarnedPoints_x100000: 0,
  lastEarnedDate: getDhakaDateString(),
  rewardedVideosToday: 0,
  rewardedVideoDate: getDhakaDateString(),
  precisionVersion: 2,
  updatedAt: '',
};

export const INITIAL_PUBLIC_VIDEOS: PublicVideoCampaign[] = [
  {
    id: 'vid_yt_dev_1',
    title: 'How Digital Reward Ledgers Stay Secure',
    titleBn: 'ডিজিটাল রিওয়ার্ড লেজার কীভাবে সুরক্ষিত থাকে',
    platform: 'youtube',
    originalUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    videoId: 'M7lc1UVf-VE',
    creatorName: 'Google for Developers',
    category: 'Technology',
    categoryBn: 'প্রযুক্তি',
    durationLabel: '03:45',
    active: true,
    createdAt: '2026-11-15T10:00:00.000Z',
  },
  {
    id: 'vid_yt_web_2',
    title: 'Building Fast Cloud APIs at the Edge',
    titleBn: 'এজ নেটওয়ার্কে দ্রুত ক্লাউড এপিআই তৈরি',
    platform: 'youtube',
    originalUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    videoId: 'aqz-KE-bpKQ',
    creatorName: 'Blender Open Studio',
    category: 'Showcase',
    categoryBn: 'শোকেস',
    durationLabel: '09:56',
    active: true,
    createdAt: '2026-11-20T12:00:00.000Z',
  },
  {
    id: 'vid_yt_edu_3',
    title: 'Web Performance & Mobile-First Design',
    titleBn: 'ওয়েব পারফরম্যান্স ও মোবাইল-ফার্স্ট ডিজাইন',
    platform: 'youtube',
    originalUrl: 'https://www.youtube.com/watch?v=LXb3EKWsInQ',
    videoId: 'LXb3EKWsInQ',
    creatorName: 'Global Media Lab',
    category: 'Education',
    categoryBn: 'শিক্ষা',
    durationLabel: '05:13',
    active: true,
    createdAt: '2026-12-01T09:30:00.000Z',
  },
];

export const SANDBOX_WALLET: Wallet = {
  uid: 'demo_user_dhaka_01',
  availablePoints_x100000: 1485027000, // 14,850.27 pts (supports recharge demo)
  pendingPoints_x100000: 1000000000, // 10,000 pts
  redeemedPoints_x100000: 1000000000, // 10,000 pts
  lifetimeEarnedPoints_x100000: 3485027000, // 34,850.27 pts
  qualifyingEarnedPoints_x100000: 2985027000,
  todayEarnedPoints_x100000: 627000, // 6.27 pts
  lastEarnedDate: getDhakaDateString(),
  rewardedVideosToday: 1,
  rewardedVideoDate: getDhakaDateString(),
  precisionVersion: 2,
  updatedAt: new Date().toISOString(),
};

export const SANDBOX_TRANSACTIONS: WalletTransaction[] = [
  {
    transactionId: 'TXN-984225',
    userId: 'demo_user_dhaka_01',
    type: 'LIVE_TV_REWARD',
    points_x100000: 100000, // 1.00 pt
    status: 'completed',
    source: 'live_tv_watch',
    referenceId: 'tvsess_demo_1',
    idempotencyKey: 'tv_tvsess_demo_1_1',
    description: 'Live TV watch reward (+1 pts for 10 active min)',
    descriptionBn: 'লাইভ টিভি দেখার রিওয়ার্ড (১০ সক্রিয় মিনিটে +১ পয়েন্ট)',
    metadata: {
      channelId: 'ch_bd_jamuna',
      channelName: 'Jamuna TV Live',
      blocksAwarded: 1,
      dhakaDate: getDhakaDateString(),
    },
    createdAt: new Date(Date.now() - 35 * 60 * 1000).toISOString(),
  },
  {
    transactionId: 'TXN-984210',
    userId: 'demo_user_dhaka_01',
    type: 'SOCIAL_VIDEO_REWARD',
    points_x100000: 6000000, // 60 pts
    status: 'completed',
    source: 'social_youtube',
    referenceId: 'sub_yt_demo_1',
    idempotencyKey: 'social_sub_yt_demo_1_1000',
    description: 'YouTube milestone: 1,000 verified views (250 remainder carried forward)',
    descriptionBn: 'ইউটিউব মাইলস্টোন: ১,০০০ যাচাইকৃত ভিউ (২৫০ ভিউ সংরক্ষিত)',
    metadata: {
      videoId: 'M7lc1UVf-VE',
      platform: 'youtube',
      rewardedMilestones: 2,
      remainingViews: 250,
    },
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
  {
    transactionId: 'TXN-984190',
    userId: 'demo_user_dhaka_01',
    type: 'REWARD_VIDEO',
    points_x100000: 500000, // 5 pts
    status: 'completed',
    source: 'reward_video_ssv',
    referenceId: 'SSV-DEMO-02',
    idempotencyKey: 'ad_ssv_demo_02',
    description: 'Verified Reward Video Ad (1 of 5 today · Asia/Dhaka)',
    descriptionBn: 'যাচাইকৃত রিওয়ার্ড ভিডিও বিজ্ঞাপন (আজ ১/৫টি)',
    metadata: { placementId: 'rewarded_main_01', dhakaDate: getDhakaDateString() },
    createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
  },
  {
    transactionId: 'TXN-984175',
    userId: 'demo_user_dhaka_01',
    type: 'QUIZ_REWARD',
    points_x100000: 25000, // 0.25 pts
    status: 'completed',
    source: 'quiz_challenge',
    referenceId: 'q_bd_1',
    idempotencyKey: 'quiz_demo_q_bd_1',
    description: 'Quiz Challenge verified reward (+0.25 pts)',
    descriptionBn: 'কুইজ চ্যালেঞ্জ যাচাইকৃত রিওয়ার্ড (+০.২৫ পয়েন্ট)',
    metadata: { questionId: 'q_bd_1', categoryId: 'cat_bd_general' },
    createdAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
  },
  {
    transactionId: 'TXN-984102',
    userId: 'demo_user_dhaka_01',
    type: 'DAILY_CHECKIN',
    points_x100000: 2000, // 0.02 pts
    status: 'completed',
    source: 'daily_checkin',
    referenceId: `CHK-${getDhakaDateString()}`,
    idempotencyKey: `checkin_${getDhakaDateString()}`,
    description: 'Daily Login Reward (+0.02 pts · Asia/Dhaka)',
    descriptionBn: 'দৈনিক লগইন রিওয়ার্ড (+০.০২ পয়েন্ট · এশিয়া/ঢাকা)',
    metadata: { streakCount: 5 },
    createdAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
  },
  {
    transactionId: 'TXN-983990',
    userId: 'demo_user_dhaka_01',
    type: 'REFERRAL_REWARD',
    points_x100000: 50000000, // 500 pts
    status: 'completed',
    source: 'referral_program',
    referenceId: 'uid_tanvir',
    idempotencyKey: 'referral_bonus_uid_tanvir',
    description: 'Referral bonus unlocked (Tanvir Ahmed reached 5,000 qualifying pts)',
    descriptionBn: 'তানভীর আহমেদ ৫,০০০ যোগ্য পয়েন্ট অর্জন করায় ৫০০ পয়েন্ট রেফারেল বোনাস',
    metadata: { referredUid: 'uid_tanvir', thresholdPoints_x100000: 500000000 },
    createdAt: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
  },
  {
    transactionId: 'TXN-983844',
    userId: 'demo_user_dhaka_01',
    type: 'REDEMPTION',
    points_x100000: -1000000000, // -10,000 pts
    status: 'pending',
    source: 'mobile_recharge',
    referenceId: 'RCH-GP-4410',
    idempotencyKey: 'recharge_4410',
    description: 'Grameenphone 50 BDT recharge (01712345678)',
    descriptionBn: 'গ্রামীণফোন ৫০ টাকা রিচার্জ (01712345678)',
    metadata: { operator: 'Grameenphone', amountBdt: 50 },
    createdAt: new Date(Date.now() - 96 * 3600 * 1000).toISOString(),
  },
];

export const SANDBOX_CHECKINS: DailyCheckin[] = [
  {
    checkinId: 'chk_1',
    userId: 'demo_user_dhaka_01',
    dhakaDate: '2026-12-06',
    streakCount: 5,
    rewardPoints_x100000: CONFIRMED_REWARDS_X100000.DAILY_LOGIN,
    bonusType: 'daily',
    createdAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
  },
  {
    checkinId: 'chk_2',
    userId: 'demo_user_dhaka_01',
    dhakaDate: '2026-12-05',
    streakCount: 4,
    rewardPoints_x100000: CONFIRMED_REWARDS_X100000.DAILY_LOGIN,
    bonusType: 'daily',
    createdAt: new Date(Date.now() - 50 * 3600 * 1000).toISOString(),
  },
  {
    checkinId: 'chk_3',
    userId: 'demo_user_dhaka_01',
    dhakaDate: '2026-12-04',
    streakCount: 3,
    rewardPoints_x100000: CONFIRMED_REWARDS_X100000.DAILY_LOGIN,
    bonusType: 'daily',
    createdAt: new Date(Date.now() - 74 * 3600 * 1000).toISOString(),
  },
];

export const SANDBOX_REFERRALS: ReferralRecord[] = [
  {
    referralId: 'ref_1',
    referrerUid: 'demo_user_dhaka_01',
    referredUid: 'uid_tanvir',
    referredEmailMasked: 'tan***@gmail.com',
    referredName: 'Tanvir Ahmed',
    referralCode: 'RW8842',
    status: 'rewarded',
    qualifyingPoints_x100000: 524000000, // 5,240 pts
    qualificationThreshold_x100000: 500000000, // 5,000 pts
    rewardPoints_x100000: 50000000, // 500 pts
    qualificationReason: 'Reached 5,000 qualifying earned points; +500 pts credited.',
    createdAt: new Date(Date.now() - 120 * 3600 * 1000).toISOString(),
    qualifiedAt: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
    rewardedAt: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
  },
  {
    referralId: 'ref_2',
    referrerUid: 'demo_user_dhaka_01',
    referredUid: 'uid_farhana',
    referredEmailMasked: 'far***@yahoo.com',
    referredName: 'Farhana Akter',
    referralCode: 'RW8842',
    status: 'pending',
    qualifyingPoints_x100000: 499900000, // 4,999 pts
    qualificationThreshold_x100000: 500000000, // 5,000 pts
    rewardPoints_x100000: 50000000,
    qualificationReason: '4,999 / 5,000 qualifying points earned (1 pt remaining).',
    createdAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
  },
];

export const SANDBOX_SOCIAL_VIDEOS: SocialVideoSubmission[] = [
  {
    submissionId: 'sub_yt_demo_1',
    userId: 'demo_user_dhaka_01',
    platform: 'youtube',
    originalUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    videoId: 'M7lc1UVf-VE',
    title: 'YouTube Developers Official Player Demo',
    creatorName: 'Google for Developers',
    verificationMode: 'verified_api',
    status: 'tracking',
    verifiedViews: 1250,
    creditedViews: 1000,
    remainderViews: 250,
    rewardedMilestones: 2,
    pointsEarned_x100000: 6000000,
    providerReference: 'yt_api_1250',
    lastSyncedAt: new Date(Date.now() - 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
  {
    submissionId: 'sub_tt_demo_2',
    userId: 'demo_user_dhaka_01',
    platform: 'tiktok',
    originalUrl: 'https://www.tiktok.com/@scout2015/video/6718335390845095173',
    videoId: '6718335390845095173',
    title: 'TikTok Public Creator Highlight',
    creatorName: 'Public Creator',
    verificationMode: 'preview_only',
    status: 'preview_only',
    verifiedViews: 0,
    creditedViews: 0,
    remainderViews: 0,
    rewardedMilestones: 0,
    pointsEarned_x100000: 0,
    createdAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
  },
  {
    submissionId: 'sub_ig_demo_3',
    userId: 'member_chattogram_02',
    platform: 'instagram',
    originalUrl: 'https://www.instagram.com/reel/C5xExample01/',
    videoId: 'C5xExample01',
    title: 'Dhaka Street Tech & Campus Stories Reel',
    creatorName: 'Campus Lens BD',
    verificationMode: 'preview_only',
    status: 'preview_only',
    verifiedViews: 0,
    creditedViews: 0,
    remainderViews: 0,
    rewardedMilestones: 0,
    pointsEarned_x100000: 0,
    createdAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
  },
  {
    submissionId: 'sub_fb_demo_4',
    userId: 'member_sylhet_03',
    platform: 'facebook',
    originalUrl: 'https://www.facebook.com/watch/?v=10153231379946729',
    videoId: '10153231379946729',
    title: 'Bangladesh Digital Payments Overview Clip',
    creatorName: 'FinTech Bangla',
    verificationMode: 'preview_only',
    status: 'preview_only',
    verifiedViews: 0,
    creditedViews: 0,
    remainderViews: 0,
    rewardedMilestones: 0,
    pointsEarned_x100000: 0,
    createdAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
  },
  {
    submissionId: 'sub_yt_demo_5',
    userId: 'member_khulna_04',
    platform: 'youtube',
    originalUrl: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    videoId: 'jNQXAC9IVRw',
    title: 'Classic Public Short Documentary Clip',
    creatorName: 'Archive Creator',
    verificationMode: 'verified_api',
    status: 'tracking',
    verifiedViews: 520,
    creditedViews: 500,
    remainderViews: 20,
    rewardedMilestones: 1,
    pointsEarned_x100000: 3000000,
    providerReference: 'yt_api_520',
    lastSyncedAt: new Date(Date.now() - 20 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
  },
  {
    submissionId: 'sub_yt_demo_6',
    userId: 'member_rajshahi_05',
    platform: 'youtube',
    originalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    videoId: 'dQw4w9WgXcQ',
    title: 'Community Music & Creator Showcase',
    creatorName: 'Stage Spotlight',
    verificationMode: 'verified_api',
    status: 'tracking',
    verifiedViews: 380,
    creditedViews: 0,
    remainderViews: 380,
    rewardedMilestones: 0,
    pointsEarned_x100000: 0,
    providerReference: 'yt_api_380',
    lastSyncedAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 32 * 3600 * 1000).toISOString(),
  },
];

export const SANDBOX_SOCIAL_SNAPSHOTS: SocialViewSnapshot[] = [
  {
    snapshotId: 'svs_demo_1',
    submissionId: 'sub_yt_demo_1',
    videoId: 'M7lc1UVf-VE',
    platform: 'youtube',
    userId: 'demo_user_dhaka_01',
    previouslyProcessedViews: 0,
    newlyVerifiedViews: 1250,
    rewardedMilestones: 2,
    remainingViews: 250,
    pointsAwarded_x100000: 6000000,
    providerReference: 'yt_api_1250',
    verifiedAt: new Date(Date.now() - 3600 * 1000).toISOString(),
  },
];

export const SANDBOX_AD_RECORDS: AdRewardRecord[] = [
  {
    recordId: 'ad_SSV_DEMO_02',
    userId: 'demo_user_dhaka_01',
    provider: 'ssv_network',
    placementId: 'rewarded_main_01',
    providerTransactionId: 'SSV-DEMO-02',
    idempotencyKey: 'ad_ssv_demo_02',
    dhakaDate: getDhakaDateString(),
    rewardPoints_x100000: 500000,
    status: 'verified',
    transactionId: 'TXN-984190',
    createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
  },
];

export const SANDBOX_RECHARGES: RechargeRequest[] = [
  {
    requestId: 'RCH-GP-4410',
    userId: 'demo_user_dhaka_01',
    operator: 'Grameenphone',
    phoneNumber: '01712345678',
    amountBdt: 50,
    pointsRequired_x100000: 1000000000, // 10,000 pts
    status: 'pending',
    createdAt: new Date(Date.now() - 96 * 3600 * 1000).toISOString(),
  },
  {
    requestId: 'RCH-RB-4208',
    userId: 'demo_user_dhaka_01',
    operator: 'Robi',
    phoneNumber: '01819876543',
    amountBdt: 50,
    pointsRequired_x100000: 1000000000, // 10,000 pts
    status: 'completed',
    providerReference: 'MAN-ADMIN-9021',
    adminNote: 'Fulfilled manually via operator top-up portal.',
    createdAt: new Date(Date.now() - 240 * 3600 * 1000).toISOString(),
    processedAt: new Date(Date.now() - 238 * 3600 * 1000).toISOString(),
  },
];

export const SANDBOX_WITHDRAWALS: CashWithdrawalRequest[] = [];

export const SANDBOX_QUIZ_ATTEMPTS: QuizAttempt[] = [
  {
    attemptId: 'qa_1',
    userId: 'demo_user_dhaka_01',
    categoryId: 'cat_bd_general',
    questionId: 'q_bd_1',
    questionPrompt: 'Which timezone is officially observed across Bangladesh?',
    selectedIndex: 1,
    isCorrect: true,
    pointsAwarded_x100000: CONFIRMED_REWARDS_X100000.QUIZ_CORRECT,
    durationMs: 9400,
    createdAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
  },
];

export const INITIAL_CAMPAIGNS: RewardCampaign[] = [
  {
    id: 'camp_live_tv_watch',
    title: 'Live TV Watch Rewards (1 pt / 10 active minutes)',
    type: 'live_tv',
    totalBudgetPoints_x100000: 500000000,
    issuedPoints_x100000: 400000,
    active: true,
  },
  {
    id: 'camp_quiz_q4',
    title: 'Quiz Knowledge Challenge (0.25 pts / answer)',
    type: 'quiz',
    totalBudgetPoints_x100000: 2500000000,
    issuedPoints_x100000: 842000000,
    active: true,
  },
  {
    id: 'camp_ads_ssv',
    title: 'Reward Video Ads SSV (5 pts / ad, max 5/day)',
    type: 'ads',
    totalBudgetPoints_x100000: 3000000000,
    issuedPoints_x100000: 620000000,
    active: true,
  },
  {
    id: 'camp_social_yt',
    title: 'YouTube Creator Share (30 pts / 500 views)',
    type: 'social',
    totalBudgetPoints_x100000: 5000000000,
    issuedPoints_x100000: 1124000000,
    active: true,
  },
  {
    id: 'camp_referral_bd',
    title: 'Referral Program (500 pts at 5,000 qualifying pts)',
    type: 'referral',
    totalBudgetPoints_x100000: 4000000000,
    issuedPoints_x100000: 1500000000,
    active: true,
  },
];

export const INITIAL_LEADERBOARD: LeaderboardEntry[] = [
  { rank: 1, uid: 'u_rafi', displayName: 'Rafiul Islam', country: 'Dhaka, BD', points_x100000: 542000000, quizzesWon: 141 },
  { rank: 2, uid: 'u_meher', displayName: 'Meher Afroz', country: 'Chattogram, BD', points_x100000: 489050000, quizzesWon: 126 },
  { rank: 3, uid: 'u_sadia', displayName: 'Sadia Rahman', country: 'Sylhet, BD', points_x100000: 391000000, quizzesWon: 103 },
  { rank: 4, uid: 'demo_user_dhaka_01', displayName: 'Nusrat Jahan', country: 'Dhaka, BD', points_x100000: 3485027000, quizzesWon: 64 },
  { rank: 5, uid: 'u_arif', displayName: 'Arif Hossain', country: 'London, UK', points_x100000: 218025000, quizzesWon: 57 },
];

export const SANDBOX_FRAUD_ALERTS: FraudAlert[] = [
  {
    alertId: 'FA-2041',
    userId: 'uid_suspicious_77',
    alertType: 'self_referral_attempt',
    severity: 'high',
    details: 'User attempted to bind own referral code RW7712.',
    status: 'open',
    createdAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
  },
  {
    alertId: 'FA-2038',
    userId: 'uid_view_drop_12',
    alertType: 'social_view_regression',
    severity: 'medium',
    details: 'YouTube API view count decreased from 1,400 to 1,120; payout paused automatically.',
    status: 'open',
    createdAt: new Date(Date.now() - 28 * 3600 * 1000).toISOString(),
  },
];

export const SANDBOX_NOTIFICATIONS: NotificationItem[] = [
  {
    notificationId: 'not_1',
    userId: 'demo_user_dhaka_01',
    title: '60 Points Credited from YouTube Views',
    titleBn: 'ইউটিউব ভিউ থেকে ৬০ পয়েন্ট যুক্ত হয়েছে',
    body: 'Your video crossed 1,000 verified views. 250 views are carried forward toward your next 30 points.',
    bodyBn: 'আপনার ভিডিও ১,০০০ যাচাইকৃত ভিউ অতিক্রম করেছে। পরবর্তী ৩০ পয়েন্টের জন্য ২৫০ ভিউ সংরক্ষিত আছে।',
    read: false,
    type: 'reward',
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
  {
    notificationId: 'not_2',
    userId: 'demo_user_dhaka_01',
    title: 'Mobile Recharge Request Queued',
    titleBn: 'মোবাইল রিচার্জ অনুরোধ অপেক্ষমাণ',
    body: 'Your 50 BDT Grameenphone recharge request (RCH-GP-4410) is pending fulfillment verification.',
    bodyBn: 'আপনার ৫০ টাকা গ্রামীণফোন রিচার্জ অনুরোধ (RCH-GP-4410) যাচাইয়ের জন্য অপেক্ষমাণ।',
    read: true,
    type: 'redemption',
    createdAt: new Date(Date.now() - 96 * 3600 * 1000).toISOString(),
  },
];

export const SANDBOX_AUDIT_LOGS: AdminAuditLog[] = [
  {
    logId: 'AUD-101',
    adminUid: 'admin_root',
    adminEmail: 'single_owner_admin',
    action: 'FULFILL_RECHARGE',
    targetPath: 'recharge_requests/RCH-RB-4208',
    summary: 'Marked Robi 50 BDT recharge completed with reference MAN-ADMIN-9021',
    createdAt: new Date(Date.now() - 238 * 3600 * 1000).toISOString(),
  },
];
