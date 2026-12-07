import React from 'react';
import { AlertCircle, ShieldCheck, Tv } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';

export const RewardedAdsView: React.FC = () => {
  const { t } = useLanguage();
  const { settings, transactions } = useRewards();

  const adTxns = transactions.filter((tx) => tx.type === 'ad_reward');
  const totalAdPts = adTxns.reduce((sum, tx) => sum + tx.pointsAmount, 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#0B1F45]">{t.ads.title}</h2>
        <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.ads.subtitle}</p>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.ads.rewardPerAd}</div>
          <div className="text-2xl font-bold text-[#0B1F45] tabular-nums">
            {settings.adPointsPerCompletion} {t.common.pts}
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.ads.dailyLimit}</div>
          <div className="text-2xl font-bold text-[#0B1F45] tabular-nums">
            0 / {settings.dailyAdLimit}
          </div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.ads.totalAdRewards}</div>
          <div className="text-2xl font-bold text-[#16A36A] tabular-nums">
            {totalAdPts.toLocaleString()} {t.common.pts}
          </div>
        </div>
      </div>

      {/* Honest Provider Status & Watch Placement */}
      <div className="glass-surface rounded-3xl p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5A623]">
              <AlertCircle className="w-4 h-4" />
              <span>
                {settings.adProviderConfigured ? 'Provider Active' : t.ads.unavailableTitle}
              </span>
            </div>
            <p className="text-sm text-[#0B1F45]/75 leading-relaxed">
              {t.ads.unavailableDesc}
            </p>
            <div className="pt-2 flex items-center gap-2 text-xs text-[#174EA6] font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Active Adapter: {settings.adProviderName}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={!settings.adProviderConfigured}
            className="min-h-[48px] px-6 py-3 rounded-xl glossy-primary-btn text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
          >
            <Tv className="w-4 h-4" />
            {settings.adProviderConfigured ? t.ads.watchBtn : t.common.unavailable}
          </button>
        </div>
      </div>

      {/* Verified Ad History */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#174EA6]/10">
          <h3 className="text-sm font-bold text-[#0B1F45]">{t.ads.historyTitle}</h3>
        </div>
        {adTxns.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#0B1F45]/60">
            No server-verified ad completions recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-[#174EA6]/8">
            {adTxns.map((tx) => (
              <div key={tx.transactionId} className="px-6 py-3.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-[#0B1F45]">{tx.description}</div>
                  <div className="text-[#0B1F45]/50">{new Date(tx.createdAt).toLocaleString()}</div>
                </div>
                <span className="font-mono font-bold text-[#16A36A] tabular-nums">
                  +{tx.pointsAmount} {t.common.pts}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
