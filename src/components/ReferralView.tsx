import React, { useState } from 'react';
import { Check, Copy, Share2, ShieldAlert, Users } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';

export const ReferralView: React.FC = () => {
  const { t } = useLanguage();
  const { user, referrals, settings } = useRewards();
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const code = user?.referralCode || 'CREST8842';
  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?ref=${code}` : `https://crestpoints.app/?ref=${code}`;

  const qualifiedCount = referrals.filter((r) => r.status === 'qualified').length;
  const totalEarned = referrals.reduce((sum, r) => sum + r.rewardPoints, 0);

  const handleCopy = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'code') {
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      await navigator.share({
        title: 'Join CrestPoints Rewards',
        text: `Use my referral code ${code} on CrestPoints Rewards.`,
        url: shareUrl,
      }).catch(() => undefined);
    } else {
      await handleCopy(shareUrl, 'link');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#0B1F45]">{t.referrals.title}</h2>
        <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.referrals.subtitle}</p>
      </div>

      {/* Referral Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.referrals.totalReferrals}</div>
          <div className="text-2xl font-bold text-[#0B1F45] tabular-nums">{referrals.length}</div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.referrals.qualifiedReferrals}</div>
          <div className="text-2xl font-bold text-[#174EA6] tabular-nums">{qualifiedCount}</div>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <div className="text-xs text-[#0B1F45]/60 mb-1">{t.referrals.totalEarned}</div>
          <div className="text-2xl font-bold text-[#16A36A] tabular-nums">
            +{totalEarned} {t.common.pts}
          </div>
        </div>
      </div>

      {/* Code & Link Card */}
      <div className="glossy-navy-card rounded-3xl p-6 md:p-8 text-white grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div>
          <div className="text-xs text-white/75 mb-1.5">{t.referrals.yourCode}</div>
          <div className="flex items-center gap-3">
            <span className="text-2xl font-mono font-bold tracking-wider">{code}</span>
            <button
              type="button"
              onClick={() => handleCopy(code, 'code')}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? t.common.copied : t.common.copy}
            </button>
          </div>
          <p className="text-xs text-white/75 mt-3">
            Reward per qualified referral: +{settings.referralRewardPoints} {t.common.pts}
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="text-xs text-white/75">{t.referrals.yourLink}</div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="flex-1 h-11 px-3.5 rounded-xl bg-white/10 border border-white/20 text-xs font-mono text-white truncate focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleCopy(shareUrl, 'link')}
              className="min-h-[44px] px-4 rounded-xl bg-white text-[#0B1F45] text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLink ? t.common.copied : t.common.copy}
            </button>
            <button
              type="button"
              onClick={handleShare}
              aria-label={t.common.share}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Anti-Abuse Policy */}
      <div className="glass-surface rounded-2xl p-5 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#174EA6] shrink-0 mt-0.5" />
        <div className="text-xs text-[#0B1F45]/75 space-y-1">
          <div className="font-bold text-[#0B1F45]">{t.referrals.rulesTitle}</div>
          <p>{settings.referralQualificationRule}</p>
          <p>Self-referrals, duplicate accounts, and matching suspicious device fingerprints are blocked server-side.</p>
        </div>
      </div>

      {/* Referral History */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#174EA6]/10 flex items-center gap-2">
          <Users className="w-4 h-4 text-[#174EA6]" />
          <h3 className="text-sm font-bold text-[#0B1F45]">{t.referrals.history}</h3>
        </div>
        {referrals.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#0B1F45]/60">No referrals recorded yet.</div>
        ) : (
          <div className="divide-y divide-[#174EA6]/8">
            {referrals.map((r) => (
              <div key={r.referralId} className="px-6 py-3.5 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-semibold text-[#0B1F45]">
                    {r.referredName} · {r.referredEmailMasked}
                  </div>
                  <div className="text-[#0B1F45]/55">{r.qualificationReason}</div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`font-semibold capitalize ${
                      r.status === 'qualified'
                        ? 'text-[#16A36A]'
                        : r.status === 'pending'
                          ? 'text-[#F5A623]'
                          : 'text-[#E34B5B]'
                    }`}
                  >
                    {r.status}
                  </div>
                  <div className="font-mono font-bold text-[#0B1F45] tabular-nums">
                    +{r.rewardPoints} {t.common.pts}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
