import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LiveTvChannel } from '../../types/rewards';
import { useLanguage } from '../../context/LanguageContext';

export function isSafeHttpsStreamUrl(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\.|^10\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function buildYoutubeEmbedSrc(rawUrl: string): string | null {
  if (!isSafeHttpsStreamUrl(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host !== 'youtube.com' && host !== 'youtube-nocookie.com' && host !== 'youtu.be') {
      return null;
    }
    if (parsed.pathname.startsWith('/embed/live_stream')) {
      const channel = parsed.searchParams.get('channel') || '';
      if (!/^[a-zA-Z0-9_-]{10,48}$/.test(channel)) return null;
      return `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(channel)}&autoplay=1&rel=0`;
    }
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/live/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    } else if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v') || '';
    }
    if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;
    return `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`;
  } catch {
    return null;
  }
}

export interface LiveTvPlayerPlaybackState {
  isPlaying: boolean;
  isPaused: boolean;
  isBuffering: boolean;
  hasError: boolean;
  isExternalOnly: boolean;
  isMuted: boolean;
  isFullscreen: boolean;
}

interface LiveTvPlayerProps {
  channel: LiveTvChannel | null;
  tvRemoteMode?: boolean;
  onPlaybackEvent?: (eventType: 'view' | 'playback_error' | 'retry', errorReason?: string) => void;
  onPlaybackStateChange?: (state: LiveTvPlayerPlaybackState) => void;
  fullscreenToggleRef?: React.MutableRefObject<(() => void) | null>;
  playPauseToggleRef?: React.MutableRefObject<(() => void) | null>;
}

