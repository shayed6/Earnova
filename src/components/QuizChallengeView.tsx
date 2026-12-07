import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, ShieldCheck, Trophy, XCircle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { QuizChallenge, QuizDifficulty } from '../types/rewards';
import { getDhakaDateString } from '../data/mockSandbox';

export const QuizChallengeView: React.FC = () => {
  const { language, t } = useLanguage();
  const {
    categories,
    challenges,
    quizAttempts,
    leaderboard,
    settings,
    submitQuizAnswer,
    busyAction,
  } = useRewards();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | QuizDifficulty>('all');
  const [activeQuestion, setActiveQuestion] = useState<QuizChallenge | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [startTimeMs, setStartTimeMs] = useState<number>(0);
  const [resultBanner, setResultBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const todayAttempts = quizAttempts.filter(
    (a) => getDhakaDateString(new Date(a.createdAt)) === getDhakaDateString()
  ).length;

  useEffect(() => {
    if (!activeQuestion || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setActiveQuestion(null);
          setResultBanner({ ok: false, text: 'Time expired before submission.' });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeQuestion, secondsLeft]);

  const filteredQuestions = challenges.filter((q) => {
    if (!q.active) return false;
    if (selectedCategory !== 'all' && q.categoryId !== selectedCategory) return false;
    if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
    return true;
  });

  const handleStart = (q: QuizChallenge) => {
    setResultBanner(null);
    setSelectedOption(null);
    setActiveQuestion(q);
    setSecondsLeft(q.timeLimitSec);
    setStartTimeMs(Date.now());
  };

  const handleSubmit = async () => {
    if (!activeQuestion || selectedOption === null) return;
    const elapsed = Date.now() - startTimeMs;
    const res = await submitQuizAnswer(activeQuestion.id, selectedOption, elapsed);
    setResultBanner({ ok: Boolean(res.isCorrect), text: res.message });
    setActiveQuestion(null);
    setSelectedOption(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F45]">{t.quiz.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.quiz.subtitle}</p>
        </div>
        <div className="glass-surface rounded-xl px-4 py-2.5 text-xs font-semibold text-[#0B1F45] tabular-nums">
          {t.quiz.attemptsToday}: {todayAttempts} / {settings.dailyQuizLimit}
        </div>
      </div>

      {/* Server Verification Disclosure */}
      <div className="rounded-2xl bg-[#EAF1FC] border border-[#174EA6]/15 px-4 py-3 flex items-center gap-3 text-xs text-[#174EA6] font-medium">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>{t.quiz.serverVerifiedNote}</span>
      </div>

      {resultBanner && (
        <div
          className={`rounded-2xl p-4 border flex items-center gap-3 text-sm font-semibold ${
            resultBanner.ok
              ? 'bg-[#16A36A]/10 border-[#16A36A]/25 text-[#16A36A]'
              : 'bg-[#E34B5B]/10 border-[#E34B5B]/25 text-[#E34B5B]'
          }`}
        >
          {resultBanner.ok ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <XCircle className="w-5 h-5 shrink-0" />}
          <span>{resultBanner.text}</span>
        </div>
      )}

      {/* Active Timed Question Modal/Card */}
      {activeQuestion && (
        <div className="glossy-navy-card rounded-3xl p-6 md:p-8 text-white">
          <div className="flex items-center justify-between gap-4 mb-5">
            <span className="text-xs font-semibold text-[#EAF1FC]/85">
              {activeQuestion.difficulty.toUpperCase()} · +{activeQuestion.points} {t.common.pts}
            </span>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/15 font-mono text-sm font-bold tabular-nums">
              <Clock className="w-4 h-4" />
              {secondsLeft}s
            </div>
          </div>

          <h3 className="text-lg md:text-xl font-bold mb-6">
            {language === 'bn' && activeQuestion.promptBn ? activeQuestion.promptBn : activeQuestion.prompt}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
            {(language === 'bn' && activeQuestion.optionsBn?.length
              ? activeQuestion.optionsBn
              : activeQuestion.options
            ).map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedOption(idx)}
                className={`min-h-[48px] px-4 py-3 rounded-xl text-left text-sm font-medium border transition-all ${
                  selectedOption === idx
                    ? 'bg-white text-[#0B1F45] border-white shadow-md'
                    : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setActiveQuestion(null)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={selectedOption === null || busyAction === 'quiz'}
              className="min-h-[42px] px-6 py-2 rounded-xl bg-white text-[#0B1F45] hover:bg-[#EAF1FC] text-xs font-bold disabled:opacity-50"
            >
              {t.quiz.submitAnswer}
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white rounded-xl border border-[#174EA6]/10">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              selectedCategory === 'all' ? 'bg-[#0B1F45] text-white' : 'text-[#0B1F45]/70 hover:bg-[#EAF1FC]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                selectedCategory === cat.id ? 'bg-[#0B1F45] text-white' : 'text-[#0B1F45]/70 hover:bg-[#EAF1FC]'
              }`}
            >
              {language === 'bn' ? cat.nameBn : cat.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 bg-white rounded-xl border border-[#174EA6]/10">
          {(['all', 'easy', 'medium', 'hard'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setDifficultyFilter(lvl)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                difficultyFilter === lvl ? 'bg-[#2878F0] text-white' : 'text-[#0B1F45]/70 hover:bg-[#EAF1FC]'
              }`}
            >
              {lvl === 'all' ? 'All' : t.quiz[lvl]}
            </button>
          ))}
        </div>
      </div>

      {/* Main Grid: Challenges + Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          {filteredQuestions.map((q) => {
            const attempted = quizAttempts.find((a) => a.questionId === q.id);
            const cat = categories.find((c) => c.id === q.categoryId);
            return (
              <div key={q.id} className="glass-surface rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs text-[#0B1F45]/55 mb-1">
                    {language === 'bn' ? cat?.nameBn : cat?.name} · {t.quiz[q.difficulty]} · {q.timeLimitSec}s
                  </div>
                  <h4 className="text-sm font-bold text-[#0B1F45] mb-1">
                    {language === 'bn' && q.promptBn ? q.promptBn : q.prompt}
                  </h4>
                  <div className="text-xs font-semibold text-[#2878F0] tabular-nums">
                    Reward: +{q.points} {t.common.pts}
                  </div>
                </div>

                {attempted ? (
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      attempted.isCorrect ? 'text-[#16A36A]' : 'text-[#E34B5B]'
                    }`}
                  >
                    {attempted.isCorrect ? `Completed (+${attempted.pointsAwarded} pts)` : 'Attempted (0 pts)'}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(activeQuestion) || todayAttempts >= settings.dailyQuizLimit}
                    onClick={() => handleStart(q)}
                    className="min-h-[40px] px-4 py-2 rounded-xl glossy-primary-btn text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                  >
                    {t.quiz.startQuestion}
                  </button>
                )}
              </div>
            );
          })}

          {/* Quiz History */}
          <div className="glass-surface rounded-2xl overflow-hidden mt-6">
            <div className="px-5 py-4 border-b border-[#174EA6]/10 flex items-center gap-2">
              <Award className="w-4 h-4 text-[#174EA6]" />
              <h3 className="text-sm font-bold text-[#0B1F45]">{t.quiz.history}</h3>
            </div>
            {quizAttempts.length === 0 ? (
              <p className="p-6 text-xs text-[#0B1F45]/60 text-center">No quiz attempts recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#174EA6]/8">
                {quizAttempts.map((a) => (
                  <div key={a.attemptId} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0B1F45] truncate">{a.questionPrompt}</div>
                      <div className="text-[#0B1F45]/50">{new Date(a.createdAt).toLocaleString()}</div>
                    </div>
                    <span className={`font-mono font-bold tabular-nums shrink-0 ${a.isCorrect ? 'text-[#16A36A]' : 'text-[#E34B5B]'}`}>
                      {a.isCorrect ? `+${a.pointsAwarded} pts` : '0 pts'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Leaderboard */}
        <aside className="lg:col-span-4 glass-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#174EA6]/10 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#F5A623]" />
            <h3 className="text-sm font-bold text-[#0B1F45]">{t.quiz.leaderboard}</h3>
          </div>
          <div className="divide-y divide-[#174EA6]/8">
            {leaderboard.map((entry) => (
              <div key={entry.uid} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-[#EAF1FC] text-[#174EA6] font-mono font-bold flex items-center justify-center tabular-nums">
                    {entry.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0B1F45] truncate">{entry.displayName}</div>
                    <div className="text-[11px] text-[#0B1F45]/55 truncate">
                      {entry.country} · {entry.quizzesWon} wins
                    </div>
                  </div>
                </div>
                <span className="font-mono font-bold text-[#174EA6] tabular-nums shrink-0">
                  {entry.points.toLocaleString()} pts
                </span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};
