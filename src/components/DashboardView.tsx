import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck2,
  Gift,
  HelpCircle,
  PlaySquare,
  Tv,
  Users,
  Video,
  Wallet as WalletIcon,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { getDhakaDateString } from '../data/mockSandbox';
import {
  formatBdtAmount,
  formatPointsX100000,
  formatPointsX100000AsBdt,
  resolveEffectiveBdtPer100Pts,
} from '../utils/points';

export const DashboardView: React.FC = () => {
  const { language, t } = useLanguage();
  const {
    user,
    wallet,
    settings,
    transactions,
    checkins,
    referrals,
    socialVideos,
    adStatus,
    tvRewardsSummary,
    claimDailyCheckin,
    busyAction,
  } = useRewards();

  const todayDhaka = getDhakaDateString();
  const checkedInToday = checkins.some((c) => c.dhakaDate === todayDhaka);
  const currentStreak = checkins[0]?.streakCount ?? 0;
  const qualifiedReferrals = referrals.filter(
    (r) => r.status === 'rewarded' || r.status === 'qualified'
  ).length;
  const totalVerifiedViews = socialVideos.reduce((acc, v) => acc + v.verifiedViews, 0);

  const effectiveRate = resolveEffectiveBdtPer100Pts(settings.conversionRateBdtPer100Pts);
  const bdtEstimate = formatPointsX100000AsBdt(wallet.availablePoints_x100000, effectiveRate);
  const dailyProgressPct = Math.min(
    100,
    Math.round(
      (wallet.todayEarnedPoints_x100000 / Math.max(1, settings.dailyEarnCapPoints_x100000)) * 100
    )
  );

  const tvWatchDesc = !tvRewardsSummary.rewardEnabled
    ? 'Live TV free streaming · Rewards paused by Admin'
    : tvRewardsSummary.rewardConfigPending
      ? '1 pt / 10 active min · Pending Admin daily limit'
      : `${formatPointsX100000(tvRewardsSummary.rewardPointsPerBlock_x100000)} ${t.common.pts}/10m · ${Math.floor(tvRewardsSummary.activeSecondsToday / 60)}/${tvRewardsSummary.dailyActiveLimitMinutes}m today`;

  const quickModules = [
    {
      to: '/quiz',
      title: t.nav.quiz,
      desc: `${formatPointsX100000(settings.quizPointsPerCorrect_x100000)} ${t.common.pts} / correct answer`,
      icon: HelpCircle,
    },
    {
      to: '/live-tv',
      title: t.nav.liveTv,
      desc: tvWatchDesc,
      icon: Tv,
    },
    {
      to: '/watch-ads',
      title: t.nav.watchAds,
      desc: settings.adProviderConfigured
        ? `${formatPointsX100000(settings.adPointsPerCompletion_x100000)} ${t.common.pts}/video (${adStatus.completedToday}/${adStatus.dailyLimit} today)`
        : `${formatPointsX100000(settings.adPointsPerCompletion_x100000)} ${t.common.pts}/video · Setup required`,
      icon: Video,
    },
    {
      to: '/checkin',
      title: t.nav.checkin,
      desc: `+${formatPointsX100000(settings.checkinDailyPoints_x100000)} ${t.common.pts} / Asia/Dhaka day`,
      icon: CalendarCheck2,
    },
    {
      to: '/social-video',
      title: t.nav.socialVideo,
      desc: `${formatPointsX100000(settings.socialPointsPer500Views_x100000)} ${t.common.pts} / 500 views`,
      icon: PlaySquare,
    },
    {
      to: '/referrals',
      title: t.nav.referrals,
      desc: `${formatPointsX100000(settings.referralRewardPoints_x100000)} ${t.common.pts} at ${formatPointsX100000(settings.referralQualificationThreshold_x100000)} qualifying pts`,
      icon: Users,
    },
    {
      to: '/rewards',
      title: t.nav.rewards,
      desc: 'BD Recharge (10,000+ pts) & Cash Withdrawal',
      icon: Gift,
    },
    {
      to: '/wallet',
      title: t.nav.wallet,
      desc: 'Balance & immutable points ledger',
      icon: WalletIcon,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#174EA6] mb-1">
            {user?.displayName} · ID {user?.referralCode}
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-[#0B1F45]">{t.dashboard.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.dashboard.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={claimDailyCheckin}
          disabled={checkedInToday || busyAction === 'checkin'}
          className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap ${
            checkedInToday
              ? 'bg-[#16A36A]/10 text-[#16A36A] border border-[#16A36A]/25 cursor-default'
              : 'glossy-primary-btn text-white'
          }`}
        >
          <CalendarCheck2 className="w-4 h-4" />
          {checkedInToday
            ? t.dashboard.checkedInToday
            : `${t.dashboard.claimCheckin} (+${formatPointsX100000(settings.checkinDailyPoints_x100000)} ${t.common.pts})`}
        </button>
      </div>

      {/* Prominent Glossy Navy Balance Card + Daily Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 glossy-navy-card rounded-3xl p-6 md:p-8 text-white flex flex-col justify-between transition-all duration-300 ease-out hover:scale-[1.01] hover:shadow-[0_26px_52px_-16px_rgba(11,31,69,0.5)] motion-reduce:transform-none">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
            <div>
              <div className="text-xs font-medium text-white/75 mb-1">
                {t.dashboard.availablePoints}
              </div>
              <div className="text-4xl md:text-5xl font-bold tracking-tight tabular-nums">
                {formatPointsX100000(wallet.availablePoints_x100000)}
                <span className="text-lg font-medium text-white/75 ml-2">{t.common.pts}</span>
              </div>
              <div className="text-xs text-[#EAF1FC]/80 mt-1.5 tabular-nums">
                ≈ ৳{bdtEstimate} {t.common.bdt} (100 {t.common.pts} = {formatBdtAmount(effectiveRate, true)})
              </div>
            </div>

            <Link
              to="/rewards"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-[#0B1F45] hover:bg-[#EAF1FC] text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              {t.nav.redeem}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-5 border-t border-white/15">
            <div>
              <div className="text-[11px] text-white/65">{t.dashboard.pendingPoints}</div>
              <div className="text-lg font-bold tabular-nums mt-0.5">
                {formatPointsX100000(wallet.pendingPoints_x100000)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-white/65">{t.dashboard.redeemedPoints}</div>
              <div className="text-lg font-bold tabular-nums mt-0.5">
                {formatPointsX100000(wallet.redeemedPoints_x100000)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-white/65">{t.dashboard.lifetimeEarned}</div>
              <div className="text-lg font-bold tabular-nums mt-0.5">
                {formatPointsX100000(wallet.lifetimeEarnedPoints_x100000)}
              </div>
            </div>
          </div>
        </div>

        {/* Daily Progress & Stats Card */}
        <div className="lg:col-span-4 glass-surface rounded-3xl p-6 flex flex-col justify-between transition-all duration-300 ease-out hover:scale-[1.015] hover:border-[#2878F0]/35 hover:shadow-[0_18px_36px_-12px_rgba(23,78,166,0.2)] motion-reduce:transform-none">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#0B1F45]/70">{t.dashboard.todayEarnings}</span>
              <span className="text-xs font-mono font-semibold text-[#2878F0] tabular-nums">
                {formatPointsX100000(wallet.todayEarnedPoints_x100000)} / {formatPointsX100000(settings.dailyEarnCapPoints_x100000)} {t.common.pts}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#EAF1FC] overflow-hidden mb-2">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#174EA6] to-[#2878F0] transition-all"
                style={{ width: `${dailyProgressPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#0B1F45]/55 tabular-nums">
              {dailyProgressPct}% of daily earning cap reached ({t.common.dhakaTime})
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-5 mt-5 border-t border-[#174EA6]/10">
            <div>
              <div className="text-[11px] text-[#0B1F45]/60">{t.dashboard.checkinStreak}</div>
              <div className="text-xl font-bold text-[#0B1F45] tabular-nums mt-0.5">
                {currentStreak} {t.checkin.days}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#0B1F45]/60">{t.dashboard.referralCount}</div>
              <div className="text-xl font-bold text-[#0B1F45] tabular-nums mt-0.5">
                {qualifiedReferrals} / {referrals.length}
              </div>
            </div>
          </div>
          <div className="pt-4 mt-4 border-t border-[#174EA6]/10 flex items-center justify-between text-xs">
            <span className="text-[#0B1F45]/60">{t.social.totalVerifiedViews}</span>
            <span className="font-mono font-semibold text-[#0B1F45] tabular-nums">
              {totalVerifiedViews.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Quick Actions Grid View */}
      <section>
        <h3 className="text-base font-bold text-[#0B1F45] mb-4">{t.dashboard.quickActions}</h3>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {quickModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.to}
                to={mod.to}
                className="glass-surface rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-all duration-300 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:border-[#2878F0]/45 hover:shadow-[0_18px_36px_-12px_rgba(23,78,166,0.22)] active:scale-[0.99] motion-reduce:transform-none group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-xl bg-[#EAF1FC] text-[#174EA6] group-hover:bg-[#2878F0] group-hover:text-white flex items-center justify-center shrink-0 transition-colors duration-300">
                    <Icon className="w-5 h-5" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#0B1F45]/35 group-hover:text-[#2878F0] group-hover:translate-x-0.5 shrink-0 transition-all duration-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#0B1F45] truncate">{mod.title}</div>
                  <div className="text-xs text-[#0B1F45]/60 line-clamp-2 mt-0.5">{mod.desc}</div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 7-Day Earnings & Activity Chart */}
      <section className="glass-surface rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-base font-bold text-[#0B1F45]">
              {language === 'bn' ? 'গত ৭ দিনের পয়েন্ট আয়' : '7-Day Verified Earnings'}
            </h3>
            <p className="text-xs text-[#0B1F45]/60">
              {language === 'bn' ? 'দৈনিক যাচাইকৃত পয়েন্ট বিতরণ' : 'Daily credited points across all earn modules'}
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-[#174EA6] tabular-nums">
            {t.dashboard.lifetimeEarned}: {formatPointsX100000(wallet.lifetimeEarnedPoints_x100000)} {t.common.pts}
          </span>
        </div>

        {(() => {
          const days = Array.from({ length: 7 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - (6 - i));
            const key = getDhakaDateString(d);
            const label = new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-US', {
              weekday: 'short',
              timeZone: 'Asia/Dhaka',
            }).format(d);
            const total_x100000 = transactions
              .filter(
                (tx) =>
                  tx.points_x100000 > 0 &&
                  tx.type !== 'REDEMPTION' &&
                  getDhakaDateString(new Date(tx.createdAt)) === key
              )
              .reduce((sum, tx) => sum + tx.points_x100000, 0);
            return { key, label, total_x100000 };
          });
          const maxVal = Math.max(2500000, ...days.map((d) => d.total_x100000));
          return (
            <div className="grid grid-cols-7 gap-3 items-end h-40 pt-4">
              {days.map((day) => {
                const heightPct = Math.max(8, Math.round((day.total_x100000 / maxVal) * 100));
                return (
                  <div key={day.key} className="flex flex-col items-center justify-end h-full gap-2">
                    <span className="text-[11px] font-mono font-semibold text-[#0B1F45]/75 tabular-nums">
                      {day.total_x100000 > 0 ? formatPointsX100000(day.total_x100000, { signed: true }) : '0'}
                    </span>
                    <div className="w-full max-w-[44px] flex-1 flex items-end bg-[#EAF1FC]/70 rounded-xl p-1">
                      <div
                        className="w-full rounded-lg bg-gradient-to-t from-[#0B1F45] via-[#174EA6] to-[#2878F0] transition-all"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-[#0B1F45]/60">{day.label}</span>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </section>

      {/* Recent Transactions Table */}
      <section className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#174EA6]/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <WalletIcon className="w-4 h-4 text-[#174EA6]" />
            <h3 className="text-base font-bold text-[#0B1F45]">{t.dashboard.recentTransactions}</h3>
          </div>
          <Link to="/transactions" className="text-xs font-semibold text-[#2878F0] hover:underline">
            {t.dashboard.viewAll}
          </Link>
        </div>

        {transactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#0B1F45]/60">
            No transactions yet. Complete a daily login or quiz to earn your first points.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#174EA6]/10 text-[11px] font-semibold text-[#0B1F45]/55">
                  <th className="py-3 px-6">{t.common.reference}</th>
                  <th className="py-3 px-4">Activity</th>
                  <th className="py-3 px-4">{t.common.status}</th>
                  <th className="py-3 px-6 text-right">{t.common.amount}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#174EA6]/8 text-sm">
                {transactions.slice(0, 5).map((tx) => (
                  <tr key={tx.transactionId} className="hover:bg-[#EAF1FC]/35 transition-colors">
                    <td className="py-3.5 px-6 font-mono text-xs text-[#0B1F45]/75 tabular-nums whitespace-nowrap">
                      {tx.transactionId}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#0B1F45]">
                        {language === 'bn' && tx.descriptionBn ? tx.descriptionBn : tx.description}
                      </div>
                      <div className="text-xs text-[#0B1F45]/50">
                        {tx.type} · {tx.source} · {new Date(tx.createdAt).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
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
