import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Gamepad2,
  Lock,
  PauseCircle,
  Play,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { formatPointsX100000 } from '../utils/points';
import { Game2048 } from './Game2048';
import { GamesAdSlot } from './GamesAdSlot';

function formatSecondsCompact(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.max(0, totalSeconds) % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export const GamesView: React.FC = () => {
  const { language, t } = useLanguage();
  const {
    permissions,
    settings,
    gamesCatalog,
    gameSettings,
    gameProgress,
    gameLedger,
    openAuthModal,
    startGameSession,
    sendGameSlice,
  } = useRewards();

  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState<boolean>(
    typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true
  );
  const [isFocused, setIsFocused] = useState<boolean>(
    typeof document !== 'undefined' ? document.hasFocus() : true
  );
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isAdShowing, setIsAdShowing] = useState(false);
  const [isIdlePaused, setIsIdlePaused] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const sessionIdRef = useRef<string | null>(null);
  const sequenceRef = useRef<number>(0);
  const lastMoveScoreRef = useRef<number>(0);

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  const activeGame = gamesCatalog.find((g) => g.id === activeGameId) || null;
  const rewardsActive = settings.campaignToggles.games && gameSettings.rewardEnabled;

  const progressPct = Math.min(
    100,
    Math.round(
      (gameProgress.minutesAwardedToday / Math.max(1, gameProgress.dailyLimitMinutes)) * 100
    )
  );
  const remainingMinutes = Math.max(
    0,
    gameProgress.dailyLimitMinutes - gameProgress.minutesAwardedToday
  );

  const nextSequence = () => {
    sequenceRef.current += 1;
    return sequenceRef.current;
  };

  const closeCurrentSession = useCallback(async () => {
    const sid = sessionIdRef.current;
    if (!sid || permissions.isGuest) return;
    sessionIdRef.current = null;
    setSessionId(null);
    await sendGameSlice('end', {
      sessionId: sid,
      sequence: nextSequence(),
      eventType: 'end',
      score: lastMoveScoreRef.current,
      isVisible: typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true,
      isFocused: typeof document !== 'undefined' ? document.hasFocus() : true,
      isPaused: true,
      isGameOver,
      isShowingAd: isAdShowing,
    }).catch(() => undefined);
  }, [isAdShowing, isGameOver, permissions.isGuest, sendGameSlice]);

  const handleOpenGame = async (gameId: string) => {
    setToastMsg(null);
    setIsUserPaused(false);
    setIsIdlePaused(false);
    setIsGameOver(false);
    lastMoveScoreRef.current = 0;
    setActiveGameId(gameId);

    if (permissions.isGuest) {
      setSessionId(null);
      return;
    }

    const res = await startGameSession(gameId);
    if (res.ok && res.session) {
      sequenceRef.current = 0;
      setSessionId(res.session.sessionId);
    } else if (res.message) {
      setToastMsg(res.message);
    }
  };

  const handleBackToLibrary = async () => {
    await closeCurrentSession();
    setActiveGameId(null);
    setIsIdlePaused(false);
    setIsUserPaused(false);
  };

  // Visibility & Focus Listeners (Strict active-time pausing)
  useEffect(() => {
    if (!activeGameId) return;

    const handleVisibility = () => {
      const visible = document.visibilityState !== 'hidden';
      setIsVisible(visible);
      const sid = sessionIdRef.current;
      if (sid && !permissions.isGuest) {
        sendGameSlice(visible ? 'resume' : 'pause', {
          sessionId: sid,
          sequence: nextSequence(),
          eventType: visible ? 'resume' : 'pause',
          score: lastMoveScoreRef.current,
          isVisible: visible,
          isFocused: document.hasFocus(),
          isPaused: !visible || isUserPaused,
          isGameOver,
          isShowingAd: isAdShowing,
        }).catch(() => undefined);
      }
    };

    const handleBlur = () => {
      setIsFocused(false);
      const sid = sessionIdRef.current;
      if (sid && !permissions.isGuest) {
        sendGameSlice('pause', {
          sessionId: sid,
          sequence: nextSequence(),
          eventType: 'pause',
          score: lastMoveScoreRef.current,
          isVisible: document.visibilityState !== 'hidden',
          isFocused: false,
          isPaused: true,
          isGameOver,
          isShowingAd: isAdShowing,
        }).catch(() => undefined);
      }
    };

    const handleFocus = () => {
      setIsFocused(true);
      const sid = sessionIdRef.current;
      if (sid && !permissions.isGuest && !isUserPaused) {
        sendGameSlice('resume', {
          sessionId: sid,
          sequence: nextSequence(),
          eventType: 'resume',
          score: lastMoveScoreRef.current,
          isVisible: document.visibilityState !== 'hidden',
          isFocused: true,
          isPaused: false,
          isGameOver,
          isShowingAd: isAdShowing,
        }).catch(() => undefined);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, [activeGameId, isAdShowing, isGameOver, isUserPaused, permissions.isGuest, sendGameSlice]);

  // Bounded 10-second heartbeat while actively playing
  useEffect(() => {
    if (!activeGameId || !sessionId || permissions.isGuest) return;
    if (isUserPaused || !isVisible || !isFocused || isGameOver || isAdShowing) return;

    const timer = window.setInterval(() => {
      const sid = sessionIdRef.current;
      if (!sid) return;
      sendGameSlice('heartbeat', {
        sessionId: sid,
        sequence: nextSequence(),
        eventType: 'heartbeat',
        score: lastMoveScoreRef.current,
        isVisible: document.visibilityState !== 'hidden',
        isFocused: document.hasFocus(),
        isPaused: false,
        isGameOver: false,
        isShowingAd: isAdShowing,
      })
        .then((res) => {
          if (res.ok) {
            if (res.idlePaused) setIsIdlePaused(true);
            if (res.pointsAwarded_x100000 > 0) {
              setToastMsg(
                `+${formatPointsX100000(res.pointsAwarded_x100000)} pts credited for ${
                  res.completedMinutesAwarded
                } verified active min!`
              );
            }
          }
        })
        .catch(() => undefined);
    }, 10000);

    return () => window.clearInterval(timer);
  }, [
    activeGameId,
    isAdShowing,
    isFocused,
    isGameOver,
    isUserPaused,
    isVisible,
    permissions.isGuest,
    sendGameSlice,
    sessionId,
  ]);

  // Close session on component unmount
  useEffect(() => {
    return () => {
      if (sessionIdRef.current) {
        closeCurrentSession().catch(() => undefined);
      }
    };
  }, [closeCurrentSession]);

  const handleValidMove = useCallback(
    async ({
      scoreDelta,
      score,
      isGameOver: nextGameOver,
      isWin,
    }: {
      scoreDelta: number;
      score: number;
      isGameOver: boolean;
      isWin: boolean;
    }) => {
      lastMoveScoreRef.current = score;
      setIsIdlePaused(false);
      if (nextGameOver) setIsGameOver(true);

      const sid = sessionIdRef.current;
      if (!sid || permissions.isGuest) return;

      const res = await sendGameSlice('event', {
        sessionId: sid,
        sequence: nextSequence(),
        idempotencyKey: `mv_${sid}_${sequenceRef.current}`,
        eventType: nextGameOver ? 'game_over' : isWin ? 'win' : 'move',
        boardChanged: true,
        scoreDelta,
        score,
        isVisible: document.visibilityState !== 'hidden',
        isFocused: document.hasFocus(),
        isPaused: isUserPaused,
        isGameOver: nextGameOver,
        isShowingAd: isAdShowing,
      });

      if (res.ok && res.pointsAwarded_x100000 > 0) {
        setToastMsg(
          `+${formatPointsX100000(res.pointsAwarded_x100000)} pts verified (+${
            res.completedMinutesAwarded
          } min)!`
        );
      }
    },
    [isAdShowing, isUserPaused, permissions.isGuest, sendGameSlice]
  );

  const handlePauseChange = useCallback(
    (paused: boolean) => {
      setIsUserPaused(paused);
      const sid = sessionIdRef.current;
      if (!sid || permissions.isGuest) return;
      sendGameSlice(paused ? 'pause' : 'resume', {
        sessionId: sid,
        sequence: nextSequence(),
        eventType: paused ? 'pause' : 'resume',
        score: lastMoveScoreRef.current,
        isVisible: document.visibilityState !== 'hidden',
        isFocused: document.hasFocus(),
        isPaused: paused,
        isGameOver,
        isShowingAd: isAdShowing,
      }).catch(() => undefined);
    },
    [isAdShowing, isGameOver, permissions.isGuest, sendGameSlice]
  );

  const handleNewGame = useCallback(
    async (_previousScore: number) => {
      lastMoveScoreRef.current = 0;
      setIsGameOver(false);
      setIsIdlePaused(false);
      setIsUserPaused(false);

      const sid = sessionIdRef.current;
      if (!sid || permissions.isGuest) return;

      // Flush final active slice on old round without discarding carried remainder seconds
      await sendGameSlice('event', {
        sessionId: sid,
        sequence: nextSequence(),
        eventType: 'new_game',
        score: 0,
        isVisible: document.visibilityState !== 'hidden',
        isFocused: document.hasFocus(),
        isPaused: false,
        isGameOver: false,
        isShowingAd: false,
      }).catch(() => undefined);
    },
    [permissions.isGuest, sendGameSlice]
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="glass-surface rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#174EA6]">
            <Gamepad2 className="w-4 h-4" />
            <span>{t.games.earnRateBadge}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F45] tracking-tight">
            {t.games.title}
          </h2>
          <p className="text-sm text-[#0B1F45]/75 max-w-2xl">{t.games.subtitle}</p>
        </div>

        {activeGame && (
          <button
            type="button"
            onClick={handleBackToLibrary}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] text-xs font-semibold text-[#0B1F45] inline-flex items-center gap-2 self-start lg:self-auto"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.games.backToLibraryBtn}
          </button>
        )}
      </div>

      {/* Guest Conversion Banner OR Registered Daily Games Progress */}
      {permissions.isGuest ? (
        <div className="glass-surface rounded-3xl p-6 border border-[#2878F0]/25 bg-gradient-to-r from-[#EAF1FC] to-white flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#174EA6]">
              <Sparkles className="w-4 h-4 text-[#F5A623]" />
              <span>{t.common.guestBadge}</span>
            </div>
            <p className="text-base font-bold text-[#0B1F45]">{t.games.guestCta}</p>
            <p className="text-xs text-[#0B1F45]/70">{t.games.guestPlayNote}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openAuthModal('register', '/games')}
              className="min-h-[42px] px-5 py-2 rounded-xl glossy-primary-btn text-white text-xs font-bold"
            >
              {t.common.signUp}
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('login', '/games')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#174EA6]/20 text-xs font-semibold text-[#0B1F45] hover:bg-[#EAF1FC]"
            >
              {t.common.signIn}
            </button>
          </div>
        </div>
      ) : (
        <div className="glass-surface rounded-3xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0B1F45]">{t.games.dashboardTitle}</h3>
              <p className="text-xs text-[#0B1F45]/65">{t.games.dailyLimitNote}</p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#174EA6]">
              {gameProgress.dhakaDate}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[#F4F7FC] p-4 border border-[#174EA6]/10">
              <div className="text-[11px] font-semibold text-[#0B1F45]/65 mb-1">
                {t.games.playedTodayLabel}
              </div>
              <div className="text-lg font-extrabold text-[#0B1F45] font-mono tabular-nums">
                {gameProgress.minutesAwardedToday} / {gameProgress.dailyLimitMinutes} min
              </div>
            </div>

            <div className="rounded-2xl bg-[#F4F7FC] p-4 border border-[#174EA6]/10">
              <div className="text-[11px] font-semibold text-[#0B1F45]/65 mb-1">
                {t.games.remainingTodayLabel}
              </div>
              <div className="text-lg font-extrabold text-[#174EA6] font-mono tabular-nums">
                {remainingMinutes} min
              </div>
            </div>

            <div className="rounded-2xl bg-[#F4F7FC] p-4 border border-[#174EA6]/10">
              <div className="text-[11px] font-semibold text-[#0B1F45]/65 mb-1">
                {t.games.earnedTodayLabel}
              </div>
              <div className="text-lg font-extrabold text-[#16A34A] font-mono tabular-nums">
                +{formatPointsX100000(gameProgress.pointsAwardedToday_x100000)}{' '}
                <span className="text-xs font-normal text-[#0B1F45]/65">
                  / {formatPointsX100000(gameProgress.dailyMaxPoints_x100000)}
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-[#F4F7FC] p-4 border border-[#174EA6]/10">
              <div className="text-[11px] font-semibold text-[#0B1F45]/65 mb-1">
                {t.games.carriedSecondsLabel}
              </div>
              <div className="text-lg font-extrabold text-[#0B1F45] font-mono tabular-nums">
                {gameProgress.remainderSeconds} / 60s
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-2.5 w-full rounded-full bg-[#DCE8FB] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#2878F0] to-[#16A34A] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {gameProgress.dailyCapReached && (
              <div className="rounded-xl bg-[#F5A623]/12 border border-[#F5A623]/30 px-3.5 py-2.5 text-xs text-[#0B1F45]">
                <span className="font-bold mr-1.5">{t.games.capReachedTitle}:</span>
                <span>{t.games.capReachedDesc}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Optional Configurable Landing Ad Slot (Zero UI when advertisementEnabled === false) */}
      {!activeGame && (
        <GamesAdSlot settings={gameSettings} placement="landing" />
      )}

      {/* Active 2048 Stage OR Responsive Game Library Grid */}
      {activeGame ? (
        <div className="glass-surface rounded-3xl p-5 sm:p-8 space-y-5">
          {/* Live Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#174EA6]/10">
            <div>
              <h3 className="text-xl font-extrabold text-[#0B1F45]">
                {language === 'bn' ? activeGame.titleBn : activeGame.title}
              </h3>
              <p className="text-xs text-[#0B1F45]/65">
                {language === 'bn' ? activeGame.categoryBn : activeGame.category}
              </p>
            </div>

            {!permissions.isGuest && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {!rewardsActive ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5A623]/15 text-[#0B1F45] font-semibold">
                    <PauseCircle className="w-3.5 h-3.5 text-[#D9820B]" />
                    {t.games.rewardDisabledNotice}
                  </span>
                ) : !isVisible || !isFocused ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5A623]/15 text-[#0B1F45] font-semibold">
                    <Clock className="w-3.5 h-3.5 text-[#D9820B]" />
                    {t.games.tabHiddenNotice}
                  </span>
                ) : isIdlePaused ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5A623]/15 text-[#0B1F45] font-semibold">
                    <PauseCircle className="w-3.5 h-3.5 text-[#D9820B]" />
                    {t.games.idlePausedNotice}
                  </span>
                ) : isUserPaused ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF1FC] text-[#174EA6] font-semibold">
                    <PauseCircle className="w-3.5 h-3.5" />
                    {t.games.pausedStatus}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16A34A]/12 text-[#16A34A] font-semibold">
                    <Zap className="w-3.5 h-3.5" />
                    {t.games.activeStatus} · {formatSecondsCompact(gameProgress.activeSecondsToday)}
                  </span>
                )}
              </div>
            )}
          </div>

          {toastMsg && (
            <div className="rounded-xl bg-[#16A34A]/10 border border-[#16A34A]/25 px-4 py-2.5 text-xs font-semibold text-[#16A34A] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toastMsg}</span>
            </div>
          )}

          {activeGame.slug === '2048' ? (
            <Game2048
              isPausedExternally={!isVisible || !isFocused}
              onValidMove={handleValidMove}
              onPauseChange={handlePauseChange}
              onNewGame={handleNewGame}
              betweenSessionsAd={
                <GamesAdSlot
                  settings={gameSettings}
                  placement="between_sessions"
                  onAdVisibilityChange={setIsAdShowing}
                />
              }
            />
          ) : (
            <div className="py-12 text-center text-sm text-[#0B1F45]/70">
              {t.games.comingSoonBadge}
            </div>
          )}
        </div>
      ) : (
        /* Responsive Game Library Grid: 2 cols mobile, 3 cols tablet, 4+ cols desktop */
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {gamesCatalog.map((game) => {
            const isPlayable = game.status === 'playable';
            const title = language === 'bn' ? game.titleBn : game.title;
            const category = language === 'bn' ? game.categoryBn : game.category;
            const desc = language === 'bn' ? game.descriptionBn : game.description;

            return (
              <div
                key={game.id}
                className="glass-surface rounded-2xl overflow-hidden flex flex-col border border-[#174EA6]/12 transition-transform hover:-translate-y-0.5"
              >
                <div className="relative aspect-4/3 w-full bg-[#DCE8FB] overflow-hidden">
                  <img
                    src={game.thumbnailUrl}
                    alt={title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2 left-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide shadow-xs ${
                        isPlayable
                          ? 'bg-[#16A34A] text-white'
                          : 'bg-[#0B1F45]/85 text-white'
                      }`}
                    >
                      {isPlayable ? t.games.availableBadge : t.games.comingSoonBadge}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#174EA6]">
                      {category}
                    </div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#0B1F45] leading-snug">
                      {title}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[#0B1F45]/70 line-clamp-2">
                      {desc}
                    </p>
                  </div>

                  {isPlayable ? (
                    <button
                      type="button"
                      onClick={() => handleOpenGame(game.id)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl glossy-primary-btn text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {t.games.playBtn}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#EAF1FC]/75 border border-[#174EA6]/15 text-[#0B1F45]/55 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      {t.games.comingSoonBadge}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recent Verified Game Rewards History (Registered Users) */}
      {!permissions.isGuest && (
        <div className="glass-surface rounded-3xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0B1F45] inline-flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#F5A623]" />
              {t.games.recentRewardsTitle}
            </h3>
            <span className="text-xs text-[#0B1F45]/60">
              {gameLedger.length} records
            </span>
          </div>

          {gameLedger.length === 0 ? (
            <p className="text-xs text-[#0B1F45]/60 py-4 text-center">
              Play 2048 for at least 60 verified active seconds to record your first 0.025 pt game reward.
            </p>
          ) : (
            <div className="divide-y divide-[#174EA6]/10">
              {gameLedger.slice(0, 10).map((entry) => (
                <div
                  key={entry.ledgerId}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#0B1F45]">
                      2048 Classic · {entry.minutesAwarded} active min
                    </div>
                    <div className="text-[11px] text-[#0B1F45]/55">
                      {entry.dhakaDate} · {new Date(entry.createdAt).toLocaleTimeString()}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-[#16A34A] tabular-nums">
                    +{formatPointsX100000(entry.pointsAwarded_x100000)} pts
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
