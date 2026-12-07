import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  HelpCircle,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface AdBlockNoticeCardProps {
  checking: boolean;
  onRetryDetection: () => void;
  onRefreshPage?: () => void;
}

export const AdBlockNoticeCard: React.FC<AdBlockNoticeCardProps> = ({
  checking,
  onRetryDetection,
  onRefreshPage,
}) => {
  const { t } = useLanguage();
  const [helpOpen, setHelpOpen] = useState(false);

  const handleRefresh = () => {
    if (onRefreshPage) {
      onRefreshPage();
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  return (
    <div
      role="alert"
      aria-live="polite"
      className="rounded-3xl bg-white border border-[#F5A623]/45 shadow-lg shadow-[#0B1F45]/5 p-6 md:p-7 space-y-5"
    >
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F5A623]/12 border border-[#F5A623]/25 text-[#b5720b] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#b5720b]">
              <span>{t.ads.adBlockAdvisoryBadge}</span>
            </div>
            <h3 className="text-lg font-bold text-[#0B1F45]">{t.ads.adBlockTitle}</h3>
            <p className="text-sm text-[#0B1F45]/80 leading-relaxed">{t.ads.adBlockBody}</p>
            <p className="text-xs text-[#0B1F45]/60 flex items-center gap-1.5 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
              <span>{t.ads.adBlockPrivacyNote}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap md:flex-col lg:flex-row items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={checking}
            onClick={onRetryDetection}
            className="min-h-[42px] px-4 py-2 rounded-xl glossy-primary-btn text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-55 whitespace-nowrap"
          >
            <RotateCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            {checking ? t.ads.retryingDetection : t.ads.retryDetectionBtn}
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EAF1FC] hover:bg-[#dce8fb] text-[#174EA6] border border-[#174EA6]/15 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {t.ads.refreshPageBtn}
          </button>
        </div>
      </div>

      {/* Collapsible Browser Blocker Help Guide */}
      <div className="pt-4 border-t border-[#174EA6]/10">
        <button
          type="button"
          onClick={() => setHelpOpen((prev) => !prev)}
          aria-expanded={helpOpen}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#174EA6] hover:text-[#0B1F45] transition-colors"
        >
          <HelpCircle className="w-4 h-4 shrink-0" />
          <span>{t.ads.adBlockHelpToggle}</span>
          {helpOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {helpOpen && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl bg-[#F4F7FC] border border-[#174EA6]/10 p-4 space-y-1">
              <div className="font-bold text-[#0B1F45]">{t.ads.helpChromeTitle}</div>
              <p className="text-[#0B1F45]/75 leading-relaxed">{t.ads.helpChromeSteps}</p>
            </div>
            <div className="rounded-2xl bg-[#F4F7FC] border border-[#174EA6]/10 p-4 space-y-1">
              <div className="font-bold text-[#0B1F45]">{t.ads.helpBraveTitle}</div>
              <p className="text-[#0B1F45]/75 leading-relaxed">{t.ads.helpBraveSteps}</p>
            </div>
            <div className="rounded-2xl bg-[#F4F7FC] border border-[#174EA6]/10 p-4 space-y-1">
              <div className="font-bold text-[#0B1F45]">{t.ads.helpSafariTitle}</div>
              <p className="text-[#0B1F45]/75 leading-relaxed">{t.ads.helpSafariSteps}</p>
            </div>
            <div className="rounded-2xl bg-[#F4F7FC] border border-[#174EA6]/10 p-4 space-y-1">
              <div className="font-bold text-[#0B1F45]">{t.ads.helpDnsTitle}</div>
              <p className="text-[#0B1F45]/75 leading-relaxed">{t.ads.helpDnsSteps}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
