import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  AdsterraPlacementConfig,
  AdsterraSocialFeedPlacements,
  getAdsterraProviderStatus,
  resolveResponsiveAdsterraPlacement,
} from '../config/adsterra';
import { SocialPlatform } from '../types/rewards';

export interface AdsterraBannerProps {
  submissionId: string;
  platform: SocialPlatform;
  videoId: string;
  feedIndex: number;
  adUnitId: string;
  adBlockLikelyBlocked: boolean;
  shouldMountAd: boolean;
  placementsOverride?: AdsterraSocialFeedPlacements;
}

declare global {
  interface Window {
    atOptions?: {
      key: string;
      format: string;
      height: number;
      width: number;
      params: Record<string, unknown>;
    };
  }
}

// Track initialized slot tokens to prevent duplicate script initialization (e.g. StrictMode remounts)
const activeInitializedSlots = new Set<string>();
// Track already-injected native script keys so native invoke.js is never injected multiple times
const loadedNativeKeys = new Set<string>();

// Sequential initialization queue so global window.atOptions is never clobbered between feed cards
let initQueue: Promise<void> = Promise.resolve();

export function enqueueAdsterraInit(task: () => Promise<void>): Promise<void> {
  const next = initQueue.then(task, task);
  initQueue = next.catch(() => undefined);
  return next;
}

export function resetAdsterraRuntimeForTests(): void {
  activeInitializedSlots.clear();
  loadedNativeKeys.clear();
  initQueue = Promise.resolve();
}

export function getActiveAdsterraSlotCount(): number {
  return activeInitializedSlots.size;
}

/**
 * Builds the exact unmodified Adsterra atOptions object required by official iframe banners.
 */
export function buildOfficialAtOptions(placement: AdsterraPlacementConfig): {
  key: string;
  format: 'iframe';
  height: number;
  width: number;
  params: Record<string, unknown>;
} {
  return {
    key: placement.key,
    format: placement.format,
    height: placement.height,
    width: placement.width,
    params: { ...placement.params },
  };
}

export function shouldRenderAdsterraBanner(params: {
  providerConfigured: boolean;
  placementAvailable: boolean;
  adBlockLikelyBlocked: boolean;
  slotState: 'idle' | 'loading' | 'loaded' | 'error';
  context: 'social_feed' | 'reward_video_ads' | 'quiz';
}): boolean {
  if (params.context !== 'social_feed') return false;
  if (!params.providerConfigured || !params.placementAvailable) return false;
  if (params.adBlockLikelyBlocked) return false;
  if (params.slotState === 'error') return false;
  return true;
}

