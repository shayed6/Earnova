import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  LiveTvAdPlacementId,
  LiveTvAdvertisement,
} from '../../types/rewards';
import { useLanguage } from '../../context/LanguageContext';
import { buildOfficialAtOptions, enqueueAdsterraInit } from '../AdsterraBanner';
import { AdsterraPlacementConfig } from '../../config/adsterra';

const liveTvInitializedSlots = new Set<string>();

export function isValidLiveTvAdConfig(ad?: LiveTvAdvertisement | null): ad is LiveTvAdvertisement {
  if (!ad || !ad.isEnabled || ad.provider !== 'adsterra' || !ad.configuration) return false;
  const { key, scriptSrc, width, height } = ad.configuration;
  if (!key || !/^[a-zA-Z0-9_-]{8,64}$/.test(key)) return false;
  if (!Number.isInteger(width) || width < 1 || !Number.isInteger(height) || height < 1) return false;
  try {
    const parsed = new URL(scriptSrc);
    return parsed.protocol === 'https:' && parsed.pathname.endsWith('/invoke.js');
  } catch {
    return false;
  }
}

interface LiveTvAdSlotProps {
  placementId: LiveTvAdPlacementId;
  advertisements: LiveTvAdvertisement[];
  tvRemoteMode?: boolean;
  onImpression?: (placementId: LiveTvAdPlacementId) => void;
  className?: string;
}

/**
 * Rewardly Live TV Advertisement Slot:
 * - Zero fake/placeholder ads: collapses cleanly (null) when disabled or unconfigured.
 * - Zero raw HTML injection: uses official structured Adsterra runtime config only.
 * - Zero points awarded for viewing or clicking ads.
 * - Never overlaps video players, fullscreen modes, or playback controls.
 */
export const LiveTvAdSlot: React.FC<LiveTvAdSlotProps> = ({
  placementId,
  advertisements,
  tvRemoteMode = false,
  onImpression,
  className = '',
}) => {
  const { t } = useLanguage();
  const [slotState, setSlotState] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [inViewport, setInViewport] = useState(false);
  const containerRef = useRef<HTMLElement | null>(null);
  const adHostRef = useRef<HTMLDivElement | null>(null);
  const impressionRecordedRef = useRef(false);

  const ad = useMemo(
    () => advertisements.find((item) => item.placementId === placementId) || null,
    [advertisements, placementId]
  );

  const valid = isValidLiveTvAdConfig(ad);

  // On TV big-screen remote mode, hide placements marked non-intrusive if they shouldn't crowd D-pad navigation,
  // or keep below-player/sidebar strictly outside video overlays.
  const hiddenForTv = tvRemoteMode && placementId === 'LIVE_TV_BELOW_CHANNEL_LIST';

  useEffect(() => {
    if (!valid || hiddenForTv) {
      setInViewport(false);
      return;
    }
    if (inViewport) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInViewport(true);
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '160px 0px', threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [valid, hiddenForTv, inViewport]);

  useEffect(() => {
    const host = adHostRef.current;
    if (!valid || hiddenForTv || !inViewport || !host || !ad?.configuration) return;

    const cfg = ad.configuration;
    const slotToken = `livetv::${placementId}::${cfg.key}::${cfg.width}x${cfg.height}`;
    if (liveTvInitializedSlots.has(slotToken)) return;

    let cancelled = false;
    liveTvInitializedSlots.add(slotToken);
    setSlotState('loading');

    const placementConfig: AdsterraPlacementConfig = {
      key: cfg.key,
      format: 'iframe',
      mode: cfg.mode === 'native' ? 'native' : 'iframe',
      width: cfg.width,
      height: cfg.height,
      params: cfg.params || {},
      scriptSrc: cfg.scriptSrc,
    };

    void enqueueAdsterraInit(
      () =>
        new Promise<void>((resolve) => {
          const currentHost = adHostRef.current;
          if (cancelled || !currentHost || !currentHost.isConnected) {
            resolve();
            return;
          }
          currentHost.replaceChildren();

          if (placementConfig.mode === 'native') {
            const nativeBox = document.createElement('div');
            nativeBox.id = `container-${placementConfig.key}`;
            currentHost.appendChild(nativeBox);

            const script = document.createElement('script');
            script.async = true;
            script.setAttribute('data-cfasync', 'false');
            script.src = placementConfig.scriptSrc;
            script.onload = () => {
              if (!cancelled) {
                setSlotState('loaded');
                if (!impressionRecordedRef.current) {
                  impressionRecordedRef.current = true;
                  onImpression?.(placementId);
                }
              }
              resolve();
            };
            script.onerror = () => {
              if (!cancelled) setSlotState('error');
              resolve();
            };
            currentHost.appendChild(script);
            return;
          }

          window.atOptions = buildOfficialAtOptions(placementConfig);
          const script = document.createElement('script');
          script.type = 'text/javascript';
          script.async = true;
          script.src = placementConfig.scriptSrc;

          const safetyTimeout = setTimeout(() => resolve(), 4000);
          script.onload = () => {
            clearTimeout(safetyTimeout);
            if (!cancelled) {
              setSlotState('loaded');
              if (!impressionRecordedRef.current) {
                impressionRecordedRef.current = true;
                onImpression?.(placementId);
              }
            }
            resolve();
          };
          script.onerror = () => {
            clearTimeout(safetyTimeout);
            if (!cancelled) setSlotState('error');
            resolve();
          };
          currentHost.appendChild(script);
        })
    );

    return () => {
      cancelled = true;
      liveTvInitializedSlots.delete(slotToken);
      if (adHostRef.current) {
        adHostRef.current.replaceChildren();
      }
    };
  }, [valid, hiddenForTv, inViewport, ad, placementId, onImpression]);

  // Collapse completely if unconfigured, disabled, or errored
  if (!valid || hiddenForTv || slotState === 'error' || !ad?.configuration) {
    return null;
  }

  return (
    <aside
      ref={containerRef}
      aria-label={`Live TV Sponsored Placement ${placementId}`}
      data-livetv-ad-placement={placementId}
      className={`rounded-2xl bg-white/95 border border-[#174EA6]/12 px-3 py-2.5 shadow-xs ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#0B1F45]/55 mb-2">
        <span className="font-semibold uppercase tracking-wider">Ad · {ad.label}</span>
        <span className="inline-flex items-center gap-1 font-mono">
          <ShieldCheck className="w-3 h-3 text-[#174EA6]" />
          {t.liveTv.adNotice}
        </span>
      </div>
      <div className="w-full flex items-center justify-center overflow-x-auto rounded-xl bg-[#F4F7FC]">
        <div
          ref={adHostRef}
          style={{
            width: `${ad.configuration.width}px`,
            maxWidth: '100%',
            minHeight: `${ad.configuration.height}px`,
          }}
          className="flex items-center justify-center overflow-hidden"
        />
      </div>
    </aside>
  );
};
