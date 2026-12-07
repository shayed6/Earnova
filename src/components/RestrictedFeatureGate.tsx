import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Lock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';

export const RestrictedFeatureGate: React.FC<{
  feature: string;
  targetPath: string;
}> = ({ feature, targetPath }) => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { openAuthModal } = useRewards();

  return (
    <div className="max-w-lg mx-auto my-8 glass-surface rounded-3xl p-8 text-center space-y-5">
      <div className="w-14 h-14 rounded-2xl bg-[#EAF1FC] text-[#174EA6] flex items-center justify-center mx-auto">
        <Lock className="w-7 h-7" />
      </div>

      <div>
        <div className="text-xs font-bold uppercase tracking-wide text-[#2878F0] mb-1">
          {feature}
        </div>
        <h2 className="text-xl font-bold text-[#0B1F45] mb-2">{t.conversionModal.title}</h2>
        <p className="text-xs text-[#0B1F45]/70 leading-relaxed">{t.conversionModal.subtitle}</p>
      </div>

      <div className="space-y-2.5 pt-2">
        <button
          type="button"
          onClick={() => openAuthModal('register', targetPath)}
          className="w-full min-h-[44px] rounded-xl glossy-primary-btn text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
        >
          {t.conversionModal.createAccountBtn}
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => openAuthModal('login', targetPath)}
          className="w-full min-h-[44px] rounded-xl bg-[#EAF1FC] hover:bg-[#dce8fb] text-[#174EA6] text-sm font-semibold"
        >
          {t.conversionModal.loginBtn}
        </button>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="w-full min-h-[40px] rounded-xl text-xs font-semibold text-[#0B1F45]/65 hover:bg-[#F4F7FC]"
        >
          {t.conversionModal.continueBrowsingBtn}
        </button>
      </div>
    </div>
  );
};