export const AdsterraBanner: React.FC<AdsterraBannerProps> = ({
  submissionId,
  platform,
  videoId,
  feedIndex,
  adUnitId,
  adBlockLikelyBlocked,
  shouldMountAd,
  placementsOverride,
}) => {
  const providerStatus = useMemo(
    () => getAdsterraProviderStatus(undefined, placementsOverride),
    [placementsOverride]
  );

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-width: 639px)').matches;
  });

  const [inViewport, setInViewport] = useState(false);
  const [slotState, setSlotState] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');

  const containerRef = useRef<HTMLElement | null>(null);
  const adHostRef = useRef<HTMLDivElement | null>(null);
  const activeSlotTokenRef = useRef<string | null>(null);

  // Responsive viewport listener for selecting mobile vs desktop official placement
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia('(max-width: 639px)');
    const handleChange = (event: MediaQueryListEvent) => {
      setIsMobileViewport(event.matches);
    };
    setIsMobileViewport(mql.matches);
    mql.addEventListener('change', handleChange);
    return () => {
      mql.removeEventListener('change', handleChange);
    };
  }, []);

  const activePlacement = useMemo(
    () => resolveResponsiveAdsterraPlacement(providerStatus.placements, isMobileViewport),
    [providerStatus.placements, isMobileViewport]
  );

  const canAttemptRender = shouldRenderAdsterraBanner({
    providerConfigured: providerStatus.providerConfigured,
    placementAvailable: Boolean(activePlacement),
    adBlockLikelyBlocked,
    slotState,
    context: 'social_feed',
  });

  // Viewport IntersectionObserver: load Adsterra ad only when feed banner slot enters viewport
  useEffect(() => {
    if (!shouldMountAd || !canAttemptRender) {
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
      { rootMargin: '200px 0px', threshold: 0.01 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldMountAd, canAttemptRender, inViewport]);

  // Safe, deduplicated script injection & unmount cleanup
  useEffect(() => {
    const host = adHostRef.current;
    if (
      !shouldMountAd ||
      !inViewport ||
      !providerStatus.providerConfigured ||
      !activePlacement ||
      adBlockLikelyBlocked ||
      !host
    ) {
      return;
    }

    const slotToken = `${adUnitId}::${activePlacement.key}::${activePlacement.width}x${activePlacement.height}`;
    if (activeInitializedSlots.has(slotToken)) {
      return;
    }

    let cancelled = false;
    activeInitializedSlots.add(slotToken);
    activeSlotTokenRef.current = slotToken;
    setSlotState('loading');

    void enqueueAdsterraInit(
      () =>
        new Promise<void>((resolve) => {
          const currentHost = adHostRef.current;
          if (cancelled || !currentHost || !currentHost.isConnected) {
            resolve();
            return;
          }

          // Clear any stale DOM children in the isolated non-React host container
          currentHost.replaceChildren();

          if (activePlacement.mode === 'native') {
            const nativeContainer = document.createElement('div');
            nativeContainer.id = `container-${activePlacement.key}`;
            currentHost.appendChild(nativeContainer);

            const existingScript = document.querySelector(
              `script[data-adsterra-native-key="${activePlacement.key}"]`
            );
            if (existingScript || loadedNativeKeys.has(activePlacement.key)) {
              if (!cancelled) setSlotState('loaded');
              resolve();
              return;
            }

            const script = document.createElement('script');
            script.async = true;
            script.setAttribute('data-cfasync', 'false');
            script.setAttribute('data-adsterra-native-key', activePlacement.key);
            script.src = activePlacement.scriptSrc;

            script.onload = () => {
              loadedNativeKeys.add(activePlacement.key);
              if (!cancelled) setSlotState('loaded');
              resolve();
            };
            script.onerror = () => {
              if (!cancelled) setSlotState('error');
              resolve();
            };

            currentHost.appendChild(script);
            return;
          }

          // Official Adsterra Display Banner ('iframe' mode): set exact unmodified window.atOptions
          // immediately before appending official invoke.js script inside the isolated host container.
          window.atOptions = buildOfficialAtOptions(activePlacement);

          const script = document.createElement('script');
          script.type = 'text/javascript';
          script.async = true;
          script.setAttribute('data-adsterra-slot', slotToken);
          script.src = activePlacement.scriptSrc;

          const safetyTimeout = setTimeout(() => {
            resolve();
          }, 4000);

          script.onload = () => {
            clearTimeout(safetyTimeout);
            if (!cancelled) setSlotState('loaded');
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
      activeInitializedSlots.delete(slotToken);
      if (activeSlotTokenRef.current === slotToken) {
        activeSlotTokenRef.current = null;
      }
      if (adHostRef.current) {
        adHostRef.current.replaceChildren();
      }
      if (activeInitializedSlots.size === 0 && typeof window !== 'undefined' && 'atOptions' in window) {
        delete window.atOptions;
      }
    };
  }, [
    shouldMountAd,
    inViewport,
    providerStatus.providerConfigured,
    activePlacement,
    adBlockLikelyBlocked,
    adUnitId,
  ]);

  // Collapse completely (0 height, zero fake ad) if unconfigured, blocked, errored, or outside viewport mount window
  if (!shouldMountAd || !canAttemptRender || !activePlacement) {
    return null;
  }

  return (
    <aside
      ref={containerRef}
      aria-label={`Sponsored Banner for ${submissionId}`}
      data-ad-provider="adsterra"
      data-ad-unit-id={adUnitId}
      data-ad-placement-key={activePlacement.key}
      data-ad-platform={platform}
      data-ad-video-id={videoId}
      data-ad-feed-index={feedIndex}
      data-submission-id={submissionId}
      className="mt-3 rounded-2xl bg-white/95 border border-[#174EA6]/12 px-3 sm:px-4 py-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#0B1F45]/55 mb-2">
        <span className="font-semibold uppercase tracking-wider">
          Sponsored · {providerStatus.providerName}
        </span>
        <span className="inline-flex items-center gap-1 font-mono">
          <ShieldCheck className="w-3 h-3 text-[#174EA6]" />
          0 pts (Banner views/clicks do not award points)
        </span>
      </div>

      {/* Responsive wrapper centering the official Adsterra placement without altering its parameters */}
      <div className="w-full flex items-center justify-center overflow-x-auto rounded-xl bg-[#F4F7FC]">
        <div
          ref={adHostRef}
          style={{
            width: `${activePlacement.width}px`,
            maxWidth: '100%',
            minHeight: `${activePlacement.height}px`,
          }}
          className="flex items-center justify-center overflow-hidden"
        />
      </div>
    </aside>
  );
};
