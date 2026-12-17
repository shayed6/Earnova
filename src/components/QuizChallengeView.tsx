import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import {
  GuestQuizAnswerRecord,
  GuestQuizSession,
  QuizChallenge,
  QuizDifficulty,
} from '../types/rewards';
import { getDhakaDateString } from '../data/mockSandbox';
import { formatPointsX100000 } from '../utils/points';
import { detectAdBlockStatus } from '../utils/adBlockDetector';

const GUEST_SESSION_KEY = 'rewardly_guest_quiz_session';

function loadGuestSession(): GuestQuizSession {
  if (typeof window === 'undefined') {
    return { totalPlayed: 0, correctCount: 0, records: [], updatedAt: '' };
  }
  try {
    const raw = window.sessionStorage.getItem(GUEST_SESSION_KEY);
    if (!raw) {
      return { totalPlayed: 0, correctCount: 0, records: [], updatedAt: '' };
    }
    const parsed = JSON.parse(raw) as Partial<GuestQuizSession>;
    return {
      totalPlayed: Number(parsed.totalPlayed ?? 0),
      correctCount: Number(parsed.correctCount ?? 0),
      records: Array.isArray(parsed.records) ? parsed.records : [],
      updatedAt: parsed.updatedAt || '',
    };
  } catch {
    return { totalPlayed: 0, correctCount: 0, records: [], updatedAt: '' };
  }
}

function buildSafeQuizAdHtml(key: string, scriptSrc: string, width: number, height: number): string {
  const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeSrc = encodeURI(scriptSrc);
  return `<!doctype html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;background:transparent;"><script>var atOptions={'key':'${safeKey}','format':'iframe','height':${Math.max(50, Math.trunc(height))},'width':${Math.max(160, Math.trunc(width))},'params':{}};</script><script src="${safeSrc}"></script></body></html>`;
}

