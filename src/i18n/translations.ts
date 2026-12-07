import { Language } from '../types/rewards';

export interface TranslationSchema {
  brandName: string;
  tagline: string;
  nav: {
    dashboard: string;
    quiz: string;
    watchAds: string;
    checkin: string;
    socialVideo: string;
    referrals: string;
    wallet: string;
    redeem: string;
    transactions: string;
    profile: string;
    admin: string;
  };
  common: {
    points: string;
    pts: string;
    bdt: string;
    loading: string;
    save: string;
    cancel: string;
    submit: string;
    copy: string;
    copied: string;
    share: string;
    status: string;
    date: string;
    amount: string;
    reference: string;
    searchPlaceholder: string;
    sandboxBadge: string;
    liveFirebaseBadge: string;
    switchToSandbox: string;
    signIn: string;
    signOut: string;
    verified: string;
    unverified: string;
    unavailable: string;
    dhakaTime: string;
  };
  auth: {
    welcomeTitle: string;
    welcomeSubtitle: string;
    loginTab: string;
    registerTab: string;
    forgotTab: string;
    emailLabel: string;
    passwordLabel: string;
    nameLabel: string;
    referralInputLabel: string;
    continueGoogle: string;
    exploreSandbox: string;
    sendResetLink: string;
    resendVerification: string;
    verificationNotice: string;
  };
  dashboard: {
    title: string;
    subtitle: string;
    availablePoints: string;
    pendingPoints: string;
    redeemedPoints: string;
    lifetimeEarned: string;
    todayEarnings: string;
    dailyProgress: string;
    checkinStreak: string;
    referralCount: string;
    quickActions: string;
    recentTransactions: string;
    viewAll: string;
    claimCheckin: string;
    checkedInToday: string;
  };
  quiz: {
    title: string;
    subtitle: string;
    categories: string;
    difficulty: string;
    easy: string;
    medium: string;
    hard: string;
    startQuestion: string;
    submitAnswer: string;
    timeLeft: string;
    attemptsToday: string;
    history: string;
    leaderboard: string;
    serverVerifiedNote: string;
  };
  ads: {
    title: string;
    subtitle: string;
    watchBtn: string;
    rewardPerAd: string;
    dailyLimit: string;
    totalAdRewards: string;
    unavailableTitle: string;
    unavailableDesc: string;
    historyTitle: string;
  };
  checkin: {
    title: string;
    subtitle: string;
    claimNow: string;
    claimedToday: string;
    currentStreak: string;
    days: string;
    dailyReward: string;
    weeklyBonus: string;
    monthlyBonus: string;
    history: string;
  };
  referrals: {
    title: string;
    subtitle: string;
    yourCode: string;
    yourLink: string;
    totalReferrals: string;
    qualifiedReferrals: string;
    totalEarned: string;
    rulesTitle: string;
    history: string;
  };
  social: {
    title: string;
    subtitle: string;
    submitUrlTitle: string;
    urlPlaceholder: string;
    submitBtn: string;
    zeroOnSubmitNote: string;
    rewardFormulaNote: string;
    myLinks: string;
    totalVerifiedViews: string;
    totalPointsEarned: string;
    previewOnlyNotice: string;
    verifiedApiBadge: string;
    openOriginal: string;
    viewsLabel: string;
    remainderLabel: string;
    nextMilestone: string;
  };
  wallet: {
    title: string;
    subtitle: string;
    ledgerTitle: string;
    conversionRate: string;
    immutableNotice: string;
  };
  redeem: {
    title: string;
    subtitle: string;
    mobileRechargeTab: string;
    giftCardsTab: string;
    selectOperator: string;
    phoneLabel: string;
    selectAmount: string;
    requiredPoints: string;
    submitRecharge: string;
    manualFulfillmentNote: string;
    giftCardCatalog: string;
    redeemCardBtn: string;
    outOfStock: string;
    historyTitle: string;
  };
  profile: {
    title: string;
    subtitle: string;
    personalInfo: string;
    securityStatus: string;
    languagePreference: string;
    accountStatus: string;
  };
  admin: {
    title: string;
    subtitle: string;
    restrictedNotice: string;
  };
}

