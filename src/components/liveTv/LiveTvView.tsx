import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe2,
  Monitor,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Tv,
  Wrench,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { workersApi } from '../../services/workersApi';
import {
  LiveTvAdPlacementId,
  LiveTvAdvertisement,
  LiveTvCategory,
  LiveTvChannel,
  LiveTvDeviceType,
  LiveTvGlobalSettings,
} from '../../types/rewards';
import { LiveTvPlayer, isSafeHttpsStreamUrl } from './LiveTvPlayer';
import { LiveTvAdSlot } from './LiveTvAdSlot';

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

/**
 * Spatial geometric D-pad focus navigator for Android TV browsers & keyboard-only navigation.
 */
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
    updatedAt: '',
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [tvRemoteMode, setTvRemoteMode] = useState<boolean>(() => detectLiveTvDeviceType() === 'tv');
  const [sessionId] = useState<string>(() => `tv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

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

  const featuredChannels = useMemo(
    () => channels.filter((c) => c.isFeatured),
    [channels]
  );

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
            <span className="px-2.5 py-0.5 rounded-lg bg-[#EAF1FC] text-[#174EA6] text-[11px] font-bold">
              0 {t.common.pts}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#0B1F45]/70">{t.liveTv.subtitle}</p>
          <p className="text-[11px] text-[#174EA6]/80 font-medium">{t.liveTv.zeroPointsNotice}</p>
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

      {/* Honest Empty State when Admin has not verified/activated any authorized channels yet */}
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
          {/* Category Page Banner Placement when filtering a specific category */}
          {selectedCategory !== 'all' && (
            <LiveTvAdSlot
              placementId="LIVE_TV_CATEGORY_PAGE"
              advertisements={advertisements}
              tvRemoteMode={tvRemoteMode}
              onImpression={handleAdImpression}
            />
          )}

          {/* Main Responsive Grid:
              Mobile (<lg): Player first (order-1), Mobile Ad below player (order-2), Channel Info (order-3), Directory (order-4)
              Desktop (lg+): Left Channel List | Center Player + Info + Below Ad + Related | Right Ad Sidebar (if configured) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN (Desktop): Categories + Search + Channel List + Below-List Ad */}
            <section
              ref={channelListRef}
              aria-label={t.liveTv.channelDirectory}
              className="order-3 lg:order-1 lg:col-span-3 space-y-4"
            >
              <div className="glass-surface rounded-3xl p-4 space-y-3 border border-[#174EA6]/12">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0B1F45]">{t.liveTv.channelDirectory}</h2>
                  <span className="text-[11px] font-mono text-[#174EA6] font-bold">
                    {filteredChannels.length}
                  </span>
                </div>

                {/* Search Input */}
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

                {/* Category Filter Buttons */}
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
                  {categories.map((cat) => (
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

                {/* Scrollable Channel Selector List */}
                <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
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

              {/* Desktop Below Channel List Ad Placement */}
              <div className="hidden lg:block">
                <LiveTvAdSlot
                  placementId="LIVE_TV_BELOW_CHANNEL_LIST"
                  advertisements={advertisements}
                  tvRemoteMode={tvRemoteMode}
                  onImpression={handleAdImpression}
                />
              </div>
            </section>

            {/* CENTER STAGE: Player + Mobile Below-Player Ad + Channel Info + Desktop Below-Player Ad + Related */}
            <section className="order-1 lg:order-2 lg:col-span-6 space-y-4">
              <LiveTvPlayer
                channel={activeChannel}
                tvRemoteMode={tvRemoteMode}
                onPlaybackEvent={handlePlaybackEvent}
                fullscreenToggleRef={fullscreenToggleRef}
                playPauseToggleRef={playPauseToggleRef}
              />

              {/* Mobile Ad Directly Below Player (never overlapping controls) */}
              <div className="lg:hidden">
                <LiveTvAdSlot
                  placementId="LIVE_TV_MOBILE_BELOW_PLAYER"
                  advertisements={advertisements}
                  tvRemoteMode={tvRemoteMode}
                  onImpression={handleAdImpression}
                />
              </div>

              {/* Channel Metadata & Legal Attribution Card */}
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

              {/* Desktop Below Player Ad Placement */}
              <div className="hidden lg:block">
                <LiveTvAdSlot
                  placementId="LIVE_TV_BELOW_PLAYER"
                  advertisements={advertisements}
                  tvRemoteMode={tvRemoteMode}
                  onImpression={handleAdImpression}
                />
              </div>

              {/* Related Channels */}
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

            {/* RIGHT SIDEBAR (Desktop): Configurable Ad Sidebar + Featured Channels */}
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
        </>
      )}
    </div>
  );
};
