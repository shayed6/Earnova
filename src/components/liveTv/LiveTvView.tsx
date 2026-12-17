import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe2,
  Lock,
  Monitor,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Tv,
  Wrench,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useRewards } from '../../context/RewardsContext';
import { workersApi } from '../../services/workersApi';
import {
  LiveTvAdPlacementId,
  LiveTvAdvertisement,
  LiveTvCategory,
  LiveTvChannel,
  LiveTvDeviceType,
  LiveTvGlobalSettings,
} from '../../types/rewards';
import { formatPointsX100000 } from '../../utils/points';
import {
  LiveTvPlayer,
  LiveTvPlayerPlaybackState,
  isSafeHttpsStreamUrl,
} from './LiveTvPlayer';
import { LiveTvAdSlot } from './LiveTvAdSlot';

const PRIORITY_CATEGORIES = ['Bangladesh TV', 'International TV', 'Sports TV'];

export function detectLiveTvDeviceType(): LiveTvDeviceType {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/android tv|googletv|smarttv|smart-tv|bravia|webos|tizen|aftb|aftm|aftt|shield/.test(ua)) {
    return 'tv';
  }
  if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 767px)').matches) {
    return 'mobile';
  }
  return 'desktop';
}

export function findNextFocusableInDirection(
  current: HTMLElement,
  candidates: HTMLElement[],
  direction: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'
): HTMLElement | null {
  const curRect = current.getBoundingClientRect();
  const curCx = curRect.left + curRect.width / 2;
  const curCy = curRect.top + curRect.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of candidates) {
    if (el === current || el.offsetParent === null) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dx = cx - curCx;
    const dy = cy - curCy;

    const isMatch =
      (direction === 'ArrowRight' && dx > 12) ||
      (direction === 'ArrowLeft' && dx < -12) ||
      (direction === 'ArrowDown' && dy > 12) ||
      (direction === 'ArrowUp' && dy < -12);

    if (!isMatch) continue;

    const primary = direction === 'ArrowLeft' || direction === 'ArrowRight' ? Math.abs(dx) : Math.abs(dy);
    const orthogonal = direction === 'ArrowLeft' || direction === 'ArrowRight' ? Math.abs(dy) : Math.abs(dx);
    const score = primary + orthogonal * 2.4;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

export const LiveTvView: React.FC = () => {
  const { language, t } = useLanguage();
  const {
    permissions,
    tvRewardsSummary,
    startTvWatchSession,
    sendTvWatchSlice,
    openAuthModal,
  } = useRewards();

  const rootRef = useRef<HTMLDivElement | null>(null);
  const channelListRef = useRef<HTMLDivElement | null>(null);
  const fullscreenToggleRef = useRef<(() => void) | null>(null);
  const playPauseToggleRef = useRef<(() => void) | null>(null);

  const [channels, setChannels] = useState<LiveTvChannel[]>([]);
  const [categories, setCategories] = useState<LiveTvCategory[]>([]);
  const [advertisements, setAdvertisements] = useState<LiveTvAdvertisement[]>([]);
  const [settings, setSettings] = useState<LiveTvGlobalSettings>({
    enabled: true,
    maintenanceMode: false,
    defaultCategory: 'all',
    enabledCategories: [],
    featuredChannelIds: [],
    rewardEnabled: true,
    rewardPointsPerBlock_x100000: 100000,
    eligibleSecondsPerBlock: 600,
    dailyActiveLimitMinutes: 0,
    updatedAt: '',
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [tvRemoteMode, setTvRemoteMode] = useState<boolean>(() => detectLiveTvDeviceType() === 'tv');
  const [sessionId] = useState<string>(() => `tv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  // Active watch reward session state
  const [playerState, setPlayerState] = useState<LiveTvPlayerPlaybackState>({
    isPlaying: false,
    isPaused: true,
    isBuffering: false,
    hasError: false,
    isExternalOnly: true,
    isMuted: false,
    isFullscreen: false,
  });
  const [isTabVisible, setIsTabVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const [isWindowFocused, setIsWindowFocused] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.hasFocus()
  );
  const activeRewardSessionRef = useRef<{
    sessionId: string;
    channelId: string;
    sequence: number;
  } | null>(null);
  const sliceBusyRef = useRef<boolean>(false);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await workersApi.fetchLiveTvCatalog();
        if (!mounted) return;
        setChannels(res.channels || []);
        setCategories(res.categories || []);
        setAdvertisements(res.advertisements || []);
        if (res.settings) {
          setSettings(res.settings);
          if (res.settings.defaultCategory && res.settings.defaultCategory !== 'all') {
            setSelectedCategory(res.settings.defaultCategory);
          }
        }
        if (res.channels && res.channels.length > 0) {
          const featuredFirst = res.channels.find((c) => c.isFeatured) || res.channels[0];
          setSelectedChannelId((prev) => prev || featuredFirst.id);
        }
      } catch (err) {
        if (!mounted) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load Live TV catalog.');
      } finally {
        if (mounted) setLoading(false);
      }
    };
    void load();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const handleVisibility = () => setIsTabVisible(document.visibilityState === 'visible');
    const handleFocus = () => setIsWindowFocused(true);
    const handleBlur = () => setIsWindowFocused(false);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  const orderedCategories = useMemo(() => {
    return [...categories].sort((a, b) => {
      const idxA = PRIORITY_CATEGORIES.indexOf(a.name);
      const idxB = PRIORITY_CATEGORIES.indexOf(b.name);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return (a.sortOrder ?? 99) - (b.sortOrder ?? 99);
    });
  }, [categories]);

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return channels.filter((ch) => {
      if (selectedCategory !== 'all' && ch.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        ch.name.toLowerCase().includes(q) ||
        ch.country.toLowerCase().includes(q) ||
        ch.language.toLowerCase().includes(q) ||
        ch.category.toLowerCase().includes(q)
      );
    });
  }, [channels, selectedCategory, searchQuery]);

  const activeChannel = useMemo(() => {
    if (!selectedChannelId) return filteredChannels[0] || channels[0] || null;
    return channels.find((c) => c.id === selectedChannelId) || filteredChannels[0] || channels[0] || null;
  }, [channels, filteredChannels, selectedChannelId]);

  const featuredChannels = useMemo(() => channels.filter((c) => c.isFeatured), [channels]);

  const relatedChannels = useMemo(() => {
    if (!activeChannel) return [];
    return channels
      .filter((c) => c.id !== activeChannel.id && c.category === activeChannel.category)
      .slice(0, 6);
  }, [channels, activeChannel]);

  const deviceType: LiveTvDeviceType = useMemo(
    () => (tvRemoteMode ? 'tv' : detectLiveTvDeviceType()),
    [tvRemoteMode]
  );

  // Start / end server-verified watch reward session per active channel
  useEffect(() => {
    const eligibleChannel =
      permissions.isRegistered &&
      activeChannel &&
      activeChannel.isActive &&
      activeChannel.permissionStatus === 'verified' &&
      activeChannel.streamType !== 'external_only' &&
      tvRewardsSummary.rewardsActive &&
      !tvRewardsSummary.dailyCapReached;

    if (!eligibleChannel || !activeChannel) {
      if (activeRewardSessionRef.current) {
        const prev = activeRewardSessionRef.current;
        activeRewardSessionRef.current = null;
        void sendTvWatchSlice('end', {
          sessionId: prev.sessionId,
          sequence: prev.sequence + 1,
          isPlaying: false,
          isVisible: isTabVisible,
          isFocused: isWindowFocused,
          isPaused: true,
          isShowingAd: false,
          isBuffering: false,
          hasError: false,
        });
      }
      return;
    }

    let cancelled = false;
    const channelId = activeChannel.id;

    const initSession = async () => {
      if (activeRewardSessionRef.current && activeRewardSessionRef.current.channelId !== channelId) {
        const prev = activeRewardSessionRef.current;
        activeRewardSessionRef.current = null;
        await sendTvWatchSlice('end', {
          sessionId: prev.sessionId,
          sequence: prev.sequence + 1,
          isPlaying: false,
          isVisible: isTabVisible,
          isFocused: isWindowFocused,
          isPaused: true,
          isShowingAd: false,
          isBuffering: false,
          hasError: false,
        });
      }

      if (activeRewardSessionRef.current?.channelId === channelId) return;
      const res = await startTvWatchSession(channelId, deviceType);
      if (cancelled || !res.ok || !res.session) return;
      activeRewardSessionRef.current = {
        sessionId: res.session.sessionId,
        channelId,
        sequence: res.session.lastSequence || 0,
      };
    };

    void initSession();

    return () => {
      cancelled = true;
      if (activeRewardSessionRef.current && activeRewardSessionRef.current.channelId === channelId) {
        const prev = activeRewardSessionRef.current;
        activeRewardSessionRef.current = null;
        void sendTvWatchSlice('end', {
          sessionId: prev.sessionId,
          sequence: prev.sequence + 1,
          isPlaying: false,
          isVisible: false,
          isFocused: false,
          isPaused: true,
          isShowingAd: false,
          isBuffering: false,
          hasError: false,
        });
      }
    };
  }, [
    permissions.isRegistered,
    activeChannel?.id,
    activeChannel?.isActive,
    activeChannel?.permissionStatus,
    activeChannel?.streamType,
    tvRewardsSummary.rewardsActive,
    tvRewardsSummary.dailyCapReached,
    deviceType,
    startTvWatchSession,
    sendTvWatchSlice,
  ]);

  const isEligibleTickNow =
    permissions.isRegistered &&
    tvRewardsSummary.rewardsActive &&
    !tvRewardsSummary.dailyCapReached &&
    isTabVisible &&
    isWindowFocused &&
    playerState.isPlaying &&
    !playerState.isPaused &&
    !playerState.isBuffering &&
    !playerState.hasError &&
    !playerState.isExternalOnly;

  // Periodic 15-second verified heartbeat when actively watching
  useEffect(() => {
    if (!isEligibleTickNow) return;
    const interval = window.setInterval(() => {
      const active = activeRewardSessionRef.current;
      if (!active || sliceBusyRef.current) return;
      sliceBusyRef.current = true;
      const nextSeq = active.sequence + 1;
      active.sequence = nextSeq;
      void sendTvWatchSlice('heartbeat', {
        sessionId: active.sessionId,
        sequence: nextSeq,
        isPlaying: playerState.isPlaying,
        isVisible: isTabVisible,
        isFocused: isWindowFocused,
        isPaused: playerState.isPaused,
        isShowingAd: false,
        isBuffering: playerState.isBuffering,
        hasError: playerState.hasError,
      }).finally(() => {
        sliceBusyRef.current = false;
      });
    }, 15000);
    return () => window.clearInterval(interval);
  }, [
    isEligibleTickNow,
    playerState,
    isTabVisible,
    isWindowFocused,
    sendTvWatchSlice,
  ]);

  const handlePlaybackEvent = useCallback(
    (eventType: 'view' | 'playback_error' | 'retry', errorReason?: string) => {
      if (!activeChannel) return;
      void workersApi
        .recordLiveTvEvent({
          channelId: activeChannel.id,
          deviceType,
          eventType,
          errorReason,
          sessionId,
        })
        .catch(() => undefined);
    },
    [activeChannel, deviceType, sessionId]
  );

  const handleAdImpression = useCallback(
    (placementId: LiveTvAdPlacementId) => {
      if (!activeChannel) return;
      void workersApi
        .recordLiveTvEvent({
          channelId: activeChannel.id,
          deviceType,
          eventType: 'ad_slot_impression',
          placementId,
          sessionId,
        })
        .catch(() => undefined);
    },
    [activeChannel, deviceType, sessionId]
  );

  const switchChannelByOffset = useCallback(
    (delta: 1 | -1) => {
      const pool = filteredChannels.length > 0 ? filteredChannels : channels;
      if (pool.length === 0) return;
      const currentIdx = pool.findIndex((c) => c.id === activeChannel?.id);
      const nextIdx =
        currentIdx === -1 ? 0 : (currentIdx + delta + pool.length) % pool.length;
      setSelectedChannelId(pool[nextIdx].id);
    },
    [filteredChannels, channels, activeChannel]
  );

  // Android TV Remote / Keyboard D-pad navigation
  useEffect(() => {
    const container = rootRef.current;
    if (!container) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.key === 'ChannelUp' || e.key === 'PageUp') {
        e.preventDefault();
        switchChannelByOffset(-1);
        return;
      }
      if (e.key === 'ChannelDown' || e.key === 'PageDown') {
        e.preventDefault();
        switchChannelByOffset(1);
        return;
      }
      if (e.key === 'MediaPlayPause') {
        e.preventDefault();
        playPauseToggleRef.current?.();
        return;
      }
      if ((e.key === 'f' || e.key === 'F') && !isInput) {
        e.preventDefault();
        fullscreenToggleRef.current?.();
        return;
      }
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else if (channelListRef.current) {
          const firstChannelBtn = channelListRef.current.querySelector<HTMLElement>('[data-tv-focusable="true"]');
          firstChannelBtn?.focus();
        }
        return;
      }

      if (
        !isInput &&
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight')
      ) {
        if (!tvRemoteMode) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>('[data-tv-focusable="true"]')
        );
        const current =
          document.activeElement instanceof HTMLElement &&
          container.contains(document.activeElement)
            ? document.activeElement
            : focusables[0];
        if (!current) return;

        const next = findNextFocusableInDirection(current, focusables, e.key);
        if (next) {
          e.preventDefault();
          next.focus();
          next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tvRemoteMode, switchChannelByOffset]);

  const tvFocusClass = tvRemoteMode
    ? 'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2878F0] focus-visible:ring-offset-2'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2878F0]';

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="glass-surface rounded-3xl p-8 text-center text-sm font-semibold text-[#0B1F45]/70">
          {t.common.loading}
        </div>
      </div>
    );
  }

  if (!settings.enabled) {
    return (
      <div className="glass-surface rounded-3xl p-8 text-center max-w-2xl mx-auto">
        <Tv className="w-10 h-10 text-[#174EA6] mx-auto mb-3" />
        <h2 className="text-lg font-bold text-[#0B1F45] mb-1">{t.liveTv.disabledTitle}</h2>
        <p className="text-sm text-[#0B1F45]/70">{t.liveTv.disabledBody}</p>
      </div>
    );
  }

  if (settings.maintenanceMode) {
    return (
      <div className="glass-surface rounded-3xl p-8 text-center max-w-2xl mx-auto border border-amber-300/60">
        <Wrench className="w-10 h-10 text-amber-600 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-[#0B1F45] mb-1">{t.liveTv.maintenanceTitle}</h2>
        <p className="text-sm text-[#0B1F45]/70">
          {settings.maintenanceMessage || t.liveTv.disabledBody}
        </p>
      </div>
    );
  }

  const blockSec = Math.max(60, tvRewardsSummary.eligibleSecondsPerBlock || 600);
  const blockPct = Math.min(100, Math.round((tvRewardsSummary.remainderSeconds / blockSec) * 100));

  return (
    <div ref={rootRef} className={`space-y-5 ${tvRemoteMode ? 'text-base' : ''}`}>
      {/* Header Banner */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-[#174EA6]/12">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[#0B1F45] text-white flex items-center justify-center shrink-0">
              <Tv className="w-4 h-4" />
            </span>
            <h1 className="text-lg sm:text-xl font-bold text-[#0B1F45]">{t.liveTv.title}</h1>
            <span className="px-2.5 py-0.5 rounded-lg bg-[#EAF1FC] text-[#174EA6] text-[11px] font-bold tabular-nums">
              {formatPointsX100000(tvRewardsSummary.rewardPointsPerBlock_x100000)} {t.common.pts} / 10 min
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#0B1F45]/70">{t.liveTv.subtitle}</p>
          <p className="text-[11px] text-[#174EA6]/80 font-medium">{t.liveTv.watchRewardsRule}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => switchChannelByOffset(-1)}
            disabled={channels.length < 2}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#174EA6]/15 text-xs font-semibold text-[#0B1F45] hover:bg-[#EAF1FC] disabled:opacity-40 inline-flex items-center gap-1 ${tvFocusClass}`}
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev Ch</span>
          </button>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => switchChannelByOffset(1)}
            disabled={channels.length < 2}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#174EA6]/15 text-xs font-semibold text-[#0B1F45] hover:bg-[#EAF1FC] disabled:opacity-40 inline-flex items-center gap-1 ${tvFocusClass}`}
          >
            <span>Next Ch</span>
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setTvRemoteMode((v) => !v)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              tvRemoteMode
                ? 'bg-[#0B1F45] text-white shadow-sm'
                : 'bg-[#EAF1FC] text-[#174EA6] hover:bg-[#dce8fb]'
            } ${tvFocusClass}`}
          >
            <Monitor className="w-4 h-4" />
            <span>{tvRemoteMode ? t.liveTv.tvRemoteModeOn : t.liveTv.tvRemoteModeOff}</span>
          </button>
        </div>
      </div>

      {/* Live TV Active Watch Rewards Progress Card */}
      <div className="glass-surface rounded-2xl p-4 sm:p-5 border border-[#174EA6]/12">
        {permissions.isGuest ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-[#0B1F45]/80">
              <Lock className="w-4 h-4 text-[#174EA6] shrink-0" />
              <span>{t.liveTv.guestWatchRewardsNote}</span>
            </div>
            <button
              type="button"
              onClick={() => openAuthModal('register', '/live-tv')}
              className="min-h-[36px] px-4 py-1.5 rounded-xl glossy-primary-btn text-white text-xs font-semibold whitespace-nowrap"
            >
              {t.conversionModal.createAccountBtn}
            </button>
          </div>
        ) : tvRewardsSummary.rewardConfigPending ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#0B1F45]/80">
              <Clock className="w-4 h-4 text-[#F5A623] shrink-0" />
              <span>{t.liveTv.watchRewardsPendingAdmin}</span>
            </div>
            <span className="font-mono font-semibold text-[#174EA6]">
              Free Streaming Active · 0 pts until daily limit set
            </span>
          </div>
        ) : !tvRewardsSummary.rewardEnabled ? (
          <div className="flex items-center gap-2 text-xs text-[#0B1F45]/75">
            <Clock className="w-4 h-4 text-[#F5A623] shrink-0" />
            <span>Live TV Watch Rewards are paused by Admin. Free Live TV streaming continues normally.</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#174EA6]" />
                <span className="font-bold text-[#0B1F45]">{t.liveTv.watchRewardsTitle}</span>
                <span className="text-[#0B1F45]/60">
                  · {isEligibleTickNow ? 'Active timer counting' : 'Waiting for active foreground playback'}
                </span>
              </div>
              <div className="font-mono font-semibold text-[#174EA6] tabular-nums">
                Today: +{formatPointsX100000(tvRewardsSummary.pointsAwardedToday_x100000)} {t.common.pts} ({Math.floor(tvRewardsSummary.activeSecondsToday / 60)}/{tvRewardsSummary.dailyActiveLimitMinutes}m)
              </div>
            </div>
            <div className="w-full h-2 rounded-full bg-[#EAF1FC] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2878F0] transition-all"
                style={{ width: `${blockPct}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#0B1F45]/65 tabular-nums">
              <span>
                Progress toward next +{formatPointsX100000(tvRewardsSummary.rewardPointsPerBlock_x100000)} {t.common.pts}: {Math.floor(tvRewardsSummary.remainderSeconds / 60)}m {tvRewardsSummary.remainderSeconds % 60}s / {Math.floor(blockSec / 60)}m
              </span>
              <span>
                {tvRewardsSummary.dailyCapReached
                  ? 'Daily active watch limit reached'
                  : `${Math.ceil(tvRewardsSummary.secondsUntilNextPoint / 60)}m left for next block`}
              </span>
            </div>
          </div>
        )}
      </div>

      {tvRemoteMode && (
        <div className="rounded-2xl bg-[#0B1F45] text-white px-4 py-2.5 text-xs font-medium flex flex-wrap items-center justify-between gap-2">
          <span>{t.liveTv.tvRemoteHint}</span>
          <span className="text-[#EAF1FC]/80 font-mono">D-Pad Focus Active</span>
        </div>
      )}

      {loadError && (
        <div className="rounded-2xl bg-[#E34B5B]/10 border border-[#E34B5B]/30 px-4 py-3 text-xs font-semibold text-[#E34B5B]">
          {loadError}
        </div>
      )}

      {channels.length === 0 ? (
        <div className="glass-surface rounded-3xl p-8 text-center border border-[#174EA6]/15 space-y-3">
          <Radio className="w-11 h-11 text-[#174EA6] mx-auto" />
          <h2 className="text-lg font-bold text-[#0B1F45]">{t.liveTv.noChannelsTitle}</h2>
          <p className="text-xs sm:text-sm text-[#0B1F45]/70 max-w-xl mx-auto">
            {t.liveTv.noChannelsBody}
          </p>
        </div>
      ) : (
        <>
          {selectedCategory !== 'all' && (
            <LiveTvAdSlot
              placementId="LIVE_TV_CATEGORY_PAGE"
              advertisements={advertisements}
              tvRemoteMode={tvRemoteMode}
              onImpression={handleAdImpression}
            />
          )}

          {/* Main Responsive Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN: Categories + Search + Quick Channel Switcher */}
            <section
              ref={channelListRef}
              aria-label={t.liveTv.channelDirectory}
              className="order-3 lg:order-1 lg:col-span-3 space-y-4"
            >
              <div className="glass-surface rounded-3xl p-4 space-y-3 border border-[#174EA6]/12">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0B1F45]">{t.liveTv.channelDirectory}</h2>
                  <span className="text-[11px] font-mono text-[#174EA6] font-bold tabular-nums">
                    {filteredChannels.length}
                  </span>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-[#0B1F45]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.liveTv.searchPlaceholder}
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-[#174EA6]/15 text-xs text-[#0B1F45] focus:outline-none focus:ring-2 focus:ring-[#2878F0]"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => setSelectedCategory('all')}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
                      selectedCategory === 'all'
                        ? 'bg-[#0B1F45] text-white'
                        : 'bg-[#EAF1FC] text-[#174EA6] hover:bg-[#dce8fb]'
                    } ${tvFocusClass}`}
                  >
                    {t.liveTv.allCategories}
                  </button>
                  {orderedCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => setSelectedCategory(cat.name)}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
                        selectedCategory === cat.name
                          ? 'bg-[#0B1F45] text-white'
                          : 'bg-[#EAF1FC] text-[#174EA6] hover:bg-[#dce8fb]'
                      } ${tvFocusClass}`}
                    >
                      {language === 'bn' && cat.nameBn ? cat.nameBn : cat.name}
                    </button>
                  ))}
                </div>

                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {filteredChannels.map((ch) => {
                    const selected = activeChannel?.id === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        data-tv-focusable="true"
                        onClick={() => setSelectedChannelId(ch.id)}
                        className={`w-full text-left p-2.5 rounded-2xl border transition-all flex items-center gap-3 ${
                          selected
                            ? 'bg-[#0B1F45] text-white border-[#0B1F45] shadow-md'
                            : 'bg-white/90 text-[#0B1F45] border-[#174EA6]/12 hover:bg-[#EAF1FC]'
                        } ${tvFocusClass}`}
                      >
                        {ch.logoUrl ? (
                          <img
                            src={ch.logoUrl}
                            alt={ch.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-xl object-contain bg-white p-1 border border-[#174EA6]/10 shrink-0"
                          />
                        ) : (
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                              selected ? 'bg-[#2878F0] text-white' : 'bg-[#EAF1FC] text-[#174EA6]'
                            }`}
                          >
                            {ch.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className={`font-bold truncate ${tvRemoteMode ? 'text-sm' : 'text-xs'}`}>
                            {ch.name}
                          </div>
                          <div
                            className={`text-[11px] truncate ${
                              selected ? 'text-white/75' : 'text-[#0B1F45]/60'
                            }`}
                          >
                            {ch.category} · {ch.country}
                          </div>
                        </div>
                        {ch.isFeatured && (
                          <Sparkles
                            className={`w-3.5 h-3.5 shrink-0 ${
                              selected ? 'text-amber-300' : 'text-[#2878F0]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                  {filteredChannels.length === 0 && (
                    <div className="text-xs text-[#0B1F45]/60 py-4 text-center">
                      No verified channels match your filter.
                    </div>
                  )}
                </div>
              </div>

              <div className="hidden lg:block">
                <LiveTvAdSlot
                  placementId="LIVE_TV_BELOW_CHANNEL_LIST"
                  advertisements={advertisements}
                  tvRemoteMode={tvRemoteMode}
                  onImpression={handleAdImpression}
                />
              </div>
            </section>

            {/* CENTER STAGE: Player + Metadata + Below Player Ad + Related */}
            <section className="order-1 lg:order-2 lg:col-span-6 space-y-4">
              <LiveTvPlayer
                channel={activeChannel}
                tvRemoteMode={tvRemoteMode}
                onPlaybackEvent={handlePlaybackEvent}
                onPlaybackStateChange={setPlayerState}
                fullscreenToggleRef={fullscreenToggleRef}
                playPauseToggleRef={playPauseToggleRef}
              />

              <div className="lg:hidden">
                <LiveTvAdSlot
                  placementId="LIVE_TV_MOBILE_BELOW_PLAYER"
                  advertisements={advertisements}
                  tvRemoteMode={tvRemoteMode}
                  onImpression={handleAdImpression}
                />
              </div>

              {activeChannel && (
                <div className="glass-surface rounded-3xl p-4 sm:p-5 border border-[#174EA6]/12 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-bold text-[#0B1F45]">
                          {activeChannel.name}
                        </h3>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {t.liveTv.authorizedBadge}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#0B1F45]/65 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <Globe2 className="w-3.5 h-3.5 text-[#174EA6]" />
                          {activeChannel.country}
                        </span>
                        <span>·</span>
                        <span>{activeChannel.language}</span>
                        <span>·</span>
                        <span>{activeChannel.category}</span>
                      </div>
                    </div>

                    {isSafeHttpsStreamUrl(activeChannel.officialWebsite) && (
                      <a
                        href={activeChannel.officialWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-tv-focusable="true"
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl bg-[#EAF1FC] hover:bg-[#dce8fb] text-xs font-semibold text-[#174EA6] inline-flex items-center gap-1.5 ${tvFocusClass}`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{t.liveTv.officialWebsiteBtn}</span>
                      </a>
                    )}
                  </div>

                  {activeChannel.description && (
                    <p className="text-xs sm:text-sm text-[#0B1F45]/75 leading-relaxed">
                      {activeChannel.description}
                    </p>
                  )}
                </div>
              )}

              <div className="hidden lg:block">
                <LiveTvAdSlot
                  placementId="LIVE_TV_BELOW_PLAYER"
                  advertisements={advertisements}
                  tvRemoteMode={tvRemoteMode}
                  onImpression={handleAdImpression}
                />
              </div>

              {relatedChannels.length > 0 && (
                <div className="glass-surface rounded-3xl p-4 sm:p-5 border border-[#174EA6]/12 space-y-3">
                  <h3 className="text-sm font-bold text-[#0B1F45]">{t.liveTv.relatedHeading}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {relatedChannels.map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        data-tv-focusable="true"
                        onClick={() => setSelectedChannelId(rel.id)}
                        className={`p-3 rounded-2xl bg-white border border-[#174EA6]/12 hover:bg-[#EAF1FC] text-left transition-colors ${tvFocusClass}`}
                      >
                        <div className="text-xs font-bold text-[#0B1F45] truncate">{rel.name}</div>
                        <div className="text-[11px] text-[#0B1F45]/60 truncate">
                          {rel.country} · {rel.language}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* RIGHT SIDEBAR */}
            <aside className="order-2 lg:order-3 lg:col-span-3 space-y-4">
              <div className="hidden lg:block">
                <LiveTvAdSlot
                  placementId="LIVE_TV_RIGHT_SIDEBAR"
                  advertisements={advertisements}
                  tvRemoteMode={tvRemoteMode}
                  onImpression={handleAdImpression}
                />
              </div>

              {featuredChannels.length > 0 && (
                <div className="glass-surface rounded-3xl p-4 border border-[#174EA6]/12 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#2878F0]" />
                    <h3 className="text-sm font-bold text-[#0B1F45]">{t.liveTv.featuredHeading}</h3>
                  </div>
                  <div className="space-y-2">
                    {featuredChannels.map((fc) => {
                      const active = activeChannel?.id === fc.id;
                      return (
                        <button
                          key={fc.id}
                          type="button"
                          data-tv-focusable="true"
                          onClick={() => setSelectedChannelId(fc.id)}
                          className={`w-full text-left px-3 py-2.5 rounded-2xl border text-xs transition-colors flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[#174EA6] text-white border-[#174EA6]'
                              : 'bg-white text-[#0B1F45] border-[#174EA6]/12 hover:bg-[#EAF1FC]'
                          } ${tvFocusClass}`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold truncate">{fc.name}</div>
                            <div className={`text-[10px] truncate ${active ? 'text-white/75' : 'text-[#0B1F45]/60'}`}>
                              {fc.category}
                            </div>
                          </div>
                          <span className="text-[10px] font-bold uppercase tracking-wider shrink-0">
                            LIVE
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </aside>
          </div>

          {/* Responsive Channel Catalog Grid View + Optional LIVE_TV_CHANNEL_GRID Ad Slot */}
          <section className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#0B1F45]">
                  {selectedCategory === 'all' ? 'All Authorized Channels (Grid View)' : `${selectedCategory} Channels`}
                </h2>
                <p className="text-xs text-[#0B1F45]/60">
                  Bangladesh TV, International TV &amp; Sports TV verified sources
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-[#174EA6] tabular-nums">
                {filteredChannels.length} channels
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredChannels.map((ch) => {
                const selected = activeChannel?.id === ch.id;
                return (
                  <button
                    key={`grid-${ch.id}`}
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => setSelectedChannelId(ch.id)}
                    className={`rounded-2xl p-4 text-left border transition-all flex flex-col justify-between gap-3 ${
                      selected
                        ? 'bg-[#0B1F45] text-white border-[#0B1F45] shadow-md'
                        : 'glass-surface text-[#0B1F45] hover:border-[#2878F0]/40 hover:shadow-md'
                    } ${tvFocusClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      {ch.logoUrl ? (
                        <img
                          src={ch.logoUrl}
                          alt={ch.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-xl object-contain bg-white p-1 border border-[#174EA6]/10"
                        />
                      ) : (
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs ${
                            selected ? 'bg-[#2878F0] text-white' : 'bg-[#EAF1FC] text-[#174EA6]'
                          }`}
                        >
                          {ch.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className={`text-[10px] font-bold uppercase ${selected ? 'text-emerald-300' : 'text-[#16A36A]'}`}>
                        {ch.isFeatured ? 'Featured · Live' : 'Live'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">{ch.name}</div>
                      <div className={`text-xs truncate mt-0.5 ${selected ? 'text-white/75' : 'text-[#0B1F45]/60'}`}>
                        {ch.category} · {ch.country}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <LiveTvAdSlot
              placementId="LIVE_TV_CHANNEL_GRID"
              advertisements={advertisements}
              tvRemoteMode={tvRemoteMode}
              onImpression={handleAdImpression}
            />
          </section>
        </>
      )}
    </div>
  );
};
