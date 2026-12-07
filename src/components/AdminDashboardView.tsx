import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Plus,
  Shield,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { AppSettings, QuizDifficulty, SocialPlatform } from '../types/rewards';

type AdminSection =
  | 'overview'
  | 'users'
  | 'quiz'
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
  | 'settings';

export const AdminDashboardView: React.FC = () => {
  const { t } = useLanguage();
  const {
    mode,
    user,
    wallet,
    settings,
    categories,
    challenges,
    transactions,
    recharges,
    giftCards,
    giftRedemptions,
    campaigns,
    fraudAlerts,
    auditLogs,
    notifications,
    adminSaveSettings,
    adminAddQuizChallenge,
    adminDeleteQuizChallenge,
    adminProcessRecharge,
    adminProcessGiftRedemption,
    adminUpdateGiftCardStock,
    adminAdjustUserPoints,
    adminResolveFraudAlert,
    adminSeedInitialData,
  } = useRewards();

  const [section, setSection] = useState<AdminSection>('overview');
  const [draftSettings, setDraftSettings] = useState<AppSettings>(settings);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Quiz Creator state
  const [qPrompt, setQPrompt] = useState('');
  const [qPromptBn, setQPromptBn] = useState('');
  const [qCat, setQCat] = useState(categories[0]?.id || 'cat_bd_general');
  const [qDiff, setQDiff] = useState<QuizDifficulty>('medium');
  const [qPoints, setQPoints] = useState(30);
  const [qOpt0, setQOpt0] = useState('');
  const [qOpt1, setQOpt1] = useState('');
  const [qOpt2, setQOpt2] = useState('');
  const [qOpt3, setQOpt3] = useState('');
  const [qCorrect, setQCorrect] = useState(0);

  // Wallet Adjustment state
  const [adjUid, setAdjUid] = useState(user?.uid || '');
  const [adjDelta, setAdjDelta] = useState(50);
  const [adjReason, setAdjReason] = useState('Campaign bonus adjustment');

  if (!user?.isAdmin) {
    return (
      <div className="glass-surface rounded-3xl p-10 text-center max-w-lg mx-auto my-8">
        <Shield className="w-10 h-10 text-[#E34B5B] mx-auto mb-3" />
        <h2 className="text-xl font-bold text-[#0B1F45] mb-2">Admin Access Restricted</h2>
        <p className="text-sm text-[#0B1F45]/65">
          Only verified Admin accounts registered in Firestore `admin_users` or bootstrapped via Firebase Auth can access the Admin Panel.
        </p>
      </div>
    );
  }

  const totalGiftStock = giftCards.reduce((sum, g) => sum + g.stockCount, 0);
  const pendingRechargesCount = recharges.filter((r) => r.status === 'pending').length;
  const openFraudCount = fraudAlerts.filter((a) => a.status === 'open').length;
  const totalBudgetRemaining = campaigns.reduce(
    (sum, c) => sum + Math.max(0, c.totalBudgetPoints - c.issuedPoints),
    0
  );

  const navButtons: Array<{ id: AdminSection; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'users', label: '1. Users' },
    { id: 'quiz', label: '2. Quiz' },
    { id: 'ads', label: '3. Ads' },
    { id: 'checkin', label: '4. Check-in' },
    { id: 'referral', label: '5. Referral' },
    { id: 'social', label: '6. Social Video' },
    { id: 'campaigns', label: '7. Campaigns' },
    { id: 'transactions', label: '8. Ledger' },
    { id: 'recharges', label: '9. Recharges' },
    { id: 'giftcards', label: '10-11. Gift Cards' },
    { id: 'fraud', label: '12. Fraud' },
    { id: 'reports', label: '13. Reports' },
    { id: 'notifications', label: '14. Audit & Alerts' },
    { id: 'settings', label: '15. Economy' },
  ];

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const res = await adminSaveSettings(draftSettings);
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
      points: Number(qPoints),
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
          className={`rounded-2xl p-4 border text-xs font-semibold ${
            feedback.ok
              ? 'bg-[#16A36A]/10 border-[#16A36A]/25 text-[#16A36A]'
              : 'bg-[#E34B5B]/10 border-[#E34B5B]/25 text-[#E34B5B]'
          }`}
        >
          {feedback.text}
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

      {/* Overview KPIs */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Total Users / Active</div>
              <div className="text-2xl font-bold text-[#0B1F45] tabular-nums">1,284 / 912</div>
            </div>
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Total Points Issued</div>
              <div className="text-2xl font-bold text-[#174EA6] tabular-nums">
                {(243400 + wallet.lifetimeEarnedPoints).toLocaleString()}
              </div>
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
              <div className="text-xs text-[#0B1F45]/60 mb-1">Open Fraud Alerts</div>
              <div className="text-2xl font-bold text-[#E34B5B] tabular-nums">{openFraudCount}</div>
            </div>
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Campaign Budget Left</div>
              <div className="text-2xl font-bold text-[#16A36A] tabular-nums">
                {totalBudgetRemaining.toLocaleString()} pts
              </div>
            </div>
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Verified Ad Revenue</div>
              <div className="text-lg font-bold text-[#0B1F45]/75">
                {settings.adProviderConfigured ? '$0.00' : 'No Provider Connected'}
              </div>
            </div>
            <div className="glass-surface rounded-2xl p-5">
              <div className="text-xs text-[#0B1F45]/60 mb-1">Conversion Rate</div>
              <div className="text-xl font-bold text-[#174EA6] tabular-nums">
                100 pts = ৳{settings.conversionRateBdtPer100Pts}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 1. User Management & Wallet Adjustment */}
      {section === 'users' && (
        <div className="glass-surface rounded-3xl p-6 space-y-5">
          <h3 className="text-base font-bold text-[#0B1F45]">User Wallet Adjustment (Audited Ledger)</h3>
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
                const res = await adminAdjustUserPoints(adjUid, adjDelta, adjReason);
                setFeedback({ ok: res.ok, text: res.message });
              }}
              className="h-11 rounded-xl glossy-primary-btn text-white text-xs font-semibold"
            >
              Apply Ledger Adjustment
            </button>
          </div>
        </div>
      )}

      {/* 2. Quiz Management */}
      {section === 'quiz' && (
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
                value={qPoints}
                onChange={(e) => setQPoints(Number(e.target.value))}
                min={5}
                max={200}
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
            <div className="divide-y divide-[#174EA6]/8">
              {challenges.map((c) => (
                <div key={c.id} className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-[#0B1F45]">{c.prompt}</div>
                    <div className="text-[#0B1F45]/55">
                      {c.difficulty} · +{c.points} pts · {c.timeLimitSec}s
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
      )}

      {/* 3, 4, 5, 15: Ads, Check-in, Referral, Economy Settings */}
      {(section === 'ads' || section === 'checkin' || section === 'referral' || section === 'settings') && (
        <form onSubmit={handleSaveSettings} className="glass-surface rounded-3xl p-6 space-y-5">
          <h3 className="text-base font-bold text-[#0B1F45]">
            Configurable Reward &amp; Economy Parameters
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">BDT per 100 Points</label>
              <input
                type="number"
                value={draftSettings.conversionRateBdtPer100Pts}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, conversionRateBdtPer100Pts: Number(e.target.value) })
                }
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">Min Redemption (pts)</label>
              <input
                type="number"
                value={draftSettings.minRedemptionPoints}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, minRedemptionPoints: Number(e.target.value) })
                }
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">Daily Earn Cap (pts)</label>
              <input
                type="number"
                value={draftSettings.dailyEarnCapPoints}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, dailyEarnCapPoints: Number(e.target.value) })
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
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">Daily Ad Limit</label>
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
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">Points per Verified Ad</label>
              <input
                type="number"
                value={draftSettings.adPointsPerCompletion}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, adPointsPerCompletion: Number(e.target.value) })
                }
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">Daily Check-in (pts)</label>
              <input
                type="number"
                value={draftSettings.checkinDailyPoints}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, checkinDailyPoints: Number(e.target.value) })
                }
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">Weekly Check-in Bonus</label>
              <input
                type="number"
                value={draftSettings.checkinWeeklyBonus}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, checkinWeeklyBonus: Number(e.target.value) })
                }
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#0B1F45]/75 mb-1">Referral Reward (pts)</label>
              <input
                type="number"
                value={draftSettings.referralRewardPoints}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, referralRewardPoints: Number(e.target.value) })
                }
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            className="min-h-[42px] px-6 py-2 rounded-xl glossy-primary-btn text-white text-xs font-semibold"
          >
            Save Settings
          </button>
        </form>
      )}

      {/* 6. Social Video Platform Settings */}
      {section === 'social' && (
        <div className="glass-surface rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#0B1F45]">Social Video Platform Controls</h3>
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
      )}

      {/* 7. Campaigns */}
      {section === 'campaigns' && (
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
                    {c.issuedPoints.toLocaleString()} / {c.totalBudgetPoints.toLocaleString()} pts
                  </div>
                  <div className="text-[#16A36A]">{c.active ? 'Active' : 'Paused'}</div>
                </div>
              </div>
            ))}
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
                  <span>{tx.description}</span>
                </div>
                <span className="font-mono font-bold tabular-nums">
                  {tx.pointsAmount >= 0 ? `+${tx.pointsAmount}` : tx.pointsAmount} pts ({tx.status})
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
                    {r.requestId} · {r.pointsRequired} pts · Status: {r.status}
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
                      {g.category} · {g.pointsRequired} pts · Stock: {g.stockCount}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminUpdateGiftCardStock(g.id, g.stockCount + 5, g.pointsRequired, g.active);
                        setFeedback({ ok: res.ok, text: res.message });
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#EAF1FC] text-[#174EA6] font-semibold"
                    >
                      +5 Stock
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminUpdateGiftCardStock(g.id, g.stockCount, g.pointsRequired, !g.active);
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
      )}
    </div>
  );
};