export const QuizChallengeView: React.FC = () => {
  const { language, t } = useLanguage();
  const [searchParams] = useSearchParams();
  const {
    permissions,
    categories,
    challenges,
    quizAttempts,
    leaderboard,
    settings,
    submitQuizAnswer,
    checkGuestQuizAnswer,
    openAuthModal,
    busyAction,
  } = useRewards();

  const initialCat = searchParams.get('category') || 'all';
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCat);
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | QuizDifficulty>('all');

  // Active Quiz state
  const [roundQueue, setRoundQueue] = useState<QuizChallenge[]>([]);
  const [roundIndex, setRoundIndex] = useState<number>(0);
  const [roundRecords, setRoundRecords] = useState<GuestQuizAnswerRecord[]>([]);
  const [showResultScreen, setShowResultScreen] = useState<boolean>(false);
  const [completedInSession, setCompletedInSession] = useState<number>(0);
  const [adBlockActive, setAdBlockActive] = useState<boolean>(false);

  const [activeQuestion, setActiveQuestion] = useState<QuizChallenge | null>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [startTimeMs, setStartTimeMs] = useState<number>(0);
  const [lastFeedback, setLastFeedback] = useState<{
    ok: boolean;
    text: string;
    correctAnswerText?: string;
  } | null>(null);

  const [guestSession, setGuestSession] = useState<GuestQuizSession>(loadGuestSession);

  useEffect(() => {
    const catParam = searchParams.get('category');
    if (catParam) setSelectedCategory(catParam);
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    void detectAdBlockStatus().then((res) => {
      if (active) setAdBlockActive(res.likelyBlocked);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !permissions.isGuest) return;
    try {
      window.sessionStorage.setItem(GUEST_SESSION_KEY, JSON.stringify(guestSession));
    } catch {
      // Ignore storage quota issues
    }
  }, [guestSession, permissions.isGuest]);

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
          setRoundQueue([]);
          setLastFeedback({ ok: false, text: 'Time expired before submission.' });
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

  const handleStartSingle = (q: QuizChallenge) => {
    setLastFeedback(null);
    setShowResultScreen(false);
    setRoundQueue([q]);
    setRoundIndex(0);
    setRoundRecords([]);
    setSelectedOption(null);
    setActiveQuestion(q);
    setSecondsLeft(q.timeLimitSec);
    setStartTimeMs(Date.now());
  };

  const handleStartRandomRound = () => {
    const pool = [...filteredQuestions];
    if (pool.length === 0) return;
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const selected = pool.slice(0, Math.min(5, pool.length));
    setLastFeedback(null);
    setShowResultScreen(false);
    setRoundQueue(selected);
    setRoundIndex(0);
    setRoundRecords([]);
    setSelectedOption(null);
    setActiveQuestion(selected[0]);
    setSecondsLeft(selected[0].timeLimitSec);
    setStartTimeMs(Date.now());
  };

  const handleSubmit = async () => {
    if (!activeQuestion || selectedOption === null) return;
    const elapsed = Date.now() - startTimeMs;
    const optionsList =
      language === 'bn' && activeQuestion.optionsBn?.length
        ? activeQuestion.optionsBn
        : activeQuestion.options;

    if (permissions.isGuest) {
      const res = await checkGuestQuizAnswer(activeQuestion.id, selectedOption, elapsed);
      const correctIdx = res.correctIndex ?? 0;
      const correctAnswerText = optionsList[correctIdx];
      const record: GuestQuizAnswerRecord = {
        questionId: activeQuestion.id,
        prompt: activeQuestion.prompt,
        promptBn: activeQuestion.promptBn || activeQuestion.prompt,
        selectedIndex: selectedOption,
        correctIndex: correctIdx,
        options: activeQuestion.options,
        optionsBn: activeQuestion.optionsBn || activeQuestion.options,
        isCorrect: Boolean(res.isCorrect),
        durationMs: elapsed,
        answeredAt: new Date().toISOString(),
      };

      const nextRoundRecords = [...roundRecords, record];
      setRoundRecords(nextRoundRecords);
      setCompletedInSession((c) => c + 1);
      setGuestSession((prev) => ({
        totalPlayed: prev.totalPlayed + 1,
        correctCount: prev.correctCount + (record.isCorrect ? 1 : 0),
        records: [record, ...prev.records].slice(0, 20),
        updatedAt: new Date().toISOString(),
      }));

      setLastFeedback({
        ok: Boolean(res.isCorrect),
        text: res.message,
        correctAnswerText,
      });

      const nextIndex = roundIndex + 1;
      if (nextIndex < roundQueue.length) {
        const nextQ = roundQueue[nextIndex];
        setRoundIndex(nextIndex);
        setSelectedOption(null);
        setActiveQuestion(nextQ);
        setSecondsLeft(nextQ.timeLimitSec);
        setStartTimeMs(Date.now());
      } else {
        setActiveQuestion(null);
        setSelectedOption(null);
        setShowResultScreen(true);
      }
      return;
    }

    // Registered User Server-Verified Submission
    const res = await submitQuizAnswer(activeQuestion.id, selectedOption, elapsed);
    const correctAnswerText =
      typeof res.correctIndex === 'number' ? optionsList[res.correctIndex] : undefined;
    if (res.ok) {
      setCompletedInSession((c) => c + 1);
    }
    setLastFeedback({
      ok: Boolean(res.isCorrect),
      text: res.message,
      correctAnswerText,
    });
    setActiveQuestion(null);
    setRoundQueue([]);
    setSelectedOption(null);
  };

  const roundCorrectCount = roundRecords.filter((r) => r.isCorrect).length;
  const quizPerCorrectLabel = formatPointsX100000(settings.quizPointsPerCorrect_x100000);
  const quizAdInterval = Math.max(1, settings.quizAdEveryQuestions || 10);

  const quizAdSlotConfig = settings.quizAdPlacement;
  const canShowQuizMilestoneAd = useMemo(() => {
    if (adBlockActive) return false;
    if (completedInSession <= 0 || completedInSession % quizAdInterval !== 0) return false;
    if (!quizAdSlotConfig || quizAdSlotConfig.provider === 'unconfigured') return false;
    if (!quizAdSlotConfig.key || !quizAdSlotConfig.scriptSrc) return false;
    try {
      const parsed = new URL(quizAdSlotConfig.scriptSrc);
      return parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, [adBlockActive, completedInSession, quizAdInterval, quizAdSlotConfig]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F45]">{t.quiz.title}</h2>
          <p className="text-sm text-[#0B1F45]/65 mt-0.5">
            {t.quiz.subtitle} · {quizPerCorrectLabel} {t.common.pts} per correct answer (0 for wrong answers)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {permissions.isGuest ? (
            <div className="glass-surface rounded-xl px-4 py-2.5 text-xs font-semibold text-[#174EA6] tabular-nums">
              {t.quiz.scoreLabel}: {guestSession.correctCount} / {guestSession.totalPlayed} · 0 {t.common.pts}
            </div>
          ) : (
            <div className="glass-surface rounded-xl px-4 py-2.5 text-xs font-semibold text-[#0B1F45] tabular-nums">
              {t.quiz.attemptsToday}: {todayAttempts} / {settings.dailyQuizLimit}
            </div>
          )}

          <button
            type="button"
            disabled={Boolean(activeQuestion) || filteredQuestions.length === 0}
            onClick={handleStartRandomRound}
            className="min-h-[40px] px-4 py-2 rounded-xl glossy-primary-btn text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            <Shuffle className="w-3.5 h-3.5" />
            {t.quiz.playRandomRound}
          </button>
        </div>
      </div>

      {/* Mode & Confirmed Rate Disclosure Banner */}
      {permissions.isGuest ? (
        <div className="rounded-2xl bg-[#EAF1FC] border border-[#174EA6]/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#174EA6] font-medium">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{t.quiz.guestModeNote}</span>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal('register', '/quiz')}
            className="px-3 py-1.5 rounded-lg bg-[#0B1F45] text-white text-xs font-semibold whitespace-nowrap"
          >
            {t.quiz.signUpToEarn}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#EAF1FC] border border-[#174EA6]/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#174EA6] font-medium">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{t.quiz.serverVerifiedNote}</span>
          </div>
          <span className="font-mono font-bold tabular-nums">
            +{quizPerCorrectLabel} {t.common.pts} / correct · 0 wrong · No negative points
          </span>
        </div>
      )}

      {lastFeedback && !showResultScreen && (
        <div
          className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 text-sm font-semibold ${
            lastFeedback.ok
              ? 'bg-[#16A36A]/10 border-[#16A36A]/25 text-[#16A36A]'
              : 'bg-[#E34B5B]/10 border-[#E34B5B]/25 text-[#E34B5B]'
          }`}
        >
          <div className="flex items-center gap-3">
            {lastFeedback.ok ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" />
            ) : (
              <XCircle className="w-5 h-5 shrink-0" />
            )}
            <span>{lastFeedback.text}</span>
          </div>
          {lastFeedback.correctAnswerText && !lastFeedback.ok && (
            <span className="text-xs font-medium text-[#0B1F45]">
              {t.quiz.correctAnswerLabel}: {lastFeedback.correctAnswerText}
            </span>
          )}
        </div>
      )}

      {/* Optional Admin-Configured 0-Point Ad Every 10 Completed Questions */}
      {canShowQuizMilestoneAd && quizAdSlotConfig?.key && quizAdSlotConfig?.scriptSrc && (
        <div className="glass-surface rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#0B1F45]/60">
            <span>Sponsored Break · {completedInSession} Questions Completed</span>
            <span>0 pts (Display Ad)</span>
          </div>
          <div className="flex justify-center overflow-hidden rounded-xl bg-white border border-[#174EA6]/10 py-2">
            <iframe
              title="Quiz Milestone Placement"
              srcDoc={buildSafeQuizAdHtml(
                quizAdSlotConfig.key,
                quizAdSlotConfig.scriptSrc,
                quizAdSlotConfig.width || 320,
                quizAdSlotConfig.height || 50
              )}
              width={quizAdSlotConfig.width || 320}
              height={quizAdSlotConfig.height || 50}
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
              className="border-0 max-w-full"
            />
          </div>
        </div>
      )}

      {/* Guest Quiz Final Result Screen */}
      {showResultScreen && permissions.isGuest && roundRecords.length > 0 && (
        <div className="glass-surface rounded-3xl p-6 md:p-8 space-y-6 border border-[#2878F0]/25">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#174EA6]/10">
            <div>
              <div className="text-xs font-semibold text-[#174EA6] mb-1">
                {t.common.guestBadge} · 0 {t.common.pts}
              </div>
              <h3 className="text-2xl font-bold text-[#0B1F45]">{t.quiz.guestResultTitle}</h3>
              <p className="text-xs text-[#0B1F45]/65 mt-1">{t.quiz.guestResultSubtitle}</p>
            </div>
            <div className="rounded-2xl bg-[#0B1F45] text-white px-6 py-4 text-center shrink-0">
              <div className="text-[11px] text-white/75">{t.quiz.scoreLabel}</div>
              <div className="text-3xl font-bold font-mono tabular-nums">
                {roundCorrectCount} / {roundRecords.length}
              </div>
              <div className="text-[11px] text-[#EAF1FC]/80 tabular-nums mt-0.5">
                {Math.round((roundCorrectCount / roundRecords.length) * 100)}% Accuracy
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {roundRecords.map((rec, i) => {
              const opts = language === 'bn' && rec.optionsBn?.length ? rec.optionsBn : rec.options;
              return (
                <div
                  key={`${rec.questionId}_${i}`}
                  className="rounded-2xl bg-white border border-[#174EA6]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="font-bold text-[#0B1F45]">
                      {i + 1}. {language === 'bn' ? rec.promptBn : rec.prompt}
                    </div>
                    <div className="text-[#0B1F45]/65">
                      Your answer:{' '}
                      <span className={rec.isCorrect ? 'text-[#16A36A] font-semibold' : 'text-[#E34B5B] font-semibold'}>
                        {opts[rec.selectedIndex]}
                      </span>
                      {!rec.isCorrect && (
                        <>
                          {' '}
                          · {t.quiz.correctAnswerLabel}:{' '}
                          <span className="text-[#16A36A] font-semibold">{opts[rec.correctIndex]}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <span className={`font-mono font-bold shrink-0 ${rec.isCorrect ? 'text-[#16A36A]' : 'text-[#E34B5B]'}`}>
                    {rec.isCorrect ? 'Correct' : 'Incorrect'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleStartRandomRound}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#EAF1FC] hover:bg-[#dce8fb] text-[#174EA6] text-xs font-bold inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              {t.quiz.playAgain}
            </button>

            <button
              type="button"
              onClick={() => openAuthModal('register', '/quiz')}
              className="min-h-[44px] px-6 py-2.5 rounded-xl glossy-primary-btn text-white text-xs font-bold inline-flex items-center gap-2"
            >
              <Lock className="w-3.5 h-3.5" />
              {t.quiz.signUpToEarn}
            </button>
          </div>
        </div>
      )}

      {/* Active Timed Question Card */}
      {activeQuestion && (
        <div className="glossy-navy-card rounded-3xl p-6 md:p-8 text-white">
          <div className="flex items-center justify-between gap-4 mb-5">
            <span className="text-xs font-semibold text-[#EAF1FC]/85">
              {roundQueue.length > 1 ? `Question ${roundIndex + 1} of ${roundQueue.length} · ` : ''}
              {activeQuestion.difficulty.toUpperCase()} ·{' '}
              {permissions.isGuest
                ? 'Guest Mode (0 pts)'
                : `+${formatPointsX100000(activeQuestion.points_x100000)} ${t.common.pts}`}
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
              onClick={() => {
                setActiveQuestion(null);
                setRoundQueue([]);
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={selectedOption === null || busyAction === 'quiz' || busyAction === 'quiz_guest'}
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

      {/* Main Grid: Challenges Grid View + Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredQuestions.map((q) => {
              const attempted = !permissions.isGuest
                ? quizAttempts.find((a) => a.questionId === q.id)
                : undefined;
              const cat = categories.find((c) => c.id === q.categoryId);
              return (
                <div
                  key={q.id}
                  className="glass-surface rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-[#0B1F45]/55 mb-1.5">
                      {language === 'bn' ? cat?.nameBn : cat?.name} · {t.quiz[q.difficulty]} · {q.timeLimitSec}s
                    </div>
                    <h4 className="text-sm font-bold text-[#0B1F45] mb-2 leading-snug">
                      {language === 'bn' && q.promptBn ? q.promptBn : q.prompt}
                    </h4>
                    <div className="text-xs font-semibold text-[#2878F0] tabular-nums">
                      {permissions.isGuest
                        ? `Guest Practice (${formatPointsX100000(q.points_x100000)} ${t.common.pts} for registered users)`
                        : `Correct Reward: +${formatPointsX100000(q.points_x100000)} ${t.common.pts}`}
                    </div>
                  </div>

                  {attempted ? (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        attempted.isCorrect ? 'text-[#16A36A]' : 'text-[#E34B5B]'
                      }`}
                    >
                      {attempted.isCorrect
                        ? `Completed (+${formatPointsX100000(attempted.pointsAwarded_x100000)} pts)`
                        : 'Attempted (0 pts)'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        Boolean(activeQuestion) ||
                        (!permissions.isGuest && todayAttempts >= settings.dailyQuizLimit)
                      }
                      onClick={() => handleStartSingle(q)}
                      className="w-full min-h-[42px] px-4 py-2 rounded-xl glossy-primary-btn text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      {t.quiz.startQuestion}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* History: Registered Quiz History OR Guest Session History */}
          <div className="glass-surface rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#174EA6]/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#174EA6]" />
                <h3 className="text-sm font-bold text-[#0B1F45]">
                  {permissions.isGuest ? 'Guest Session History (Temporary)' : t.quiz.history}
                </h3>
              </div>
              {permissions.isGuest && guestSession.records.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setGuestSession({
                      totalPlayed: 0,
                      correctCount: 0,
                      records: [],
                      updatedAt: '',
                    })
                  }
                  className="text-xs text-[#0B1F45]/60 hover:text-[#E34B5B]"
                >
                  Clear Session
                </button>
              )}
            </div>

            {permissions.isGuest ? (
              guestSession.records.length === 0 ? (
                <p className="p-6 text-xs text-[#0B1F45]/60 text-center">
                  Play any quiz question above to see your guest session score here.
                </p>
              ) : (
                <div className="divide-y divide-[#174EA6]/8">
                  {guestSession.records.map((r, idx) => (
                    <div key={`${r.questionId}_${idx}`} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#0B1F45] truncate">
                          {language === 'bn' ? r.promptBn : r.prompt}
                        </div>
                        <div className="text-[#0B1F45]/50">
                          {new Date(r.answeredAt).toLocaleTimeString()} · Entertainment Mode
                        </div>
                      </div>
                      <span className={`font-mono font-bold shrink-0 ${r.isCorrect ? 'text-[#16A36A]' : 'text-[#E34B5B]'}`}>
                        {r.isCorrect ? 'Correct (0 pts)' : 'Incorrect'}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ) : quizAttempts.length === 0 ? (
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
                      {a.isCorrect ? `+${formatPointsX100000(a.pointsAwarded_x100000)} pts` : '0 pts'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Public Leaderboard */}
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
                  {formatPointsX100000(entry.points_x100000)} {t.common.pts}
                </span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};
