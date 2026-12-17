import React, { useState } from 'react';
import { Check, Copy, Link2, Share2, ShieldAlert, Users } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { formatPointsX100000 } from '../utils/points';

const STATUS_BADGE: Record<string, string> = {
  pending: 'bg-[#F5A623]/12 text-[#F5A623] border-[#F5A623]/30',
  qualified: 'bg-[#2878F0]/12 text-[#2878F0] border-[#2878F0]/30',
  rewarded: 'bg-[#16A36A]/12 text-[#16A36A] border-[#16A36A]/30',
  rejected: 'bg-[#E34B5B]/12 text-[#E34B5B] border-[#E34B5B]/30',
};

export const ReferralView: React.FC = () => {
  const { t } = useLanguage();
  const {
    user,
    wallet,
    referrals,
    myReferralRecord,
    settings,
    registerReferralCode,
    busyAction,
  } = useRewards();
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [bindCodeInput, setBindCodeInput] = useState('');
  const [bindFeedback, setBindFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const code = user?.referralCode || 'RW8842';
  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?ref=${code}` : `https://rewardly.app/?ref=${code}`;

  const qualifiedCount = referrals.filter(
    (r) => r.status === 'rewarded' || r.status === 'qualified'
  ).length;
  const totalEarned_x100000 = referrals
    .filter((r) => r.status === 'rewarded')
    .reduce((sum, r) => sum + r.rewardPoints_x100000, 0);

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
      await navigator
        .share({
          title: 'Join Rewardly',
          text: `Use my referral code ${code} on Rewardly — Play. Learn. Earn.`,
          url: shareUrl,
        })
        .catch(() => undefined);
    } else {
      await handleCopy(shareUrl, 'link');
    }
  };

  const handleBindReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await registerReferralCode(bindCodeInput);
    setBindFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setBindCodeInput('');
  };

  const bonusLabel = formatPointsX100000(settings.referralRewardPoints_x100000);
  const thresholdLabel = formatPointsX100000(settings.referralQualificationThreshold_x100000);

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
            +{formatPointsX100000(totalEarned_x100000)} {t.common.pts}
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
          <p className="text-xs text-white/80 mt-3">
            One-time bonus: +{bonusLabel} {t.common.pts} after your referred friend earns {thresholdLabel} qualifying {t.common.pts}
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

      {/* Bind Referral Code OR My Referral Progress */}
      {myReferralRecord ? (
        <div className="glass-surface rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F45]">
              <Link2 className="w-4 h-4 text-[#174EA6]" />
              <span>Your Linked Referrer Code: {myReferralRecord.referralCode}</span>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold uppercase ${
                STATUS_BADGE[myReferralRecord.status] || STATUS_BADGE.pending
              }`}
            >
              {myReferralRecord.status}
            </span>
          </div>
          <div className="flex justify-between text-xs text-[#0B1F45]/70 tabular-nums">
            <span>Your Qualifying Progress for Referrer Bonus</span>
            <span className="font-mono font-bold text-[#174EA6]">
              {formatPointsX100000(wallet.qualifyingEarnedPoints_x100000)} / {thresholdLabel} {t.common.pts}
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#EAF1FC] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#2878F0] transition-all"
              style={{
                width: `${Math.min(
                  100,
                  Math.round(
                    (wallet.qualifyingEarnedPoints_x100000 /
                      Math.max(1, settings.referralQualificationThreshold_x100000)) *
                      100
                  )
                )}%`,
              }}
            />
          </div>
        </div>
      ) : !user?.referredBy ? (
        <div className="glass-surface rounded-2xl p-5 space-y-3">
          <div className="text-xs font-bold text-[#0B1F45]">Have a Friend&apos;s Referral Code?</div>
          <form onSubmit={handleBindReferral} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              value={bindCodeInput}
              onChange={(e) => setBindCodeInput(e.target.value)}
              placeholder="Enter referral code (e.g. RW7842AB)"
              className="flex-1 h-11 px-4 rounded-xl bg-white border border-[#174EA6]/20 text-xs font-mono text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
            />
            <button
              type="submit"
              disabled={busyAction === 'referral'}
              className="h-11 px-5 rounded-xl glossy-primary-btn text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              Link Referral Code
            </button>
          </form>
          {bindFeedback && (
            <div className={`text-xs font-semibold ${bindFeedback.ok ? 'text-[#16A36A]' : 'text-[#E34B5B]'}`}>
              {bindFeedback.text}
            </div>
          )}
        </div>
      ) : null}

      {/* Anti-Abuse Policy */}
      <div className="glass-surface rounded-2xl p-5 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#174EA6] shrink-0 mt-0.5" />
        <div className="text-xs text-[#0B1F45]/75 space-y-1">
          <div className="font-bold text-[#0B1F45]">{t.referrals.rulesTitle}</div>
          <p>{settings.referralQualificationRule}</p>
          <p>
            Qualifying earnings include Quiz Challenge, Live TV Watch Rewards, Reward Video Ads, Daily Login, and Social Video milestones. Referral bonuses and admin adjustments do not count toward the {thresholdLabel} {t.common.pts} threshold, and redemptions never reduce qualifying points. Self-referrals, duplicate accounts, and referral loops are blocked server-side.
          </p>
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
            {referrals.map((r) => {
              const threshold = r.qualificationThreshold_x100000 || settings.referralQualificationThreshold_x100000;
              const pct = Math.min(100, Math.round((r.qualifyingPoints_x100000 / Math.max(1, threshold)) * 100));
              return (
                <div key={r.referralId} className="px-6 py-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[#0B1F45]">
                        {r.referredName} · {r.referredEmailMasked}
                      </div>
                      <div className="text-[#0B1F45]/55">{r.qualificationReason}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold uppercase ${
                          STATUS_BADGE[r.status] || STATUS_BADGE.pending
                        }`}
                      >
                        {r.status}
                      </span>
                      <div className="font-mono font-bold text-[#0B1F45] tabular-nums">
                        {r.status === 'rewarded'
                          ? `+${formatPointsX100000(r.rewardPoints_x100000)} ${t.common.pts}`
                          : `0 / ${formatPointsX100000(r.rewardPoints_x100000)} ${t.common.pts}`}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#0B1F45]/60 tabular-nums">
                      <span>Friend Qualifying Progress</span>
                      <span className="font-mono font-semibold text-[#174EA6]">
                        {formatPointsX100000(r.qualifyingPoints_x100000)} / {formatPointsX100000(threshold)} {t.common.pts} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#EAF1FC] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          r.status === 'rewarded' ? 'bg-[#16A36A]' : 'bg-[#2878F0]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