export const LiveTvPlayer: React.FC<LiveTvPlayerProps> = ({
  channel,
  tvRemoteMode = false,
  onPlaybackEvent,
  onPlaybackStateChange,
  fullscreenToggleRef,
  playPauseToggleRef,
}) => {
  const { t } = useLanguage();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const viewLoggedKeyRef = useRef<string>('');

  useEffect(() => {
    const isExternal = !channel || channel.streamType === 'external_only';
    const hasErr = Boolean(errorMsg);
    const activePlay = Boolean(channel && !isExternal && !hasErr && !loading && isPlaying);
    onPlaybackStateChange?.({
      isPlaying: activePlay,
      isPaused: !isPlaying,
      isBuffering: loading,
      hasError: hasErr,
      isExternalOnly: isExternal,
      isMuted,
      isFullscreen,
    });
  }, [channel, errorMsg, loading, isPlaying, isMuted, isFullscreen, onPlaybackStateChange]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onPlay = () => {
      setIsPlaying(true);
      setLoading(false);
    };
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => setLoading(true);
    const onPlaying = () => {
      setLoading(false);
      setIsPlaying(true);
    };
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('stalled', onWaiting);
    video.addEventListener('playing', onPlaying);
    return () => {
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('stalled', onWaiting);
      video.removeEventListener('playing', onPlaying);
    };
  }, [channel?.id]);

  const handleToggleFullscreen = useCallback(async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // Fullscreen rejected by browser policy
    }
  }, []);

  useEffect(() => {
    if (fullscreenToggleRef) {
      fullscreenToggleRef.current = () => {
        void handleToggleFullscreen();
      };
    }
  }, [fullscreenToggleRef, handleToggleFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const resolvedYoutubeSrc = useMemo(() => {
    if (!channel || channel.streamType !== 'youtube_live') return null;
    return buildYoutubeEmbedSrc(channel.authorizedEmbedUrl);
  }, [channel]);

  const safeBroadcasterEmbedSrc = useMemo(() => {
    if (!channel || channel.streamType !== 'broadcaster_embed') return null;
    return isSafeHttpsStreamUrl(channel.authorizedEmbedUrl) ? channel.authorizedEmbedUrl : null;
  }, [channel]);

  const safeHlsSrc = useMemo(() => {
    if (!channel || channel.streamType !== 'hls_stream') return null;
    if (!isSafeHttpsStreamUrl(channel.authorizedEmbedUrl)) return null;
    try {
      const u = new URL(channel.authorizedEmbedUrl);
      return u.pathname.toLowerCase().endsWith('.m3u8') ? u.toString() : null;
    } catch {
      return null;
    }
  }, [channel]);

  const safeOfficialSite = useMemo(() => {
    if (!channel) return null;
    return isSafeHttpsStreamUrl(channel.officialWebsite) ? channel.officialWebsite : null;
  }, [channel]);

  // Reset & initialize active stream strictly on channel selection / retry (lazy load only)
  useEffect(() => {
    setErrorMsg(null);
    setIsPlaying(true);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (!channel) {
      setLoading(false);
      return;
    }

    if (channel.permissionStatus !== 'verified' || !channel.isActive) {
      setLoading(false);
      setErrorMsg(t.liveTv.streamUnavailableBody);
      return;
    }

    if (channel.streamType === 'external_only') {
      setLoading(false);
      return;
    }

    if (channel.streamType === 'youtube_live') {
      if (!resolvedYoutubeSrc) {
        setLoading(false);
        setErrorMsg(t.liveTv.streamUnavailableBody);
        onPlaybackEvent?.('playback_error', 'Invalid authorized YouTube embed URL');
        return;
      }
      setLoading(true);
      return;
    }

    if (channel.streamType === 'broadcaster_embed') {
      if (!safeBroadcasterEmbedSrc) {
        setLoading(false);
        setErrorMsg(t.liveTv.streamUnavailableBody);
        onPlaybackEvent?.('playback_error', 'Invalid authorized broadcaster embed URL');
        return;
      }
      setLoading(true);
      return;
    }

    if (channel.streamType === 'hls_stream') {
      const video = videoRef.current;
      if (!safeHlsSrc || !video) {
        setLoading(false);
        setErrorMsg(t.liveTv.streamUnavailableBody);
        onPlaybackEvent?.('playback_error', 'Invalid HLS .m3u8 stream URL');
        return;
      }

      setLoading(true);
      let cancelled = false;

      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          backBufferLength: 30,
        });
        hlsRef.current = hls;
        hls.loadSource(safeHlsSrc);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (cancelled) return;
          setLoading(false);
          setErrorMsg(null);
          video.play().catch(() => {
            setIsPlaying(false);
          });
          const key = `${channel.id}:${retryCounter}`;
          if (viewLoggedKeyRef.current !== key) {
            viewLoggedKeyRef.current = key;
            onPlaybackEvent?.('view');
          }
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (cancelled || !data.fatal) return;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
            return;
          }
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            return;
          }
          setLoading(false);
          setErrorMsg(t.liveTv.streamUnavailableBody);
          onPlaybackEvent?.('playback_error', `${data.type}:${data.details}`);
          hls.destroy();
          hlsRef.current = null;
        });

        return () => {
          cancelled = true;
          hls.destroy();
          hlsRef.current = null;
        };
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = safeHlsSrc;
        const onCanPlay = () => {
          if (cancelled) return;
          setLoading(false);
          video.play().catch(() => setIsPlaying(false));
          const key = `${channel.id}:${retryCounter}`;
          if (viewLoggedKeyRef.current !== key) {
            viewLoggedKeyRef.current = key;
            onPlaybackEvent?.('view');
          }
        };
        const onNativeErr = () => {
          if (cancelled) return;
          setLoading(false);
          setErrorMsg(t.liveTv.streamUnavailableBody);
          onPlaybackEvent?.('playback_error', 'Native HLS playback error');
        };
        video.addEventListener('canplay', onCanPlay);
        video.addEventListener('error', onNativeErr);
        return () => {
          cancelled = true;
          video.removeEventListener('canplay', onCanPlay);
          video.removeEventListener('error', onNativeErr);
          video.removeAttribute('src');
        };
      } else {
        setLoading(false);
        setErrorMsg('HLS playback is not supported in this browser.');
        onPlaybackEvent?.('playback_error', 'HLS unsupported in browser');
      }
    }
  }, [
    channel,
    retryCounter,
    resolvedYoutubeSrc,
    safeBroadcasterEmbedSrc,
    safeHlsSrc,
    t.liveTv.streamUnavailableBody,
    onPlaybackEvent,
  ]);

  // Sync volume & mute on HLS <video>
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = isMuted;
  }, [volume, isMuted]);

  const handleTogglePlayPause = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().then(() => setIsPlaying(true)).catch(() => undefined);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }, []);

  useEffect(() => {
    if (playPauseToggleRef) {
      playPauseToggleRef.current = handleTogglePlayPause;
    }
  }, [playPauseToggleRef, handleTogglePlayPause]);

  const handleRetry = () => {
    setRetryCounter((c) => c + 1);
    onPlaybackEvent?.('retry');
  };

  if (!channel) {
    return (
      <div className="aspect-video w-full rounded-3xl bg-[#0B1F45] text-white flex flex-col items-center justify-center p-6 text-center border border-[#2878F0]/25">
        <Radio className="w-10 h-10 text-[#2878F0] mb-3" />
        <p className="text-sm sm:text-base font-semibold text-white/90">{t.liveTv.selectChannelPrompt}</p>
      </div>
    );
  }

  const focusRing = tvRemoteMode
    ? 'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2878F0] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1F45]'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2878F0]';

  return (
    <div
      ref={stageRef}
      className="rounded-3xl overflow-hidden bg-[#0B1F45] border border-[#174EA6]/25 shadow-xl"
    >
      {/* Top Player Bar with Broadcaster Branding */}
      <div className="px-4 py-3 bg-[#0B1F45] border-b border-white/10 flex flex-wrap items-center justify-between gap-3 text-white">
        <div className="flex items-center gap-3 min-w-0">
          {channel.logoUrl ? (
            <img
              src={channel.logoUrl}
              alt={channel.name}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-contain bg-white p-1 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-xl bg-[#174EA6] flex items-center justify-center font-bold text-sm shrink-0">
              {channel.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className={`font-bold truncate ${tvRemoteMode ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'}`}>
                {channel.name}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E34B5B] text-[10px] font-bold uppercase tracking-wider shrink-0">
                LIVE
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/70">
              <span>{channel.category}</span>
              <span>·</span>
              <span>{channel.country}</span>
              <span>·</span>
              <span>{channel.language}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-emerald-300 font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            {t.liveTv.authorizedBadge}
          </span>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? t.liveTv.exitFullscreenBtn : t.liveTv.fullscreenBtn}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${focusRing}`}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {isFullscreen ? t.liveTv.exitFullscreenBtn : t.liveTv.fullscreenBtn}
            </span>
          </button>
        </div>
      </div>

      {/* Main 16:9 Stage (Zero ads inside or over the player stage) */}
      <div className="relative aspect-video w-full bg-black">
        {channel.streamType === 'external_only' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#0B1F45] to-[#174EA6] text-white">
            <Radio className="w-10 h-10 text-[#EAF1FC] mb-3" />
            <h3 className="text-base sm:text-lg font-bold mb-1">{channel.name}</h3>
            <p className="text-xs sm:text-sm text-white/80 max-w-md mb-5">
              {t.liveTv.externalOnlyNotice}
            </p>
            {safeOfficialSite && (
              <a
                href={safeOfficialSite}
                target="_blank"
                rel="noopener noreferrer"
                data-tv-focusable="true"
                onClick={() => onPlaybackEvent?.('view')}
                className={`min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-[#0B1F45] hover:bg-[#EAF1FC] text-sm font-bold inline-flex items-center gap-2 shadow-lg transition-colors ${focusRing}`}
              >
                <ExternalLink className="w-4 h-4" />
                {t.liveTv.officialWebsiteBtn}
              </a>
            )}
          </div>
        ) : errorMsg ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#0B1F45]/95 text-white">
            <AlertTriangle className="w-10 h-10 text-amber-400 mb-3" />
            <h3 className="text-base sm:text-lg font-bold mb-1">{t.liveTv.streamUnavailableTitle}</h3>
            <p className="text-xs sm:text-sm text-white/75 max-w-md mb-5">{errorMsg}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={handleRetry}
                className={`min-h-[42px] px-4 py-2 rounded-xl bg-[#2878F0] hover:bg-[#174EA6] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 ${focusRing}`}
              >
                <RefreshCw className="w-4 h-4" />
                {t.liveTv.retryBtn}
              </button>
              {safeOfficialSite && (
                <a
                  href={safeOfficialSite}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-tv-focusable="true"
                  className={`min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 ${focusRing}`}
                >
                  <ExternalLink className="w-4 h-4" />
                  {t.liveTv.officialWebsiteBtn}
                </a>
              )}
            </div>
          </div>
        ) : channel.streamType === 'youtube_live' && resolvedYoutubeSrc ? (
          <iframe
            key={`${channel.id}-${retryCounter}`}
            title={`${channel.name} Live Stream`}
            src={resolvedYoutubeSrc}
            className="w-full h-full border-0"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            onLoad={() => {
              setLoading(false);
              const key = `${channel.id}:${retryCounter}`;
              if (viewLoggedKeyRef.current !== key) {
                viewLoggedKeyRef.current = key;
                onPlaybackEvent?.('view');
              }
            }}
            onError={() => {
              setLoading(false);
              setErrorMsg(t.liveTv.streamUnavailableBody);
              onPlaybackEvent?.('playback_error', 'YouTube iframe load error');
            }}
          />
        ) : channel.streamType === 'broadcaster_embed' && safeBroadcasterEmbedSrc ? (
          <iframe
            key={`${channel.id}-${retryCounter}`}
            title={`${channel.name} Broadcaster Player`}
            src={safeBroadcasterEmbedSrc}
            className="w-full h-full border-0"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            onLoad={() => {
              setLoading(false);
              const key = `${channel.id}:${retryCounter}`;
              if (viewLoggedKeyRef.current !== key) {
                viewLoggedKeyRef.current = key;
                onPlaybackEvent?.('view');
              }
            }}
            onError={() => {
              setLoading(false);
              setErrorMsg(t.liveTv.streamUnavailableBody);
              onPlaybackEvent?.('playback_error', 'Broadcaster embed error');
            }}
          />
        ) : (
          <video
            ref={videoRef}
            playsInline
            controls={false}
            className="w-full h-full object-contain bg-black"
          />
        )}

        {loading && !errorMsg && (
          <div className="absolute inset-0 bg-[#0B1F45]/80 flex flex-col items-center justify-center text-white pointer-events-none">
            <Loader2 className="w-8 h-8 animate-spin text-[#2878F0] mb-2" />
            <span className="text-xs font-medium text-white/85">{t.liveTv.loadingStream}</span>
          </div>
        )}
      </div>

      {/* Player Footer Controls (HLS controls + Official Website Attribution + Retry) */}
      <div className="px-4 py-2.5 bg-[#0B1F45] border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-white text-xs">
        <div className="flex items-center gap-2">
          {channel.streamType === 'hls_stream' && !errorMsg && (
            <>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={handleTogglePlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className={`min-h-[34px] px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center gap-1.5 font-semibold ${focusRing}`}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center gap-1 ${focusRing}`}
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setVolume(next);
                  setIsMuted(next === 0);
                }}
                aria-label="Volume"
                className="w-20 accent-[#2878F0] cursor-pointer"
              />
            </>
          )}

          {channel.streamType !== 'external_only' && (
            <button
              type="button"
              data-tv-focusable="true"
              onClick={handleRetry}
              className={`min-h-[34px] px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center gap-1.5 font-medium ${focusRing}`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t.liveTv.retryBtn}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {safeOfficialSite && (
            <a
              href={safeOfficialSite}
              target="_blank"
              rel="noopener noreferrer"
              data-tv-focusable="true"
              className={`min-h-[34px] px-3 py-1 rounded-lg bg-[#174EA6]/60 hover:bg-[#2878F0] text-white font-semibold inline-flex items-center gap-1.5 transition-colors ${focusRing}`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{t.liveTv.officialWebsiteBtn}</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
