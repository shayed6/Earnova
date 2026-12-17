import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  CalendarCheck2,
  HelpCircle,
  PlaySquare,
  ShieldCheck,
  Smartphone,
  Tv,
  Users,
  Video,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { TelecomOperator } from '../types/rewards';
import {
  bdtToRequiredPointsX100000,
  formatBdtAmount,
  formatPointsX100000,
  fromPointsX100000,
  pointsX100000ToBdt,
  resolveEffectiveBdtPer100Pts,
  toPointsX100000,
} from '../utils/points';

const OPERATORS: TelecomOperator[] = ['Grameenphone', 'Robi', 'Banglalink', 'Airtel', 'Teletalk'];
const RECHARGE_AMOUNTS = [50, 100, 200, 500];

export const RedeemView: React.FC = () => {
  const { t } = useLanguage();
  const {
    permissions,
    wallet,
    settings,
    recharges,
    withdrawals,
    adStatus,
    tvRewardsSummary,
    requestMobileRecharge,
    requestCashWithdrawal,
    requireAuthOrPrompt,
    openAuthModal,
    busyAction,
  } = useRewards();

  const [tab, setTab] = useState<'recharge' | 'withdrawal'>('recharge');
  const [operator, setOperator] = useState<TelecomOperator>(
    settings.enabledRechargeOperators[0] || 'Grameenphone'
  );
  const [phoneNumber, setPhoneNumber] = useState('');
  const [amountBdt, setAmountBdt] = useState<number>(50);

  const enabledWithdrawalMethods = useMemo(
    () => (settings.withdrawalMethods || []).filter((m) => m.enabled),
    [settings.withdrawalMethods]
  );
  const [methodId, setMethodId] = useState<'bkash' | 'nagad'>(
    enabledWithdrawalMethods[0]?.id || 'bkash'
  );
  const [accountNumber, setAccountNumber] = useState('');
  const minWithdrawalPts = Math.max(100000, Math.round(fromPointsX100000(settings.minWithdrawalPoints_x100000)));
  const [pointsInput, setPointsInput] = useState<number>(minWithdrawalPts);

  const [submittingLock, setSubmittingLock] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const effectiveRate = resolveEffectiveBdtPer100Pts(settings.conversionRateBdtPer100Pts);
  const requiredPts_x100000 = bdtToRequiredPointsX100000(amountBdt, effectiveRate);
  const minRechargePts = fromPointsX100000(settings.minRechargePoints_x100000);

  const selectedMethod =
    (settings.withdrawalMethods || []).find((m) => m.id === methodId) ||
    settings.withdrawalMethods?.[0] || {
      id: 'bkash' as const,
      label: 'bKash',
      enabled: false,
      feeBdt: 0,
      accountPlaceholder: '01XXXXXXXXX',
    };

  const withdrawalPts_x100000 = toPointsX100000(Math.max(0, pointsInput));
  const withdrawalGrossBdt = pointsX100000ToBdt(withdrawalPts_x100000, effectiveRate);
  const withdrawalFeeBdt = Math.max(0, selectedMethod.feeBdt || 0);
  const withdrawalNetBdt = Math.max(0, Math.round((withdrawalGrossBdt - withdrawalFeeBdt) * 100) / 100);

  const earnCards = [
    {
      id: 'quiz',
      to: '/quiz',
      title: t.nav.quiz,
      rate: `${formatPointsX100000(settings.quizPointsPerCorrect_x100000)} ${t.common.pts} / correct`,
      detail: `0 pts for wrong answers · Max ${settings.dailyQuizLimit} Qs/day`,
      active: settings.campaignToggles.quiz,
      icon: HelpCircle,
    },
    {
      id: 'live_tv',
      to: '/live-tv',
      title: t.nav.liveTv,
      rate: `${formatPointsX100000(tvRewardsSummary.rewardPointsPerBlock_x100000)} ${t.common.pts} / 10 active min`,
      detail: tvRewardsSummary.rewardConfigPending
        ? 'Pending Admin Daily Limit Configuration (Live TV plays freely at 0 pts)'
        : `Bangladesh, International & Sports TV · Max ${tvRewardsSummary.dailyActiveLimitMinutes}m/day`,
      active: tvRewardsSummary.rewardsActive,
      icon: Tv,
    },
    {
      id: 'checkin',
      to: '/checkin',
      title: t.nav.checkin,
      rate: `+${formatPointsX100000(settings.checkinDailyPoints_x100000)} ${t.common.pts} / day`,
      detail: 'One flat reward per Asia/Dhaka day · Guest accounts excluded',
      active: settings.campaignToggles.checkin,
      icon: CalendarCheck2,
    },
    {
      id: 'ads',
      to: '/watch-ads',
      title: 'Reward Video Ads',
      rate: `${formatPointsX100000(settings.adPointsPerCompletion_x100000)} ${t.common.pts} / verified video`,
      detail: `SSV network · Max ${settings.dailyAdLimit}/day (${adStatus.completedToday}/${adStatus.dailyLimit} today)`,
      active: settings.campaignToggles.ads,
      icon: Video,
    },
    {
      id: 'social',
      to: '/social-video',
      title: t.nav.socialVideo,
      rate: `${formatPointsX100000(settings.socialPointsPer500Views_x100000)} ${t.common.pts} / 500 views`,
      detail: 'Verified API views with cumulative remainder carryover',
      active: settings.campaignToggles.social,
      icon: PlaySquare,
    },
    {
      id: 'referral',
      to: '/referrals',
      title: t.nav.referrals,
      rate: `${formatPointsX100000(settings.referralRewardPoints_x100000)} ${t.common.pts} bonus`,
      detail: `Unlocks at ${formatPointsX100000(settings.referralQualificationThreshold_x100000)} qualifying pts`,
      active: settings.campaignToggles.referral,
      icon: Users,
    },
  ];

  const handleRechargeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingLock || busyAction === 'recharge') return;
    setFeedback(null);
    if (!requireAuthOrPrompt('/rewards', t.redeem.mobileRechargeTab)) return;
    setSubmittingLock(true);
    try {
      const res = await requestMobileRecharge(operator, phoneNumber, amountBdt);
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) setPhoneNumber('');
    } finally {
      setSubmittingLock(false);
    }
  };

  const handleWithdrawalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingLock || busyAction === 'withdrawal') return;
    setFeedback(null);
    if (!requireAuthOrPrompt('/rewards', t.redeem.cashWithdrawalTab)) return;
    setSubmittingLock(true);
    try {
      const res = await requestCashWithdrawal({
        methodId,
        accountNumber,
        pointsToRedeem: pointsInput,
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) setAccountNumber('');
    } finally {
      setSubmittingLock(false);
    }
  };

  const operatorEnabled = (op: TelecomOperator) =>
    (settings.enabledRechargeOperators || OPERATORS).includes(op);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F45]">{t.nav.rewards} &amp; {t.redeem.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.redeem.subtitle}</p>
        </div>
        {permissions.isRegistered ? (
          <div className="glass-surface rounded-xl px-4 py-2.5 text-xs font-bold text-[#174EA6] tabular-nums">
            {t.dashboard.availablePoints}: {formatPointsX100000(wallet.availablePoints_x100000)} {t.common.pts}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => openAuthModal('register', '/rewards')}
            className="min-h-[40px] px-4 py-2 rounded-xl glossy-primary-btn text-white text-xs font-semibold whitespace-nowrap"
          >
            {t.conversionModal.createAccountBtn}
          </button>
        )}
      </div>

      {/* Confirmed Earn Rate Cards Grid View */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#0B1F45]">Confirmed Reward Programs</h3>
            <p className="text-xs text-[#0B1F45]/60">
              All rates are enforced server-side in integer micro-units (100 {t.common.pts} = {formatBdtAmount(effectiveRate, true)}).
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#174EA6]">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Manual Admin review &amp; payout fulfillment</span>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {earnCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.id}
                to={card.to}
                className="glass-surface rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-[#2878F0]/40 hover:shadow-md transition-all group"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[#EAF1FC] text-[#174EA6] group-hover:bg-[#2878F0] group-hover:text-white flex items-center justify-center transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        card.active ? 'text-[#16A36A]' : 'text-[#F5A623]'
                      }`}
                    >
                      {card.active ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[#0B1F45]">{card.title}</div>
                  <div className="text-xs font-mono font-bold text-[#174EA6] tabular-nums">
                    {card.rate}
                  </div>
                  <p className="text-[11px] text-[#0B1F45]/65 leading-relaxed">{card.detail}</p>
                </div>
                <div className="pt-2 border-t border-[#174EA6]/10 flex items-center justify-between text-xs font-semibold text-[#2878F0]">
                  <span>Open</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Payout Mode Switch Tabs */}
      <div className="inline-flex flex-wrap p-1 bg-white rounded-xl border border-[#174EA6]/15 gap-1">
        <button
          type="button"
          onClick={() => {
            setTab('recharge');
            setFeedback(null);
          }}
          className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
            tab === 'recharge' ? 'bg-[#0B1F45] text-white' : 'text-[#0B1F45]/70 hover:bg-[#EAF1FC]'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          {t.redeem.mobileRechargeTab}
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('withdrawal');
            setFeedback(null);
          }}
          className={`min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
            tab === 'withdrawal' ? 'bg-[#0B1F45] text-white' : 'text-[#0B1F45]/70 hover:bg-[#EAF1FC]'
          }`}
        >
          <Banknote className="w-4 h-4" />
          {t.redeem.cashWithdrawalTab}
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl p-4 border text-sm font-semibold ${
            feedback.ok
              ? 'bg-[#16A36A]/10 border-[#16A36A]/25 text-[#16A36A]'
              : 'bg-[#E34B5B]/10 border-[#E34B5B]/25 text-[#E34B5B]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {tab === 'recharge' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Mobile Recharge Form */}
          <form onSubmit={handleRechargeSubmit} className="lg:col-span-6 glass-surface rounded-3xl p-6 space-y-5">
            {!settings.rechargeEnabled && (
              <div className="rounded-xl bg-[#E34B5B]/10 border border-[#E34B5B]/25 p-3 text-xs font-semibold text-[#E34B5B]">
                Mobile Recharge requests are temporarily paused by Admin.
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-2">
                {t.redeem.selectOperator}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {OPERATORS.map((op) => {
                  const enabled = operatorEnabled(op);
                  return (
                    <button
                      key={op}
                      type="button"
                      disabled={!enabled}
                      onClick={() => setOperator(op)}
                      className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold border transition-all disabled:opacity-40 ${
                        operator === op && enabled
                          ? 'bg-[#0B1F45] text-white border-[#0B1F45]'
                          : 'bg-white text-[#0B1F45] border-[#174EA6]/15 hover:bg-[#EAF1FC]'
                      }`}
                    >
                      {op}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1.5">
                {t.redeem.phoneLabel}
              </label>
              <input
                type="tel"
                required={permissions.isRegistered}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="01712345678"
                className="w-full h-11 px-4 rounded-xl bg-white border border-[#174EA6]/15 text-sm font-mono text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-2">
                {t.redeem.selectAmount} (Min ৳50 / {minRechargePts.toLocaleString()} {t.common.pts})
              </label>
              <div className="grid grid-cols-4 gap-2">
                {RECHARGE_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountBdt(amt)}
                    className={`min-h-[42px] rounded-xl text-xs font-bold font-mono border tabular-nums transition-colors ${
                      amountBdt === amt
                        ? 'bg-[#2878F0] text-white border-[#2878F0]'
                        : 'bg-white text-[#0B1F45] border-[#174EA6]/15 hover:bg-[#EAF1FC]'
                    }`}
                  >
                    ৳{amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#EAF1FC]/80 p-4 flex items-center justify-between text-xs gap-3">
              <div>
                <div className="font-semibold text-[#0B1F45]/75">{t.redeem.requiredPoints}</div>
                <div className="text-[11px] text-[#0B1F45]/55 tabular-nums mt-0.5">
                  100 {t.common.pts} = {formatBdtAmount(effectiveRate, true)} · Min {formatPointsX100000(settings.minRechargePoints_x100000)} {t.common.pts}
                </div>
              </div>
              <span className="text-lg font-mono font-bold text-[#174EA6] tabular-nums whitespace-nowrap">
                {formatPointsX100000(requiredPts_x100000)} {t.common.pts}
              </span>
            </div>

            <div className="rounded-xl bg-[#F5A623]/10 border border-[#F5A623]/25 p-3 flex items-start gap-2.5 text-xs text-[#0B1F45]/80">
              <AlertCircle className="w-4 h-4 text-[#F5A623] shrink-0 mt-0.5" />
              <span>{t.redeem.manualFulfillmentNote}</span>
            </div>

            <button
              type="submit"
              disabled={
                permissions.isRegistered &&
                (!settings.rechargeEnabled ||
                  !operatorEnabled(operator) ||
                  submittingLock ||
                  busyAction === 'recharge' ||
                  wallet.availablePoints_x100000 < Math.max(requiredPts_x100000, settings.minRechargePoints_x100000))
              }
              className="w-full h-12 rounded-xl glossy-primary-btn text-white text-sm font-semibold disabled:opacity-50"
            >
              {permissions.isGuest ? t.conversionModal.createAccountBtn : t.redeem.submitRecharge}
            </button>
          </form>

          {/* Mobile Recharge History */}
          <div className="lg:col-span-6 glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#174EA6]/10">
              <h3 className="text-sm font-bold text-[#0B1F45]">{t.redeem.historyTitle}</h3>
            </div>
            {permissions.isGuest ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-[#0B1F45]/65">{t.conversionModal.title}</p>
                <button
                  type="button"
                  onClick={() => openAuthModal('login', '/rewards')}
                  className="px-4 py-2 rounded-xl bg-[#EAF1FC] text-[#174EA6] text-xs font-semibold"
                >
                  {t.conversionModal.loginBtn}
                </button>
              </div>
            ) : recharges.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#0B1F45]/60">No recharge requests yet.</div>
            ) : (
              <div className="divide-y divide-[#174EA6]/8">
                {recharges.map((r) => (
                  <div key={r.requestId} className="px-6 py-4 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-bold text-[#0B1F45]">
                        {r.operator} · ৳{r.amountBdt}
                      </div>
                      <div className="font-mono text-[#0B1F45]/65 mt-0.5">
                        {r.phoneNumber} · {r.requestId}
                      </div>
                      {r.providerReference && (
                        <div className="text-[11px] text-[#16A36A] mt-0.5">
                          Ref: {r.providerReference}
                        </div>
                      )}
                      {r.adminNote && (
                        <div className="text-[11px] text-[#0B1F45]/60 mt-0.5">
                          Note: {r.adminNote}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-bold capitalize ${
                          r.status === 'completed'
                            ? 'text-[#16A36A]'
                            : r.status === 'rejected'
                              ? 'text-[#E34B5B]'
                              : r.status === 'processing'
                                ? 'text-[#2878F0]'
                                : 'text-[#F5A623]'
                        }`}
                      >
                        {r.status}
                      </div>
                      <div className="font-mono text-[#0B1F45]/70 tabular-nums">
                        {formatPointsX100000(r.pointsRequired_x100000)} {t.common.pts}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Cash Withdrawal Form */}
          <form onSubmit={handleWithdrawalSubmit} className="lg:col-span-6 glass-surface rounded-3xl p-6 space-y-5">
            {(!settings.withdrawalEnabled || enabledWithdrawalMethods.length === 0) && (
              <div className="rounded-xl bg-[#F5A623]/12 border border-[#F5A623]/30 p-3.5 flex items-start gap-2.5 text-xs font-medium text-[#0B1F45]">
                <AlertCircle className="w-4 h-4 text-[#F5A623] shrink-0 mt-0.5" />
                <span>{t.redeem.withdrawalDisabledNote}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-2">
                {t.redeem.withdrawalMethodLabel}
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(settings.withdrawalMethods || []).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!m.enabled}
                    onClick={() => setMethodId(m.id)}
                    className={`min-h-[48px] px-4 py-2.5 rounded-xl text-xs font-bold border text-left transition-all disabled:opacity-45 ${
                      methodId === m.id && m.enabled
                        ? 'bg-[#0B1F45] text-white border-[#0B1F45]'
                        : 'bg-white text-[#0B1F45] border-[#174EA6]/15 hover:bg-[#EAF1FC]'
                    }`}
                  >
                    <div>{m.label}</div>
                    <div className="text-[11px] font-normal opacity-75">
                      {m.enabled ? `Fee: ৳${m.feeBdt.toFixed(2)}` : 'Pending Admin Setup'}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1.5">
                {t.redeem.withdrawalAccountLabel}
              </label>
              <input
                type="tel"
                required={permissions.isRegistered}
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder={selectedMethod.accountPlaceholder || '01XXXXXXXXX'}
                className="w-full h-11 px-4 rounded-xl bg-white border border-[#174EA6]/15 text-sm font-mono text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1.5">
                {t.redeem.withdrawalPointsLabel} (Min {minWithdrawalPts.toLocaleString()} {t.common.pts})
              </label>
              <input
                type="number"
                min={minWithdrawalPts}
                step={1000}
                value={pointsInput}
                onChange={(e) => setPointsInput(Number(e.target.value))}
                className="w-full h-11 px-4 rounded-xl bg-white border border-[#174EA6]/15 text-sm font-mono text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
              />
              <div className="grid grid-cols-4 gap-2 mt-2">
                {[100000, 150000, 200000, 500000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPointsInput(preset)}
                    className={`min-h-[38px] rounded-xl text-[11px] font-bold font-mono border tabular-nums transition-colors ${
                      pointsInput === preset
                        ? 'bg-[#2878F0] text-white border-[#2878F0]'
                        : 'bg-white text-[#0B1F45] border-[#174EA6]/15 hover:bg-[#EAF1FC]'
                    }`}
                  >
                    {(preset / 1000).toFixed(0)}k pts
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#EAF1FC]/80 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#0B1F45]/70">Gross Payout ({pointsInput.toLocaleString()} pts)</span>
                <span className="font-mono font-bold text-[#0B1F45] tabular-nums">
                  {formatBdtAmount(withdrawalGrossBdt, true)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#0B1F45]/70">Method Fee ({selectedMethod.label})</span>
                <span className="font-mono font-semibold text-[#0B1F45] tabular-nums">
                  -{formatBdtAmount(withdrawalFeeBdt, true)}
                </span>
              </div>
              <div className="pt-2 border-t border-[#174EA6]/15 flex items-center justify-between">
                <span className="font-bold text-[#0B1F45]">Estimated Net Payout</span>
                <span className="text-lg font-mono font-bold text-[#174EA6] tabular-nums">
                  {formatBdtAmount(withdrawalNetBdt, true)}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-[#F5A623]/10 border border-[#F5A623]/25 p-3 flex items-start gap-2.5 text-xs text-[#0B1F45]/80">
              <AlertCircle className="w-4 h-4 text-[#F5A623] shrink-0 mt-0.5" />
              <span>{t.redeem.withdrawalManualNote}</span>
            </div>

            <button
              type="submit"
              disabled={
                permissions.isRegistered &&
                (!settings.withdrawalEnabled ||
                  !selectedMethod.enabled ||
                  submittingLock ||
                  busyAction === 'withdrawal' ||
                  withdrawalPts_x100000 < settings.minWithdrawalPoints_x100000 ||
                  wallet.availablePoints_x100000 < withdrawalPts_x100000)
              }
              className="w-full h-12 rounded-xl glossy-primary-btn text-white text-sm font-semibold disabled:opacity-50"
            >
              {permissions.isGuest ? t.conversionModal.createAccountBtn : t.redeem.submitWithdrawal}
            </button>
          </form>

          {/* Cash Withdrawal History */}
          <div className="lg:col-span-6 glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#174EA6]/10">
              <h3 className="text-sm font-bold text-[#0B1F45]">{t.redeem.withdrawalHistoryTitle}</h3>
            </div>
            {permissions.isGuest ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-[#0B1F45]/65">{t.conversionModal.title}</p>
                <button
                  type="button"
                  onClick={() => openAuthModal('login', '/rewards')}
                  className="px-4 py-2 rounded-xl bg-[#EAF1FC] text-[#174EA6] text-xs font-semibold"
                >
                  {t.conversionModal.loginBtn}
                </button>
              </div>
            ) : withdrawals.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#0B1F45]/60">No cash withdrawal requests yet.</div>
            ) : (
              <div className="divide-y divide-[#174EA6]/8">
                {withdrawals.map((w) => (
                  <div key={w.withdrawalId} className="px-6 py-4 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-bold text-[#0B1F45]">
                        {w.methodLabel} · Net ৳{w.netAmountBdt.toFixed(2)}
                      </div>
                      <div className="font-mono text-[#0B1F45]/65 mt-0.5">
                        {w.accountNumber} · {w.withdrawalId}
                      </div>
                      {w.providerReference && (
                        <div className="text-[11px] text-[#16A36A] mt-0.5">
                          Ref: {w.providerReference}
                        </div>
                      )}
                      {w.adminNote && (
                        <div className="text-[11px] text-[#0B1F45]/60 mt-0.5">
                          Note: {w.adminNote}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-bold capitalize ${
                          w.status === 'completed'
                            ? 'text-[#16A36A]'
                            : w.status === 'rejected'
                              ? 'text-[#E34B5B]'
                              : w.status === 'processing'
                                ? 'text-[#2878F0]'
                                : 'text-[#F5A623]'
                        }`}
                      >
                        {w.status}
                      </div>
                      <div className="font-mono text-[#0B1F45]/70 tabular-nums">
                        {formatPointsX100000(w.pointsRequired_x100000)} {t.common.pts}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
