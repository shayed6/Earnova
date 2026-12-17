import React, { useEffect, useState } from 'react';
import { CalendarCheck2, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { getDhakaDateString } from '../data/mockSandbox';
import { formatPointsX100000 } from '../utils/points';

export const DailyCheckinView: React.FC = () => {
  const { language, t } = useLanguage();
  const { checkins, settings, claimDailyCheckin, busyAction } = useRewards();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [dhakaClock, setDhakaClock] = useState<string>('');

  useEffect(() => {
    const updateClock = () => {
      setDhakaClock(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Dhaka',
          dateStyle: 'medium',
          timeStyle: 'medium',
        }).format(new Date())
      );
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, []);

  const todayDhaka = getDhakaDateString();
  const claimedToday = checkins.some((c) => c.dhakaDate === todayDhaka);
  const currentStreak = checkins[0]?.streakCount ?? 0;

  const handleClaim = async () => {
    const res = await claimDailyCheckin();
    setFeedback({ ok: res.ok, text: res.message });
  };

  const dailyRewardLabel = formatPointsX100000(settings.checkinDailyPoints_x100000);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F45]">{t.checkin.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.checkin.subtitle}</p>
        </div>
        <div className="glass-surface rounded-xl px-4 py-2 text-xs font-mono text-[#174EA6] tabular-nums">
          {t.common.dhakaTime}: {dhakaClock}
        </div>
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

      {/* Daily Login Hero */}
      <div className="glossy-navy-card rounded-3xl p-6 md:p-8 text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-8 h-8 text-[#EAF1FC]" />
          </div>
          <div>
            <div className="text-xs text-white/75 mb-1">{t.checkin.dailyReward}</div>
            <div className="text-3xl font-bold tabular-nums">
              +{dailyRewardLabel} {t.common.pts}
            </div>
            <div className="text-xs text-white/75 mt-1 tabular-nums">
              Date Key: <span className="font-mono">{todayDhaka}</span> · Consecutive Days: {currentStreak}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClaim}
          disabled={claimedToday || busyAction === 'checkin'}
          className={`min-h-[48px] px-6 py-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] ${
            claimedToday
              ? 'bg-white/15 text-white/80 cursor-default'
              : 'bg-white text-[#0B1F45] hover:bg-[#EAF1FC]'
          }`}
        >
          {claimedToday ? <CheckCircle2 className="w-4 h-4 text-[#16A36A]" /> : <CalendarCheck2 className="w-4 h-4" />}
          {claimedToday ? t.checkin.claimedToday : t.checkin.claimNow}
        </button>
      </div>

      {/* 7-Day Flat Visual Calendar Strip */}
      <div className="grid grid-cols-3 sm:grid-cols-7 gap-3">
        {[1, 2, 3, 4, 5, 6, 7].map((day) => {
          const completed = day <= (currentStreak % 7 || (currentStreak > 0 ? 7 : 0));
          return (
            <div
              key={day}
              className={`rounded-2xl p-4 text-center border transition-colors ${
                completed
                  ? 'bg-[#16A36A]/10 border-[#16A36A]/30 text-[#0B1F45]'
                  : 'glass-surface text-[#0B1F45]/75'
              }`}
            >
              <div className="text-xs font-semibold mb-1">Day {day}</div>
              <div className="text-base font-bold font-mono tabular-nums text-[#174EA6]">
                +{dailyRewardLabel}
              </div>
              <div className="text-[11px] text-[#0B1F45]/55 mt-1">
                {completed ? 'Claimed' : 'Daily'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Policy Disclosure */}
      <div className="glass-surface rounded-2xl p-5 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#174EA6] shrink-0 mt-0.5" />
        <div className="text-xs text-[#0B1F45]/75 space-y-1">
          <div className="font-bold text-[#0B1F45]">
            {language === 'bn' ? 'দৈনিক লগইন নীতি' : 'Daily Login Reward Policy'}
          </div>
          <p>
            {language === 'bn'
              ? `প্রতিটি নিবন্ধিত অ্যাকাউন্ট Asia/Dhaka দিনে একবার +${dailyRewardLabel} পয়েন্ট দাবি করতে পারবেন। গেস্ট মোডে কোনো পয়েন্ট যুক্ত হয় না এবং রিফ্রেশ বা একাধিক ডিভাইস দিয়ে ডুপ্লিকেট দাবি সার্ভার থেকে ব্লক করা হয়।`
              : `Registered members earn a flat +${dailyRewardLabel} ${t.common.pts} once per Asia/Dhaka calendar day, protected by a deterministic server-side idempotency key. Guest accounts cannot claim daily login rewards, and no extra weekly or monthly streak bonuses apply.`}
          </p>
        </div>
      </div>

      {/* History */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#174EA6]/10">
          <h3 className="text-sm font-bold text-[#0B1F45]">{t.checkin.history}</h3>
        </div>
        {checkins.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#0B1F45]/60">No daily login claims recorded yet.</div>
        ) : (
          <div className="divide-y divide-[#174EA6]/8">
            {checkins.map((c) => (
              <div key={c.checkinId} className="px-6 py-3.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-[#0B1F45]">
                    {c.dhakaDate} · Day {c.streakCount}
                  </div>
                  <div className="text-[#0B1F45]/55 capitalize">{c.bonusType} login reward</div>
                </div>
                <span className="font-mono font-bold text-[#16A36A] tabular-nums">
                  +{formatPointsX100000(c.rewardPoints_x100000)} {t.common.pts}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
