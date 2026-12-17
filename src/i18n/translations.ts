import { Language } from '../types/rewards';

export interface TranslationSchema {
  brandName: string;
  tagline: string;
  nav: {
    home: string;
    dashboard: string;
    quiz: string;
    liveTv: string;
    videos: string;
    watchAds: string;
    checkin: string;
    socialVideo: string;
    referrals: string;
    wallet: string;
    redeem: string;
    rewards: string;
    transactions: string;
    leaderboard: string;
    profile: string;
    admin: string;
    loginSignUp: string;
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
    guestBadge: string;
    switchToSandbox: string;
    signIn: string;
    signUp: string;
    signOut: string;
    verified: string;
    unverified: string;
    unavailable: string;
    dhakaTime: string;
    continueAsGuest: string;
  };
  guestHome: {
    heroTitle: string;
    heroSubtitle: string;
    playAsGuest: string;
    loginBtn: string;
    signUpBtn: string;
    exploreCategories: string;
    publicVideosTitle: string;
    publicVideosSubtitle: string;
    unlockRewardsCta: string;
  };
  conversionModal: {
    title: string;
    subtitle: string;
    featureNotice: string;
    loginBtn: string;
    createAccountBtn: string;
    continueBrowsingBtn: string;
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
    playRandomRound: string;
    playAgain: string;
    submitAnswer: string;
    timeLeft: string;
    attemptsToday: string;
    history: string;
    leaderboard: string;
    serverVerifiedNote: string;
    guestModeNote: string;
    guestResultTitle: string;
    guestResultSubtitle: string;
    signUpToEarn: string;
    scoreLabel: string;
    correctAnswerLabel: string;
  };
  liveTv: {
    title: string;
    subtitle: string;
    watchRewardsTitle: string;
    watchRewardsRule: string;
    watchRewardsPendingAdmin: string;
    guestWatchRewardsNote: string;
    searchPlaceholder: string;
    allCategories: string;
    featuredHeading: string;
    relatedHeading: string;
    channelDirectory: string;
    noChannelsTitle: string;
    noChannelsBody: string;
    maintenanceTitle: string;
    disabledTitle: string;
    disabledBody: string;
    selectChannelPrompt: string;
    tvRemoteModeOn: string;
    tvRemoteModeOff: string;
    tvRemoteHint: string;
    officialWebsiteBtn: string;
    externalOnlyNotice: string;
    retryBtn: string;
    fullscreenBtn: string;
    exitFullscreenBtn: string;
    streamUnavailableTitle: string;
    streamUnavailableBody: string;
    loadingStream: string;
    authorizedBadge: string;
    adNotice: string;
  };
  videosHub: {
    title: string;
    subtitle: string;
    publicTab: string;
    adsTab: string;
    socialTab: string;
    guestWatchNote: string;
    claimPointsLockNote: string;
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
    adBlockAdvisoryBadge: string;
    adBlockTitle: string;
    adBlockBody: string;
    adBlockPrivacyNote: string;
    retryDetectionBtn: string;
    retryingDetection: string;
    refreshPageBtn: string;
    adBlockBlockedBtn: string;
    adBlockHelpToggle: string;
    helpChromeTitle: string;
    helpChromeSteps: string;
    helpBraveTitle: string;
    helpBraveSteps: string;
    helpSafariTitle: string;
    helpSafariSteps: string;
    helpDnsTitle: string;
    helpDnsSteps: string;
    inconclusiveNote: string;
    campaignDisabledNotice: string;
  };
  checkin: {
    title: string;
    subtitle: string;
    claimNow: string;
    claimedToday: string;
    currentStreak: string;
    days: string;
    dailyReward: string;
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
    cashWithdrawalTab: string;
    selectOperator: string;
    phoneLabel: string;
    selectAmount: string;
    requiredPoints: string;
    submitRecharge: string;
    manualFulfillmentNote: string;
    withdrawalMethodLabel: string;
    withdrawalAccountLabel: string;
    withdrawalPointsLabel: string;
    submitWithdrawal: string;
    withdrawalManualNote: string;
    withdrawalDisabledNote: string;
    historyTitle: string;
    withdrawalHistoryTitle: string;
  };
  leaderboardView: {
    title: string;
    subtitle: string;
    guestCta: string;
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
  errors: {
    sessionExpired: string;
    networkError: string;
    quotaExceeded: string;
    duplicateQuiz: string;
    unauthorized: string;
    workersNotMounted: string;
  };
}

export const translations: Record<Language, TranslationSchema> = {
  en: {
    brandName: 'Rewardly',
    tagline: 'Play. Learn. Earn.',
    nav: {
      home: 'Home',
      dashboard: 'Dashboard',
      quiz: 'Quiz',
      liveTv: 'Live TV',
      videos: 'Watch Videos',
      watchAds: 'Watch & Earn',
      checkin: 'Daily Login',
      socialVideo: 'Social Video',
      referrals: 'Refer & Earn',
      wallet: 'Wallet',
      redeem: 'Redeem Rewards',
      rewards: 'Rewards',
      transactions: 'Transactions',
      leaderboard: 'Leaderboard',
      profile: 'Profile',
      admin: 'Admin Panel',
      loginSignUp: 'Login / Sign Up',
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
      guestBadge: 'Guest Mode',
      switchToSandbox: 'Preview Sandbox',
      signIn: 'Login',
      signUp: 'Sign Up',
      signOut: 'Sign Out',
      verified: 'Verified',
      unverified: 'Unverified',
      unavailable: 'Unavailable',
      dhakaTime: 'Asia/Dhaka (UTC+6)',
      continueAsGuest: 'Continue as Guest',
    },
    guestHome: {
      heroTitle: 'Play Quizzes, Watch Live TV, and Earn Real Rewards',
      heroSubtitle:
        'Explore Rewardly instantly as a Guest—test your knowledge on timed quizzes, stream authorized Bangladesh & international Live TV, and check the live leaderboard. Create a free account anytime to earn points for Bangladesh mobile recharge and cash withdrawal.',
      playAsGuest: 'Play as Guest',
      loginBtn: 'Login',
      signUpBtn: 'Sign Up',
      exploreCategories: 'Browse Quiz Categories',
      publicVideosTitle: 'Watch Public Videos',
      publicVideosSubtitle: 'Open video library viewable immediately without an account.',
      unlockRewardsCta: 'Create Free Account',
    },
    conversionModal: {
      title: 'Create your free account to unlock rewards!',
      subtitle:
        'Guest Mode lets you play quizzes, watch Live TV, and explore public videos for fun. Sign in or create a free Rewardly account to earn points, track your wallet, and request mobile recharge or cash withdrawal.',
      featureNotice: 'You will be taken directly to your requested feature after signing in.',
      loginBtn: 'Login',
      createAccountBtn: 'Create Account',
      continueBrowsingBtn: 'Continue Browsing',
    },
    auth: {
      welcomeTitle: 'Play. Learn. Earn.',
      welcomeSubtitle:
        'Claim daily login rewards, answer server-verified quizzes, watch Live TV, invite friends, and redeem points for Bangladesh mobile recharge and cash withdrawal.',
      loginTab: 'Login',
      registerTab: 'Create Account',
      forgotTab: 'Reset Password',
      emailLabel: 'Email Address',
      passwordLabel: 'Password',
      nameLabel: 'Full Name',
      referralInputLabel: 'Referral Code (Optional)',
      continueGoogle: 'Continue with Google',
      exploreSandbox: 'Preview Registered UI (Sandbox)',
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
      checkinStreak: 'Consecutive Days',
      referralCount: 'Qualified Referrals',
      quickActions: 'Earn & Redeem Modules',
      recentTransactions: 'Recent Ledger Activity',
      viewAll: 'View Full Ledger',
      claimCheckin: 'Claim Daily Login (+0.02 pts)',
      checkedInToday: 'Claimed for today',
    },
    quiz: {
      title: 'Quiz Challenge',
      subtitle: 'Earn 0.25 points per correct answer (up to 100 questions per Asia/Dhaka day).',
      categories: 'Categories',
      difficulty: 'Difficulty',
      easy: 'Easy',
      medium: 'Medium',
      hard: 'Hard',
      startQuestion: 'Play Question',
      playRandomRound: 'Play Random Quiz Round',
      playAgain: 'Play Again',
      submitAnswer: 'Submit Answer',
      timeLeft: 'Time Left',
      attemptsToday: 'Attempts Today',
      history: 'Quiz Attempt History',
      leaderboard: 'Top Earners Leaderboard',
      serverVerifiedNote:
        'Answers are validated securely on Cloudflare Workers with duplicate-attempt protection.',
      guestModeNote:
        'Guest Mode (Entertainment Only): Play freely with instant answer feedback. 0 reward points are credited in Guest Mode.',
      guestResultTitle: 'Guest Quiz Round Complete',
      guestResultSubtitle:
        'Your score is saved in this browser session only. Create a free account to earn and keep real reward points!',
      signUpToEarn: 'Create Account to Earn Points',
      scoreLabel: 'Session Score',
      correctAnswerLabel: 'Correct Answer',
    },
    liveTv: {
      title: 'Rewardly Live TV',
      subtitle: 'Stream authorized Bangladesh TV, International TV, and Sports TV live channels.',
      watchRewardsTitle: 'Live TV Active Watch Rewards',
      watchRewardsRule: 'Earn 1 point per 10 minutes of verified active playback · 0 points for ad views.',
      watchRewardsPendingAdmin:
        'Free streaming is active. Watch reward points are paused until the Admin configures the daily watch limit.',
      guestWatchRewardsNote:
        'Guest Mode: Stream authorized channels freely (0 points). Sign in to track active Live TV watch rewards.',
      searchPlaceholder: 'Search verified channels, country, or language...',
      allCategories: 'All Categories',
      featuredHeading: 'Featured Channels',
      relatedHeading: 'Related Channels',
      channelDirectory: 'Channel Directory',
      noChannelsTitle: 'No Verified Authorized Channels Available',
      noChannelsBody:
        'Rewardly only displays channels with explicitly verified broadcast or embed authorization. Add and verify an official channel source from the Admin Console.',
      maintenanceTitle: 'Rewardly Live TV Under Scheduled Maintenance',
      disabledTitle: 'Rewardly Live TV Is Currently Paused',
      disabledBody: 'Live TV streaming has been temporarily paused by the administrator.',
      selectChannelPrompt: 'Select an authorized channel to begin playback.',
      tvRemoteModeOn: 'TV Remote Mode: ON',
      tvRemoteModeOff: 'TV Remote Mode',
      tvRemoteHint: 'D-pad / Arrow keys navigate · Enter selects · F toggles fullscreen · Esc returns to list',
      officialWebsiteBtn: 'Open Official Channel Website',
      externalOnlyNotice: 'This broadcaster requires watching directly on their official website.',
      retryBtn: 'Retry Stream',
      fullscreenBtn: 'Fullscreen',
      exitFullscreenBtn: 'Exit Fullscreen',
      streamUnavailableTitle: 'Stream Unavailable',
      streamUnavailableBody: 'Unable to load this authorized stream right now. Try retrying or visit the official channel website.',
      loadingStream: 'Connecting to authorized broadcast...',
      authorizedBadge: 'Authorized Official Source',
      adNotice: 'Sponsored · 0 pts (No points for ad views or clicks)',
    },
    videosHub: {
      title: 'Watch Videos',
      subtitle: 'Watch public videos freely or sign in to access eligible rewarded ads and social sharing.',
      publicTab: 'Public Videos',
      adsTab: 'Reward Video Ads',
      socialTab: 'Social Video Sharing',
      guestWatchNote: 'Guests can watch all public videos freely. Public video watching does not credit wallet points.',
      claimPointsLockNote: 'Earning points from Reward Ads or Social Video milestones requires a free Rewardly account.',
    },
    ads: {
      title: 'Reward Video Ads (SSV Verified)',
      subtitle: 'Earn 5 pts per SSV-verified video completion, capped at 5 videos (25 pts) per Asia/Dhaka day.',
      watchBtn: 'Watch Reward Ad',
      rewardPerAd: 'Reward per Verified Video',
      dailyLimit: 'Daily Video Limit',
      totalAdRewards: 'Total Ad Rewards',
      unavailableTitle: 'Reward Video Ad Provider Not Configured',
      unavailableDesc:
        'No live rewarded ad SSV provider key is configured in backend settings. Rewardly never simulates fake ad completions or awards unverified points. Configure Google AdMob / AppLovin MAX SSV secrets on Cloudflare Workers to activate live completions.',
      historyTitle: 'Verified Ad Completion Records',
      adBlockAdvisoryBadge: 'Advisory Signal · Reward Video Temporarily Paused',
      adBlockTitle: 'Ads Are Blocked',
      adBlockBody:
        'Rewardly ads help keep our platform running. To watch Reward Videos, please disable AdBlock for this site and refresh the page.',
      adBlockPrivacyNote:
        'Privacy-friendly check: we never inspect browser history or extension lists, and all other features (quizzes, wallet, referrals, public videos) remain fully available.',
      retryDetectionBtn: 'Retry Detection',
      retryingDetection: 'Checking...',
      refreshPageBtn: 'Refresh Page',
      adBlockBlockedBtn: 'AdBlock Detected — Paused',
      adBlockHelpToggle: 'How to allow ads on this site (Chrome, Edge, Brave, Safari & DNS)',
      helpChromeTitle: 'Chrome / Edge (uBlock Origin, AdBlock Plus, AdGuard)',
      helpChromeSteps:
        'Click the blocker extension icon in the top-right toolbar, turn off protection for this Rewardly site, then click Retry Detection or Refresh Page.',
      helpBraveTitle: 'Brave Browser (Brave Shields)',
      helpBraveSteps:
        'Tap the lion icon in the address bar and set "Trackers & ads blocking" to Allow / Disabled for this site, then refresh.',
      helpSafariTitle: 'Safari (Mac / iOS Content Blockers)',
      helpSafariSteps:
        'Open Safari Settings for This Website (or tap "aA" in the iOS address bar) and turn off Content Blockers for Rewardly.',
      helpDnsTitle: 'Private DNS / VPN Filter (False-Positive Tip)',
      helpDnsSteps:
        'If no extension is active, strict Private DNS (AdGuard/NextDNS) or a VPN ad filter may block ad scripts. Whitelist this site or switch DNS temporarily, then Retry Detection.',
      inconclusiveNote:
        'Ad availability check was inconclusive (e.g., offline or background tab). No penalties apply; click Retry Detection anytime.',
      campaignDisabledNotice: 'Reward Video Ads campaign is currently paused by Admin.',
    },
    checkin: {
      title: 'Daily Login Reward',
      subtitle: 'Earn 0.02 points once per Asia/Dhaka calendar day with server-side idempotency protection.',
      claimNow: 'Claim Daily Login (+0.02 pts)',
      claimedToday: 'Already Claimed Today (Asia/Dhaka)',
      currentStreak: 'Consecutive Days',
      days: 'days',
      dailyReward: 'Daily Login Reward',
      history: 'Daily Login History',
    },
    referrals: {
      title: 'Refer & Earn',
      subtitle: 'Earn a one-time 500 pts bonus once your referred friend earns 5,000 qualifying points.',
      yourCode: 'Your Referral Code',
      yourLink: 'Shareable Referral Link',
      totalReferrals: 'Total Invited',
      qualifiedReferrals: 'Qualified / Rewarded',
      totalEarned: 'Referral Earnings',
      rulesTitle: 'Anti-Abuse & Qualification Rules',
      history: 'Referral History',
    },
    social: {
      title: 'Social Video Sharing',
      subtitle: 'Submit public video links from YouTube, Facebook, TikTok, or Instagram. 0 pts on submission — 30 pts per 500 eligible verified views.',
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
      subtitle: 'Server-controlled balances and immutable ledger records (100 pts = BDT 0.50).',
      ledgerTitle: 'Immutable Transaction Ledger',
      conversionRate: 'Current Conversion Rate',
      immutableNotice: 'Wallet balances are updated exclusively via atomic server-side Cloudflare Workers commits.',
    },
    redeem: {
      title: 'Redeem Rewards',
      subtitle: 'Redeem points via Bangladesh Mobile Recharge (min 10,000 pts) or Cash Withdrawal (min 100,000 pts).',
      mobileRechargeTab: 'Mobile Recharge (BD)',
      cashWithdrawalTab: 'Cash Withdrawal',
      selectOperator: 'Select Telecom Operator',
      phoneLabel: 'Bangladesh Mobile Number',
      selectAmount: 'Recharge Amount (BDT)',
      requiredPoints: 'Points Required',
      submitRecharge: 'Submit Recharge Request',
      manualFulfillmentNote:
        'Requests require Admin manual top-up verification and enter Pending status first. No fake instant telecom gateway is simulated.',
      withdrawalMethodLabel: 'Select Cash Withdrawal Method',
      withdrawalAccountLabel: 'Wallet Account Number (BD Mobile)',
      withdrawalPointsLabel: 'Points to Withdraw',
      submitWithdrawal: 'Submit Cash Withdrawal',
      withdrawalManualNote:
        'Cash withdrawals enter Pending status for manual Admin verification and disbursement before completion.',
      withdrawalDisabledNote:
        'Cash withdrawal methods are pending Admin configuration. Once the Admin enables bKash or Nagad, you can submit requests from 100,000 pts (BDT 500.00).',
      historyTitle: 'Mobile Recharge History',
      withdrawalHistoryTitle: 'Cash Withdrawal History',
    },
    leaderboardView: {
      title: 'Public Leaderboard',
      subtitle: 'Top verified quiz players and reward earners across Bangladesh and international regions.',
      guestCta: 'Want your name on the leaderboard? Create a free account to compete and earn points.',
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
      title: 'Owner Operations Console',
      subtitle: 'Single-owner operations, economy configuration, redemptions, Live TV, and security audit.',
      restrictedNotice: 'Authorized single-owner session verified server-side via Cloudflare Workers.',
    },
    errors: {
      sessionExpired: 'Your login session has expired. Please sign in again.',
      networkError: 'Network error while reaching the server. Please check your connection and try again.',
      quotaExceeded: 'Daily database quota limit reached. Please try again tomorrow.',
      duplicateQuiz: 'You have already submitted this quiz question. Duplicate rewards are blocked.',
      unauthorized: 'You do not have permission to perform this action.',
      workersNotMounted: 'Backend Cloudflare Workers API is not mounted on this preview origin. Deploy with Wrangler to enable live server rewards.',
    },
  },
  bn: {
    brandName: 'রিওয়ার্ডলি',
    tagline: 'খেলুন। শিখুন। আয় করুন।',
    nav: {
      home: 'হোম',
      dashboard: 'ড্যাশবোর্ড',
      quiz: 'কুইজ',
      liveTv: 'লাইভ টিভি',
      videos: 'ভিডিও দেখুন',
      watchAds: 'বিজ্ঞাপন দেখুন',
      checkin: 'দৈনিক লগইন',
      socialVideo: 'সোশ্যাল ভিডিও',
      referrals: 'রেফার ও আয়',
      wallet: 'ওয়ালেট',
      redeem: 'রিওয়ার্ড রিডিম',
      rewards: 'রিওয়ার্ডস',
      transactions: 'লেনদেন ইতিহাস',
      leaderboard: 'লিডারবোর্ড',
      profile: 'প্রোফাইল',
      admin: 'অ্যাডমিন প্যানেল',
      loginSignUp: 'লগইন / সাইন আপ',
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
      guestBadge: 'গেস্ট মোড',
      switchToSandbox: 'প্রিভিউ দেখুন',
      signIn: 'লগইন',
      signUp: 'সাইন আপ',
      signOut: 'সাইন আউট',
      verified: 'যাচাইকৃত',
      unverified: 'অযাচাইকৃত',
      unavailable: 'অনুপলব্ধ',
      dhakaTime: 'এশিয়া/ঢাকা (UTC+6)',
      continueAsGuest: 'গেস্ট হিসেবে চালিয়ে যান',
    },
    guestHome: {
      heroTitle: 'কুইজ খেলুন, লাইভ টিভি দেখুন এবং আসল রিওয়ার্ড অর্জন করুন',
      heroSubtitle:
        'লগইন ছাড়াই গেস্ট হিসেবে কুইজ খেলুন, অনুমোদিত বাংলাদেশি ও আন্তর্জাতিক লাইভ টিভি দেখুন এবং লিডারবোর্ড দেখুন। মোবাইল রিচার্জ ও নগদ উত্তোলনের জন্য পয়েন্ট আয় করতে ফ্রি অ্যাকাউন্ট তৈরি করুন।',
      playAsGuest: 'গেস্ট হিসেবে খেলুন',
      loginBtn: 'লগইন',
      signUpBtn: 'সাইন আপ',
      exploreCategories: 'কুইজ বিভাগসমূহ দেখুন',
      publicVideosTitle: 'পাবলিক ভিডিও দেখুন',
      publicVideosSubtitle: 'অ্যাকাউন্ট ছাড়াই সরাসরি ভিডিও দেখুন।',
      unlockRewardsCta: 'ফ্রি অ্যাকাউন্ট তৈরি করুন',
    },
    conversionModal: {
      title: 'রিওয়ার্ড আনলক করতে আপনার ফ্রি অ্যাকাউন্ট তৈরি করুন!',
      subtitle:
        'গেস্ট মোডে আপনি শুধুমাত্র বিনোদনের জন্য কুইজ, লাইভ টিভি ও পাবলিক ভিডিও দেখতে পারবেন। পয়েন্ট আয় করে মোবাইল রিচার্জ ও নগদ উত্তোলন করতে ফ্রি অ্যাকাউন্ট তৈরি করুন।',
      featureNotice: 'লগইন করার পর আপনাকে সরাসরি আপনার কাঙ্ক্ষিত ফিচারে নিয়ে যাওয়া হবে।',
      loginBtn: 'লগইন',
      createAccountBtn: 'অ্যাকাউন্ট তৈরি করুন',
      continueBrowsingBtn: 'ব্রাউজ চালিয়ে যান',
    },
    auth: {
      welcomeTitle: 'খেলুন। শিখুন। আয় করুন।',
      welcomeSubtitle:
        'দৈনিক লগইন রিওয়ার্ড, কুইজ, লাইভ টিভি, রেফারেল ও সোশ্যাল ভিডিও মাইলস্টোন থেকে পয়েন্ট আয় করে মোবাইল রিচার্জ ও নগদ উত্তোলন করুন।',
      loginTab: 'লগইন',
      registerTab: 'নতুন অ্যাকাউন্ট',
      forgotTab: 'পাসওয়ার্ড রিসেট',
      emailLabel: 'ইমেইল ঠিকানা',
      passwordLabel: 'পাসওয়ার্ড',
      nameLabel: 'পূর্ণ নাম',
      referralInputLabel: 'রেফারেল কোড (ঐচ্ছিক)',
      continueGoogle: 'গুগল দিয়ে চালিয়ে যান',
      exploreSandbox: 'নিবন্ধিত প্রিভিউ (স্যান্ডবক্স)',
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
      checkinStreak: 'ধারাবাহিক দিন',
      referralCount: 'যোগ্য রেফারেল',
      quickActions: 'আয় ও রিডিম মডিউল',
      recentTransactions: 'সাম্প্রতিক লেনদেন',
      viewAll: 'সম্পূর্ণ ইতিহাস দেখুন',
      claimCheckin: 'দৈনিক লগইন সংগ্রহ করুন (+০.০২)',
      checkedInToday: 'আজকের রিওয়ার্ড সম্পন্ন',
    },
    quiz: {
      title: 'কুইজ চ্যালেঞ্জ',
      subtitle: 'প্রতিটি সঠিক উত্তরে ০.২৫ পয়েন্ট (এশিয়া/ঢাকা অনুযায়ী দিনে সর্বোচ্চ ১০০টি প্রশ্ন)।',
      categories: 'বিভাগসমূহ',
      difficulty: 'স্তর',
      easy: 'সহজ',
      medium: 'মাঝারি',
      hard: 'কঠিন',
      startQuestion: 'প্রশ্ন খেলুন',
      playRandomRound: 'র‍্যান্ডম কুইজ রাউন্ড খেলুন',
      playAgain: 'আবার খেলুন',
      submitAnswer: 'উত্তর জমা দিন',
      timeLeft: 'বাকি সময়',
      attemptsToday: 'আজকের প্রচেষ্টা',
      history: 'কুইজের ইতিহাস',
      leaderboard: 'শীর্ষ অর্জনকারী লিডারবোর্ড',
      serverVerifiedNote: 'সঠিক উত্তর Cloudflare Workers সার্ভারে যাচাই হয় এবং ডুপ্লিকেট প্রচেষ্টা ব্লক করা হয়।',
      guestModeNote:
        'গেস্ট মোড (শুধুমাত্র বিনোদন): সাথে সাথে সঠিক উত্তর ও ফলাফল দেখুন। গেস্ট মোডে ০ পয়েন্ট যোগ হয়।',
      guestResultTitle: 'গেস্ট কুইজ রাউন্ড সম্পন্ন',
      guestResultSubtitle:
        'আপনার স্কোর শুধুমাত্র এই ব্রাউজার সেশনে সংরক্ষিত আছে। আসল রিওয়ার্ড পয়েন্ট পেতে ফ্রি অ্যাকাউন্ট তৈরি করুন!',
      signUpToEarn: 'পয়েন্ট আয় করতে অ্যাকাউন্ট খুলুন',
      scoreLabel: 'সেশন স্কোর',
      correctAnswerLabel: 'সঠিক উত্তর',
    },
    liveTv: {
      title: 'রিওয়ার্ডলি লাইভ টিভি',
      subtitle: 'অনুমোদিত বাংলাদেশ টিভি, আন্তর্জাতিক টিভি এবং স্পোর্টস টিভি লাইভ উপভোগ করুন।',
      watchRewardsTitle: 'লাইভ টিভি সক্রিয় দেখা রিওয়ার্ড',
      watchRewardsRule: 'প্রতি ১০ মিনিট যাচাইকৃত সক্রিয় দেখায় ১ পয়েন্ট · বিজ্ঞাপন দেখায় ০ পয়েন্ট।',
      watchRewardsPendingAdmin:
        'ফ্রি লাইভ টিভি চালু আছে। অ্যাডমিন দৈনিক দেখার সীমা নির্ধারণ না করা পর্যন্ত রিওয়ার্ড পয়েন্ট বিরতিতে আছে।',
      guestWatchRewardsNote:
        'গেস্ট মোড: বিনামূল্যে লাইভ টিভি দেখুন (০ পয়েন্ট)। পয়েন্ট অর্জন করতে অ্যাকাউন্টে লগইন করুন।',
      searchPlaceholder: 'যাচাইকৃত চ্যানেল, দেশ বা ভাষা খুঁজুন...',
      allCategories: 'সকল বিভাগ',
      featuredHeading: 'নির্বাচিত চ্যানেল',
      relatedHeading: 'সম্পর্কিত চ্যানেল',
      channelDirectory: 'চ্যানেল তালিকা',
      noChannelsTitle: 'কোনো যাচাইকৃত অনুমোদিত চ্যানেল যুক্ত নেই',
      noChannelsBody:
        'Rewardly শুধুমাত্র অ্যাডমিন কর্তৃক যাচাইকৃত ও অনুমোদিত অফিশিয়াল স্ট্রিম প্রদর্শন করে। অ্যাডমিন প্যানেল থেকে অনুমোদিত চ্যানেল যুক্ত করুন।',
      maintenanceTitle: 'রিওয়ার্ডলি লাইভ টিভি রক্ষণাবেক্ষণ চলছে',
      disabledTitle: 'রিওয়ার্ডলি লাইভ টিভি সাময়িকভাবে বন্ধ আছে',
      disabledBody: 'অ্যাডমিন কর্তৃক লাইভ টিভি স্ট্রিমিং সাময়িকভাবে বন্ধ রাখা হয়েছে।',
      selectChannelPrompt: 'সম্প্রচার শুরু করতে একটি অনুমোদিত চ্যানেল নির্বাচন করুন।',
      tvRemoteModeOn: 'টিভি রিমোট মোড: চালু',
      tvRemoteModeOff: 'টিভি রিমোট মোড',
      tvRemoteHint: 'অ্যারো কী নেভিগেট · Enter নির্বাচন · F ফুলস্ক্রিন · Esc তালিকা',
      officialWebsiteBtn: 'অফিশিয়াল চ্যানেল ওয়েবসাইট খুলুন',
      externalOnlyNotice: 'এই চ্যানেলটি সরাসরি তাদের অফিশিয়াল ওয়েবসাইটে দেখতে হবে।',
      retryBtn: 'আবার চেষ্টা করুন',
      fullscreenBtn: 'ফুলস্ক্রিন',
      exitFullscreenBtn: 'ফুলস্ক্রিন বন্ধ করুন',
      streamUnavailableTitle: 'স্ট্রিম অনুপলব্ধ',
      streamUnavailableBody: 'এই মুহূর্তে অনুমোদিত স্ট্রিমটি চালু করা যাচ্ছে না। আবার চেষ্টা করুন অথবা অফিশিয়াল ওয়েবসাইট দেখুন।',
      loadingStream: 'অফিশিয়াল সম্প্রচারে সংযুক্ত হচ্ছে...',
      authorizedBadge: 'যাচাইকৃত অফিশিয়াল উৎস',
      adNotice: 'স্পনসরড · ০ পয়েন্ট',
    },
    videosHub: {
      title: 'ভিডিও দেখুন',
      subtitle: 'ফ্রি পাবলিক ভিডিও দেখুন অথবা রিওয়ার্ডেড বিজ্ঞাপন ও সোশ্যাল ভিডিওর জন্য লগইন করুন।',
      publicTab: 'পাবলিক ভিডিও',
      adsTab: 'রিওয়ার্ড বিজ্ঞাপন',
      socialTab: 'সোশ্যাল ভিডিও শেয়ারিং',
      guestWatchNote: 'গেস্টরা বিনামূল্যে সব পাবলিক ভিডিও দেখতে পারবেন। পাবলিক ভিডিও দেখলে পয়েন্ট যোগ হয় না।',
      claimPointsLockNote: 'বিজ্ঞাপন বা সোশ্যাল ভিডিও থেকে পয়েন্ট আয় করতে একটি ফ্রি Rewardly অ্যাকাউন্ট প্রয়োজন।',
    },
    ads: {
      title: 'রিওয়ার্ড ভিডিও বিজ্ঞাপন (SSV যাচাইকৃত)',
      subtitle: 'প্রতি যাচাইকৃত ভিডিওতে ৫ পয়েন্ট; এশিয়া/ঢাকা অনুযায়ী দিনে সর্বোচ্চ ৫টি ভিডিও (২৫ পয়েন্ট)।',
      watchBtn: 'রিওয়ার্ড বিজ্ঞাপন দেখুন',
      rewardPerAd: 'প্রতি ভিডিওতে পয়েন্ট',
      dailyLimit: 'দৈনিক ভিডিও সীমা',
      totalAdRewards: 'মোট বিজ্ঞাপন আয়',
      unavailableTitle: 'রিওয়ার্ডেড অ্যাড প্রোভাইডার কনফিগার করা নেই',
      unavailableDesc:
        'ব্যাকএন্ডে কোনো লাইভ অ্যাড প্রোভাইডার SSV কী যুক্ত নেই। আমরা ভুয়া বিজ্ঞাপন বা নকল পয়েন্ট যুক্ত করি না। লাইভ করতে Cloudflare Workers-এ SSV সিক্রেট কনফিগার করুন।',
      historyTitle: 'যাচাইকৃত বিজ্ঞাপন ইতিহাস',
      adBlockAdvisoryBadge: 'সতর্কবার্তা · শুধুমাত্র রিওয়ার্ড ভিডিও সাময়িকভাবে বন্ধ',
      adBlockTitle: 'বিজ্ঞাপন ব্লক করা হয়েছে',
      adBlockBody:
        'Rewardly-এর বিজ্ঞাপন আমাদের প্ল্যাটফর্ম চালু রাখতে সাহায্য করে। Reward Video দেখতে অনুগ্রহ করে এই সাইটের জন্য AdBlock বন্ধ করুন এবং পেজটি Refresh করুন।',
      adBlockPrivacyNote:
        'গোপনীয়তা সুরক্ষিত: আমরা ব্রাউজার হিস্ট্রি বা এক্সটেনশন তালিকা সংগ্রহ করি না। কুইজ, ওয়ালেট, রেফারেল ও পাবলিক ভিডিও স্বাভাবিকভাবেই ব্যবহার করা যাবে।',
      retryDetectionBtn: 'পুনরায় যাচাই করুন',
      retryingDetection: 'যাচাই হচ্ছে...',
      refreshPageBtn: 'পেজ Refresh করুন',
      adBlockBlockedBtn: 'AdBlock শনাক্ত হয়েছে',
      adBlockHelpToggle: 'বিভিন্ন ব্রাউজারে AdBlock বন্ধ করার নির্দেশিকা দেখুন',
      helpChromeTitle: 'Chrome / Edge (uBlock Origin, AdBlock Plus, AdGuard)',
      helpChromeSteps:
        'ব্রাউজারের উপরের ডানদিকে AdBlock এক্সটেনশন আইকনে ক্লিক করুন, এই সাইটের জন্য বিজ্ঞাপন ব্লক বন্ধ করুন এবং Refresh বা পুনরায় যাচাই করুন বাটনে চাপুন।',
      helpBraveTitle: 'Brave ব্রাউজার (Brave Shields)',
      helpBraveSteps:
        'অ্যাড্রেস বারের সিংহ (Shields) আইকনে ট্যাপ করে এই সাইটের জন্য "Trackers & ads blocking" বন্ধ করুন এবং পেজ রিফ্রেশ করুন।',
      helpSafariTitle: 'Safari (Mac / iOS Content Blockers)',
      helpSafariSteps:
        'Safari-তে অ্যাড্রেস বারের "aA" আইকন বা Settings for This Website-এ গিয়ে Content Blockers বন্ধ করুন।',
      helpDnsTitle: 'Private DNS / VPN ফিল্টার (ভুল সতর্কতা এড়াতে)',
      helpDnsSteps:
        'কোনো এক্সটেনশন না থাকলেও Private DNS (AdGuard/NextDNS) বা VPN বিজ্ঞাপন আটকাতে পারে। অনুগ্রহ করে সাইটটি অনুমতি দিন বা পুনরায় যাচাই করুন।',
      inconclusiveNote:
        'সংযোগ বা ব্যাকগ্রাউন্ড ট্যাবের কারণে বিজ্ঞাপন যাচাই সম্পন্ন হয়নি। এটি কোনো শাস্তিমূলক অবস্থা নয়—যেকোনো সময় পুনরায় যাচাই করুন।',
      campaignDisabledNotice: 'অ্যাডমিন কর্তৃক রিওয়ার্ড ভিডিও বিজ্ঞাপন ক্যাম্পেইন সাময়িকভাবে বন্ধ আছে।',
    },
    checkin: {
      title: 'দৈনিক লগইন রিওয়ার্ড',
      subtitle: 'বাংলাদেশ সময় (এশিয়া/ঢাকা) অনুযায়ী দিনে একবার ০.০২ পয়েন্ট।',
      claimNow: 'আজকের ০.০২ পয়েন্ট নিন',
      claimedToday: 'আজকের রিওয়ার্ড সম্পন্ন হয়েছে',
      currentStreak: 'ধারাবাহিক দিন',
      days: 'দিন',
      dailyReward: 'দৈনিক লগইন রিওয়ার্ড',
      history: 'দৈনিক লগইন ইতিহাস',
    },
    referrals: {
      title: 'রেফার ও আয়',
      subtitle: 'বন্ধু ৫,০০০ যোগ্য পয়েন্ট অর্জন করলে একবারের জন্য ৫০০ পয়েন্ট বোনাস পান।',
      yourCode: 'আপনার রেফারেল কোড',
      yourLink: 'রেফারেল লিংক',
      totalReferrals: 'মোট আমন্ত্রণ',
      qualifiedReferrals: 'যোগ্য / পুরস্কৃত',
      totalEarned: 'রেফারেল আয়',
      rulesTitle: 'যোগ্যতা ও জালিয়াতি প্রতিরোধ নিয়ম',
      history: 'রেফারেল ইতিহাস',
    },
    social: {
      title: 'সোশ্যাল ভিডিও শেয়ারিং',
      subtitle: 'YouTube, Facebook, TikTok বা Instagram পাবলিক ভিডিও লিংক দিন। জমা দিলে ০ পয়েন্ট; প্রতি ৫০০ যাচাইকৃত ভিউয়ে ৩০ পয়েন্ট।',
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
      subtitle: 'সার্ভার-নিয়ন্ত্রিত ব্যালেন্স এবং অপরিবর্তনীয় লেনদেন খাতা (১০০ পয়েন্ট = ০.৫০ টাকা)।',
      ledgerTitle: 'লেনদেন খাতা (লেজার)',
      conversionRate: 'বর্তমান রূপান্তর হার',
      immutableNotice: 'ওয়ালেট ব্যালেন্স শুধুমাত্র Cloudflare Workers দ্বারা নিরাপদভাবে হালনাগাদ হয়।',
    },
    redeem: {
      title: 'রিওয়ার্ড রিডিম',
      subtitle: 'মোবাইল রিচার্জ (সর্বনিম্ন ১০,০০০ পয়েন্ট / ৫০ টাকা) বা নগদ উত্তোলন (সর্বনিম্ন ১,০০,০০০ পয়েন্ট / ৫০০ টাকা)।',
      mobileRechargeTab: 'মোবাইল রিচার্জ (BD)',
      cashWithdrawalTab: 'নগদ উত্তোলন',
      selectOperator: 'অপারেটর নির্বাচন করুন',
      phoneLabel: 'বাংলাদেশ মোবাইল নম্বর',
      selectAmount: 'রিচার্জ পরিমাণ (টাকা)',
      requiredPoints: 'প্রয়োজনীয় পয়েন্ট',
      submitRecharge: 'রিচার্জ অনুরোধ পাঠান',
      manualFulfillmentNote:
        'স্বয়ংক্রিয় টেলিকম API যুক্ত না থাকায় অনুরোধ অপেক্ষমাণ অবস্থায় থাকবে এবং অ্যাডমিন যাচাই করে সম্পন্ন করবেন।',
      withdrawalMethodLabel: 'উত্তোলন মাধ্যম নির্বাচন করুন',
      withdrawalAccountLabel: 'মোবাইল ওয়ালেট নম্বর (বাংলাদেশ)',
      withdrawalPointsLabel: 'উত্তোলনের পয়েন্ট পরিমাণ',
      submitWithdrawal: 'নগদ উত্তোলন অনুরোধ পাঠান',
      withdrawalManualNote:
        'নগদ উত্তোলন অনুরোধগুলো অ্যাডমিন যাচাই করে ম্যানুয়ালি সম্পন্ন করবেন।',
      withdrawalDisabledNote:
        'নগদ উত্তোলন মাধ্যম (bKash / Nagad) বর্তমানে অ্যাডমিন দ্বারা সক্রিয় করার অপেক্ষায় আছে। সক্রিয় হলে ১,০০,০০০ পয়েন্ট (৫০০ টাকা) থেকে উত্তোলন করা যাবে।',
      historyTitle: 'মোবাইল রিচার্জ ইতিহাস',
      withdrawalHistoryTitle: 'নগদ উত্তোলন ইতিহাস',
    },
    leaderboardView: {
      title: 'পাবলিক লিডারবোর্ড',
      subtitle: 'বাংলাদেশ ও আন্তর্জাতিক শীর্ষ কুইজ খেলোয়াড় এবং পয়েন্ট অর্জনকারী।',
      guestCta: 'লিডারবোর্ডে আপনার নাম দেখতে চান? ফ্রি অ্যাকাউন্ট তৈরি করে পয়েন্ট আয় শুরু করুন।',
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
      title: 'মালিক অপারেশনস কনসোল',
      subtitle: 'একক-মালিকানাধীন ব্যবস্থাপনা, পয়েন্ট অর্থনীতি, রিচার্জ, উত্তোলন ও লাইভ টিভি।',
      restrictedNotice: 'Cloudflare Workers-এ যাচাইকৃত একক অ্যাডমিন সেশন দ্বারা সুরক্ষিত।',
    },
    errors: {
      sessionExpired: 'আপনার লগইন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।',
      networkError: 'সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে। আপনার ইন্টারনেট সংযোগ পরীক্ষা করুন।',
      quotaExceeded: 'দৈনিক ডাটাবেস কোটা পূর্ণ হয়েছে। অনুগ্রহ করে আগামীকাল আবার চেষ্টা করুন।',
      duplicateQuiz: 'আপনি ইতিমধ্যেই এই প্রশ্নের উত্তর দিয়েছেন। একই প্রশ্নে দুইবার পয়েন্ট দেওয়া হয় না।',
      unauthorized: 'এই কাজটি করার অনুমতি আপনার নেই।',
      workersNotMounted: 'এই প্রিভিউতে Cloudflare Workers API যুক্ত নেই। লাইভ রিওয়ার্ডের জন্য Wrangler দিয়ে ডিপ্লয় করুন।',
    },
  },
};
