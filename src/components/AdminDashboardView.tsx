import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  CheckCircle2,
  Database,
  HelpCircle,
  Lock,
  Megaphone,
  Plus,
  Send,
  Settings,
  ShieldAlert,
  Smartphone,
  Trash2,
  Tv,
  Users,
  Video,
  Wallet as WalletIcon,
  XCircle,
} from 'lucide-react';
import { useRewards } from '../context/RewardsContext';
import {
  AppSettings,
  CampaignToggles,
  QuizDifficulty,
  SocialPlatform,
  TelecomOperator,
  WithdrawalMethodConfig,
} from '../types/rewards';
import {
  CONFIRMED_REWARDS_X100000,
  formatBdtAmount,
  formatPointsX100000,
  formatPointsX100000AsBdt,
  fromPointsX100000,
  pointsX100000ToBdtExact,
  resolveEffectiveBdtPer100Pts,
  toPointsX100000,
} from '../utils/points';
import { AdminLiveTvPanel } from './liveTv/AdminLiveTvPanel';

type AdminSection =
  | 'overview'
  | 'users'
  | 'quiz'
  | 'checkin'
  | 'ads'
  | 'social'
  | 'referral'
  | 'wallet'
  | 'recharge'
  | 'withdrawal'
  | 'live_tv'
  | 'live_tv_rewards'
  | 'live_tv_ads'
  | 'reports'
  | 'notifications'
  | 'settings'
  | 'security';

const TELECOM_OPERATORS: TelecomOperator[] = [
  'Grameenphone',
  'Robi',
  'Banglalink',
  'Airtel',
  'Teletalk',
];

const BREAKDOWN_LABELS: Array<{ key: string; label: string }> = [
  { key: 'QUIZ_REWARD', label: 'Quiz Challenge' },
  { key: 'LIVE_TV_REWARD', label: 'Live TV Watch Rewards' },
  { key: 'REWARD_VIDEO', label: 'Reward Video Ads' },
  { key: 'REFERRAL_REWARD', label: 'Referral Bonuses' },
  { key: 'SOCIAL_VIDEO_REWARD', label: 'Social Video Milestones' },
  { key: 'DAILY_CHECKIN', label: 'Daily Login' },
  { key: 'ADMIN_ADJUSTMENT', label: 'Admin Adjustments' },
  { key: 'GAME_REWARD', label: 'Games (Legacy Audit Only)' },
];