export const translations: Record<Language, TranslationSchema> = {
  en: {
    brandName: 'CrestPoints',
    tagline: 'Verified Rewards & Digital Redemptions',
    nav: {
      dashboard: 'Dashboard',
      quiz: 'Quiz Challenge',
      watchAds: 'Watch & Earn',
      checkin: 'Daily Check-in',
      socialVideo: 'Social Video',
      referrals: 'Refer & Earn',
      wallet: 'Wallet',
      redeem: 'Redeem Rewards',
      transactions: 'Transactions',
      profile: 'Profile',
      admin: 'Admin Panel',
    },
    common: {
      points: 'Points',
      pts: 'pts',
      bdt: 'BDT',
      loading: 'Loading...',
      save: 'Save Changes',
      cancel: 'Cancel',
      submit: 'Submit',
      copy: 'Copy',
      copied: 'Copied',
      share: 'Share',
      status: 'Status',
      date: 'Date',
      amount: 'Amount',
      reference: 'Reference',
      searchPlaceholder: 'Search transactions, reference ID...',
      sandboxBadge: 'Sandbox Preview',
      liveFirebaseBadge: 'Firebase Live',
      switchToSandbox: 'Preview Sandbox',
      signIn: 'Sign In',
      signOut: 'Sign Out',
      verified: 'Verified',
      unverified: 'Unverified',
      unavailable: 'Unavailable',
      dhakaTime: 'Asia/Dhaka (UTC+6)',
    },
    auth: {
      welcomeTitle: 'Earn Verified Points, Redeem Instantly',
      welcomeSubtitle:
        'Complete daily check-ins, verified quizzes, referrals, and eligible social video milestones for Bangladesh mobile recharge and global gift cards.',
      loginTab: 'Sign In',
      registerTab: 'Create Account',
      forgotTab: 'Reset Password',
      emailLabel: 'Email Address',
      passwordLabel: 'Password',
      nameLabel: 'Full Name',
      referralInputLabel: 'Referral Code (Optional)',
      continueGoogle: 'Continue with Google',
      exploreSandbox: 'Explore Interactive Preview',
      sendResetLink: 'Send Reset Email',
      resendVerification: 'Resend Verification Email',
      verificationNotice: 'Verify your email address to unlock redemptions and full account security.',
    },
    dashboard: {
      title: 'Rewards Overview',
      subtitle: 'Real-time point balances, daily tasks, and ledger activity.',
      availablePoints: 'Available Points',
      pendingPoints: 'Pending Points',
      redeemedPoints: 'Redeemed Points',
      lifetimeEarned: 'Lifetime Earned',
      todayEarnings: "Today's Earnings",
      dailyProgress: 'Daily Earning Cap',
      checkinStreak: 'Check-in Streak',
      referralCount: 'Qualified Referrals',
      quickActions: 'Earn & Redeem Modules',
      recentTransactions: 'Recent Ledger Activity',
      viewAll: 'View Full Ledger',
      claimCheckin: 'Claim Daily Check-in',
      checkedInToday: 'Checked in for today',
    },
    quiz: {
      title: 'Quiz Challenge',
      subtitle: 'Server-validated knowledge challenges with difficulty tiers and daily limits.',
      categories: 'Categories',
      difficulty: 'Difficulty',
      easy: 'Easy',
      medium: 'Medium',
      hard: 'Hard',
      startQuestion: 'Start Timed Challenge',
      submitAnswer: 'Submit Answer',
      timeLeft: 'Time Left',
      attemptsToday: 'Attempts Today',
      history: 'Quiz Attempt History',
      leaderboard: 'Top Earners Leaderboard',
      serverVerifiedNote:
        'Answers are stored exclusively on the server and validated via Cloud Functions.',
    },
    ads: {
      title: 'Watch & Earn (Rewarded Ads)',
      subtitle: 'Server-verified rewarded video advertising with strict policy compliance.',
      watchBtn: 'Watch Reward Ad',
      rewardPerAd: 'Reward per Verified View',
      dailyLimit: 'Daily Watch Limit',
      totalAdRewards: 'Total Ad Rewards',
      unavailableTitle: 'Rewarded Ad Provider Credentials Not Configured',
      unavailableDesc:
        'No live rewarded ad provider SSV key is configured in backend settings. We never simulate fake ad completions or fabricate revenue. Configure a compliant provider (e.g. Google AdMob / AppLovin MAX SSV) in Admin Ad Settings and deploy Cloud Functions to activate live ads.',
      historyTitle: 'Verified Ad History',
    },
    checkin: {
      title: 'Daily Check-in',
      subtitle: 'Validated against Bangladesh Standard Time (Asia/Dhaka) to prevent duplicate claims.',
      claimNow: 'Claim Today’s Check-in',
      claimedToday: 'Already Claimed Today (Asia/Dhaka)',
      currentStreak: 'Current Streak',
      days: 'days',
      dailyReward: 'Daily Reward',
      weeklyBonus: '7-Day Streak Bonus',
      monthlyBonus: '30-Day Streak Bonus',
      history: 'Check-in History',
    },
    referrals: {
      title: 'Refer & Earn',
      subtitle: 'Invite friends and earn verified rewards once they complete registration & qualification.',
      yourCode: 'Your Referral Code',
      yourLink: 'Shareable Referral Link',
      totalReferrals: 'Total Invited',
      qualifiedReferrals: 'Qualified Referrals',
      totalEarned: 'Referral Earnings',
      rulesTitle: 'Anti-Abuse & Qualification Rules',
      history: 'Referral History',
    },
    social: {
      title: 'Social Video Sharing',
      subtitle: 'Submit public video links from YouTube, Facebook, TikTok, or Instagram. Zero points on submission.',
      submitUrlTitle: 'Submit Public Video URL',
      urlPlaceholder: 'https://www.youtube.com/watch?v=... or TikTok / Instagram / Facebook URL',
      submitBtn: 'Submit Video Link',
      zeroOnSubmitNote: 'Submitting a link awards 0 points. Rewards trigger strictly on verified eligible view milestones.',
      rewardFormulaNote: 'Fixed Formula: 500 eligible verified views = 30 points (remainder carries forward cumulatively).',
      myLinks: 'My Submitted Links',
      totalVerifiedViews: 'Total Verified Views',
      totalPointsEarned: 'Total Social Points',
      previewOnlyNotice: 'Preview Available — Reward Verification Unavailable',
      verifiedApiBadge: 'Official API Verified',
      openOriginal: 'Open Original',
      viewsLabel: 'Verified Views',
      remainderLabel: 'Carry-Forward Remainder',
      nextMilestone: 'To Next 30 pts',
    },
    wallet: {
      title: 'Points Wallet',
      subtitle: 'Server-controlled balances and immutable ledger records.',
      ledgerTitle: 'Immutable Transaction Ledger',
      conversionRate: 'Current Conversion Rate',
      immutableNotice: 'Wallet balances are updated exclusively via atomic server-side Cloud Functions.',
    },
    redeem: {
      title: 'Redemption Center',
      subtitle: 'Redeem available points for Bangladesh mobile recharge or global gift cards.',
      mobileRechargeTab: 'Mobile Recharge (BD)',
      giftCardsTab: 'Gift Card Store',
      selectOperator: 'Select Telecom Operator',
      phoneLabel: 'Bangladesh Mobile Number',
      selectAmount: 'Recharge Amount (BDT)',
      requiredPoints: 'Points Required',
      submitRecharge: 'Submit Recharge Request',
      manualFulfillmentNote:
        'No automated telecom aggregator API is connected; requests enter Pending status for Admin fulfillment and are never marked successful prematurely.',
      giftCardCatalog: 'Digital Gift Card Catalog',
      redeemCardBtn: 'Request Gift Card',
      outOfStock: 'Out of Stock',
      historyTitle: 'Redemption History',
    },
    profile: {
      title: 'Account Profile',
      subtitle: 'Manage your identity, language, and verification state.',
      personalInfo: 'Profile Details',
      securityStatus: 'Security & Verification',
      languagePreference: 'Display Language',
      accountStatus: 'Account Status',
    },
    admin: {
      title: 'Admin Control Center',
      subtitle: 'Role-protected operations, economy configuration, redemptions, and fraud monitoring.',
      restrictedNotice: 'Authorized Admin access verified via Firebase Authentication & Firestore RBAC.',
    },
  },
  bn: {
    brandName: 'ক্রেস্টপয়েন্টস',
    tagline: 'যাচাইকৃত রিওয়ার্ড ও ডিজিটাল রিডেম্পশন',
    nav: {
      dashboard: 'ড্যাশবোর্ড',
      quiz: 'কুইজ চ্যালেঞ্জ',
      watchAds: 'বিজ্ঞাপন দেখুন',
      checkin: 'দৈনিক চেক-ইন',
      socialVideo: 'সোশ্যাল ভিডিও',
      referrals: 'রেফার ও আয়',
      wallet: 'ওয়ালেট',
      redeem: 'রিওয়ার্ড রিডিম',
      transactions: 'লেনদেন ইতিহাস',
      profile: 'প্রোফাইল',
      admin: 'অ্যাডমিন প্যানেল',
    },
    common: {
      points: 'পয়েন্ট',
      pts: 'পয়েন্ট',
      bdt: 'টাকা',
      loading: 'লোড হচ্ছে...',
      save: 'পরিবর্তন সংরক্ষণ',
      cancel: 'বাতিল',
      submit: 'জমা দিন',
      copy: 'কপি',
      copied: 'কপি হয়েছে',
      share: 'শেয়ার',
      status: 'অবস্থা',
      date: 'তারিখ',
      amount: 'পরিমাণ',
      reference: 'রেফারেন্স',
      searchPlaceholder: 'লেনদেন বা রেফারেন্স আইডি খুঁজুন...',
      sandboxBadge: 'স্যান্ডবক্স প্রিভিউ',
      liveFirebaseBadge: 'ফায়ারবেস লাইভ',
      switchToSandbox: 'প্রিভিউ দেখুন',
      signIn: 'সাইন ইন',
      signOut: 'সাইন আউট',
      verified: 'যাচাইকৃত',
      unverified: 'অযাচাইকৃত',
      unavailable: 'অনুপলব্ধ',
      dhakaTime: 'এশিয়া/ঢাকা (UTC+6)',
    },
    auth: {
      welcomeTitle: 'যাচাইকৃত পয়েন্ট অর্জন করুন, সহজেই রিডিম করুন',
      welcomeSubtitle:
        'দৈনিক চেক-ইন, সার্ভার-যাচাইকৃত কুইজ, রেফারেল ও সোশ্যাল ভিডিও মাইলস্টোন থেকে পয়েন্ট আয় করে মোবাইল রিচার্জ ও গিফট কার্ড নিন।',
      loginTab: 'লগইন',
      registerTab: 'নতুন অ্যাকাউন্ট',
      forgotTab: 'পাসওয়ার্ড রিসেট',
      emailLabel: 'ইমেইল ঠিকানা',
      passwordLabel: 'পাসওয়ার্ড',
      nameLabel: 'পূর্ণ নাম',
      referralInputLabel: 'রেফারেল কোড (ঐচ্ছিক)',
      continueGoogle: 'গুগল দিয়ে চালিয়ে যান',
      exploreSandbox: 'ইন্টারঅ্যাক্টিভ প্রিভিউ দেখুন',
      sendResetLink: 'রিসেট লিংক পাঠান',
      resendVerification: 'ভেরিফিকেশন ইমেইল পাঠান',
      verificationNotice: 'রিডেম্পশন ও সম্পূর্ণ নিরাপত্তার জন্য আপনার ইমেইল ভেরিফাই করুন।',
    },
    dashboard: {
      title: 'রিওয়ার্ডস সারসংক্ষেপ',
      subtitle: 'আপনার পয়েন্ট ব্যালেন্স, দৈনিক লক্ষ্য এবং সাম্প্রতিক লেনদেন।',
      availablePoints: 'ব্যবহারযোগ্য পয়েন্ট',
      pendingPoints: 'অপেক্ষমাণ পয়েন্ট',
      redeemedPoints: 'রিডিমকৃত পয়েন্ট',
      lifetimeEarned: 'সর্বমোট অর্জিত',
      todayEarnings: 'আজকের আয়',
      dailyProgress: 'দৈনিক আয়ের সীমা',
      checkinStreak: 'চেক-ইন স্ট্রিক',
      referralCount: 'যোগ্য রেফারেল',
      quickActions: 'আয় ও রিডিম মডিউল',
      recentTransactions: 'সাম্প্রতিক লেনদেন',
      viewAll: 'সম্পূর্ণ ইতিহাস দেখুন',
      claimCheckin: 'দৈনিক চেক-ইন সংগ্রহ করুন',
      checkedInToday: 'আজকের চেক-ইন সম্পন্ন',
    },
    quiz: {
      title: 'কুইজ চ্যালেঞ্জ',
      subtitle: 'সার্ভার-যাচাইকৃত কুইজ, সহজ/মাঝারি/কঠিন স্তর ও দৈনিক সীমা।',
      categories: 'বিভাগসমূহ',
      difficulty: 'স্তর',
      easy: 'সহজ',
      medium: 'মাঝারি',
      hard: 'কঠিন',
      startQuestion: 'সময়সীমাবদ্ধ কুইজ শুরু করুন',
      submitAnswer: 'উত্তর জমা দিন',
      timeLeft: 'বাকি সময়',
      attemptsToday: 'আজকের প্রচেষ্টা',
      history: 'কুইজের ইতিহাস',
      leaderboard: 'শীর্ষ অর্জনকারী লিডারবোর্ড',
      serverVerifiedNote: 'সঠিক উত্তর শুধুমাত্র সার্ভারে সংরক্ষিত থাকে এবং ক্লাউড ফাংশনে যাচাই হয়।',
    },
    ads: {
      title: 'বিজ্ঞাপন দেখুন ও আয় করুন',
      subtitle: 'বৈধ রিওয়ার্ডেড বিজ্ঞাপন প্রোভাইডার ও সার্ভার-সাইড যাচাইকরণ।',
      watchBtn: 'রিওয়ার্ড বিজ্ঞাপন দেখুন',
      rewardPerAd: 'প্রতি বিজ্ঞাপনে পয়েন্ট',
      dailyLimit: 'দৈনিক সীমা',
      totalAdRewards: 'মোট বিজ্ঞাপন আয়',
      unavailableTitle: 'রিওয়ার্ডেড অ্যাড প্রোভাইডার কনফিগার করা নেই',
      unavailableDesc:
        'ব্যাকএন্ড সেটিংসে কোনো লাইভ অ্যাড প্রোভাইডার SSV কী যুক্ত নেই। আমরা ভুয়া বিজ্ঞাপন বা নকল আয় দেখাই না। অ্যাডমিন প্যানেলে অনুমোদিত প্রোভাইডার যুক্ত করুন।',
      historyTitle: 'বিজ্ঞাপন ইতিহাস',
    },
    checkin: {
      title: 'দৈনিক চেক-ইন',
      subtitle: 'বাংলাদেশ সময় (এশিয়া/ঢাকা) অনুযায়ী দৈনিক যাচাইকৃত বোনাস।',
      claimNow: 'আজকের চেক-ইন নিন',
      claimedToday: 'আজকের চেক-ইন সম্পন্ন হয়েছে',
      currentStreak: 'বর্তমান স্ট্রিক',
      days: 'দিন',
      dailyReward: 'দৈনিক বোনাস',
      weeklyBonus: '৭ দিনের বোনাস',
      monthlyBonus: '৩০ দিনের বোনাস',
      history: 'চেক-ইন ইতিহাস',
    },
    referrals: {
      title: 'রেফার ও আয়',
      subtitle: 'বন্ধুদের আমন্ত্রণ জানান এবং নিবন্ধন ও শর্ত পূরণের পর বোনাস পান।',
      yourCode: 'আপনার রেফারেল কোড',
      yourLink: 'রেফারেল লিংক',
      totalReferrals: 'মোট আমন্ত্রণ',
      qualifiedReferrals: 'যোগ্য রেফারেল',
      totalEarned: 'রেফারেল আয়',
      rulesTitle: 'যোগ্যতা ও জালিয়াতি প্রতিরোধ নিয়ম',
      history: 'রেফারেল ইতিহাস',
    },
    social: {
      title: 'সোশ্যাল ভিডিও শেয়ারিং',
      subtitle: 'YouTube, Facebook, TikTok বা Instagram পাবলিক ভিডিও লিংক জমা দিন।',
      submitUrlTitle: 'পাবলিক ভিডিও URL জমা দিন',
      urlPlaceholder: 'https://www.youtube.com/watch?v=... অথবা TikTok / Instagram / Facebook লিংক',
      submitBtn: 'ভিডিও লিংক জমা দিন',
      zeroOnSubmitNote: 'লিংক জমা দিলে কোনো পয়েন্ট পাওয়া যায় না। যাচাইকৃত ভিউ মাইলস্টোনে পয়েন্ট যুক্ত হয়।',
      rewardFormulaNote: 'নির্ধারিত নিয়ম: প্রতি ৫০০ যাচাইকৃত ভিউ = ৩০ পয়েন্ট (অবশিষ্ট ভিউ পরবর্তীতে যোগ হবে)।',
      myLinks: 'আমার জমাকৃত ভিডিও',
      totalVerifiedViews: 'মোট যাচাইকৃত ভিউ',
      totalPointsEarned: 'মোট সোশ্যাল পয়েন্ট',
      previewOnlyNotice: 'প্রিভিউ উপলব্ধ — রিওয়ার্ড যাচাইকরণ অনুপলব্ধ',
      verifiedApiBadge: 'অফিশিয়াল API যাচাইকৃত',
      openOriginal: 'মূল ভিডিও দেখুন',
      viewsLabel: 'যাচাইকৃত ভিউ',
      remainderLabel: 'সংরক্ষিত অবশিষ্ট ভিউ',
      nextMilestone: 'পরবর্তী ৩০ পয়েন্টের জন্য',
    },
    wallet: {
      title: 'পয়েন্ট ওয়ালেট',
      subtitle: 'সার্ভার-নিয়ন্ত্রিত ব্যালেন্স এবং অপরিবর্তনীয় লেনদেন খাতা।',
      ledgerTitle: 'লেনদেন খাতা (লেজার)',
      conversionRate: 'বর্তমান রূপান্তর হার',
      immutableNotice: 'ওয়ালেট ব্যালেন্স শুধুমাত্র ক্লাউড ফাংশন দ্বারা নিরাপদভাবে হালনাগাদ হয়।',
    },
    redeem: {
      title: 'রিডেম্পশন সেন্টার',
      subtitle: 'আপনার পয়েন্ট দিয়ে বাংলাদেশ মোবাইল রিচার্জ বা ডিজিটাল গিফট কার্ড নিন।',
      mobileRechargeTab: 'মোবাইল রিচার্জ (BD)',
      giftCardsTab: 'গিফট কার্ড স্টোর',
      selectOperator: 'অপারেটর নির্বাচন করুন',
      phoneLabel: 'বাংলাদেশ মোবাইল নম্বর',
      selectAmount: 'রিচার্জ পরিমাণ (টাকা)',
      requiredPoints: 'প্রয়োজনীয় পয়েন্ট',
      submitRecharge: 'রিচার্জ অনুরোধ পাঠান',
      manualFulfillmentNote:
        'স্বয়ংক্রিয় টেলিকম API যুক্ত না থাকলে অনুরোধ অপেক্ষমাণ অবস্থায় থাকবে এবং অ্যাডমিন যাচাই করে সম্পন্ন করবেন।',
      giftCardCatalog: 'ডিজিটাল গিফট কার্ড ক্যাটালগ',
      redeemCardBtn: 'গিফট কার্ড অনুরোধ করুন',
      outOfStock: 'স্টক শেষ',
      historyTitle: 'রিডেম্পশন ইতিহাস',
    },
    profile: {
      title: 'অ্যাকাউন্ট প্রোফাইল',
      subtitle: 'আপনার তথ্য, ভাষা এবং নিরাপত্তা অবস্থা পরিচালনা করুন।',
      personalInfo: 'ব্যক্তিগত তথ্য',
      securityStatus: 'নিরাপত্তা ও ভেরিফিকেশন',
      languagePreference: 'ভাষা নির্বাচন',
      accountStatus: 'অ্যাকাউন্ট অবস্থা',
    },
    admin: {
      title: 'অ্যাডমিন কন্ট্রোল সেন্টার',
      subtitle: 'ভূমিকা-নিয়ন্ত্রিত ব্যবস্থাপনা, পয়েন্ট অর্থনীতি, রিচার্জ ও জালিয়াতি পর্যবেক্ষণ।',
      restrictedNotice: 'Firebase Auth এবং Firestore RBAC দ্বারা অ্যাডমিন অ্যাক্সেস সুরক্ষিত।',
    },
  },
};
