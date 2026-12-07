/**
 * Safe Adsterra Social Video Feed Banner Configuration.
 *
 * Security & Compliance Rules:
 * - NEVER put complete Adsterra <script> HTML snippets or private Adsterra API credentials in VITE_* env vars.
 * - Configure only official public placement parameters here (preserving Adsterra's required fields untouched).
 * - If placements are null / unconfigured, Rewardly collapses the banner slot completely (no fake ads).
 */

export type AdsterraBannerMode = 'iframe' | 'native';

export interface AdsterraPlacementConfig {
  /** Official Adsterra placement key (public placement identifier, never an API token/secret) */
  key: string;
  /** Exact official Adsterra invoke.js script URL (https://...) */
  scriptSrc: string;
  /** 'iframe' uses window.atOptions + invoke.js; 'native' uses #container-<key> + async invoke.js */
  mode: AdsterraBannerMode;
  /** Official Adsterra format parameter preserved unmodified (e.g. 'iframe') */
  format: 'iframe';
  /** Official Adsterra placement width in px (preserved unmodified) */
  width: number;
  /** Official Adsterra placement height in px (preserved unmodified) */
  height: number;
  /** Official Adsterra params object (preserved unmodified) */
  params: Record<string, unknown>;
}

export interface AdsterraSocialFeedPlacements {
  /** Desktop / tablet placement (e.g. 728x90 Leaderboard) */
  desktop: AdsterraPlacementConfig | null;
  /** Mobile placement (e.g. 320x50 Mobile Banner or 300x250 Medium Rectangle) */
  mobile: AdsterraPlacementConfig | null;
}

/**
 * Configure your official Adsterra Social Video Feed banner placements here.
 * Leave `null` when unconfigured — Rewardly will collapse banner slots with zero fake ads.
 *
 * Example (replace with exact public parameters from your Adsterra publisher dashboard):
 *
 * desktop: {
 *   key: 'YOUR_OFFICIAL_DESKTOP_PLACEMENT_KEY',
 *   scriptSrc: 'https://www.highperformanceformat.com/YOUR_OFFICIAL_DESKTOP_PLACEMENT_KEY/invoke.js',
 *   mode: 'iframe',
 *   format: 'iframe',
 *   width: 728,
 *   height: 90,
 *   params: {},
 * },
 * mobile: {
 *   key: 'YOUR_OFFICIAL_MOBILE_PLACEMENT_KEY',
 *   scriptSrc: 'https://www.highperformanceformat.com/YOUR_OFFICIAL_MOBILE_PLACEMENT_KEY/invoke.js',
 *   mode: 'iframe',
 *   format: 'iframe',
 *   width: 320,
 *   height: 50,
 *   params: {},
 * },
 */
export const ADSTERRA_SOCIAL_FEED_PLACEMENTS: AdsterraSocialFeedPlacements = {
  desktop: null,
  mobile: null,
};

const SAFE_PLACEMENT_KEY_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
const PLACEHOLDER_KEY_PATTERNS = [/your_/i, /example/i, /placeholder/i, /^test$/i, /^demo$/i];

/**
 * Normalizes and validates an official Adsterra invoke.js URL.
 * Rejects raw HTML, javascript:/data:/http: protocols, or malformed URLs.
 */
export function normalizeAdsterraScriptUrl(rawSrc: string): string | null {
  const trimmed = rawSrc.trim();
  if (!trimmed || /[<>"'\s]/.test(trimmed)) {
    return null;
  }

  const normalized = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  try {
    const url = new URL(normalized);
    if (url.protocol !== 'https:') {
      return null;
    }
    if (!url.hostname || !url.pathname.endsWith('/invoke.js')) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function validateAdsterraPlacement(
  placement: AdsterraPlacementConfig | null | undefined
): AdsterraPlacementConfig | null {
  if (!placement) return null;

  const key = typeof placement.key === 'string' ? placement.key.trim() : '';
  if (!SAFE_PLACEMENT_KEY_REGEX.test(key)) {
    return null;
  }
  if (PLACEHOLDER_KEY_PATTERNS.some((pattern) => pattern.test(key))) {
    return null;
  }

  const safeScriptSrc = normalizeAdsterraScriptUrl(placement.scriptSrc || '');
  if (!safeScriptSrc) {
    return null;
  }

  if (placement.mode !== 'iframe' && placement.mode !== 'native') {
    return null;
  }

  if (
    !Number.isFinite(placement.width) ||
    !Number.isFinite(placement.height) ||
    placement.width <= 0 ||
    placement.height <= 0
  ) {
    return null;
  }

  return {
    key,
    scriptSrc: safeScriptSrc,
    mode: placement.mode,
    format: placement.format === 'iframe' ? 'iframe' : 'iframe',
    width: Math.round(placement.width),
    height: Math.round(placement.height),
    params: placement.params && typeof placement.params === 'object' ? { ...placement.params } : {},
  };
}

export interface AdsterraProviderStatus {
  provider: 'adsterra' | 'unconfigured';
  providerConfigured: boolean;
  providerName: string;
  hasDesktopPlacement: boolean;
  hasMobilePlacement: boolean;
  placements: AdsterraSocialFeedPlacements;
}

/**
 * Resolves whether Adsterra is selected and properly configured for Social Video Feed banners.
 * Ignores any legacy Google AdSense environment variables completely.
 */
export function getAdsterraProviderStatus(
  envOverrides?: Record<string, string | undefined>,
  placementsOverride?: AdsterraSocialFeedPlacements
): AdsterraProviderStatus {
  const env =
    envOverrides ??
    (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ? (import.meta as unknown as { env: Record<string, string | undefined> }).env
      : {});

  const configuredProvider = (env.VITE_SOCIAL_BANNER_PROVIDER ?? 'adsterra').trim().toLowerCase();
  const sourcePlacements = placementsOverride ?? ADSTERRA_SOCIAL_FEED_PLACEMENTS;

  const desktop = validateAdsterraPlacement(sourcePlacements.desktop);
  const mobile = validateAdsterraPlacement(sourcePlacements.mobile);
  const hasAnyPlacement = Boolean(desktop || mobile);
  const isAdsterraActive = configuredProvider === 'adsterra' && hasAnyPlacement;

  return {
    provider: isAdsterraActive ? 'adsterra' : 'unconfigured',
    providerConfigured: isAdsterraActive,
    providerName: isAdsterraActive ? 'Adsterra' : 'Not Configured',
    hasDesktopPlacement: Boolean(desktop),
    hasMobilePlacement: Boolean(mobile),
    placements: { desktop, mobile },
  };
}

/**
 * Selects the responsive official placement (mobile vs desktop) without mutating
 * Adsterra's required width, height, format, key, or params values.
 */
export function resolveResponsiveAdsterraPlacement(
  placements: AdsterraSocialFeedPlacements,
  isMobileViewport: boolean
): AdsterraPlacementConfig | null {
  if (isMobileViewport) {
    return placements.mobile ?? placements.desktop;
  }
  return placements.desktop ?? placements.mobile;
}