export const AdminDashboardView: React.FC = () => {
  const {
    mode,
    user,
    settings,
    categories,
    challenges,
    quizAttempts,
    adRewardRecords,
    referrals,
    socialVideos,
    socialSnapshots,
    transactions,
    recharges,
    withdrawals,
    campaigns,
    fraudAlerts,
    auditLogs,
    notifications,
    leaderboard,
    tvRewardLedger,
    adminAnalytics,
    adminUsersList,
    adminSessionAuthTime,
    busyAction,
    reauthenticateAdmin,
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
  } = useRewards();

  const [section, setSection] = useState<AdminSection>('overview');
  const [draftSettings, setDraftSettings] = useState<AppSettings>(settings);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [reauthPassword, setReauthPassword] = useState('');

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  // Inject robots noindex, nofollow while the private operations route is mounted
  useEffect(() => {
    const existing = document.querySelector('meta[name="robots"]');
    const previousContent = existing?.getAttribute('content') || null;
    const meta = existing || document.createElement('meta');
    meta.setAttribute('name', 'robots');
    meta.setAttribute('content', 'noindex, nofollow');
    if (!existing) {
      document.head.appendChild(meta);
    }
    return () => {
      if (!existing && meta.parentNode) {
        meta.parentNode.removeChild(meta);
      } else if (existing && previousContent !== null) {
        existing.setAttribute('content', previousContent);
      }
    };
  }, []);

  // Quiz Creator state (default 0.25 points)
  const [qPrompt, setQPrompt] = useState('');
  const [qPromptBn, setQPromptBn] = useState('');
  const [qCat, setQCat] = useState(categories[0]?.id || 'cat_bd_general');
  const [qDiff, setQDiff] = useState<QuizDifficulty>('medium');
  const [qPoints, setQPoints] = useState(0.25);
  const [qOpt0, setQOpt0] = useState('');
  const [qOpt1, setQOpt1] = useState('');
  const [qOpt2, setQOpt2] = useState('');
  const [qOpt3, setQOpt3] = useState('');
  const [qCorrect, setQCorrect] = useState(0);

  // Wallet Adjustment state
  const [adjUid, setAdjUid] = useState(user?.uid || '');
  const [adjDelta, setAdjDelta] = useState(50);
  const [adjReason, setAdjReason] = useState('Campaign bonus adjustment');

  // Recharge & Withdrawal row note/reference maps
  const [payoutRefs, setPayoutRefs] = useState<Record<string, string>>({});
  const [payoutNotes, setPayoutNotes] = useState<Record<string, string>>({});

  // Notification Dispatch state
  const [notifUserId, setNotifUserId] = useState('');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifType, setNotifType] = useState<'reward' | 'redemption' | 'system' | 'security'>('system');

  if (!user?.isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  const pendingRechargesCount = recharges.filter(
    (r) => r.status === 'pending' || r.status === 'processing'
  ).length;
  const pendingWithdrawalsCount = withdrawals.filter(
    (w) => w.status === 'pending' || w.status === 'processing'
  ).length;
  const openFraudCount = fraudAlerts.filter((a) => a.status === 'open').length;
  const totalBudgetRemaining_x100000 = campaigns.reduce(
    (sum, c) => sum + Math.max(0, c.totalBudgetPoints_x100000 - c.issuedPoints_x100000),
    0
  );
  const enabledWithdrawalCount = draftSettings.withdrawalMethods.filter((m) => m.enabled).length;

  const adminModules: Array<{
    id: AdminSection;
    title: string;
    subtitle: string;
    metric: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'overview',
      title: 'Overview / Dashboard',
      subtitle: 'KPIs & pending queues',
      metric: `${pendingRechargesCount + pendingWithdrawalsCount} pending`,
      icon: Activity,
    },
    {
      id: 'users',
      title: 'User Management',
      subtitle: 'Accounts & statuses',
      metric: `${adminUsersList.length} users`,
      icon: Users,
    },
    {
      id: 'quiz',
      title: 'Quiz Management',
      subtitle: '0.25 pts/correct & questions',
      metric: `${challenges.length} questions`,
      icon: HelpCircle,
    },
    {
      id: 'checkin',
      title: 'Daily Login Settings',
      subtitle: '0.02 pts per Dhaka day',
      metric: `${formatPointsX100000(draftSettings.checkinDailyPoints_x100000)} pts`,
      icon: CheckCircle2,
    },
    {
      id: 'ads',
      title: 'Advertisement Management',
      subtitle: 'SSV Ads & 0-pt Quiz Ad slot',
      metric: `${adRewardRecords.length} SSV logs`,
      icon: Megaphone,
    },
    {
      id: 'social',
      title: 'Social Video Management',
      subtitle: 'Platforms & submissions',
      metric: `${socialVideos.length} videos`,
      icon: Video,
    },
    {
      id: 'referral',
      title: 'Referral Management',
      subtitle: '500 pts @ 5,000 qualifying',
      metric: `${referrals.length} referrals`,
      icon: Award,
    },
    {
      id: 'wallet',
      title: 'Wallet Management',
      subtitle: 'Audited balance adjust & ledger',
      metric: `${transactions.length} entries`,
      icon: WalletIcon,
    },
    {
      id: 'recharge',
      title: 'Mobile Recharge',
      subtitle: 'Min 10,000 pts · BD operators',
      metric: `${pendingRechargesCount} pending`,
      icon: Smartphone,
    },
    {
      id: 'withdrawal',
      title: 'Cash Withdrawal',
      subtitle: 'Min 100,000 pts · bKash/Nagad',
      metric:
        enabledWithdrawalCount > 0
          ? `${pendingWithdrawalsCount} pending`
          : 'Methods disabled',
      icon: WalletIcon,
    },
    {
      id: 'live_tv',
      title: 'Live TV Management',
      subtitle: 'Channels, verification & status',
      metric: 'Authorized TV',
      icon: Tv,
    },
    {
      id: 'live_tv_rewards',
      title: 'Live TV Reward Settings',
      subtitle: '1 pt / 10 active min & daily cap',
      metric: `${tvRewardLedger.length} awards`,
      icon: Tv,
    },
    {
      id: 'live_tv_ads',
      title: 'Live TV Ad Settings',
      subtitle: '6 TV-safe placements',
      metric: 'Adsterra slots',
      icon: Megaphone,
    },
    {
      id: 'reports',
      title: 'Reports & Analytics',
      subtitle: 'Breakdown, budgets & ranks',
      metric: `${formatPointsX100000(adminAnalytics.totalIssuedPoints_x100000)} pts`,
      icon: BarChart3,
    },
    {
      id: 'notifications',
      title: 'Notifications',
      subtitle: 'Member & global alerts',
      metric: `${notifications.length} sent`,
      icon: Bell,
    },
    {
      id: 'settings',
      title: 'System Settings',
      subtitle: 'Toggles, caps & seeding',
      metric: `৳${resolveEffectiveBdtPer100Pts(draftSettings.conversionRateBdtPer100Pts).toFixed(2)}/100 pts`,
      icon: Settings,
    },
    {
      id: 'security',
      title: 'Security & Audit Logs',
      subtitle: 'Fraud alerts & admin trail',
      metric: `${openFraudCount} open alerts`,
      icon: ShieldAlert,
    },
  ];

  const handleSaveSettings = async (e?: React.FormEvent, customNext?: AppSettings) => {
    if (e) e.preventDefault();
    const res = await adminSaveSettings(customNext ?? draftSettings);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qPrompt.trim() || !qOpt0.trim() || !qOpt1.trim()) {
      setFeedback({ ok: false, text: 'Enter question prompt and at least 2 options.' });
      return;
    }
    const res = await adminAddQuizChallenge({
      categoryId: qCat,
      difficulty: qDiff,
      prompt: qPrompt.trim(),
      promptBn: qPromptBn.trim() || qPrompt.trim(),
      options: [qOpt0.trim(), qOpt1.trim(), qOpt2.trim() || 'Option C', qOpt3.trim() || 'Option D'],
      optionsBn: [qOpt0.trim(), qOpt1.trim(), qOpt2.trim() || 'বিকল্প গ', qOpt3.trim() || 'বিকল্প ঘ'],
      points_x100000: toPointsX100000(qPoints),
      timeLimitSec: 20,
      active: true,
      correctIndex: qCorrect,
    });
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setQPrompt('');
      setQPromptBn('');
      setQOpt0('');
      setQOpt1('');
      setQOpt2('');
      setQOpt3('');
    }
  };

  const handleAdjustWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminAdjustUserPoints(
      adjUid.trim(),
      toPointsX100000(adjDelta),
      adjReason.trim()
    );
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleToggleCampaign = async (key: keyof CampaignToggles) => {
    const next: AppSettings = {
      ...draftSettings,
      campaignToggles: {
        ...draftSettings.campaignToggles,
        [key]: !draftSettings.campaignToggles[key],
      },
    };
    setDraftSettings(next);
    await handleSaveSettings(undefined, next);
  };

  const handleToggleSocialPlatform = async (platform: SocialPlatform) => {
    const next: AppSettings = {
      ...draftSettings,
      socialPlatforms: draftSettings.socialPlatforms.map((p) =>
        p.platform === platform ? { ...p, enabled: !p.enabled } : p
      ),
    };
    setDraftSettings(next);
    await handleSaveSettings(undefined, next);
  };

  const handleToggleRechargeOperator = (operator: TelecomOperator) => {
    const exists = draftSettings.enabledRechargeOperators.includes(operator);
    const nextOps = exists
      ? draftSettings.enabledRechargeOperators.filter((op) => op !== operator)
      : [...draftSettings.enabledRechargeOperators, operator];
    setDraftSettings({
      ...draftSettings,
      enabledRechargeOperators: nextOps,
    });
  };

  const handleUpdateWithdrawalMethod = (
    methodId: 'bkash' | 'nagad',
    patch: Partial<WithdrawalMethodConfig>
  ) => {
    setDraftSettings({
      ...draftSettings,
      withdrawalMethods: draftSettings.withdrawalMethods.map((m) =>
        m.id === methodId ? { ...m, ...patch } : m
      ),
    });
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminSendNotification({
      userId: notifUserId.trim() || 'all',
      title: notifTitle.trim(),
      body: notifBody.trim(),
      type: notifType,
    });
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setNotifTitle('');
      setNotifBody('');
    }
  };

  const effectiveRate = resolveEffectiveBdtPer100Pts(draftSettings.conversionRateBdtPer100Pts);
  const authAgeSeconds = adminSessionAuthTime
    ? Math.floor(Date.now() / 1000) - adminSessionAuthTime
    : 0;
  const needsFreshReauth = mode === 'firebase' && adminSessionAuthTime !== null && authAgeSeconds > 1800;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#2878F0]">
              Single-Owner Private Operations Console
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0B1F45]">
              Rewardly Admin Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              17 verified modules backed by Cloudflare Worker Secrets and Firestore rules.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await adminSeedInitialData();
              setFeedback({ ok: res.ok, text: res.message });
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-[#0B1F45] hover:bg-slate-100"
          >
            <Database className="h-4 w-4 text-[#174EA6]" />
            Sync / Seed Catalog & Settings
          </button>
        </div>

        {/* 17-Module Responsive Grid View Hub */}
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {adminModules.map((mod) => {
            const Icon = mod.icon;
            const active = section === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => setSection(mod.id)}
                className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all duration-300 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-10px_rgba(23,78,166,0.20)] active:scale-[0.99] motion-reduce:transform-none ${
                  active
                    ? 'border-[#174EA6] bg-[#EAF1FC] shadow-sm'
                    : 'border-slate-200 bg-slate-50/60 hover:border-[#2878F0]/40 hover:bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                      active ? 'bg-[#174EA6] text-white' : 'bg-white text-[#174EA6] border border-slate-200'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200">
                    {mod.metric}
                  </span>
                </div>
                <div className="mt-2.5">
                  <p className="text-sm font-semibold text-[#0B1F45] leading-snug">{mod.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{mod.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Fresh Re-Authentication Banner for Sensitive Admin Operations */}
      {needsFreshReauth && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2 text-xs text-amber-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Fresh Admin Re-Authentication Required</p>
              <p className="text-amber-800">
                Your Firebase session is older than 30 minutes. Re-authenticate before editing payout rules or user balances.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={reauthPassword}
              onChange={(e) => setReauthPassword(e.target.value)}
              placeholder="Password (if email login)"
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await reauthenticateAdmin(reauthPassword || undefined);
                setFeedback({ ok: res.ok, text: res.message });
                if (res.ok) setReauthPassword('');
              }}
              className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
            >
              Re-authenticate Now
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm ${
            feedback.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 transition-all duration-300 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:border-[#2878F0]/35 hover:shadow-md motion-reduce:transform-none">
              <p className="text-xs font-medium text-slate-500">Total Points Issued</p>
              <p className="mt-1 text-2xl font-bold text-[#0B1F45] tabular-nums">
                {formatPointsX100000(adminAnalytics.totalIssuedPoints_x100000)} pts
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                ≈ ৳{formatBdtAmount(pointsX100000ToBdtExact(adminAnalytics.totalIssuedPoints_x100000, effectiveRate))}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 transition-all duration-300 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:border-[#2878F0]/35 hover:shadow-md motion-reduce:transform-none">
              <p className="text-xs font-medium text-slate-500">Pending Mobile Recharges</p>
              <p className="mt-1 text-2xl font-bold text-amber-600 tabular-nums">
                {pendingRechargesCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">Min 10,000 pts (৳50)</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 transition-all duration-300 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:border-[#2878F0]/35 hover:shadow-md motion-reduce:transform-none">
              <p className="text-xs font-medium text-slate-500">Pending Cash Withdrawals</p>
              <p className="mt-1 text-2xl font-bold text-amber-600 tabular-nums">
                {pendingWithdrawalsCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">Min 100,000 pts (৳500)</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 transition-all duration-300 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:border-[#2878F0]/35 hover:shadow-md motion-reduce:transform-none">
              <p className="text-xs font-medium text-slate-500">Open Security Alerts</p>
              <p className="mt-1 text-2xl font-bold text-rose-600 tabular-nums">{openFraudCount}</p>
              <p className="mt-1 text-xs text-slate-500">
                Campaign reserve: {formatPointsX100000(totalBudgetRemaining_x100000)} pts
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#0B1F45]">Points Issued by Feature</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {BREAKDOWN_LABELS.map((item) => {
                const pts = adminAnalytics.breakdown_x100000[item.key] || 0;
                return (
                  <div key={item.key} className="rounded-lg border border-slate-100 bg-slate-50 p-3 transition-all duration-300 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:border-[#2878F0]/30 hover:bg-white hover:shadow-md motion-reduce:transform-none">
                    <p className="text-xs text-slate-500">{item.label}</p>
                    <p className="mt-1 text-base font-bold text-[#0B1F45] tabular-nums">
                      {formatPointsX100000(pts)} pts
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      ৳{formatBdtAmount(pointsX100000ToBdtExact(pts, effectiveRate))}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 2. USER MANAGEMENT */}
      {section === 'users' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-[#0B1F45]">
            Registered Users ({adminUsersList.length})
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Suspend, flag, or restore accounts. Suspensions block earning and redemption immediately server-side.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">User</th>
                  <th className="py-2 pr-3 font-semibold">Referral Code</th>
                  <th className="py-2 pr-3 font-semibold">Verified</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adminUsersList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No users loaded yet.
                    </td>
                  </tr>
                ) : (
                  adminUsersList.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-slate-800">{u.displayName}</p>
                        <p className="text-[11px] text-slate-500">{u.email}</p>
                        <p className="font-mono text-[10px] text-slate-400">{u.uid}</p>
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{u.referralCode}</td>
                      <td className="py-2.5 pr-3">
                        {u.emailVerified ? (
                          <span className="text-emerald-700 font-semibold">Yes</span>
                        ) : (
                          <span className="text-amber-700">No</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold uppercase">{u.status}</td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await adminUpdateUserStatus(u.uid, 'active');
                              setFeedback({ ok: res.ok, text: res.message });
                            }}
                            className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700"
                          >
                            Active
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await adminUpdateUserStatus(u.uid, 'flagged');
                              setFeedback({ ok: res.ok, text: res.message });
                            }}
                            className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700"
                          >
                            Flag
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await adminUpdateUserStatus(u.uid, 'suspended');
                              setFeedback({ ok: res.ok, text: res.message });
                            }}
                            className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700"
                          >
                            Suspend
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAdjUid(u.uid);
                              setSection('wallet');
                            }}
                            className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-[#0B1F45]"
                          >
                            Wallet
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. QUIZ MANAGEMENT */}
      {section === 'quiz' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#0B1F45]">Quiz Economy Rules</h2>
            <p className="mt-1 text-xs text-slate-500">
              Default reward is 0.25 points per correct answer, max 100 quizzes per Asia/Dhaka day.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Points per Correct Answer (e.g. 0.25)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={fromPointsX100000(draftSettings.quizPointsPerCorrect_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      quizPointsPerCorrect_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Daily Quiz Limit (Asia/Dhaka)
                </label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={draftSettings.dailyQuizLimit}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      dailyQuizLimit: Math.max(1, Math.trunc(Number(e.target.value))),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              className="mt-4 rounded-lg bg-[#174EA6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F45]"
            >
              Save Quiz Settings
            </button>
          </form>

          <form onSubmit={handleCreateQuiz} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#0B1F45]">
              <Plus className="h-4 w-4 text-[#174EA6]" />
              Add Quiz Challenge (Answer key stored privately server-side)
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <select
                value={qCat}
                onChange={(e) => setQCat(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={qDiff}
                onChange={(e) => setQDiff(e.target.value as QuizDifficulty)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
              <input
                type="number"
                step="0.01"
                value={qPoints}
                onChange={(e) => setQPoints(Number(e.target.value))}
                placeholder="Points (0.25)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={qPrompt}
                onChange={(e) => setQPrompt(e.target.value)}
                placeholder="Question (English)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={qPromptBn}
                onChange={(e) => setQPromptBn(e.target.value)}
                placeholder="Question (Bengali optional)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={qOpt0}
                onChange={(e) => setQOpt0(e.target.value)}
                placeholder="Option 1"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={qOpt1}
                onChange={(e) => setQOpt1(e.target.value)}
                placeholder="Option 2"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={qOpt2}
                onChange={(e) => setQOpt2(e.target.value)}
                placeholder="Option 3"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={qOpt3}
                onChange={(e) => setQOpt3(e.target.value)}
                placeholder="Option 4"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span>Correct Option:</span>
                <select
                  value={qCorrect}
                  onChange={(e) => setQCorrect(Number(e.target.value))}
                  className="rounded border border-slate-200 px-2 py-1"
                >
                  <option value={0}>Option 1</option>
                  <option value={1}>Option 2</option>
                  <option value={2}>Option 3</option>
                  <option value={3}>Option 4</option>
                </select>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#174EA6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F45]"
              >
                Publish Question
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-bold text-[#0B1F45]">
              Active Quiz Questions ({challenges.length}) & Recent Attempts ({quizAttempts.length})
            </h3>
            <div className="mt-3 space-y-2">
              {challenges.slice(0, 15).map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 p-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-800">{q.prompt}</p>
                    <p className="text-[11px] text-slate-500">
                      {q.difficulty} · +{formatPointsX100000(q.points_x100000)} pts
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await adminDeleteQuizChallenge(q.id);
                      setFeedback({ ok: res.ok, text: res.message });
                    }}
                    className="rounded p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. DAILY LOGIN SETTINGS */}
      {section === 'checkin' && (
        <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-[#0B1F45]">Daily Login Settings</h2>
          <p className="mt-1 text-xs text-slate-500">
            Flat 0.02 points once per registered user per Asia/Dhaka calendar day. Guest users cannot claim. No 7-day or 30-day streak bonus is issued.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-slate-600">
                Daily Login Reward (Points, default 0.02)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={fromPointsX100000(draftSettings.checkinDailyPoints_x100000)}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    checkinDailyPoints_x100000: toPointsX100000(Number(e.target.value)),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => handleToggleCampaign('checkin')}
                className={`w-full rounded-lg border px-4 py-2 text-xs font-semibold ${
                  draftSettings.campaignToggles.checkin
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-slate-300 bg-slate-100 text-slate-600'
                }`}
              >
                Daily Login Campaign: {draftSettings.campaignToggles.checkin ? 'ENABLED' : 'PAUSED'}
              </button>
            </div>
          </div>
          <button
            type="submit"
            className="mt-4 rounded-lg bg-[#174EA6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F45]"
          >
            Save Daily Login Settings
          </button>
        </form>
      )}

      {/* 5. ADVERTISEMENT MANAGEMENT */}
      {section === 'ads' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#0B1F45]">
              Rewarded Video SSV & Optional Quiz Ad Slot
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Rewarded Ads grant 5 points only after verified SSV callbacks. Optional Quiz Adsterra banner displays after every N completed quizzes and awards 0 points.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium text-slate-600">Points per SSV Ad</label>
                <input
                  type="number"
                  step="0.5"
                  value={fromPointsX100000(draftSettings.adPointsPerCompletion_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      adPointsPerCompletion_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">Daily SSV Ad Limit</label>
                <input
                  type="number"
                  value={draftSettings.dailyAdLimit}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, dailyAdLimit: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Show 0-pt Quiz Ad Every N Questions (0 = Off)
                </label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={draftSettings.quizAdEveryQuestions}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      quizAdEveryQuestions: Math.max(0, Math.trunc(Number(e.target.value))),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Optional Quiz Adsterra Zone Key (empty = collapsed)
                </label>
                <input
                  type="text"
                  value={draftSettings.quizAdPlacement?.key || ''}
                  onChange={(e) => {
                    const key = e.target.value.trim();
                    setDraftSettings({
                      ...draftSettings,
                      quizAdPlacement: key
                        ? {
                            provider: 'adsterra',
                            key,
                            scriptSrc:
                              draftSettings.quizAdPlacement?.scriptSrc ||
                              `https://www.topcreativeformat.com/${key}/invoke.js`,
                            width: draftSettings.quizAdPlacement?.width || 300,
                            height: draftSettings.quizAdPlacement?.height || 250,
                          }
                        : null,
                    });
                  }}
                  placeholder="Optional 32-char Adsterra key"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Optional Quiz Adsterra Script Src
                </label>
                <input
                  type="text"
                  value={draftSettings.quizAdPlacement?.scriptSrc || ''}
                  onChange={(e) => {
                    const scriptSrc = e.target.value.trim();
                    const key = draftSettings.quizAdPlacement?.key || '';
                    setDraftSettings({
                      ...draftSettings,
                      quizAdPlacement:
                        key || scriptSrc
                          ? {
                              provider: 'adsterra',
                              key,
                              scriptSrc,
                              width: draftSettings.quizAdPlacement?.width || 300,
                              height: draftSettings.quizAdPlacement?.height || 250,
                            }
                          : null,
                    });
                  }}
                  placeholder="https://www.topcreativeformat.com/.../invoke.js"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              className="mt-4 rounded-lg bg-[#174EA6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F45]"
            >
              Save Advertisement Rules
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-bold text-[#0B1F45]">
              Server-Verified Ad SSV Records ({adRewardRecords.length})
            </h3>
            <div className="mt-3 space-y-2 text-xs">
              {adRewardRecords.length === 0 ? (
                <p className="text-slate-500">No verified SSV records yet.</p>
              ) : (
                adRewardRecords.map((rec) => (
                  <div
                    key={rec.recordId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">{rec.providerTransactionId}</p>
                      <p className="text-slate-500">
                        User: {rec.userId} · {rec.dhakaDate}
                      </p>
                    </div>
                    <span className="font-bold text-emerald-700 tabular-nums">
                      +{formatPointsX100000(rec.rewardPoints_x100000)} pts ({rec.status})
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. SOCIAL VIDEO MANAGEMENT */}
      {section === 'social' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-[#0B1F45]">Social Video Platform Policy</h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {draftSettings.socialPlatforms.map((p) => (
              <div key={p.platform} className="rounded-lg border border-slate-200 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#0B1F45]">{p.label}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleSocialPlatform(p.platform)}
                    className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                      p.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {p.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Mode: {p.verificationSupported ? 'Official API Sync' : 'Preview Only'}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">{p.policySummary}</p>
              </div>
            ))}
          </div>
          <h3 className="mt-6 text-sm font-bold text-[#0B1F45]">
            Submitted Videos ({socialVideos.length}) · Sync Snapshots ({socialSnapshots.length})
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {socialVideos.length === 0 ? (
              <p className="text-slate-500">No social video submissions yet.</p>
            ) : (
              socialVideos.map((v) => (
                <div
                  key={v.submissionId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{v.title}</p>
                    <p className="text-slate-500">
                      {v.platform.toUpperCase()} · {v.verifiedViews.toLocaleString()} views ·{' '}
                      {v.creditedViews.toLocaleString()} credited
                    </p>
                  </div>
                  <span className="font-bold text-[#174EA6] tabular-nums">
                    +{formatPointsX100000(v.pointsEarned_x100000)} pts
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 7. REFERRAL MANAGEMENT */}
      {section === 'referral' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#0B1F45]">Referral Qualification Policy</h2>
            <p className="mt-1 text-xs text-slate-500">
              Invited friend qualifies only after earning 5,000 qualifying points from Quizzes, Live TV Watch Rewards, Reward Videos, Social Video Milestones, and Daily Login.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-slate-600">Referral Bonus (Points)</label>
                <input
                  type="number"
                  value={fromPointsX100000(draftSettings.referralRewardPoints_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      referralRewardPoints_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Qualifying Threshold (Points)
                </label>
                <input
                  type="number"
                  value={fromPointsX100000(draftSettings.referralQualificationThreshold_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      referralQualificationThreshold_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              className="mt-4 rounded-lg bg-[#174EA6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F45]"
            >
              Save Referral Policy
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-bold text-[#0B1F45]">
              Tracked Referrals ({referrals.length})
            </h3>
            <div className="mt-3 space-y-2 text-xs">
              {referrals.length === 0 ? (
                <p className="text-slate-500">No referral records yet.</p>
              ) : (
                referrals.map((r) => (
                  <div
                    key={r.referralId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">{r.referredName}</p>
                      <p className="text-slate-500">
                        Progress: {formatPointsX100000(r.qualifyingPoints_x100000)} /{' '}
                        {formatPointsX100000(r.qualificationThreshold_x100000)} pts
                      </p>
                    </div>
                    <span className="font-bold uppercase text-[#174EA6]">{r.status}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 8. WALLET MANAGEMENT */}
      {section === 'wallet' && (
        <div className="space-y-6">
          <form onSubmit={handleAdjustWallet} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#0B1F45]">
              Audited Wallet Balance Adjustment
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <input
                type="text"
                value={adjUid}
                onChange={(e) => setAdjUid(e.target.value)}
                placeholder="Target User UID"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
              />
              <input
                type="number"
                step="0.01"
                value={adjDelta}
                onChange={(e) => setAdjDelta(Number(e.target.value))}
                placeholder="Points (+/-)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
              <input
                type="text"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Audit reason"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busyAction !== null}
              className="mt-4 rounded-lg bg-[#174EA6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F45]"
            >
              Apply Audited Adjustment
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-bold text-[#0B1F45]">
              Wallet Transactions Ledger ({transactions.length})
            </h3>
            <div className="mt-3 space-y-2 text-xs">
              {transactions.map((tx) => (
                <div
                  key={tx.transactionId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-3"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{tx.description}</p>
                    <p className="text-slate-500">
                      {tx.type === 'GAME_REWARD' ? 'GAME_REWARD (Legacy)' : tx.type} ·{' '}
                      {tx.transactionId} · {new Date(tx.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`font-bold tabular-nums ${
                      tx.points_x100000 >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatPointsX100000(tx.points_x100000, { signed: true })} pts
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 9. MOBILE RECHARGE MANAGEMENT */}
      {section === 'recharge' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#0B1F45]">
              Mobile Recharge Configuration & Operators
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Minimum requirement enforced at ≥ 10,000 points (BDT 50.00). Requests are fulfilled manually by Admin before marking completed.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Minimum Recharge Points (min 10,000)
                </label>
                <input
                  type="number"
                  min="10000"
                  step="100"
                  value={Math.max(10000, fromPointsX100000(draftSettings.minRechargePoints_x100000))}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      minRechargePoints_x100000: Math.max(
                        CONFIRMED_REWARDS_X100000.RECHARGE_MIN_POINTS,
                        toPointsX100000(Number(e.target.value))
                      ),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() =>
                    setDraftSettings({
                      ...draftSettings,
                      rechargeEnabled: !draftSettings.rechargeEnabled,
                    })
                  }
                  className={`w-full rounded-lg border px-4 py-2 text-xs font-semibold ${
                    draftSettings.rechargeEnabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-slate-300 bg-slate-100 text-slate-600'
                  }`}
                >
                  Mobile Recharge Module: {draftSettings.rechargeEnabled ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>
            </div>

            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-600">Enabled Bangladesh Telecom Operators</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {TELECOM_OPERATORS.map((op) => {
                  const active = draftSettings.enabledRechargeOperators.includes(op);
                  return (
                    <button
                      key={op}
                      type="button"
                      onClick={() => handleToggleRechargeOperator(op)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                        active
                          ? 'border-[#174EA6] bg-[#EAF1FC] text-[#0B1F45]'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      {op} ({active ? 'On' : 'Off'})
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="submit"
              className="mt-4 rounded-lg bg-[#174EA6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F45]"
            >
              Save Mobile Recharge Settings
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-bold text-[#0B1F45]">
              Mobile Recharge Queue ({recharges.length})
            </h3>
            <div className="mt-4 space-y-3 text-xs">
              {recharges.length === 0 ? (
                <p className="text-slate-500">No mobile recharge requests yet.</p>
              ) : (
                recharges.map((r) => {
                  const terminal = r.status === 'completed' || r.status === 'rejected';
                  return (
                    <div
                      key={r.requestId}
                      className="rounded-lg border border-slate-200 p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-800">
                            {r.operator} · {r.phoneNumber} · ৳{r.amountBdt}
                          </p>
                          <p className="text-slate-500">
                            {r.requestId} · {formatPointsX100000(r.pointsRequired_x100000)} pts · User:{' '}
                            {r.userId}
                          </p>
                        </div>
                        <span className="rounded bg-slate-100 px-2.5 py-1 font-bold uppercase text-[#0B1F45]">
                          {r.status}
                        </span>
                      </div>

                      {!terminal && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            placeholder="Operator Txn Reference"
                            value={payoutRefs[r.requestId] ?? r.providerReference ?? ''}
                            onChange={(e) =>
                              setPayoutRefs((prev) => ({ ...prev, [r.requestId]: e.target.value }))
                            }
                            className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Admin note (optional)"
                            value={payoutNotes[r.requestId] ?? r.adminNote ?? ''}
                            onChange={(e) =>
                              setPayoutNotes((prev) => ({ ...prev, [r.requestId]: e.target.value }))
                            }
                            className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                          {r.status === 'pending' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await adminProcessRecharge(
                                  r.requestId,
                                  'processing',
                                  payoutRefs[r.requestId] || undefined,
                                  payoutNotes[r.requestId] || undefined
                                );
                                setFeedback({ ok: res.ok, text: res.message });
                              }}
                              className="rounded bg-amber-600 px-3 py-1.5 font-semibold text-white"
                            >
                              Mark Processing
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await adminProcessRecharge(
                                r.requestId,
                                'completed',
                                payoutRefs[r.requestId] || `TOPUP-${Date.now().toString().slice(-5)}`,
                                payoutNotes[r.requestId] || undefined
                              );
                              setFeedback({ ok: res.ok, text: res.message });
                            }}
                            className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white"
                          >
                            Complete
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await adminProcessRecharge(
                                r.requestId,
                                'rejected',
                                payoutRefs[r.requestId] || undefined,
                                payoutNotes[r.requestId] || 'Rejected by Admin (points refunded)'
                              );
                              setFeedback({ ok: res.ok, text: res.message });
                            }}
                            className="rounded bg-rose-600 px-3 py-1.5 font-semibold text-white"
                          >
                            Reject & Refund
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 10. CASH WITHDRAWAL MANAGEMENT */}
      {section === 'withdrawal' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#0B1F45]">
              Cash Withdrawal Configuration (bKash / Nagad)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Minimum requirement enforced at ≥ 100,000 points (BDT 500.00). Methods are disabled by default until explicitly enabled & configured by Admin.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Minimum Withdrawal Points (min 100,000)
                </label>
                <input
                  type="number"
                  min="100000"
                  step="1000"
                  value={Math.max(100000, fromPointsX100000(draftSettings.minWithdrawalPoints_x100000))}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      minWithdrawalPoints_x100000: Math.max(
                        CONFIRMED_REWARDS_X100000.WITHDRAWAL_MIN_POINTS,
                        toPointsX100000(Number(e.target.value))
                      ),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() =>
                    setDraftSettings({
                      ...draftSettings,
                      withdrawalEnabled: !draftSettings.withdrawalEnabled,
                    })
                  }
                  className={`w-full rounded-lg border px-4 py-2 text-xs font-semibold ${
                    draftSettings.withdrawalEnabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-slate-300 bg-slate-100 text-slate-600'
                  }`}
                >
                  Cash Withdrawal Module: {draftSettings.withdrawalEnabled ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {draftSettings.withdrawalMethods.map((m) => (
                <div key={m.id} className="rounded-lg border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#0B1F45]">{m.label}</span>
                    <button
                      type="button"
                      onClick={() => handleUpdateWithdrawalMethod(m.id, { enabled: !m.enabled })}
                      className={`rounded px-2.5 py-1 text-xs font-semibold ${
                        m.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {m.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500">Fee (BDT)</label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={m.feeBdt}
                        onChange={(e) =>
                          handleUpdateWithdrawalMethod(m.id, {
                            feeBdt: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Account Placeholder</label>
                      <input
                        type="text"
                        value={m.accountPlaceholder}
                        onChange={(e) =>
                          handleUpdateWithdrawalMethod(m.id, { accountPlaceholder: e.target.value })
                        }
                        className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Payout Instructions</label>
                    <input
                      type="text"
                      value={m.instructions || ''}
                      onChange={(e) =>
                        handleUpdateWithdrawalMethod(m.id, { instructions: e.target.value })
                      }
                      placeholder="Manual Admin disbursement instructions..."
                      className="mt-1 w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              className="mt-4 rounded-lg bg-[#174EA6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F45]"
            >
              Save Cash Withdrawal Settings
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-bold text-[#0B1F45]">
              Cash Withdrawal Queue ({withdrawals.length})
            </h3>
            <div className="mt-4 space-y-3 text-xs">
              {withdrawals.length === 0 ? (
                <p className="text-slate-500">No cash withdrawal requests yet.</p>
              ) : (
                withdrawals.map((w) => {
                  const terminal = w.status === 'completed' || w.status === 'rejected';
                  return (
                    <div
                      key={w.withdrawalId}
                      className="rounded-lg border border-slate-200 p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-800">
                            {w.methodLabel} · {w.accountNumber} · Gross ৳{formatBdtAmount(w.amountBdt)} (Net ৳{formatBdtAmount(w.netAmountBdt)})
                          </p>
                          <p className="text-slate-500">
                            {w.withdrawalId} · {formatPointsX100000(w.pointsRequired_x100000)} pts · User:{' '}
                            {w.userId}
                          </p>
                        </div>
                        <span className="rounded bg-slate-100 px-2.5 py-1 font-bold uppercase text-[#0B1F45]">
                          {w.status}
                        </span>
                      </div>

                      {!terminal && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            placeholder="Payout TrxID Reference"
                            value={payoutRefs[w.withdrawalId] ?? w.providerReference ?? ''}
                            onChange={(e) =>
                              setPayoutRefs((prev) => ({
                                ...prev,
                                [w.withdrawalId]: e.target.value,
                              }))
                            }
                            className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="Admin note (optional)"
                            value={payoutNotes[w.withdrawalId] ?? w.adminNote ?? ''}
                            onChange={(e) =>
                              setPayoutNotes((prev) => ({
                                ...prev,
                                [w.withdrawalId]: e.target.value,
                              }))
                            }
                            className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                          {w.status === 'pending' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await adminProcessWithdrawal(
                                  w.withdrawalId,
                                  'processing',
                                  payoutRefs[w.withdrawalId] || undefined,
                                  payoutNotes[w.withdrawalId] || undefined
                                );
                                setFeedback({ ok: res.ok, text: res.message });
                              }}
                              className="rounded bg-amber-600 px-3 py-1.5 font-semibold text-white"
                            >
                              Mark Processing
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await adminProcessWithdrawal(
                                w.withdrawalId,
                                'completed',
                                payoutRefs[w.withdrawalId] || `PAYOUT-${Date.now().toString().slice(-5)}`,
                                payoutNotes[w.withdrawalId] || undefined
                              );
                              setFeedback({ ok: res.ok, text: res.message });
                            }}
                            className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white"
                          >
                            Complete
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await adminProcessWithdrawal(
                                w.withdrawalId,
                                'rejected',
                                payoutRefs[w.withdrawalId] || undefined,
                                payoutNotes[w.withdrawalId] || 'Rejected by Admin (points refunded)'
                              );
                              setFeedback({ ok: res.ok, text: res.message });
                            }}
                            className="rounded bg-rose-600 px-3 py-1.5 font-semibold text-white"
                          >
                            Reject & Refund
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 11. LIVE TV MANAGEMENT */}
      {section === 'live_tv' && (
        <AdminLiveTvPanel initialSubTab="channels" onFeedback={setFeedback} />
      )}

      {/* 12. LIVE TV REWARD SETTINGS */}
      {section === 'live_tv_rewards' && (
        <AdminLiveTvPanel initialSubTab="rewards" onFeedback={setFeedback} />
      )}

      {/* 13. LIVE TV ADVERTISEMENT SETTINGS */}
      {section === 'live_tv_ads' && (
        <AdminLiveTvPanel initialSubTab="ads" onFeedback={setFeedback} />
      )}

      {/* 14. REPORTS & ANALYTICS */}
      {section === 'reports' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#0B1F45]">Points & Liability Analytics</h2>
            <p className="mt-1 text-xs text-slate-500">
              Total Issued Points: {formatPointsX100000(adminAnalytics.totalIssuedPoints_x100000)} pts ·
              ৳{formatPointsX100000AsBdt(adminAnalytics.totalIssuedPoints_x100000, effectiveRate)}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {BREAKDOWN_LABELS.map((item) => {
                const pts = adminAnalytics.breakdown_x100000[item.key] || 0;
                return (
                  <div key={item.key} className="rounded-lg border border-slate-200 p-3.5 transition-all duration-300 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:border-[#2878F0]/35 hover:shadow-md motion-reduce:transform-none">
                    <p className="text-xs text-slate-500">{item.label}</p>
                    <p className="mt-1 text-lg font-bold text-[#0B1F45] tabular-nums">
                      {formatPointsX100000(pts)} pts
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-bold text-[#0B1F45]">Campaign Budgets & Weekly Leaderboard</h3>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                {campaigns.map((c) => {
                  const pct = Math.min(
                    100,
                    Math.round((c.issuedPoints_x100000 / Math.max(1, c.totalBudgetPoints_x100000)) * 100)
                  );
                  return (
                    <div key={c.id} className="rounded-lg border border-slate-100 p-3 text-xs">
                      <div className="flex items-center justify-between font-semibold text-slate-800">
                        <span>{c.title}</span>
                        <span>{pct}% used</span>
                      </div>
                      <p className="mt-1 text-slate-500 tabular-nums">
                        {formatPointsX100000(c.issuedPoints_x100000)} /{' '}
                        {formatPointsX100000(c.totalBudgetPoints_x100000)} pts
                      </p>
                    </div>
                  );
                })}
              </div>
              <div className="space-y-2">
                {leaderboard.map((row) => (
                  <div
                    key={row.uid}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-slate-800">
                      #{row.rank} {row.displayName}
                    </span>
                    <span className="font-bold text-[#174EA6] tabular-nums">
                      {formatPointsX100000(row.points_x100000)} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 15. NOTIFICATIONS */}
      {section === 'notifications' && (
        <div className="space-y-6">
          <form onSubmit={handleSendNotification} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#0B1F45]">
              <Send className="h-4 w-4 text-[#174EA6]" />
              Send Notification
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={notifUserId}
                onChange={(e) => setNotifUserId(e.target.value)}
                placeholder="Target UID or 'all'"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
              />
              <input
                type="text"
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder="Title"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                value={notifType}
                onChange={(e) =>
                  setNotifType(e.target.value as 'reward' | 'redemption' | 'system' | 'security')
                }
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="system">System</option>
                <option value="reward">Reward</option>
                <option value="redemption">Redemption</option>
                <option value="security">Security</option>
              </select>
            </div>
            <textarea
              value={notifBody}
              onChange={(e) => setNotifBody(e.target.value)}
              rows={2}
              placeholder="Message body..."
              className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="mt-3 rounded-lg bg-[#174EA6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F45]"
            >
              Dispatch Notification
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-bold text-[#0B1F45]">
              Recent Notifications ({notifications.length})
            </h3>
            <div className="mt-3 space-y-2 text-xs">
              {notifications.map((n) => (
                <div key={n.notificationId} className="rounded-lg border border-slate-100 p-3">
                  <p className="font-semibold text-slate-800">
                    {n.title} · <span className="uppercase text-[#174EA6]">{n.type}</span>
                  </p>
                  <p className="mt-0.5 text-slate-600">{n.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 16. SYSTEM SETTINGS */}
      {section === 'settings' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#0B1F45]">Global Campaign Toggles</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
              {(Object.keys(draftSettings.campaignToggles) as Array<keyof CampaignToggles>).map(
                (key) => {
                  const enabled = draftSettings.campaignToggles[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleToggleCampaign(key)}
                      className={`rounded-xl border p-4 text-left transition ${
                        enabled ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-bold uppercase text-[#0B1F45]">{key}</p>
                      <p className="mt-1 text-xs font-semibold text-slate-600">
                        {enabled ? 'Active' : 'Paused'}
                      </p>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          <form onSubmit={handleSaveSettings} className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#0B1F45]">Economy & Daily Cap Controls</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Conversion Rate (BDT per 100 Pts)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={draftSettings.conversionRateBdtPer100Pts}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      conversionRateBdtPer100Pts: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Global Daily Earn Cap (Points)
                </label>
                <input
                  type="number"
                  value={fromPointsX100000(draftSettings.dailyEarnCapPoints_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      dailyEarnCapPoints_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">
                  Social Video Points per 500 Verified Views
                </label>
                <input
                  type="number"
                  value={fromPointsX100000(draftSettings.socialPointsPer500Views_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      socialPointsPer500Views_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              className="mt-4 rounded-lg bg-[#174EA6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B1F45]"
            >
              Save System Settings
            </button>
          </form>
        </div>
      )}

      {/* 17. SECURITY & AUDIT LOGS */}
      {section === 'security' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-[#0B1F45]">
              Fraud & Abuse Alerts ({fraudAlerts.length})
            </h2>
            <div className="mt-4 space-y-3 text-xs">
              {fraudAlerts.length === 0 ? (
                <p className="text-slate-500">No active security alerts.</p>
              ) : (
                fraudAlerts.map((a) => (
                  <div
                    key={a.alertId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4"
                  >
                    <div>
                      <p className="font-bold text-slate-800">
                        [{a.severity.toUpperCase()}] {a.alertType}
                      </p>
                      <p className="text-slate-600">{a.details}</p>
                    </div>
                    {a.status === 'open' ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await adminResolveFraudAlert(a.alertId, 'resolved');
                            setFeedback({ ok: res.ok, text: res.message });
                          }}
                          className="rounded bg-emerald-600 px-3 py-1 font-semibold text-white"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await adminResolveFraudAlert(a.alertId, 'dismissed');
                            setFeedback({ ok: res.ok, text: res.message });
                          }}
                          className="rounded bg-slate-600 px-3 py-1 font-semibold text-white"
                        >
                          Dismiss
                        </button>
                      </div>
                    ) : (
                      <span className="font-bold uppercase text-slate-500">{a.status}</span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-bold text-[#0B1F45]">Admin Audit Logs</h3>
            <div className="mt-3 space-y-2 text-xs">
              {auditLogs.map((log) => (
                <div key={log.logId} className="rounded-lg border border-slate-100 p-3">
                  <p className="font-semibold text-slate-800">
                    {log.action} · {log.targetPath}
                  </p>
                  <p className="text-slate-600">{log.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
