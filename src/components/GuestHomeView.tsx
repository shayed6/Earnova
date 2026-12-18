import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarCheck2,
  HelpCircle,
  Play,
  PlaySquare,
  Smartphone,
  Trophy,
  Tv,
  Users,
  Wallet,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { formatBdtAmount, formatPointsX100000, resolveEffectiveBdtPer100Pts } from '../utils/points';

export const GuestHomeView: React.FC = () => {
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const {
    categories,
    challenges,
    publicVideos,
    leaderboard,
    settings,
  } = useRewards();

  const effectiveRate = resolveEffectiveBdtPer100Pts(settings.conversionRateBdtPer100Pts);

  const platformGridCards = [
    {
      to: '/quiz',
      icon: HelpCircle,
      title: t.nav.quiz,
      metric: `+${formatPointsX100000(settings.quizPointsPerCorrect_x100000)} ${t.common.pts} / correct`,
      detail: language === 'bn'
        ? `দৈনিক সর্বোচ্চ ${settings.dailyQuizLimit}টি প্রশ্ন · ভুল উত্তরে ০ পয়েন্ট`
        : `Up to ${settings.dailyQuizLimit} questions/day · 0 pts wrong`,
    },
    {
      to: '/live-tv',
      icon: Tv,
      title: t.nav.liveTv,
      metric: `1 ${t.common.pts} / 10 active min`,
      detail: language === 'bn'
        ? 'Bangladesh TV, International TV ও Sports TV লাইভ'
        : 'Bangladesh TV, International TV & Sports TV streams',
    },
    {
      to: '/checkin',
      icon: CalendarCheck2,
      title: t.nav.checkin,
      metric: `+${formatPointsX100000(settings.checkinDailyPoints_x100000)} ${t.common.pts} / day`,
      detail: language === 'bn'
        ? 'প্রতিদিন Asia/Dhaka সময়ে একবার লগইন পুরস্কার'
        : 'Flat daily login reward once per Asia/Dhaka day',
    },
    {
      to: '/rewards',
      icon: Smartphone,
      title: t.redeem.mobileRechargeTab,
      metric: `Min ${formatPointsX100000(settings.minRechargePoints_x100000)} ${t.common.pts}`,
      detail: language === 'bn'
        ? '১০০ পয়েন্ট = ৳০.৫০ · সর্বনিম্ন ৳৫০.০০ মোবাইল রিচার্জ'
        : `100 pts = ${formatBdtAmount(effectiveRate, true)} · Minimum ৳50.00 BD Recharge`,
    },
    {
      to: '/rewards',
      icon: Wallet,
      title: t.redeem.cashWithdrawalTab,
      metric: `Min ${formatPointsX100000(settings.minWithdrawalPoints_x100000)} ${t.common.pts}`,
      detail: language === 'bn'
        ? 'সর্বনিম্ন ৳৫০০.০০ ক্যাশ উত্তোলন (অ্যাডমিন অনুমোদিত)'
        : 'Minimum ৳500.00 payout via Admin-configured bKash / Nagad',
    },
    {
      to: '/social-video',
      icon: PlaySquare,
      title: t.nav.socialVideo,
      metric: `+${formatPointsX100000(settings.socialPointsPer500Views_x100000)} ${t.common.pts} / 500 views`,
      detail: language === 'bn'
        ? 'যাচাইকৃত ইউটিউব ভিউ মাইলফলকে রিওয়ার্ড'
        : 'Verified view milestones with cumulative carryover',
    },
    {
      to: '/referrals',
      icon: Users,
      title: t.nav.referrals,
      metric: `+${formatPointsX100000(settings.referralRewardPoints_x100000)} ${t.common.pts}`,
      detail: language === 'bn'
        ? `বন্ধু ${formatPointsX100000(settings.referralQualificationThreshold_x100000)} পয়েন্ট অর্জন করলে বোনাস`
        : `Unlocks at ${formatPointsX100000(settings.referralQualificationThreshold_x100000)} qualifying pts`,
    },
    {
      to: '/watch-ads',
      icon: Play,
      title: t.nav.watchAds,
      metric: `+${formatPointsX100000(settings.adPointsPerCompletion_x100000)} ${t.common.pts} / ad`,
      detail: language === 'bn'
        ? `SSV অ্যাড নেটওয়ার্ক · দৈনিক সর্বোচ্চ ${settings.dailyAdLimit}টি ভিডিও`
        : `Server-verified SSV ads · Max ${settings.dailyAdLimit} videos/day`,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Rewardly Feature Grid View */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
          <div>
            <h3 className="text-lg font-bold text-[#0B1F45]">
              {language === 'bn' ? 'রিওয়ার্ডলি মডিউল ও আয়ের হার' : 'Explore Modules & Verified Rates'}
            </h3>
            <p className="text-xs text-[#0B1F45]/60">
              100 {t.common.pts} = {formatBdtAmount(effectiveRate, true)} · 1 {t.common.pts} = ৳{(effectiveRate / 100).toFixed(3)}
            </p>
          </div>
          <Link to="/rewards" className="text-xs font-semibold text-[#2878F0] hover:underline inline-flex items-center gap-1">
            {t.nav.rewards}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {platformGridCards.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={`${item.to}-${item.title}`}
                to={item.to}
                className="glass-surface rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-all duration-300 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:border-[#2878F0]/45 hover:shadow-[0_18px_36px_-12px_rgba(23,78,166,0.22)] active:scale-[0.99] motion-reduce:transform-none group"
              >
                <div className="space-y-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#EAF1FC] text-[#174EA6] group-hover:bg-[#2878F0] group-hover:text-white flex items-center justify-center transition-colors duration-300">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#0B1F45]">{item.title}</h4>
                    <div className="text-xs font-mono font-bold text-[#174EA6] tabular-nums mt-0.5">
                      {item.metric}
                    </div>
                  </div>
                  <p className="text-xs text-[#0B1F45]/65 leading-relaxed line-clamp-2">{item.detail}</p>
                </div>
                <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#2878F0]">
                  <span>Open</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Public Leaderboard Preview */}
      <section className="glass-surface rounded-3xl overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-[#174EA6]/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#F5A623]" />
            <h3 className="text-sm font-bold text-[#0B1F45]">{t.nav.leaderboard}</h3>
          </div>
          <Link to="/leaderboard" className="text-xs font-semibold text-[#2878F0] hover:underline">
            View All
          </Link>
        </div>
        <div className="divide-y divide-[#174EA6]/8">
          {leaderboard.slice(0, 4).map((entry) => (
            <div key={entry.uid} className="px-6 py-3 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-[#EAF1FC] text-[#174EA6] font-mono font-bold flex items-center justify-center tabular-nums">
                  {entry.rank}
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-[#0B1F45] truncate">{entry.displayName}</div>
                  <div className="text-[11px] text-[#0B1F45]/55 truncate">{entry.country}</div>
                </div>
              </div>
              <span className="font-mono font-bold text-[#174EA6] tabular-nums shrink-0">
                {formatPointsX100000(entry.points_x100000)} {t.common.pts}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Browse Quiz Categories */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-bold text-[#0B1F45]">{t.guestHome.exploreCategories}</h3>
            <p className="text-xs text-[#0B1F45]/60">
              {challenges.filter((c) => c.active).length} published questions ready for Guest &amp; Registered play
            </p>
          </div>
          <Link to="/quiz" className="text-xs font-semibold text-[#2878F0] hover:underline inline-flex items-center gap-1">
            {t.guestHome.playAsGuest}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {categories.filter((c) => c.active).map((cat) => {
            const count = challenges.filter((q) => q.active && q.categoryId === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/quiz?category=${encodeURIComponent(cat.id)}`)}
                className="glass-surface rounded-2xl p-4 sm:p-5 text-left transition-all duration-300 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:border-[#2878F0]/45 hover:shadow-[0_18px_36px_-12px_rgba(23,78,166,0.22)] active:scale-[0.99] motion-reduce:transform-none group"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EAF1FC] text-[#174EA6] group-hover:bg-[#2878F0] group-hover:text-white flex items-center justify-center transition-colors duration-300">
                    <HelpCircle className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-mono font-semibold text-[#174EA6] tabular-nums">
                    {count} Qs
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#0B1F45] mb-1">
                  {language === 'bn' ? cat.nameBn : cat.name}
                </h4>
                <p className="text-xs text-[#0B1F45]/65 line-clamp-2">{cat.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Public Videos Preview */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-bold text-[#0B1F45]">{t.guestHome.publicVideosTitle}</h3>
            <p className="text-xs text-[#0B1F45]/60">{t.guestHome.publicVideosSubtitle}</p>
          </div>
          <Link to="/videos" className="text-xs font-semibold text-[#2878F0] hover:underline inline-flex items-center gap-1">
            {t.nav.videos}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {publicVideos.filter((v) => v.active).slice(0, 3).map((vid) => (
            <Link
              key={vid.id}
              to="/videos"
              className="glass-surface rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all duration-300 ease-out hover:scale-[1.02] hover:-translate-y-0.5 hover:border-[#2878F0]/45 hover:shadow-[0_18px_36px_-12px_rgba(23,78,166,0.22)] active:scale-[0.99] motion-reduce:transform-none"
            >
              <div>
                <div className="text-[11px] font-semibold text-[#174EA6] mb-1.5">
                  {language === 'bn' ? vid.categoryBn : vid.category} · {vid.durationLabel}
                </div>
                <h4 className="text-sm font-bold text-[#0B1F45] mb-1">
                  {language === 'bn' ? vid.titleBn : vid.title}
                </h4>
                <p className="text-xs text-[#0B1F45]/60">{vid.creatorName}</p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2878F0]">
                <PlaySquare className="w-4 h-4" />
                <span>Watch Public Video</span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
};
