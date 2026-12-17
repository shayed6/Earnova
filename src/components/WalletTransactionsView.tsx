import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search, ShieldCheck, Wallet as WalletIcon } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { TransactionType } from '../types/rewards';
import {
  formatBdtAmount,
  formatPointsX100000,
  formatPointsX100000AsBdt,
  resolveEffectiveBdtPer100Pts,
} from '../utils/points';

export const WalletTransactionsView: React.FC<{ focusLedger?: boolean }> = ({ focusLedger = false }) => {
  const { language, t } = useLanguage();
  const { wallet, transactions, settings } = useRewards();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');

  const filtered = transactions.filter((tx) => {
    if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        tx.transactionId.toLowerCase().includes(q) ||
        tx.referenceId.toLowerCase().includes(q) ||
        tx.source.toLowerCase().includes(q) ||
        tx.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const effectiveRate = resolveEffectiveBdtPer100Pts(settings.conversionRateBdtPer100Pts);
  const bdtValue = formatPointsX100000AsBdt(wallet.availablePoints_x100000, effectiveRate);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F45]">
            {focusLedger ? t.nav.transactions : t.wallet.title}
          </h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.wallet.subtitle}</p>
        </div>
        <Link
          to="/rewards"
          className="min-h-[42px] px-5 py-2 rounded-xl glossy-primary-btn text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap self-start"
        >
          {t.nav.redeem}
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Wallet Balances */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glossy-navy-card rounded-2xl p-5 text-white">
          <div className="text-xs text-white/75 mb-1">{t.dashboard.availablePoints}</div>
          <div className="text-2xl font-bold tabular-nums">
            {formatPointsX100000(wallet.availablePoints_x100000)}
          </div>
          <div className="text-[11px] text-white/75 mt-1 tabular-nums">≈ ৳{bdtValue} {t.common.bdt}</div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.dashboard.pendingPoints}</div>
          <div className="text-2xl font-bold text-[#F5A623] tabular-nums">
            {formatPointsX100000(wallet.pendingPoints_x100000)}
          </div>
          <div className="text-[11px] text-[#0B1F45]/50 mt-1">In verification / fulfillment</div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.dashboard.redeemedPoints}</div>
          <div className="text-2xl font-bold text-[#174EA6] tabular-nums">
            {formatPointsX100000(wallet.redeemedPoints_x100000)}
          </div>
          <div className="text-[11px] text-[#0B1F45]/50 mt-1">Completed payouts</div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.dashboard.lifetimeEarned}</div>
          <div className="text-2xl font-bold text-[#16A36A] tabular-nums">
            {formatPointsX100000(wallet.lifetimeEarnedPoints_x100000)}
          </div>
          <div className="text-[11px] text-[#0B1F45]/50 mt-1 tabular-nums">
            Qualifying (Referral): {formatPointsX100000(wallet.qualifyingEarnedPoints_x100000)} {t.common.pts}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-[#EAF1FC] border border-[#174EA6]/15 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#174EA6] font-medium">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{t.wallet.immutableNotice}</span>
        </div>
        <span className="font-mono tabular-nums">
          {t.wallet.conversionRate}: 100 {t.common.pts} = {formatBdtAmount(effectiveRate, true)} (1 {t.common.pts} = ৳{(effectiveRate / 100).toFixed(3)})
        </span>
      </div>

      {/* Ledger Filter & Table */}
      <section className="glass-surface rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-[#174EA6]/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <WalletIcon className="w-4 h-4 text-[#174EA6]" />
            <h3 className="text-base font-bold text-[#0B1F45]">{t.wallet.ledgerTitle}</h3>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#0B1F45]/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.common.searchPlaceholder}
                className="h-10 pl-9 pr-3.5 rounded-xl bg-white border border-[#174EA6]/15 text-xs text-[#0B1F45] focus:outline-none focus:border-[#2878F0] w-full sm:w-64"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
              className="h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 text-xs font-medium text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
            >
              <option value="all">All Types</option>
              <option value="QUIZ_REWARD">QUIZ_REWARD</option>
              <option value="LIVE_TV_REWARD">LIVE_TV_REWARD</option>
              <option value="REWARD_VIDEO">REWARD_VIDEO</option>
              <option value="REFERRAL_REWARD">REFERRAL_REWARD</option>
              <option value="SOCIAL_VIDEO_REWARD">SOCIAL_VIDEO_REWARD</option>
              <option value="DAILY_CHECKIN">DAILY_CHECKIN</option>
              <option value="REDEMPTION">REDEMPTION</option>
              <option value="ADMIN_ADJUSTMENT">ADMIN_ADJUSTMENT</option>
              <option value="GAME_REWARD">GAME_REWARD (Legacy)</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#0B1F45]/60">
            No matching ledger transactions found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#174EA6]/10 text-[11px] font-semibold text-[#0B1F45]/55">
                  <th className="py-3 px-6">Transaction ID</th>
                  <th className="py-3 px-4">Type, Source &amp; Description</th>
                  <th className="py-3 px-4">{t.common.reference}</th>
                  <th className="py-3 px-4">{t.common.status}</th>
                  <th className="py-3 px-4">{t.common.date}</th>
                  <th className="py-3 px-6 text-right">{t.common.amount}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#174EA6]/8 text-xs">
                {filtered.map((tx) => (
                  <tr key={tx.transactionId} className="hover:bg-[#EAF1FC]/35 transition-colors">
                    <td className="py-3.5 px-6 font-mono font-medium text-[#0B1F45] tabular-nums whitespace-nowrap">
                      {tx.transactionId}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#0B1F45]">
                        {language === 'bn' && tx.descriptionBn ? tx.descriptionBn : tx.description}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-[#0B1F45]/60">
                        <span className="font-mono font-semibold text-[#174EA6]">{tx.type}</span>
                        <span>·</span>
                        <span className="px-1.5 py-0.5 rounded bg-[#EAF1FC] text-[#174EA6] font-mono text-[10px]">
                          {tx.source}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[#0B1F45]/70 whitespace-nowrap">
                      {tx.referenceId}
                    </td>
                    <td className="py-3.5 px-4 font-semibold">
                      <span
                        className={
                          tx.status === 'completed'
                            ? 'text-[#16A36A]'
                            : tx.status === 'pending'
                              ? 'text-[#F5A623]'
                              : 'text-[#E34B5B]'
                        }
                      >
                        {tx.status.charAt(0).toUpperCase() + tx.status.slice(1)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[#0B1F45]/60 whitespace-nowrap tabular-nums">
                      {new Date(tx.createdAt).toLocaleString()}
                    </td>
                    <td
                      className={`py-3.5 px-6 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                        tx.points_x100000 >= 0 ? 'text-[#16A36A]' : 'text-[#0B1F45]'
                      }`}
                    >
                      {formatPointsX100000(tx.points_x100000, { signed: true })} {t.common.pts}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
