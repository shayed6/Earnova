import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  CheckCircle2,
  Database,
  Lock,
  Plus,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import {
  AppSettings,
  CampaignToggles,
  GameSettings,
  QuizDifficulty,
  SocialPlatform,
} from '../types/rewards';
import {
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
  | 'games'
  | 'ads'
  | 'checkin'
  | 'referral'
  | 'social'
  | 'campaigns'
  | 'transactions'
  | 'recharges'
  | 'giftcards'
  | 'fraud'
  | 'reports'
  | 'notifications'
  | 'leaderboard'
  | 'live_tv'
  | 'settings';

const BREAKDOWN_LABELS: Array<{ key: string; label: string }> = [
  { key: 'QUIZ_REWARD', label: 'Quiz Challenge' },
  { key: 'GAME_REWARD', label: 'Games Arcade' },
  { key: 'REWARD_VIDEO', label: 'Reward Video Ads' },
  { key: 'REFERRAL_REWARD', label: 'Referral Bonuses' },
  { key: 'SOCIAL_VIDEO_REWARD', label: 'Social Video Milestones' },
  { key: 'DAILY_CHECKIN', label: 'Daily Check-in' },
  { key: 'ADMIN_ADJUSTMENT', label: 'Admin Adjustments' },
];

export const AdminDashboardView: React.FC = () => {
  const { t } = useLanguage();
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
    gamesCatalog,
    gameSettings,
    gameLedger,
    adminGameSessions,
    transactions,
    recharges,
    giftCards,
    giftRedemptions,
    campaigns,
    fraudAlerts,
    auditLogs,
    notifications,
    leaderboard,
    adminAnalytics,
    adminUsersList,
    adminSessionAuthTime,
    busyAction,
    reauthenticateAdmin,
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
  } = useRewards();

  const [section, setSection] = useState<AdminSection>('overview');
  const [draftSettings, setDraftSettings] = useState<AppSettings>(settings);
  const [draftGameSettings, setDraftGameSettings] = useState<GameSettings>(gameSettings);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [reauthPassword, setReauthPassword] = useState('');

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  useEffect(() => {
    setDraftGameSettings(gameSettings);
  }, [gameSettings]);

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

  // Quiz Creator state (user-facing points, e.g. 0.05)
  const [qPrompt, setQPrompt] = useState('');
  const [qPromptBn, setQPromptBn] = useState('');
  const [qCat, setQCat] = useState(categories[0]?.id || 'cat_bd_general');
  const [qDiff, setQDiff] = useState<QuizDifficulty>('medium');
  const [qPoints, setQPoints] = useState(0.05);
  const [qOpt0, setQOpt0] = useState('');
  const [qOpt1, setQOpt1] = useState('');
  const [qOpt2, setQOpt2] = useState('');
  const [qOpt3, setQOpt3] = useState('');
  const [qCorrect, setQCorrect] = useState(0);

  // Wallet Adjustment state (user-facing points)
  const [adjUid, setAdjUid] = useState(user?.uid || '');
  const [adjDelta, setAdjDelta] = useState(50);
  const [adjReason, setAdjReason] = useState('Campaign bonus adjustment');

  // Notification Dispatch state
  const [notifUserId, setNotifUserId] = useState('');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifType, setNotifType] = useState<'reward' | 'redemption' | 'system' | 'security'>('system');

  if (!user?.isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  const totalGiftStock = giftCards.reduce((sum, g) => sum + g.stockCount, 0);
  const pendingRechargesCount = recharges.filter((r) => r.status === 'pending').length;
  const openFraudCount = fraudAlerts.filter((a) => a.status === 'open').length;
  const totalBudgetRemaining_x100000 = campaigns.reduce(
    (sum, c) => sum + Math.max(0, c.totalBudgetPoints_x100000 - c.issuedPoints_x100000),
    0
  );

  const navButtons: Array<{ id: AdminSection; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'users', label: '1. Users' },
    { id: 'quiz', label: '2. Quiz' },
    { id: 'games', label: 'Games' },
    { id: 'ads', label: '3. Reward Videos' },
    { id: 'checkin', label: '4. Check-in' },
    { id: 'referral', label: '5. Referrals' },
    { id: 'social', label: '6. Social Video' },
    { id: 'campaigns', label: '7. Campaigns' },
    { id: 'transactions', label: '8. Ledger' },
    { id: 'recharges', label: '9. Recharges' },
    { id: 'giftcards', label: '10-11. Gift Cards' },
    { id: 'fraud', label: '12. Fraud' },
    { id: 'reports', label: '13. Reports' },
    { id: 'notifications', label: '14. Audit & Alerts' },
    { id: 'settings', label: '15. Economy' },
    { id: 'leaderboard', label: '16. Leaderboard' },
    { id: 'live_tv', label: '17. Live TV' },
  ];

  const handleSaveSettings = async (e?: React.FormEvent, customNext?: AppSettings) => {
    if (e) e.preventDefault();
    const res = await adminSaveSettings(customNext ?? draftSettings);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const toggleSocialPlatform = (platform: SocialPlatform, field: 'enabled' | 'verificationSupported') => {
    setDraftSettings((prev) => ({
      ...prev,
      socialPlatforms: prev.socialPlatforms.map((p) =>
        p.platform === platform ? { ...p, [field]: !p[field] } : p
      ),
    }));
  };

  const handleToggleCampaign = async (key: keyof CampaignToggles) => {
    const nextSettings: AppSettings = {
      ...draftSettings,
      campaignToggles: {
        ...draftSettings.campaignToggles,
        [key]: !draftSettings.campaignToggles[key],
      },
    };
    setDraftSettings(nextSettings);
    await handleSaveSettings(undefined, nextSettings);
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const options = [qOpt0, qOpt1, qOpt2, qOpt3].map((s) => s.trim()).filter(Boolean);
    if (options.length < 2) {
      setFeedback({ ok: false, text: 'Provide at least 2 answer options.' });
      return;
    }
    const res = await adminAddQuizChallenge({
      categoryId: qCat,
      difficulty: qDiff,
      prompt: qPrompt.trim(),
      promptBn: qPromptBn.trim() || qPrompt.trim(),
      options,
      optionsBn: options,
      points_x100000: Math.max(1, toPointsX100000(Number(qPoints))),
      timeLimitSec: 25,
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#174EA6] mb-1">{t.admin.restrictedNotice}</p>
          <h2 className="text-2xl font-bold text-[#0B1F45]">{t.admin.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.admin.subtitle}</p>
        </div>

        {mode === 'firebase' && (
          <button
            type="button"
            onClick={async () => {
              const res = await adminSeedInitialData();
              setFeedback({ ok: res.ok, text: res.message });
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0B1F45] text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Database className="w-3.5 h-3.5" />
            Seed Initial Firestore Catalog
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-2xl p-4 border text-xs font-semibold space-y-3 ${
            feedback.ok
              ? 'bg-[#16A36A]/10 border-[#16A36A]/25 text-[#16A36A]'
              : 'bg-[#E34B5B]/10 border-[#E34B5B]/25 text-[#E34B5B]'
          }`}
        >
          <div>{feedback.text}</div>
          {!feedback.ok && feedback.text.includes('REAUTH_REQUIRED') && (
            <div className="pt-2 border-t border-[#E34B5B]/20 flex flex-wrap items-center gap-2 text-[#0B1F45]">
              <Lock className="w-3.5 h-3.5 text-[#E34B5B] shrink-0" />
              <input
                type="password"
                value={reauthPassword}
                onChange={(e) => setReauthPassword(e.target.value)}
                placeholder="Password (if using Email login)"
                className="h-9 px-3 rounded-lg bg-white border border-[#174EA6]/20 text-xs font-normal"
              />
              <button
                type="button"
                disabled={busyAction === 'reauth'}
                onClick={async () => {
                  const res = await reauthenticateAdmin(reauthPassword || undefined);
                  setReauthPassword('');
                  setFeedback({ ok: res.ok, text: res.message });
                }}
                className="h-9 px-3.5 rounded-lg bg-[#0B1F45] text-white text-xs font-semibold disabled:opacity-50"
              >
                {reauthPassword.trim() ? 'Confirm Password' : 'Re-authenticate with Google'}
              </button>
            </div>
          )}
        </div>
      )}

      {adminSessionAuthTime && (
        <div className="text-[11px] text-[#0B1F45]/55 flex items-center justify-between px-1">
          <span>
            Verified session auth_time: {new Date(adminSessionAuthTime * 1000).toLocaleString()}
          </span>
          <span>Single-owner admin session</span>
        </div>
      )}

      {/* Admin Module Switcher */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-white rounded-2xl border border-[#174EA6]/12">
        {navButtons.map((btn) => (
          <button
            key={btn.id}
            type="button"
            onClick={() => setSection(btn.id)}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              section === btn.id
                ? 'bg-[#0B1F45] text-white'
                : 'text-[#0B1F45]/70 hover:bg-[#EAF1FC]'
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* Overview KPIs + Points Breakdown by Reward Type */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glossy-navy-card rounded-2xl p-5 text-white">
              <div className="text-xs text-white/75 mb-1">Total Points Issued</div>
              <div className="text-2xl font-bold font-mono tabular-nums">
                {formatPointsX100000(adminAnalytics.totalIssuedPoints_x100000)} pts
              </div>
              <div className="text-[11px] text-white/70 mt-1">All verified ledger credits</div>
            </div>
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Open Fraud Alerts</div>
              <div className="text-2xl font-bold text-[#E34B5B] tabular-nums">{openFraudCount}</div>
            </div>
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Pending Recharges</div>
              <div className="text-2xl font-bold text-[#F5A623] tabular-nums">{pendingRechargesCount}</div>
            </div>
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Gift Card Stock</div>
              <div className="text-2xl font-bold text-[#0B1F45] tabular-nums">{totalGiftStock}</div>
            </div>
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Campaign Budget Left</div>
              <div className="text-xl font-bold text-[#16A36A] font-mono tabular-nums">
                {formatPointsX100000(totalBudgetRemaining_x100000)} pts
              </div>
            </div>
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Reward Ad Provider</div>
              <div className="text-sm font-bold text-[#0B1F45]/80 mt-1">
                {settings.adProviderConfigured ? settings.adProviderName : 'No Provider Connected'}
              </div>
            </div>
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Verified Referrals</div>
              <div className="text-xl font-bold text-[#174EA6] tabular-nums">
                {referrals.filter((r) => r.status === 'rewarded').length} / {referrals.length}
              </div>
            </div>
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Conversion Rate</div>
              <div className="text-xl font-bold text-[#174EA6] tabular-nums">
                100 pts = {formatBdtAmount(resolveEffectiveBdtPer100Pts(settings.conversionRateBdtPer100Pts), true)}
              </div>
              <div className="text-[11px] text-[#0B1F45]/55 mt-0.5 tabular-nums">
                1 pt = ৳{(resolveEffectiveBdtPer100Pts(settings.conversionRateBdtPer100Pts) / 100).toFixed(3)}
              </div>
            </div>
          </div>

          <div className="glass-surface rounded-3xl p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0B1F45]">Points Issued Breakdown by Reward Type</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {BREAKDOWN_LABELS.map((item) => {
                const value_x100000 = adminAnalytics.breakdown_x100000[item.key] || 0;
                return (
                  <div key={item.key} className="rounded-2xl bg-white border border-[#174EA6]/12 p-4 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[#0B1F45]">{item.label}</div>
                      <div className="text-[11px] font-mono text-[#0B1F45]/55">{item.key}</div>
                    </div>
                    <div className="text-base font-mono font-bold text-[#174EA6] tabular-nums">
                      {formatPointsX100000(value_x100000)} pts
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 1. User Management & Wallet Adjustment */}
      {section === 'users' && (
        <div className="space-y-6">
          <div className="glass-surface rounded-3xl p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-[#0B1F45]">
                User Wallet Adjustment (Audited Ledger · Enter Points)
              </h3>
              <p className="text-xs text-[#0B1F45]/60 mt-0.5 tabular-nums">
                Equivalent value: {formatPointsX100000AsBdt(toPointsX100000(Math.abs(adjDelta)), settings.conversionRateBdtPer100Pts, true)}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                type="text"
                value={adjUid}
                onChange={(e) => setAdjUid(e.target.value)}
                placeholder="Target UID"
                className="h-11 px-3.5 rounded-xl bg-white border border-[#174EA6]/15 text-xs font-mono"
              />
              <input
                type="number"
                step="0.001"
                value={adjDelta}
                onChange={(e) => setAdjDelta(Number(e.target.value))}
                className="h-11 px-3.5 rounded-xl bg-white border border-[#174EA6]/15 text-xs font-mono"
              />
              <input
                type="text"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="Audit reason"
                className="h-11 px-3.5 rounded-xl bg-white border border-[#174EA6]/15 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await adminAdjustUserPoints(adjUid, toPointsX100000(adjDelta), adjReason);
                  setFeedback({ ok: res.ok, text: res.message });
                }}
                className="h-11 rounded-xl glossy-primary-btn text-white text-xs font-semibold"
              >
                Apply Ledger Adjustment
              </button>
            </div>
          </div>

          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
              Registered Accounts ({adminUsersList.length})
            </div>
            {adminUsersList.length === 0 ? (
              <div className="p-6 text-xs text-[#0B1F45]/60">
                No registered user records loaded yet.
              </div>
            ) : (
              <div className="divide-y divide-[#174EA6]/8">
                {adminUsersList.map((u) => (
                  <div
                    key={u.uid}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#0B1F45]">
                        {u.displayName} · <span className="font-mono text-[#174EA6]">{u.referralCode}</span>
                      </div>
                      <div className="font-mono text-[#0B1F45]/60 mt-0.5">
                        {u.uid} · {u.email} · Status: <span className="font-bold uppercase">{u.status}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setAdjUid(u.uid);
                          setNotifUserId(u.uid);
                        }}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-[#EAF1FC] text-[#174EA6] font-semibold"
                      >
                        Select UID
                      </button>
                      {(['active', 'flagged', 'suspended'] as const).map((nextStatus) => (
                        <button
                          key={nextStatus}
                          type="button"
                          disabled={u.status === nextStatus}
                          onClick={async () => {
                            const res = await adminUpdateUserStatus(u.uid, nextStatus);
                            setFeedback({ ok: res.ok, text: res.message });
                          }}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg border font-semibold capitalize disabled:opacity-40 ${
                            nextStatus === 'suspended'
                              ? 'border-[#E34B5B]/30 text-[#E34B5B]'
                              : nextStatus === 'flagged'
                                ? 'border-[#F5A623]/40 text-[#b46900]'
                                : 'border-[#16A36A]/30 text-[#16A36A]'
                          }`}
                        >
                          {nextStatus}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Quiz Management + Quiz Attempts */}
      {section === 'quiz' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form onSubmit={handleAddQuestion} className="lg:col-span-5 glass-surface rounded-3xl p-6 space-y-3">
              <h3 className="text-base font-bold text-[#0B1F45]">Add Quiz Question</h3>
              <select
                value={qCat}
                onChange={(e) => setQCat(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 text-xs"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={qDiff}
                  onChange={(e) => setQDiff(e.target.value as QuizDifficulty)}
                  className="h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 text-xs"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
                <input
                  type="number"
                  step="0.001"
                  value={qPoints}
                  onChange={(e) => setQPoints(Number(e.target.value))}
                  min={0.001}
                  max={50}
                  className="h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 text-xs font-mono"
                />
              </div>
              <input
                type="text"
                required
                value={qPrompt}
                onChange={(e) => setQPrompt(e.target.value)}
                placeholder="Question prompt (English)"
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 text-xs"
              />
              <input
                type="text"
                value={qPromptBn}
                onChange={(e) => setQPromptBn(e.target.value)}
                placeholder="Question prompt (Bangla optional)"
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={qOpt0}
                  onChange={(e) => setQOpt0(e.target.value)}
                  placeholder="Option 1"
                  className="h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 text-xs"
                />
                <input
                  type="text"
                  required
                  value={qOpt1}
                  onChange={(e) => setQOpt1(e.target.value)}
                  placeholder="Option 2"
                  className="h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 text-xs"
                />
                <input
                  type="text"
                  value={qOpt2}
                  onChange={(e) => setQOpt2(e.target.value)}
                  placeholder="Option 3"
                  className="h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 text-xs"
                />
                <input
                  type="text"
                  value={qOpt3}
                  onChange={(e) => setQOpt3(e.target.value)}
                  placeholder="Option 4"
                  className="h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 text-xs"
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0B1F45]/70">Correct Answer Index:</span>
                <select
                  value={qCorrect}
                  onChange={(e) => setQCorrect(Number(e.target.value))}
                  className="h-9 px-3 rounded-lg bg-white border border-[#174EA6]/15"
                >
                  <option value={0}>Option 1</option>
                  <option value={1}>Option 2</option>
                  <option value={2}>Option 3</option>
                  <option value={3}>Option 4</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full h-11 rounded-xl glossy-primary-btn text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Save Question
              </button>
            </form>

            <div className="lg:col-span-7 glass-surface rounded-3xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
                Active Quiz Questions ({challenges.length})
              </div>
              <div className="divide-y divide-[#174EA6]/8 max-h-[420px] overflow-y-auto">
                {challenges.map((c) => (
                  <div key={c.id} className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-[#0B1F45]">{c.prompt}</div>
                      <div className="text-[#0B1F45]/55">
                        {c.difficulty} · +{formatPointsX100000(c.points_x100000)} pts · {c.timeLimitSec}s
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminDeleteQuizChallenge(c.id);
                        setFeedback({ ok: res.ok, text: res.message });
                      }}
                      className="min-w-[36px] min-h-[36px] rounded-lg text-[#E34B5B] hover:bg-[#E34B5B]/10 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
              Quiz Reward Attempt Records ({quizAttempts.length})
            </div>
            <div className="divide-y divide-[#174EA6]/8">
              {quizAttempts.length === 0 ? (
                <div className="p-6 text-xs text-[#0B1F45]/60">No quiz attempts recorded.</div>
              ) : (
                quizAttempts.map((a) => (
                  <div key={a.attemptId} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-[#0B1F45]">{a.questionPrompt}</div>
                      <div className="font-mono text-[#0B1F45]/55">
                        {a.attemptId} · UID {a.userId} · {new Date(a.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <span className={`font-mono font-bold tabular-nums ${a.isCorrect ? 'text-[#16A36A]' : 'text-[#E34B5B]'}`}>
                      {a.isCorrect ? `+${formatPointsX100000(a.pointsAwarded_x100000)} pts` : '0 pts'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Games Arcade Management */}
      {section === 'games' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await adminUpdateGameSettings(draftGameSettings);
              setFeedback({ ok: res.ok, text: res.message });
            }}
            className="glass-surface rounded-3xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1F45]">
                  Games Arcade Reward &amp; Advertisement Controls
                </h3>
                <p className="text-xs text-[#0B1F45]/60 mt-0.5">
                  Confirmed rate: 0.025 pts/active minute · Max 500 minutes (12.50 pts) per Asia/Dhaka day.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setDraftGameSettings((prev) => ({
                      ...prev,
                      rewardEnabled: !prev.rewardEnabled,
                    }))
                  }
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-xl font-semibold border ${
                    draftGameSettings.rewardEnabled
                      ? 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25'
                      : 'bg-[#E34B5B]/10 text-[#E34B5B] border-[#E34B5B]/25'
                  }`}
                >
                  Rewards: {draftGameSettings.rewardEnabled ? 'Enabled' : 'Paused'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraftGameSettings((prev) => ({
                      ...prev,
                      advertisementEnabled: !prev.advertisementEnabled,
                    }))
                  }
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-xl font-semibold border ${
                    draftGameSettings.advertisementEnabled
                      ? 'bg-[#2878F0]/10 text-[#174EA6] border-[#2878F0]/30'
                      : 'bg-white text-[#0B1F45]/65 border-[#174EA6]/15'
                  }`}
                >
                  Games Ads: {draftGameSettings.advertisementEnabled ? 'Enabled' : 'Disabled (Default)'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">
                  Points per Active Minute (pts)
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={fromPointsX100000(draftGameSettings.rewardPerActiveMinute_x100000)}
                  onChange={(e) => {
                    const rewardPerMin = toPointsX100000(Number(e.target.value));
                    setDraftGameSettings((prev) => ({
                      ...prev,
                      rewardPerActiveMinute_x100000: rewardPerMin,
                      dailyMaxPoints_x100000: rewardPerMin * prev.dailyActiveLimitMinutes,
                    }));
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
                <div className="text-[11px] text-[#0B1F45]/55 mt-1 tabular-nums">
                  ≈ ৳{pointsX100000ToBdtExact(draftGameSettings.rewardPerActiveMinute_x100000, settings.conversionRateBdtPer100Pts).toFixed(6)} / min
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">
                  Daily Active Limit (Minutes / Dhaka Day)
                </label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  max="1440"
                  value={draftGameSettings.dailyActiveLimitMinutes}
                  onChange={(e) => {
                    const mins = Math.max(1, Math.trunc(Number(e.target.value) || 500));
                    setDraftGameSettings((prev) => ({
                      ...prev,
                      dailyActiveLimitMinutes: mins,
                      dailyActiveLimitSeconds: mins * 60,
                      dailyMaxPoints_x100000: prev.rewardPerActiveMinute_x100000 * mins,
                    }));
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
                <div className="text-[11px] text-[#0B1F45]/55 mt-1 tabular-nums">
                  Daily Cap: {formatPointsX100000(draftGameSettings.rewardPerActiveMinute_x100000 * draftGameSettings.dailyActiveLimitMinutes)} pts (৳
                  {pointsX100000ToBdtExact(
                    draftGameSettings.rewardPerActiveMinute_x100000 * draftGameSettings.dailyActiveLimitMinutes,
                    settings.conversionRateBdtPer100Pts
                  ).toFixed(4)}
                  )
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">
                  Games Ad Slot Label (0 pts)
                </label>
                <input
                  type="text"
                  value={draftGameSettings.adProviderLabel || ''}
                  onChange={(e) =>
                    setDraftGameSettings((prev) => ({
                      ...prev,
                      adProviderLabel: e.target.value,
                    }))
                  }
                  placeholder="Rewardly Games Sponsor Slot"
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15"
                />
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[42px] px-6 py-2 rounded-xl glossy-primary-btn text-white text-xs font-semibold"
            >
              Save Games Settings
            </button>
          </form>

          {/* Game Catalog Controls */}
          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
              Games Catalog ({gamesCatalog.length})
            </div>
            <div className="divide-y divide-[#174EA6]/8">
              {gamesCatalog.map((game) => (
                <div
                  key={game.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#0B1F45]">
                      {game.title} <span className="font-mono text-[#174EA6]">({game.slug})</span>
                    </div>
                    <div className="text-[#0B1F45]/60 mt-0.5">
                      {game.category} · Status:{' '}
                      <span className="font-semibold uppercase">{game.status}</span> ·{' '}
                      {game.active ? 'Visible' : 'Hidden'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminUpsertGameCatalog({
                          ...game,
                          status: game.status === 'playable' ? 'coming_soon' : 'playable',
                        });
                        setFeedback({ ok: res.ok, text: res.message });
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-[#EAF1FC] text-[#174EA6] font-semibold"
                    >
                      Set {game.status === 'playable' ? 'Coming Soon' : 'Playable'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminUpsertGameCatalog({
                          ...game,
                          active: !game.active,
                        });
                        setFeedback({ ok: res.ok, text: res.message });
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-lg border border-[#174EA6]/20 font-semibold"
                    >
                      {game.active ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-surface rounded-3xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
                Active &amp; Recent Game Sessions ({adminGameSessions.length})
              </div>
              {adminGameSessions.length === 0 ? (
                <div className="p-6 text-xs text-[#0B1F45]/60">No game sessions recorded yet.</div>
              ) : (
                <div className="divide-y divide-[#174EA6]/8 max-h-[360px] overflow-y-auto">
                  {adminGameSessions.map((gs) => (
                    <div key={gs.sessionId} className="px-6 py-3.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-[#0B1F45]">
                          {gs.gameId} · {gs.status.toUpperCase()} · {gs.dhakaDate}
                        </div>
                        <div className="font-mono text-[#0B1F45]/55">
                          UID {gs.userId} · {gs.verifiedActiveSeconds}s · {gs.awardedMinutes} min · Moves {gs.moveCount} · Best {gs.bestScore}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-[#16A36A] tabular-nums shrink-0">
                        +{formatPointsX100000(gs.awardedPoints_x100000)} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="glass-surface rounded-3xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
                Game Active-Minute Ledger ({gameLedger.length})
              </div>
              {gameLedger.length === 0 ? (
                <div className="p-6 text-xs text-[#0B1F45]/60">No game minute rewards credited yet.</div>
              ) : (
                <div className="divide-y divide-[#174EA6]/8 max-h-[360px] overflow-y-auto">
                  {gameLedger.map((gl) => (
                    <div key={gl.ledgerId} className="px-6 py-3.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-[#0B1F45]">
                          {gl.gameId} · +{gl.minutesAwarded} min · {gl.dhakaDate}
                        </div>
                        <div className="font-mono text-[#0B1F45]/55">
                          {gl.transactionId} · UID {gl.userId}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-[#16A36A] tabular-nums shrink-0">
                        +{formatPointsX100000(gl.pointsAwarded_x100000)} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3, 4, 5, 15: Reward Videos, Check-in, Referrals, Economy Settings */}
      {(section === 'ads' || section === 'checkin' || section === 'referral' || section === 'settings') && (
        <div className="space-y-6">
          <form onSubmit={(e) => handleSaveSettings(e)} className="glass-surface rounded-3xl p-6 space-y-5">
            <h3 className="text-base font-bold text-[#0B1F45]">
              Server-Validated Reward Rates &amp; Economy Parameters
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Quiz Correct (pts)</label>
                <input
                  type="number"
                  step="0.001"
                  value={fromPointsX100000(draftSettings.quizPointsPerCorrect_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      quizPointsPerCorrect_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Daily Quiz Limit</label>
                <input
                  type="number"
                  value={draftSettings.dailyQuizLimit}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, dailyQuizLimit: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Reward Video (pts/video)</label>
                <input
                  type="number"
                  step="0.01"
                  value={fromPointsX100000(draftSettings.adPointsPerCompletion_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      adPointsPerCompletion_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Daily Video Ad Limit</label>
                <input
                  type="number"
                  value={draftSettings.dailyAdLimit}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, dailyAdLimit: Number(e.target.value) })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Daily Video Max (pts)</label>
                <input
                  type="number"
                  step="0.01"
                  value={fromPointsX100000(draftSettings.adDailyMaxPoints_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      adDailyMaxPoints_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Referral Bonus (pts)</label>
                <input
                  type="number"
                  step="0.01"
                  value={fromPointsX100000(draftSettings.referralRewardPoints_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      referralRewardPoints_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Referral Threshold (pts)</label>
                <input
                  type="number"
                  step="1"
                  value={fromPointsX100000(draftSettings.referralQualificationThreshold_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      referralQualificationThreshold_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Social Video (pts / 500 views)</label>
                <input
                  type="number"
                  step="0.01"
                  value={fromPointsX100000(draftSettings.socialPointsPer500Views_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      socialPointsPer500Views_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Daily Check-in (pts)</label>
                <input
                  type="number"
                  step="0.01"
                  value={fromPointsX100000(draftSettings.checkinDailyPoints_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      checkinDailyPoints_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Weekly Check-in Bonus (pts)</label>
                <input
                  type="number"
                  step="0.01"
                  value={fromPointsX100000(draftSettings.checkinWeeklyBonus_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      checkinWeeklyBonus_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Monthly Check-in Bonus (pts)</label>
                <input
                  type="number"
                  step="0.01"
                  value={fromPointsX100000(draftSettings.checkinMonthlyBonus_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      checkinMonthlyBonus_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Min Redemption (pts)</label>
                <input
                  type="number"
                  value={fromPointsX100000(draftSettings.minRedemptionPoints_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      minRedemptionPoints_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">Daily Earn Cap (pts)</label>
                <input
                  type="number"
                  value={fromPointsX100000(draftSettings.dailyEarnCapPoints_x100000)}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      dailyEarnCapPoints_x100000: toPointsX100000(Number(e.target.value)),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0B1F45]/75 mb-1">BDT per 100 Points</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={draftSettings.conversionRateBdtPer100Pts}
                  onChange={(e) =>
                    setDraftSettings({
                      ...draftSettings,
                      conversionRateBdtPer100Pts: Number(e.target.value),
                    })
                  }
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
                />
                <div className="text-[11px] text-[#0B1F45]/55 mt-1 tabular-nums">
                  100 pts = {formatBdtAmount(draftSettings.conversionRateBdtPer100Pts || 0.5, true)} · 10,000 pts ={' '}
                  {formatBdtAmount((draftSettings.conversionRateBdtPer100Pts || 0.5) * 100, true)}
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[42px] px-6 py-2 rounded-xl glossy-primary-btn text-white text-xs font-semibold"
            >
              Save Settings &amp; Write Audit Log
            </button>
          </form>

          {section === 'ads' && (
            <div className="glass-surface rounded-3xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
                Verified Reward Video Completion Records ({adRewardRecords.length})
              </div>
              <div className="divide-y divide-[#174EA6]/8">
                {adRewardRecords.length === 0 ? (
                  <div className="p-6 text-xs text-[#0B1F45]/60">No verified SSV ad completion records yet.</div>
                ) : (
                  adRewardRecords.map((rec) => (
                    <div key={rec.recordId} className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs">
                      <div>
                        <div className="font-semibold text-[#0B1F45]">
                          {rec.provider} · {rec.placementId} · UID {rec.userId}
                        </div>
                        <div className="font-mono text-[#0B1F45]/55">
                          {rec.providerTransactionId} · {rec.dhakaDate}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-[#16A36A] tabular-nums">
                        +{formatPointsX100000(rec.rewardPoints_x100000)} pts ({rec.status})
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {section === 'referral' && (
            <div className="glass-surface rounded-3xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
                Referral Qualification &amp; Bonus Records ({referrals.length})
              </div>
              <div className="divide-y divide-[#174EA6]/8">
                {referrals.length === 0 ? (
                  <div className="p-6 text-xs text-[#0B1F45]/60">No referral records yet.</div>
                ) : (
                  referrals.map((r) => (
                    <div key={r.referralId} className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs">
                      <div>
                        <div className="font-semibold text-[#0B1F45]">
                          {r.referredName} ({r.referredEmailMasked}) · Code {r.referralCode}
                        </div>
                        <div className="text-[#0B1F45]/55">
                          Qualifying: {formatPointsX100000(r.qualifyingPoints_x100000)} /{' '}
                          {formatPointsX100000(r.qualificationThreshold_x100000)} pts · {r.qualificationReason}
                        </div>
                      </div>
                      <span className="font-mono font-bold uppercase text-[#174EA6] shrink-0">
                        {r.status} · {r.status === 'rewarded' ? `+${formatPointsX100000(r.rewardPoints_x100000)} pts` : '0 pts'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6. Social Video Platform Controls & Automated View Verification Records (Zero Manual Approval Workflow) */}
      {section === 'social' && (
        <div className="space-y-6">
          <div className="glass-surface rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1F45]">Social Video Platform Controls</h3>
                <p className="text-xs text-[#0B1F45]/60">
                  Automated API verification only (30 pts per 500 eligible views). No manual admin approval workflow.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSaveSettings()}
                className="min-h-[38px] px-4 py-1.5 rounded-xl glossy-primary-btn text-white text-xs font-semibold"
              >
                Save Platform Rules
              </button>
            </div>
            <div className="divide-y divide-[#174EA6]/10">
              {draftSettings.socialPlatforms.map((p) => (
                <div key={p.platform} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                  <div className="max-w-xl">
                    <div className="font-bold text-sm text-[#0B1F45]">{p.label}</div>
                    <p className="text-[#0B1F45]/65 mt-0.5">{p.policySummary}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleSocialPlatform(p.platform, 'enabled')}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl font-semibold border ${
                        p.enabled
                          ? 'bg-[#16A36A]/10 text-[#16A36A] border-[#16A36A]/25'
                          : 'bg-[#E34B5B]/10 text-[#E34B5B] border-[#E34B5B]/25'
                      }`}
                    >
                      {p.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSocialPlatform(p.platform, 'verificationSupported')}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl font-semibold border ${
                        p.verificationSupported
                          ? 'bg-[#EAF1FC] text-[#174EA6] border-[#174EA6]/25'
                          : 'bg-white text-[#0B1F45]/60 border-[#174EA6]/15'
                      }`}
                    >
                      {p.verificationSupported ? 'Verification On' : 'Preview Only'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
              Social Video Submissions &amp; Verified Snapshots ({socialVideos.length} videos · {socialSnapshots.length} snapshots)
            </div>
            <div className="divide-y divide-[#174EA6]/8">
              {socialVideos.map((v) => (
                <div key={v.submissionId} className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-[#0B1F45]">
                      {v.platform.toUpperCase()} · {v.title} ({v.videoId})
                    </div>
                    <div className="font-mono text-[#0B1F45]/55">
                      UID {v.userId} · Views: {v.verifiedViews.toLocaleString()} · Milestones: {v.rewardedMilestones} · Remainder: {v.remainderViews} · Mode: {v.verificationMode}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-[#16A36A] tabular-nums shrink-0">
                    +{formatPointsX100000(v.pointsEarned_x100000)} pts
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 7. Campaigns + Individual Enable/Disable Toggles */}
      {section === 'campaigns' && (
        <div className="space-y-6">
          <div className="glass-surface rounded-3xl p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0B1F45]">Individual Reward Campaign Toggles</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {(
                [
                  { key: 'quiz', label: 'Quiz Challenge' },
                  { key: 'games', label: 'Games Arcade' },
                  { key: 'ads', label: 'Reward Video Ads' },
                  { key: 'referral', label: 'Referral Rewards' },
                  { key: 'social', label: 'Social Video Sharing' },
                  { key: 'checkin', label: 'Daily Check-in' },
                ] as const
              ).map((item) => {
                const enabled = draftSettings.campaignToggles[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleToggleCampaign(item.key)}
                    className={`p-4 rounded-2xl border text-left transition-all ${
                      enabled
                        ? 'bg-[#16A36A]/10 border-[#16A36A]/30 text-[#0B1F45]'
                        : 'bg-[#E34B5B]/10 border-[#E34B5B]/30 text-[#0B1F45]'
                    }`}
                  >
                    <div className="font-bold mb-1">{item.label}</div>
                    <div className={`font-semibold ${enabled ? 'text-[#16A36A]' : 'text-[#E34B5B]'}`}>
                      {enabled ? 'Enabled (Click to Pause)' : 'Disabled (Click to Enable)'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
              Budget-Capped Reward Campaigns
            </div>
            <div className="divide-y divide-[#174EA6]/8">
              {campaigns.map((c) => (
                <div key={c.id} className="px-6 py-4 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-[#0B1F45]">{c.title}</div>
                    <div className="text-[#0B1F45]/60 capitalize">{c.type} campaign</div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="font-bold text-[#174EA6]">
                      {formatPointsX100000(c.issuedPoints_x100000)} / {formatPointsX100000(c.totalBudgetPoints_x100000)} pts
                    </div>
                    <div className={draftSettings.campaignToggles[c.type] ? 'text-[#16A36A]' : 'text-[#E34B5B]'}>
                      {draftSettings.campaignToggles[c.type] ? 'Active' : 'Paused'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 8 & 13: Ledger & Reports */}
      {(section === 'transactions' || section === 'reports') && (
        <div className="glass-surface rounded-3xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
            Platform Transaction Audit ({transactions.length} recent records)
          </div>
          <div className="divide-y divide-[#174EA6]/8">
            {transactions.map((tx) => (
              <div key={tx.transactionId} className="px-6 py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-bold mr-2">{tx.transactionId}</span>
                  <span className="font-mono text-[#174EA6] mr-2">[{tx.type}]</span>
                  <span>{tx.description}</span>
                </div>
                <span className="font-mono font-bold tabular-nums">
                  {formatPointsX100000(tx.points_x100000, { signed: true })} pts ({tx.status})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 9. Recharge Management */}
      {section === 'recharges' && (
        <div className="glass-surface rounded-3xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
            Mobile Recharge Fulfillment Queue
          </div>
          <div className="divide-y divide-[#174EA6]/8">
            {recharges.map((r) => (
              <div key={r.requestId} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-bold text-[#0B1F45]">
                    {r.operator} · ৳{r.amountBdt} ({r.phoneNumber})
                  </div>
                  <div className="font-mono text-[#0B1F45]/60">
                    {r.requestId} · {formatPointsX100000(r.pointsRequired_x100000)} pts · Status: {r.status}
                  </div>
                </div>
                {r.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminProcessRecharge(r.requestId, 'completed');
                        setFeedback({ ok: res.ok, text: res.message });
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#16A36A] text-white font-semibold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Fulfilled
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminProcessRecharge(r.requestId, 'rejected');
                        setFeedback({ ok: res.ok, text: res.message });
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#E34B5B] text-white font-semibold inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject &amp; Refund
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 10-11. Gift Card Inventory & Orders */}
      {section === 'giftcards' && (
        <div className="space-y-6">
          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
              Gift Card Inventory Control
            </div>
            <div className="divide-y divide-[#174EA6]/8">
              {giftCards.map((g) => (
                <div key={g.id} className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-bold text-[#0B1F45]">{g.title}</div>
                    <div className="text-[#0B1F45]/60">
                      {g.category} · {formatPointsX100000(g.pointsRequired_x100000)} pts · Stock: {g.stockCount}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminUpdateGiftCardStock(g.id, g.stockCount + 5, g.pointsRequired_x100000, g.active);
                        setFeedback({ ok: res.ok, text: res.message });
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#EAF1FC] text-[#174EA6] font-semibold"
                    >
                      +5 Stock
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminUpdateGiftCardStock(g.id, g.stockCount, g.pointsRequired_x100000, !g.active);
                        setFeedback({ ok: res.ok, text: res.message });
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#174EA6]/20 font-semibold"
                    >
                      {g.active ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
              Gift Card Redemption Orders ({giftRedemptions.length})
            </div>
            <div className="divide-y divide-[#174EA6]/8">
              {giftRedemptions.map((order) => (
                <div key={order.redemptionId} className="px-6 py-4 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-bold text-[#0B1F45]">{order.title}</div>
                    <div className="font-mono text-[#0B1F45]/60">
                      {order.redemptionId} · {order.status}
                    </div>
                  </div>
                  {order.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await adminProcessGiftRedemption(order.redemptionId, 'fulfilled');
                          setFeedback({ ok: res.ok, text: res.message });
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#16A36A] text-white font-semibold"
                      >
                        Mark Fulfilled
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 12. Fraud Monitoring */}
      {section === 'fraud' && (
        <div className="glass-surface rounded-3xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
            Automated Fraud &amp; Regression Alerts
          </div>
          <div className="divide-y divide-[#174EA6]/8">
            {fraudAlerts.map((a) => (
              <div key={a.alertId} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-bold text-[#0B1F45]">
                    {a.alertId} · {a.alertType} ({a.severity.toUpperCase()})
                  </div>
                  <div className="text-[#0B1F45]/70 mt-0.5">{a.details}</div>
                </div>
                {a.status === 'open' ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => adminResolveFraudAlert(a.alertId, 'resolved')}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0B1F45] text-white font-semibold"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => adminResolveFraudAlert(a.alertId, 'dismissed')}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#174EA6]/20 font-semibold"
                    >
                      Dismiss
                    </button>
                  </div>
                ) : (
                  <span className="font-semibold capitalize text-[#16A36A]">{a.status}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 14. Notifications & Admin Audit Logs */}
      {section === 'notifications' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await adminSendNotification({
                userId: notifUserId.trim(),
                title: notifTitle.trim(),
                body: notifBody.trim(),
                type: notifType,
              });
              setFeedback({ ok: res.ok, text: res.message });
              if (res.ok) {
                setNotifTitle('');
                setNotifBody('');
              }
            }}
            className="glass-surface rounded-3xl p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[#0B1F45]">Send User Notification</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="text"
                required
                value={notifUserId}
                onChange={(e) => setNotifUserId(e.target.value)}
                placeholder="Target UID"
                className="h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
              />
              <input
                type="text"
                required
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder="Notification title"
                className="h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15"
              />
              <select
                value={notifType}
                onChange={(e) =>
                  setNotifType(e.target.value as 'reward' | 'redemption' | 'system' | 'security')
                }
                className="h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15"
              >
                <option value="system">System</option>
                <option value="reward">Reward</option>
                <option value="redemption">Redemption</option>
                <option value="security">Security</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 text-xs">
              <input
                type="text"
                required
                value={notifBody}
                onChange={(e) => setNotifBody(e.target.value)}
                placeholder="Notification message"
                className="flex-1 h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15"
              />
              <button
                type="submit"
                className="h-10 px-5 rounded-xl glossy-primary-btn text-white font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                Send Alert
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-surface rounded-3xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
                Admin Activity Audit Log
              </div>
              <div className="divide-y divide-[#174EA6]/8">
                {auditLogs.map((log) => (
                  <div key={log.logId} className="px-6 py-3.5 text-xs">
                    <div className="font-bold text-[#0B1F45]">
                      {log.action} · {log.targetPath}
                    </div>
                    <div className="text-[#0B1F45]/65 mt-0.5">{log.summary}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-surface rounded-3xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
                User Notification Feed ({notifications.length})
              </div>
              <div className="divide-y divide-[#174EA6]/8">
                {notifications.map((n) => (
                  <div key={n.notificationId} className="px-6 py-3.5 text-xs">
                    <div className="font-bold text-[#0B1F45]">{n.title}</div>
                    <div className="text-[#0B1F45]/65 mt-0.5">{n.body}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 16. Leaderboard Management */}
      {section === 'leaderboard' && (
        <div className="space-y-6">
          <div className="glass-surface rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-[#0B1F45]">Weekly Leaderboard Management</h3>
              <p className="text-xs text-[#0B1F45]/65 mt-1">
                Live Firestore snapshot (`leaderboards/weekly`). Automated season rollover &amp; manual rank pinning tools are scheduled (Coming Soon).
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-[#EAF1FC] text-[#174EA6] text-xs font-semibold whitespace-nowrap self-start sm:self-center">
              Coming Soon: Season Controls
            </span>
          </div>

          <div className="glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#174EA6]/10 font-bold text-sm text-[#0B1F45]">
              Current Weekly Top Earners ({leaderboard.length})
            </div>
            <div className="divide-y divide-[#174EA6]/8">
              {leaderboard.length === 0 ? (
                <div className="px-6 py-6 text-xs text-[#0B1F45]/60">No leaderboard entries loaded yet.</div>
              ) : (
                leaderboard.map((entry) => (
                  <div key={`${entry.rank}-${entry.displayName}`} className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs">
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg bg-[#EAF1FC] text-[#174EA6] font-bold flex items-center justify-center tabular-nums">
                        #{entry.rank}
                      </span>
                      <div>
                        <div className="font-bold text-[#0B1F45]">{entry.displayName}</div>
                        <div className="text-[#0B1F45]/60">{entry.country} · {entry.quizzesWon} quizzes won</div>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-[#174EA6]">{formatPointsX100000(entry.points_x100000)} pts</div>
                      <div className="text-[#0B1F45]/60">
                        {formatPointsX100000AsBdt(entry.points_x100000, resolveEffectiveBdtPer100Pts(settings.conversionRateBdtPer100Pts), true)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 17. Rewardly Live TV Management */}
      {section === 'live_tv' && <AdminLiveTvPanel onFeedback={setFeedback} />}
    </div>
  );
};
