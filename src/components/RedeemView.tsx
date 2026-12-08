import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck2,
  Gamepad2,
  Gift,
  HelpCircle,
  PlaySquare,
  ShieldCheck,
  Smartphone,
  Tv,
  Users,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { GIFT_CARD_IMAGES } from '../data/mockSandbox';
import { TelecomOperator } from '../types/rewards';
import {
  bdtToRequiredPointsX100000,
  formatBdtAmount,
  formatPointsX100000,
  resolveEffectiveBdtPer100Pts,
} from '../utils/points';

const OPERATORS: TelecomOperator[] = ['Grameenphone', 'Robi', 'Banglalink', 'Airtel', 'Teletalk'];
const RECHARGE_AMOUNTS = [50, 100, 200, 500];

export const RedeemView: React.FC = () => {
  const { language, t } = useLanguage();
  const {
    permissions,
    wallet,
    settings,
    recharges,
    giftCards,
    giftRedemptions,
    adStatus,
    gameSettings,
    requestMobileRecharge,
    requestGiftCardRedemption,
    requireAuthOrPrompt,
    openAuthModal,
    busyAction,
  } = useRewards();

  const [tab, setTab] = useState<'recharge' | 'giftcards'>('recharge');
  const [operator, setOperator] = useState<TelecomOperator>('Grameenphone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [amountBdt, setAmountBdt] = useState<number>(50);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const effectiveRate = resolveEffectiveBdtPer100Pts(settings.conversionRateBdtPer100Pts);
  const requiredPts_x100000 = bdtToRequiredPointsX100000(amountBdt, effectiveRate);

  const earnCards = [
    {
      id: 'quiz',
      to: '/quiz',
      title: 'Quiz Challenge',
      rate: `${formatPointsX100000(settings.quizPointsPerCorrect_x100000)} ${t.common.pts} / correct`,
      detail: '0 pts for wrong answers · No negative points · Duplicate attempts blocked',
      active: settings.campaignToggles.quiz,
      icon: HelpCircle,
    },
    {
      id: 'games',
      to: '/games',
      title: t.nav.games,
      rate: `${formatPointsX100000(gameSettings.rewardPerActiveMinute_x100000)} ${t.common.pts} / active min`,
      detail: `Play 2048 · Max ${gameSettings.dailyActiveLimitMinutes} min (${formatPointsX100000(gameSettings.dailyMaxPoints_x100000)} pts) / Asia/Dhaka day`,
      active: settings.campaignToggles.games && gameSettings.rewardEnabled,
      icon: Gamepad2,
    },
    {
      id: 'ads',
      to: '/watch-ads',
      title: 'Reward Video Ads',
      rate: `${formatPointsX100000(settings.adPointsPerCompletion_x100000)} ${t.common.pts} / verified video`,
      detail: `SSV ad network only · Max ${settings.dailyAdLimit} videos (${formatPointsX100000(settings.adDailyMaxPoints_x100000)} pts) / Asia/Dhaka day (${adStatus.completedToday}/${adStatus.dailyLimit} today)`,
      active: settings.campaignToggles.ads,
      icon: Tv,
    },
    {
      id: 'referral',
      to: '/referrals',
      title: 'Referral Rewards',
      rate: `${formatPointsX100000(settings.referralRewardPoints_x100000)} ${t.common.pts} one-time bonus`,
      detail: `Unlocks once referred friend earns ${formatPointsX100000(settings.referralQualificationThreshold_x100000)} qualifying points`,
      active: settings.campaignToggles.referral,
      icon: Users,
    },
    {
      id: 'social',
      to: '/social-video',
      title: 'Social Video Sharing',
      rate: `${formatPointsX100000(settings.socialPointsPer500Views_x100000)} ${t.common.pts} / 500 views`,
      detail: 'Public video URLs (YouTube verified API, 0 pts on submit, cumulative remainder)',
      active: settings.campaignToggles.social,
      icon: PlaySquare,
    },
    {
      id: 'checkin',
      to: '/checkin',
      title: 'Daily Check-in',
      rate: `+${formatPointsX100000(settings.checkinDailyPoints_x100000)} ${t.common.pts} / day`,
      detail: `+${formatPointsX100000(settings.checkinWeeklyBonus_x100000)} 7-day bonus · +${formatPointsX100000(settings.checkinMonthlyBonus_x100000)} 30-day bonus (Asia/Dhaka)`,
      active: settings.campaignToggles.checkin,
      icon: CalendarCheck2,
    },
  ];

  const handleRechargeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!requireAuthOrPrompt('/rewards', t.redeem.mobileRechargeTab)) return;
    const res = await requestMobileRecharge(operator, phoneNumber, amountBdt);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setPhoneNumber('');
  };

  const handleGiftCardRedeem = async (id: string, title: string) => {
    setFeedback(null);
    if (!requireAuthOrPrompt('/rewards', title)) return;
    const res = await requestGiftCardRedemption(id);
    setFeedback({ ok: res.ok, text: res.message });
  };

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

      {/* Confirmed Earn Rate Cards */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#0B1F45]">Confirmed Reward Programs</h3>
            <p className="text-xs text-[#0B1F45]/60">
              All rates are enforced server-side in integer micro-units on Cloudflare Workers.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#174EA6]">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Reward Video Ads &amp; Social Video Sharing operate independently</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
                        card.active ? 'text-[#16A36A]' : 'text-[#E34B5B]'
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

      {/* Mode Switch Tabs */}
      <div className="inline-flex p-1 bg-white rounded-xl border border-[#174EA6]/15">
        <button
          type="button"
          onClick={() => {
            setTab('recharge');
            setFeedback(null);
          }}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
            tab === 'recharge' ? 'bg-[#0B1F45] text-white' : 'text-[#0B1F45]/70 hover:bg-[#EAF1FC]'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          {t.redeem.mobileRechargeTab}
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('giftcards');
            setFeedback(null);
          }}
          className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
            tab === 'giftcards' ? 'bg-[#0B1F45] text-white' : 'text-[#0B1F45]/70 hover:bg-[#EAF1FC]'
          }`}
        >
          <Gift className="w-4 h-4" />
          {t.redeem.giftCardsTab}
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
          {/* Recharge Form */}
          <form onSubmit={handleRechargeSubmit} className="lg:col-span-6 glass-surface rounded-3xl p-6 space-y-5">
            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-2">
                {t.redeem.selectOperator}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {OPERATORS.map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => setOperator(op)}
                    className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                      operator === op
                        ? 'bg-[#0B1F45] text-white border-[#0B1F45]'
                        : 'bg-white text-[#0B1F45] border-[#174EA6]/15 hover:bg-[#EAF1FC]'
                    }`}
                  >
                    {op}
                  </button>
                ))}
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
                {t.redeem.selectAmount}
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
                  100 {t.common.pts} = {formatBdtAmount(effectiveRate, true)} · 1 {t.common.pts} = ৳{(effectiveRate / 100).toFixed(3)}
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
                (busyAction === 'recharge' || wallet.availablePoints_x100000 < requiredPts_x100000)
              }
              className="w-full h-12 rounded-xl glossy-primary-btn text-white text-sm font-semibold disabled:opacity-50"
            >
              {permissions.isGuest ? t.conversionModal.createAccountBtn : t.redeem.submitRecharge}
            </button>
          </form>

          {/* Recharge History */}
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
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-bold capitalize ${
                          r.status === 'completed'
                            ? 'text-[#16A36A]'
                            : r.status === 'rejected'
                              ? 'text-[#E34B5B]'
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
        <div className="space-y-6">
          {/* Gift Card Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {giftCards.filter((g) => g.active).map((card) => {
              const outOfStock = card.stockCount <= 0;
              const cannotAfford = wallet.availablePoints_x100000 < card.pointsRequired_x100000;
              return (
                <div key={card.id} className="glass-surface rounded-3xl overflow-hidden flex flex-col">
                  <div className="aspect-[4/3] bg-[#EAF1FC] overflow-hidden">
                    <img
                      src={GIFT_CARD_IMAGES[card.imageKey]}
                      alt={card.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="text-[11px] font-semibold text-[#174EA6] mb-1">
                        {card.category} · {card.valueLabel}
                      </div>
                      <h4 className="text-sm font-bold text-[#0B1F45]">
                        {language === 'bn' ? card.titleBn : card.title}
                      </h4>
                      <div className="text-xs text-[#0B1F45]/60 mt-1 tabular-nums">
                        Stock: {card.stockCount} available
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-3 border-t border-[#174EA6]/10">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#0B1F45]/60">{t.redeem.requiredPoints}</span>
                        <span className="font-mono font-bold text-[#0B1F45] tabular-nums">
                          {formatPointsX100000(card.pointsRequired_x100000)} {t.common.pts}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={
                          outOfStock ||
                          (permissions.isRegistered &&
                            (cannotAfford || busyAction === `gift_${card.id}`))
                        }
                        onClick={() => handleGiftCardRedeem(card.id, card.title)}
                        className="w-full min-h-[42px] rounded-xl glossy-primary-btn text-white text-xs font-semibold disabled:opacity-45"
                      >
                        {outOfStock ? t.redeem.outOfStock : t.redeem.redeemCardBtn}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Gift Card Redemption History */}
          <div className="glass-surface rounded-2xl overflow-hidden">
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
            ) : giftRedemptions.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#0B1F45]/60">No gift card orders yet.</div>
            ) : (
              <div className="divide-y divide-[#174EA6]/8">
                {giftRedemptions.map((g) => (
                  <div key={g.redemptionId} className="px-6 py-3.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-[#0B1F45]">{g.title}</div>
                      <div className="font-mono text-[#0B1F45]/55">
                        {g.redemptionId} · {g.deliveryReference || 'Pending supplier fulfillment'}
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`font-semibold capitalize ${
                          g.status === 'fulfilled'
                            ? 'text-[#16A36A]'
                            : g.status === 'rejected'
                              ? 'text-[#E34B5B]'
                              : 'text-[#F5A623]'
                        }`}
                      >
                        {g.status}
                      </span>
                      <div className="font-mono tabular-nums text-[#0B1F45]/75">
                        {formatPointsX100000(g.pointsRequired_x100000)} {t.common.pts}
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
