import React, { useState } from 'react';
import { AlertCircle, Gift, Smartphone } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { GIFT_CARD_IMAGES } from '../data/mockSandbox';
import { TelecomOperator } from '../types/rewards';

const OPERATORS: TelecomOperator[] = ['Grameenphone', 'Robi', 'Banglalink', 'Airtel', 'Teletalk'];
const RECHARGE_AMOUNTS = [50, 100, 200, 500];

export const RedeemView: React.FC = () => {
  const { language, t } = useLanguage();
  const {
    wallet,
    settings,
    recharges,
    giftCards,
    giftRedemptions,
    requestMobileRecharge,
    requestGiftCardRedemption,
    busyAction,
  } = useRewards();

  const [tab, setTab] = useState<'recharge' | 'giftcards'>('recharge');
  const [operator, setOperator] = useState<TelecomOperator>('Grameenphone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [amountBdt, setAmountBdt] = useState<number>(50);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const requiredPts = Math.ceil((amountBdt / settings.conversionRateBdtPer100Pts) * 100);

  const handleRechargeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await requestMobileRecharge(operator, phoneNumber, amountBdt);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setPhoneNumber('');
  };

  const handleGiftCardRedeem = async (id: string) => {
    setFeedback(null);
    const res = await requestGiftCardRedemption(id);
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F45]">{t.redeem.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.redeem.subtitle}</p>
        </div>
        <div className="glass-surface rounded-xl px-4 py-2.5 text-xs font-bold text-[#174EA6] tabular-nums">
          {t.dashboard.availablePoints}: {wallet.availablePoints.toLocaleString()} {t.common.pts}
        </div>
      </div>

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
                required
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

            <div className="rounded-2xl bg-[#EAF1FC]/80 p-4 flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0B1F45]/75">{t.redeem.requiredPoints}</span>
              <span className="text-lg font-mono font-bold text-[#174EA6] tabular-nums">
                {requiredPts.toLocaleString()} {t.common.pts}
              </span>
            </div>

            <div className="rounded-xl bg-[#F5A623]/10 border border-[#F5A623]/25 p-3 flex items-start gap-2.5 text-xs text-[#0B1F45]/80">
              <AlertCircle className="w-4 h-4 text-[#F5A623] shrink-0 mt-0.5" />
              <span>{t.redeem.manualFulfillmentNote}</span>
            </div>

            <button
              type="submit"
              disabled={busyAction === 'recharge' || wallet.availablePoints < requiredPts}
              className="w-full h-12 rounded-xl glossy-primary-btn text-white text-sm font-semibold disabled:opacity-50"
            >
              {t.redeem.submitRecharge}
            </button>
          </form>

          {/* Recharge History */}
          <div className="lg:col-span-6 glass-surface rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#174EA6]/10">
              <h3 className="text-sm font-bold text-[#0B1F45]">{t.redeem.historyTitle}</h3>
            </div>
            {recharges.length === 0 ? (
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
                        {r.pointsRequired.toLocaleString()} {t.common.pts}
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
              const cannotAfford = wallet.availablePoints < card.pointsRequired;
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
                          {card.pointsRequired.toLocaleString()} {t.common.pts}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={outOfStock || cannotAfford || busyAction === `gift_${card.id}`}
                        onClick={() => handleGiftCardRedeem(card.id)}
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
            {giftRedemptions.length === 0 ? (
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
                        {g.pointsRequired.toLocaleString()} {t.common.pts}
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
