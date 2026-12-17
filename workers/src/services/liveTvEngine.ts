import { AtomicWrite, FirestoreStore } from '../repositories/firestoreRest';
import { applyAtomicWalletLedger, formatX100000, getDhakaDate } from './rewardEngine';

export type TvCategoryName =
  | 'Bangladesh TV'
  | 'International TV'
  | 'Sports TV'
  | 'News'
  | 'Entertainment'
  | 'Documentary'
  | 'Music'
  | 'Educational'
  | 'Other';

export type TvStreamType =
  | 'youtube_live'
  | 'broadcaster_embed'
  | 'hls_stream'
  | 'external_only';

export type TvPermissionStatus =
  | 'verified'
  | 'pending_verification'
  | 'permission_required'
  | 'rejected'
  | 'broken_unavailable';

export type TvDeviceType = 'desktop' | 'mobile' | 'tv';

export type TvAdPlacementId =
  | 'LIVE_TV_RIGHT_SIDEBAR'
  | 'LIVE_TV_BELOW_PLAYER'
  | 'LIVE_TV_BELOW_CHANNEL_LIST'
  | 'LIVE_TV_MOBILE_BELOW_PLAYER'
  | 'LIVE_TV_CATEGORY_PAGE'
  | 'LIVE_TV_CHANNEL_GRID';

export const LIVE_TV_REWARD_PER_BLOCK_X100000 = 100_000; // 1.00 point
export const LIVE_TV_SECONDS_PER_BLOCK = 600; // 10 minutes
export const LIVE_TV_MAX_HEARTBEAT_DELTA_SEC = 30;

export const LIVE_TV_CATEGORIES: Array<{
  id: string;
  name: TvCategoryName;
  nameBn: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
}> = [
  { id: 'cat_bangladesh_tv', name: 'Bangladesh TV', nameBn: 'বাংলাদেশ টিভি', slug: 'bangladesh-tv', sortOrder: 1, isActive: true },
  { id: 'cat_international_tv', name: 'International TV', nameBn: 'আন্তর্জাতিক টিভি', slug: 'international-tv', sortOrder: 2, isActive: true },
  { id: 'cat_sports_tv', name: 'Sports TV', nameBn: 'স্পোর্টস টিভি', slug: 'sports-tv', sortOrder: 3, isActive: true },
  { id: 'cat_news', name: 'News', nameBn: 'সংবাদ', slug: 'news', sortOrder: 4, isActive: true },
  { id: 'cat_entertainment', name: 'Entertainment', nameBn: 'বিনোদন', slug: 'entertainment', sortOrder: 5, isActive: true },
  { id: 'cat_documentary', name: 'Documentary', nameBn: 'ডকুমেন্টারি', slug: 'documentary', sortOrder: 6, isActive: true },
  { id: 'cat_music', name: 'Music', nameBn: 'সংগীত', slug: 'music', sortOrder: 7, isActive: true },
  { id: 'cat_educational', name: 'Educational', nameBn: 'শিক্ষামূলক', slug: 'educational', sortOrder: 8, isActive: true },
  { id: 'cat_other', name: 'Other', nameBn: 'অন্যান্য', slug: 'other', sortOrder: 9, isActive: true },
];

export const VALID_TV_CATEGORIES = new Set<string>(LIVE_TV_CATEGORIES.map((c) => c.name));

export const VALID_TV_STREAM_TYPES = new Set<TvStreamType>([
  'youtube_live',
  'broadcaster_embed',
  'hls_stream',
  'external_only',
]);

export const VALID_TV_PERMISSION_STATUSES = new Set<TvPermissionStatus>([
  'verified',
  'pending_verification',
  'permission_required',
  'rejected',
  'broken_unavailable',
]);

export const VALID_TV_DEVICES = new Set<TvDeviceType>(['desktop', 'mobile', 'tv']);

export const DEFAULT_TV_AD_PLACEMENTS: Array<{
  placementId: TvAdPlacementId;
  label: string;
  provider: 'adsterra' | 'unconfigured';
  configuration: null;
  width: number;
  height: number;
  isEnabled: boolean;
  displayPriority: number;
  tvSafeNonIntrusive: boolean;
}> = [
  {
    placementId: 'LIVE_TV_RIGHT_SIDEBAR',
    label: 'Desktop Right Sidebar',
    provider: 'unconfigured',
    configuration: null,
    width: 300,
    height: 250,
    isEnabled: false,
    displayPriority: 1,
    tvSafeNonIntrusive: true,
  },
  {
    placementId: 'LIVE_TV_BELOW_PLAYER',
    label: 'Desktop Below Player',
    provider: 'unconfigured',
    configuration: null,
    width: 728,
    height: 90,
    isEnabled: false,
    displayPriority: 2,
    tvSafeNonIntrusive: true,
  },
  {
    placementId: 'LIVE_TV_BELOW_CHANNEL_LIST',
    label: 'Desktop Below Channel List',
    provider: 'unconfigured',
    configuration: null,
    width: 300,
    height: 250,
    isEnabled: false,
    displayPriority: 3,
    tvSafeNonIntrusive: true,
  },
  {
    placementId: 'LIVE_TV_MOBILE_BELOW_PLAYER',
    label: 'Mobile Below Player',
    provider: 'unconfigured',
    configuration: null,
    width: 320,
    height: 50,
    isEnabled: false,
    displayPriority: 4,
    tvSafeNonIntrusive: true,
  },
  {
    placementId: 'LIVE_TV_CATEGORY_PAGE',
    label: 'Category Page Banner',
    provider: 'unconfigured',
    configuration: null,
    width: 728,
    height: 90,
    isEnabled: false,
    displayPriority: 5,
    tvSafeNonIntrusive: true,
  },
  {
    placementId: 'LIVE_TV_CHANNEL_GRID',
    label: 'Channel Grid Banner',
    provider: 'unconfigured',
    configuration: null,
    width: 728,
    height: 90,
    isEnabled: false,
    displayPriority: 6,
    tvSafeNonIntrusive: true,
  },
];

export const DEFAULT_TV_SETTINGS = {
  enabled: true,
  maintenanceMode: false,
  maintenanceMessage: 'Rewardly Live TV is undergoing scheduled broadcast verification maintenance.',
  defaultCategory: 'all',
  enabledCategories: LIVE_TV_CATEGORIES.map((c) => c.name),
  featuredChannelIds: [] as string[],
  rewardEnabled: true,
  rewardPointsPerBlock_x100000: LIVE_TV_REWARD_PER_BLOCK_X100000,
  eligibleSecondsPerBlock: LIVE_TV_SECONDS_PER_BLOCK,
  dailyActiveLimitMinutes: 0, // Must be explicitly configured (> 0) by Admin before TV watch rewards credit
};

// Short-lived per-store public read cache (avoids Firestore Spark read spikes; invalidated on admin writes)
const publicBundleCache = new WeakMap<
  FirestoreStore,
  {
    expiresAt: number;
    channels: Array<Record<string, unknown>>;
    categories: Array<Record<string, unknown>>;
    advertisements: Array<Record<string, unknown>>;
    settings: Record<string, unknown>;
  }
>();

const PUBLIC_CACHE_TTL_MS = 15_000;

export function invalidateLiveTvCache(db: FirestoreStore): void {
  publicBundleCache.delete(db);
}

function isPrivateOrBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || !host.includes('.') && host !== 'localhost') {
    // Allow only standard public domain names with dots or detect bare names/integers
    if (!host.includes('.')) return true;
  }
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    return true;
  }

  // Block IPv6 private/loopback/link-local ranges
  if (
    host === '::1' ||
    host === '::' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd')
  ) {
    return true;
  }

  // Block pure integer / hex IP representations (e.g. 2130706433, 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }

  // Check dotted IPv4 literal
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map(Number);
    if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local / Cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a >= 224) return true; // Multicast / reserved
  }

  return false;
}

export function validatePublicHttpsUrl(rawUrl: unknown, fieldName = 'URL'): string {
  if (typeof rawUrl !== 'string') {
    throw new Error(`INVALID_TV_${fieldName.toUpperCase()}`);
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) {
    throw new Error(`INVALID_TV_${fieldName.toUpperCase()}`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`INVALID_TV_${fieldName.toUpperCase()}`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`INVALID_TV_${fieldName.toUpperCase()}_HTTPS_REQUIRED`);
  }
  if (parsed.username || parsed.password) {
    throw new Error(`INVALID_TV_${fieldName.toUpperCase()}_CREDENTIALS_FORBIDDEN`);
  }
  if (isPrivateOrBlockedHostname(parsed.hostname)) {
    throw new Error(`INVALID_TV_${fieldName.toUpperCase()}_SSRF_BLOCKED`);
  }
  return parsed.toString();
}

export function validateChannelLogoUrl(rawUrl: unknown): string {
  if (rawUrl === undefined || rawUrl === null || String(rawUrl).trim() === '') return '';
  const trimmed = String(rawUrl).trim();
  if (trimmed.startsWith('/assets/') && !trimmed.includes('..') && trimmed.length <= 256) {
    return trimmed;
  }
  return validatePublicHttpsUrl(trimmed, 'LOGO_URL');
}

export function normalizeYoutubeLiveEmbedUrl(rawUrl: string): string {
  const safe = validatePublicHttpsUrl(rawUrl, 'EMBED_URL');
  const parsed = new URL(safe);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0];
    if (!id || !/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      throw new Error('INVALID_TV_YOUTUBE_LIVE_URL');
    }
    return `https://www.youtube.com/embed/${id}`;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const path = parsed.pathname;
    if (path.startsWith('/embed/live_stream')) {
      const chId = parsed.searchParams.get('channel') || '';
      if (!/^[a-zA-Z0-9_-]{10,48}$/.test(chId)) {
        throw new Error('INVALID_TV_YOUTUBE_LIVE_URL');
      }
      return `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(chId)}`;
    }
    if (path.startsWith('/embed/')) {
      const id = path.slice('/embed/'.length).split('/')[0];
      if (!id || !/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        throw new Error('INVALID_TV_YOUTUBE_LIVE_URL');
      }
      return `https://www.youtube.com/embed/${id}`;
    }
    if (path.startsWith('/live/')) {
      const id = path.slice('/live/'.length).split('/')[0];
      if (!id || !/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        throw new Error('INVALID_TV_YOUTUBE_LIVE_URL');
      }
      return `https://www.youtube.com/embed/${id}`;
    }
    if (path === '/watch') {
      const v = parsed.searchParams.get('v') || '';
      if (!/^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        throw new Error('INVALID_TV_YOUTUBE_LIVE_URL');
      }
      return `https://www.youtube.com/embed/${v}`;
    }
    const channelMatch = path.match(/^\/channel\/([a-zA-Z0-9_-]{10,48})(?:\/live)?$/);
    if (channelMatch) {
      return `https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(channelMatch[1])}`;
    }
  }

  throw new Error('INVALID_TV_YOUTUBE_LIVE_URL');
}

export function normalizeAndValidateStreamSource(params: {
  streamType: TvStreamType;
  officialWebsite: unknown;
  authorizedEmbedUrl: unknown;
}): { officialWebsite: string; authorizedEmbedUrl: string } {
  const officialWebsite = validatePublicHttpsUrl(params.officialWebsite, 'OFFICIAL_WEBSITE');
  const rawEmbed = typeof params.authorizedEmbedUrl === 'string' ? params.authorizedEmbedUrl.trim() : '';

  // Explicitly block unauthorized .m3u IPTV playlist imports
  if (rawEmbed && /\.m3u(\?|$)/i.test(rawEmbed)) {
    throw new Error('UNAUTHORIZED_IPTV_PLAYLIST_REJECTED');
  }

  if (params.streamType === 'external_only') {
    return {
      officialWebsite,
      authorizedEmbedUrl: rawEmbed ? validatePublicHttpsUrl(rawEmbed, 'EMBED_URL') : '',
    };
  }

  if (!rawEmbed) {
    throw new Error('MISSING_TV_AUTHORIZED_STREAM_URL');
  }

  if (params.streamType === 'youtube_live') {
    return {
      officialWebsite,
      authorizedEmbedUrl: normalizeYoutubeLiveEmbedUrl(rawEmbed),
    };
  }

  if (params.streamType === 'hls_stream') {
    const validHls = validatePublicHttpsUrl(rawEmbed, 'HLS_URL');
    const parsed = new URL(validHls);
    if (!parsed.pathname.toLowerCase().endsWith('.m3u8')) {
      throw new Error('INVALID_TV_HLS_M3U8_REQUIRED');
    }
    return {
      officialWebsite,
      authorizedEmbedUrl: validHls,
    };
  }

  // broadcaster_embed
  return {
    officialWebsite,
    authorizedEmbedUrl: validatePublicHttpsUrl(rawEmbed, 'EMBED_URL'),
  };
}

export function slugifyChannelName(name: string, fallbackId: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || fallbackId.toLowerCase();
}

export function sanitizeId(raw: unknown, prefix = 'tv'): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (str && /^[a-zA-Z0-9_-]{3,100}$/.test(str)) {
    return str;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function toPublicTvChannel(doc: Record<string, unknown>): Record<string, unknown> {
  // Never leak admin-only rightsReference notes to public viewers
  const { rightsReference: _omitted, ...publicDoc } = doc;
  return publicDoc;
}

export async function getTvSettings(db: FirestoreStore): Promise<Record<string, unknown>> {
  const doc = await db.getDoc('tvSettings', 'global');
  if (!doc) {
    return {
      ...DEFAULT_TV_SETTINGS,
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    enabled: typeof doc.enabled === 'boolean' ? doc.enabled : true,
    maintenanceMode: Boolean(doc.maintenanceMode),
    maintenanceMessage:
      typeof doc.maintenanceMessage === 'string' && doc.maintenanceMessage.trim()
        ? doc.maintenanceMessage.trim()
        : DEFAULT_TV_SETTINGS.maintenanceMessage,
    defaultCategory:
      typeof doc.defaultCategory === 'string' && doc.defaultCategory.trim()
        ? doc.defaultCategory.trim()
        : 'all',
    enabledCategories: Array.isArray(doc.enabledCategories)
      ? doc.enabledCategories.map((c) => String(c))
      : DEFAULT_TV_SETTINGS.enabledCategories,
    featuredChannelIds: Array.isArray(doc.featuredChannelIds)
      ? doc.featuredChannelIds.map((id) => String(id))
      : [],
    rewardEnabled: typeof doc.rewardEnabled === 'boolean' ? doc.rewardEnabled : DEFAULT_TV_SETTINGS.rewardEnabled,
    rewardPointsPerBlock_x100000: Number.isInteger(Number(doc.rewardPointsPerBlock_x100000)) && Number(doc.rewardPointsPerBlock_x100000) > 0
      ? Number(doc.rewardPointsPerBlock_x100000)
      : LIVE_TV_REWARD_PER_BLOCK_X100000,
    eligibleSecondsPerBlock: Number.isInteger(Number(doc.eligibleSecondsPerBlock)) && Number(doc.eligibleSecondsPerBlock) >= 60
      ? Number(doc.eligibleSecondsPerBlock)
      : LIVE_TV_SECONDS_PER_BLOCK,
    dailyActiveLimitMinutes: Number.isInteger(Number(doc.dailyActiveLimitMinutes)) && Number(doc.dailyActiveLimitMinutes) >= 0
      ? Number(doc.dailyActiveLimitMinutes)
      : 0,
    updatedAt: String(doc.updatedAt || new Date().toISOString()),
  };
}

export async function getTvCategories(db: FirestoreStore): Promise<Array<Record<string, unknown>>> {
  const stored = await db.listCollection('tvCategories', 30);
  if (stored.length === 0) {
    return LIVE_TV_CATEGORIES.map((c) => ({ ...c }));
  }
  const byId = new Map<string, Record<string, unknown>>();
  for (const def of LIVE_TV_CATEGORIES) {
    byId.set(def.id, { ...def });
  }
  for (const row of stored) {
    const id = String(row.id || '');
    if (id) byId.set(id, row);
  }
  return Array.from(byId.values()).sort((a, b) => Number(a.sortOrder ?? 99) - Number(b.sortOrder ?? 99));
}

export async function getTvAdvertisements(db: FirestoreStore): Promise<Array<Record<string, unknown>>> {
  const stored = await db.listCollection('tvAdvertisements', 20);
  const byId = new Map<string, Record<string, unknown>>();
  const nowIso = new Date().toISOString();
  for (const def of DEFAULT_TV_AD_PLACEMENTS) {
    byId.set(def.placementId, { ...def, updatedAt: nowIso });
  }
  for (const row of stored) {
    const id = String(row.placementId || '');
    if (id && byId.has(id)) {
      byId.set(id, { ...byId.get(id), ...row });
    }
  }
  return Array.from(byId.values()).sort(
    (a, b) => Number(a.displayPriority ?? 99) - Number(b.displayPriority ?? 99)
  );
}

export async function getPublicLiveTvBundle(db: FirestoreStore): Promise<{
  channels: Array<Record<string, unknown>>;
  categories: Array<Record<string, unknown>>;
  advertisements: Array<Record<string, unknown>>;
  settings: Record<string, unknown>;
}> {
  const cached = publicBundleCache.get(db);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      channels: cached.channels,
      categories: cached.categories,
      advertisements: cached.advertisements,
      settings: cached.settings,
    };
  }

  const [rawChannels, rawCategories, rawAds, settings] = await Promise.all([
    db.listCollection('tvChannels', 120),
    getTvCategories(db),
    getTvAdvertisements(db),
    getTvSettings(db),
  ]);

  const enabledCats = new Set(
    Array.isArray(settings.enabledCategories) ? settings.enabledCategories.map((c) => String(c)) : []
  );

  const activeCategories = rawCategories.filter(
    (cat) => cat.isActive === true && (enabledCats.size === 0 || enabledCats.has(String(cat.name)))
  );
  const activeCatNames = new Set(activeCategories.map((c) => String(c.name)));

  // Enforce: Public users ONLY see channels that are BOTH verified AND active, in an enabled category
  const featuredIds = new Set(
    Array.isArray(settings.featuredChannelIds) ? settings.featuredChannelIds.map((id) => String(id)) : []
  );

  const verifiedPublicChannels: Array<Record<string, unknown>> = rawChannels
    .filter(
      (ch) =>
        ch.isActive === true &&
        ch.permissionStatus === 'verified' &&
        (activeCatNames.size === 0 || activeCatNames.has(String(ch.category)))
    )
    .map((ch): Record<string, unknown> => ({
      ...toPublicTvChannel(ch),
      isFeatured: Boolean(ch.isFeatured) || featuredIds.has(String(ch.id)),
    }))
    .sort((a, b) => Number(a.sortOrder ?? 999) - Number(b.sortOrder ?? 999));

  const enabledAds = rawAds.filter((ad) => ad.isEnabled === true && ad.provider !== 'unconfigured' && ad.configuration);

  const bundle = {
    channels: verifiedPublicChannels,
    categories: activeCategories,
    advertisements: enabledAds,
    settings,
  };

  publicBundleCache.set(db, {
    expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
    ...bundle,
  });

  return bundle;
}

export async function getPublicTvChannelById(
  db: FirestoreStore,
  channelId: string
): Promise<Record<string, unknown> | null> {
  const bundle = await getPublicLiveTvBundle(db);
  return bundle.channels.find((c) => String(c.id) === channelId) || null;
}

export async function upsertAdminTvChannel(
  db: FirestoreStore,
  rawPayload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const nowIso = new Date().toISOString();
  const id = sanitizeId(rawPayload.id, 'tvch');
  const existing = await db.getDoc('tvChannels', id);

  const name = String(rawPayload.name ?? existing?.name ?? '').trim();
  if (!name || name.length > 120) {
    throw new Error('INVALID_TV_CHANNEL_NAME');
  }

  const category = String(rawPayload.category ?? existing?.category ?? 'Other').trim();
  if (!VALID_TV_CATEGORIES.has(category)) {
    throw new Error('INVALID_TV_CATEGORY');
  }

  const streamType = String(rawPayload.streamType ?? existing?.streamType ?? 'external_only') as TvStreamType;
  if (!VALID_TV_STREAM_TYPES.has(streamType)) {
    throw new Error('INVALID_TV_STREAM_TYPE');
  }

  const permissionStatus = String(
    rawPayload.permissionStatus ?? existing?.permissionStatus ?? 'pending_verification'
  ) as TvPermissionStatus;
  if (!VALID_TV_PERMISSION_STATUSES.has(permissionStatus)) {
    throw new Error('INVALID_TV_PERMISSION_STATUS');
  }

  const { officialWebsite, authorizedEmbedUrl } = normalizeAndValidateStreamSource({
    streamType,
    officialWebsite: rawPayload.officialWebsite ?? existing?.officialWebsite,
    authorizedEmbedUrl: rawPayload.authorizedEmbedUrl ?? existing?.authorizedEmbedUrl,
  });

  // Strict policy: unverified / rejected / broken channels can NEVER be activated publicly
  const requestedActive =
    typeof rawPayload.isActive === 'boolean' ? rawPayload.isActive : Boolean(existing?.isActive ?? false);
  const isActive = permissionStatus === 'verified' ? requestedActive : false;

  const rawTerritories = Array.isArray(rawPayload.allowedTerritories)
    ? rawPayload.allowedTerritories
    : Array.isArray(existing?.allowedTerritories)
      ? existing.allowedTerritories
      : ['GLOBAL'];
  const allowedTerritories = rawTerritories
    .map((t) => String(t).trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 50);
  if (allowedTerritories.length === 0) allowedTerritories.push('GLOBAL');

  const rawDevices = Array.isArray(rawPayload.supportedDevices)
    ? rawPayload.supportedDevices
    : Array.isArray(existing?.supportedDevices)
      ? existing.supportedDevices
      : ['desktop', 'mobile', 'tv'];
  const supportedDevices = rawDevices
    .map((d) => String(d).trim().toLowerCase() as TvDeviceType)
    .filter((d) => VALID_TV_DEVICES.has(d));
  if (supportedDevices.length === 0) supportedDevices.push('desktop', 'mobile', 'tv');

  const channelDoc: Record<string, unknown> = {
    id,
    name,
    slug: slugifyChannelName(String(rawPayload.slug || name), id),
    logoUrl: validateChannelLogoUrl(rawPayload.logoUrl ?? existing?.logoUrl ?? ''),
    country: String(rawPayload.country ?? existing?.country ?? 'Bangladesh').trim().slice(0, 64) || 'Bangladesh',
    language: String(rawPayload.language ?? existing?.language ?? 'Bengali').trim().slice(0, 48) || 'Bengali',
    category,
    streamType,
    officialWebsite,
    authorizedEmbedUrl,
    rightsReference: String(rawPayload.rightsReference ?? existing?.rightsReference ?? '').trim().slice(0, 512),
    permissionStatus,
    allowedTerritories,
    supportedDevices,
    isActive,
    isFeatured:
      typeof rawPayload.isFeatured === 'boolean' ? rawPayload.isFeatured : Boolean(existing?.isFeatured ?? false),
    sortOrder: Number.isInteger(Number(rawPayload.sortOrder ?? existing?.sortOrder))
      ? Number(rawPayload.sortOrder ?? existing?.sortOrder)
      : 10,
    lastVerifiedAt:
      permissionStatus === 'verified'
        ? String(rawPayload.lastVerifiedAt ?? existing?.lastVerifiedAt ?? nowIso)
        : existing?.lastVerifiedAt || undefined,
    lastCheckStatus: String(rawPayload.lastCheckStatus ?? existing?.lastCheckStatus ?? 'Admin review logged').slice(
      0,
      160
    ),
    description: String(rawPayload.description ?? existing?.description ?? '').trim().slice(0, 400),
    createdAt: String(existing?.createdAt || nowIso),
    updatedAt: nowIso,
  };

  await db.setDoc('tvChannels', id, channelDoc);
  invalidateLiveTvCache(db);
  return channelDoc;
}

export async function verifyChannelOfficialSource(
  db: FirestoreStore,
  channelId: string
): Promise<{
  channel: Record<string, unknown>;
  reachable: boolean;
  httpStatus: number | null;
  note: string;
}> {
  const existing = await db.getDoc('tvChannels', channelId);
  if (!existing) {
    throw new Error('TV_CHANNEL_NOT_FOUND');
  }

  // Re-validate SSRF safety before making any outbound metadata request
  const safeOfficialUrl = validatePublicHttpsUrl(existing.officialWebsite, 'OFFICIAL_WEBSITE');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  let reachable = false;
  let httpStatus: number | null = null;
  let note = 'Connectivity-only check completed. Broadcast rights still require explicit Admin approval.';

  try {
    const res = await fetch(safeOfficialUrl, {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
    });
    httpStatus = res.status;
    reachable = res.status >= 200 && res.status < 400;
    note = `Official website returned HTTP ${res.status} (connectivity check only — does not grant broadcast/embed permission).`;
  } catch (err) {
    reachable = false;
    note = `Official website connectivity check failed: ${err instanceof Error ? err.message : 'Request timed out'}`;
  } finally {
    clearTimeout(timeout);
  }

  const nowIso = new Date().toISOString();
  const updated = {
    ...existing,
    lastVerifiedAt: nowIso,
    lastCheckStatus: note.slice(0, 160),
    updatedAt: nowIso,
  };
  // Never auto-promote permissionStatus or isActive based solely on HTTP reachability
  await db.setDoc('tvChannels', channelId, updated);
  invalidateLiveTvCache(db);

  return {
    channel: updated,
    reachable,
    httpStatus,
    note,
  };
}

export function validateTvAdConfiguration(rawConfig: unknown): {
  mode: 'iframe' | 'native';
  key: string;
  scriptSrc: string;
  format: 'iframe';
  width: number;
  height: number;
  params: Record<string, unknown>;
} | null {
  if (rawConfig === null || rawConfig === undefined) return null;
  if (typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    throw new Error('INVALID_TV_AD_CONFIG');
  }
  const cfg = rawConfig as Record<string, unknown>;
  const key = String(cfg.key || '').trim();
  const scriptSrcRaw = String(cfg.scriptSrc || '').trim();
  if (!key || !/^[a-zA-Z0-9_-]{8,64}$/.test(key)) {
    throw new Error('INVALID_TV_AD_PLACEMENT_KEY');
  }
  const scriptSrc = validatePublicHttpsUrl(scriptSrcRaw, 'AD_SCRIPT_URL');
  const parsed = new URL(scriptSrc);
  if (!parsed.pathname.endsWith('/invoke.js')) {
    throw new Error('INVALID_TV_AD_INVOKE_SCRIPT');
  }

  const mode = cfg.mode === 'native' ? 'native' : 'iframe';
  const width = Number(cfg.width || 300);
  const height = Number(cfg.height || 250);
  if (!Number.isInteger(width) || width < 1 || width > 1200) {
    throw new Error('INVALID_TV_AD_DIMENSIONS');
  }
  if (!Number.isInteger(height) || height < 1 || height > 1200) {
    throw new Error('INVALID_TV_AD_DIMENSIONS');
  }

  return {
    mode,
    key,
    scriptSrc,
    format: 'iframe',
    width,
    height,
    params: {},
  };
}

export async function updateTvAdvertisements(
  db: FirestoreStore,
  items: Array<Record<string, unknown>>
): Promise<Array<Record<string, unknown>>> {
  const existingAds = await getTvAdvertisements(db);
  const byId = new Map(existingAds.map((a) => [String(a.placementId), a]));
  const nowIso = new Date().toISOString();

  for (const item of items) {
    const placementId = String(item.placementId || '') as TvAdPlacementId;
    const current = byId.get(placementId);
    if (!current) {
      throw new Error('INVALID_TV_AD_PLACEMENT_ID');
    }
    const provider = item.provider === 'adsterra' ? 'adsterra' : 'unconfigured';
    const configuration =
      provider === 'adsterra' ? validateTvAdConfiguration(item.configuration) : null;
    const width = Number.isInteger(Number(item.width)) ? Number(item.width) : Number(current.width);
    const height = Number.isInteger(Number(item.height)) ? Number(item.height) : Number(current.height);
    if (width < 0 || width > 1200 || height < 0 || height > 1200) {
      throw new Error('INVALID_TV_AD_DIMENSIONS');
    }
    const displayPriority = Number.isInteger(Number(item.displayPriority))
      ? Math.max(1, Math.min(100, Number(item.displayPriority)))
      : Number(current.displayPriority);

    // An ad placement can only be active if a valid provider + configuration exists
    const requestedEnabled = typeof item.isEnabled === 'boolean' ? item.isEnabled : Boolean(current.isEnabled);
    const isEnabled = provider === 'adsterra' && configuration !== null ? requestedEnabled : false;

    const updated = {
      placementId,
      label: String(current.label || placementId),
      provider,
      configuration,
      width: configuration?.width ?? width,
      height: configuration?.height ?? height,
      isEnabled,
      displayPriority,
      tvSafeNonIntrusive:
        typeof item.tvSafeNonIntrusive === 'boolean'
          ? item.tvSafeNonIntrusive
          : Boolean(current.tvSafeNonIntrusive ?? true),
      updatedAt: nowIso,
    };

    await db.setDoc('tvAdvertisements', placementId, updated);
    byId.set(placementId, updated);
  }

  invalidateLiveTvCache(db);
  return Array.from(byId.values()).sort(
    (a, b) => Number(a.displayPriority ?? 99) - Number(b.displayPriority ?? 99)
  );
}

export async function updateTvGlobalSettings(
  db: FirestoreStore,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const current = await getTvSettings(db);
  const nowIso = new Date().toISOString();

  const enabledCategories = Array.isArray(payload.enabledCategories)
    ? payload.enabledCategories.map((c) => String(c)).filter((c) => VALID_TV_CATEGORIES.has(c))
    : (current.enabledCategories as string[]);

  const dailyActiveLimitMinutes =
    payload.dailyActiveLimitMinutes !== undefined
      ? Math.max(0, Math.min(1440, Math.trunc(Number(payload.dailyActiveLimitMinutes))))
      : Number(current.dailyActiveLimitMinutes ?? 0);

  const rewardPointsPerBlock_x100000 =
    payload.rewardPointsPerBlock_x100000 !== undefined
      ? Math.max(1000, Math.min(100_000_000, Math.trunc(Number(payload.rewardPointsPerBlock_x100000))))
      : Number(current.rewardPointsPerBlock_x100000 ?? LIVE_TV_REWARD_PER_BLOCK_X100000);

  const eligibleSecondsPerBlock =
    payload.eligibleSecondsPerBlock !== undefined
      ? Math.max(60, Math.min(3600, Math.trunc(Number(payload.eligibleSecondsPerBlock))))
      : Number(current.eligibleSecondsPerBlock ?? LIVE_TV_SECONDS_PER_BLOCK);

  const next = {
    enabled: typeof payload.enabled === 'boolean' ? payload.enabled : Boolean(current.enabled),
    maintenanceMode:
      typeof payload.maintenanceMode === 'boolean' ? payload.maintenanceMode : Boolean(current.maintenanceMode),
    maintenanceMessage: String(payload.maintenanceMessage ?? current.maintenanceMessage ?? '').trim().slice(0, 300),
    defaultCategory: String(payload.defaultCategory ?? current.defaultCategory ?? 'all').trim().slice(0, 64) || 'all',
    enabledCategories,
    featuredChannelIds: Array.isArray(payload.featuredChannelIds)
      ? payload.featuredChannelIds.map((id) => String(id).trim()).filter(Boolean).slice(0, 50)
      : (current.featuredChannelIds as string[]),
    rewardEnabled:
      typeof payload.rewardEnabled === 'boolean' ? payload.rewardEnabled : Boolean(current.rewardEnabled ?? true),
    rewardPointsPerBlock_x100000,
    eligibleSecondsPerBlock,
    dailyActiveLimitMinutes,
    updatedAt: nowIso,
  };

  await db.setDoc('tvSettings', 'global', next);

  // Sync category isActive flags in tvCategories to keep queries consistent
  const currentCategories = await getTvCategories(db);
  const enabledSet = new Set(enabledCategories);
  for (const cat of currentCategories) {
    const isActive = enabledSet.has(String(cat.name));
    if (cat.isActive !== isActive) {
      await db.setDoc('tvCategories', String(cat.id), { ...cat, isActive });
    }
  }

  invalidateLiveTvCache(db);
  return next;
}

export async function recordTvPlaybackEvent(
  db: FirestoreStore,
  payload: {
    channelId: string;
    deviceType: TvDeviceType;
    eventType: 'view' | 'playback_error' | 'retry' | 'ad_slot_impression';
    placementId?: TvAdPlacementId;
    errorReason?: string;
    sessionId: string;
    userId?: string;
  }
): Promise<Record<string, unknown>> {
  if (!VALID_TV_DEVICES.has(payload.deviceType)) {
    throw new Error('INVALID_TV_DEVICE_TYPE');
  }
  if (!['view', 'playback_error', 'retry', 'ad_slot_impression'].includes(payload.eventType)) {
    throw new Error('INVALID_TV_EVENT_TYPE');
  }
  const channelId = String(payload.channelId || '').trim().slice(0, 128);
  const sessionId = String(payload.sessionId || '').trim().slice(0, 128);
  if (!channelId || !sessionId) {
    throw new Error('INVALID_TV_EVENT_PAYLOAD');
  }

  const eventId = `tvevt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const doc = {
    eventId,
    channelId,
    deviceType: payload.deviceType,
    eventType: payload.eventType,
    ...(payload.placementId ? { placementId: payload.placementId } : {}),
    ...(payload.errorReason ? { errorReason: String(payload.errorReason).slice(0, 200) } : {}),
    ...(payload.userId ? { userId: payload.userId } : {}),
    sessionId,
    timestamp: new Date().toISOString(),
  };

  await db.setDoc('tvPlaybackEvents', eventId, doc);
  return doc;
}

export async function getAdminTvOverview(db: FirestoreStore): Promise<{
  channels: Array<Record<string, unknown>>;
  categories: Array<Record<string, unknown>>;
  advertisements: Array<Record<string, unknown>>;
  settings: Record<string, unknown>;
  analytics: {
    totalViews: number;
    totalErrors: number;
    viewsByChannel: Record<string, number>;
    errorsByChannel: Record<string, number>;
    deviceBreakdown: Record<TvDeviceType, number>;
    adPlacementViews: Record<string, number>;
  };
  recentEvents: Array<Record<string, unknown>>;
  recentSessions: Array<Record<string, unknown>>;
  recentRewardLedger: Array<Record<string, unknown>>;
}> {
  const [channels, categories, advertisements, settings, recentEvents, recentSessions, recentRewardLedger] =
    await Promise.all([
      db.listCollection('tvChannels', 150),
      getTvCategories(db),
      getTvAdvertisements(db),
      getTvSettings(db),
      db.queryPaginatedDesc('tvPlaybackEvents', 'timestamp', 250),
      db.queryPaginatedDesc('tvViewingSessions', 'startedAt', 50),
      db.queryPaginatedDesc('tvRewardLedger', 'createdAt', 50),
    ]);

  const viewsByChannel: Record<string, number> = {};
  const errorsByChannel: Record<string, number> = {};
  const deviceBreakdown: Record<TvDeviceType, number> = { desktop: 0, mobile: 0, tv: 0 };
  const adPlacementViews: Record<string, number> = {};
  let totalViews = 0;
  let totalErrors = 0;

  for (const evt of recentEvents) {
    const channelId = String(evt.channelId || '');
    const eventType = String(evt.eventType || '');
    const device = String(evt.deviceType || 'desktop') as TvDeviceType;

    if (eventType === 'view') {
      totalViews += 1;
      viewsByChannel[channelId] = (viewsByChannel[channelId] || 0) + 1;
      if (device in deviceBreakdown) {
        deviceBreakdown[device] += 1;
      }
    } else if (eventType === 'playback_error') {
      totalErrors += 1;
      errorsByChannel[channelId] = (errorsByChannel[channelId] || 0) + 1;
    } else if (eventType === 'ad_slot_impression') {
      const pid = String(evt.placementId || '');
      if (pid) adPlacementViews[pid] = (adPlacementViews[pid] || 0) + 1;
    }
  }

  return {
    channels: channels.sort((a, b) => Number(a.sortOrder ?? 999) - Number(b.sortOrder ?? 999)),
    categories,
    advertisements,
    settings,
    analytics: {
      totalViews,
      totalErrors,
      viewsByChannel,
      errorsByChannel,
      deviceBreakdown,
      adPlacementViews,
    },
    recentEvents: recentEvents.slice(0, 50),
    recentSessions,
    recentRewardLedger,
  };
}

export function calculateLiveTvBlockRewards(params: {
  previousRemainderSeconds: number;
  deltaActiveSeconds: number;
  blocksAwardedToday: number;
  pointsAwardedToday_x100000: number;
  activeSecondsToday: number;
  dailyActiveLimitMinutes: number;
  rewardPointsPerBlock_x100000?: number;
  eligibleSecondsPerBlock?: number;
  rewardEnabled?: boolean;
}) {
  const rewardPerBlock = params.rewardPointsPerBlock_x100000 ?? LIVE_TV_REWARD_PER_BLOCK_X100000;
  const secondsPerBlock = params.eligibleSecondsPerBlock ?? LIVE_TV_SECONDS_PER_BLOCK;
  const dailyLimitMinutes = Math.max(0, Math.trunc(params.dailyActiveLimitMinutes));
  const dailyLimitSeconds = dailyLimitMinutes * 60;

  if (params.rewardEnabled === false || dailyLimitMinutes <= 0) {
    return {
      acceptedActiveSeconds: 0,
      newActiveSecondsToday: params.activeSecondsToday,
      newRemainderSeconds: params.previousRemainderSeconds,
      blocksAwarded: 0,
      newBlocksAwardedToday: params.blocksAwardedToday,
      pointsAwarded_x100000: 0,
      newPointsAwardedToday_x100000: params.pointsAwardedToday_x100000,
      dailyCapReached: false,
      rewardConfigPending: dailyLimitMinutes <= 0,
    };
  }

  const remainingCapSec = Math.max(0, dailyLimitSeconds - params.activeSecondsToday);
  const safeDelta = Math.max(0, Math.min(Math.trunc(params.deltaActiveSeconds), remainingCapSec));
  const totalSeconds = Math.max(0, Math.trunc(params.previousRemainderSeconds)) + safeDelta;
  const blocksAwarded = Math.floor(totalSeconds / secondsPerBlock);
  const newRemainderSeconds = totalSeconds % secondsPerBlock;
  const pointsAwarded_x100000 = blocksAwarded * rewardPerBlock;
  const newActiveSecondsToday = params.activeSecondsToday + safeDelta;

  return {
    acceptedActiveSeconds: safeDelta,
    newActiveSecondsToday,
    newRemainderSeconds,
    blocksAwarded,
    newBlocksAwardedToday: params.blocksAwardedToday + blocksAwarded,
    pointsAwarded_x100000,
    newPointsAwardedToday_x100000: params.pointsAwardedToday_x100000 + pointsAwarded_x100000,
    dailyCapReached: newActiveSecondsToday >= dailyLimitSeconds,
    rewardConfigPending: false,
  };
}

function normalizeTvUserProgress(
  doc: Record<string, unknown> | null,
  uid: string,
  dhakaToday: string
) {
  const sameDay = doc?.dhakaDate === dhakaToday;
  return {
    uid,
    dhakaDate: dhakaToday,
    activeSecondsToday: sameDay ? Math.max(0, Number(doc?.activeSecondsToday ?? 0)) : 0,
    blocksAwardedToday: sameDay ? Math.max(0, Number(doc?.blocksAwardedToday ?? 0)) : 0,
    pointsAwardedToday_x100000: sameDay ? Math.max(0, Number(doc?.pointsAwardedToday_x100000 ?? 0)) : 0,
    remainderSeconds: Math.max(0, Number(doc?.remainderSeconds ?? 0)),
    totalEligibleSeconds: Math.max(0, Number(doc?.totalEligibleSeconds ?? 0)),
    totalPointsEarned_x100000: Math.max(0, Number(doc?.totalPointsEarned_x100000 ?? 0)),
    updatedAt: String(doc?.updatedAt || new Date().toISOString()),
  };
}

export async function getTvRewardsSummary(
  db: FirestoreStore,
  uid: string,
  dhakaDateOverride?: string
) {
  const dhakaToday = dhakaDateOverride || getDhakaDate();
  const [settings, progressDoc] = await Promise.all([
    getTvSettings(db),
    db.getDoc('tvUserProgress', uid),
  ]);
  const progress = normalizeTvUserProgress(progressDoc, uid, dhakaToday);
  const dailyLimitMinutes = Number(settings.dailyActiveLimitMinutes ?? 0);
  const dailyLimitSeconds = dailyLimitMinutes * 60;
  const rewardPerBlock_x100000 = Number(settings.rewardPointsPerBlock_x100000 ?? LIVE_TV_REWARD_PER_BLOCK_X100000);
  const secondsPerBlock = Number(settings.eligibleSecondsPerBlock ?? LIVE_TV_SECONDS_PER_BLOCK);
  const rewardConfigPending = dailyLimitMinutes <= 0;
  const dailyMaxPoints_x100000 =
    dailyLimitMinutes > 0
      ? Math.floor(dailyLimitSeconds / secondsPerBlock) * rewardPerBlock_x100000
      : 0;
  const dailyCapReached = dailyLimitMinutes > 0 && progress.activeSecondsToday >= dailyLimitSeconds;
  const rewardsActive =
    Boolean(settings.enabled) &&
    !Boolean(settings.maintenanceMode) &&
    Boolean(settings.rewardEnabled) &&
    dailyLimitMinutes > 0 &&
    !dailyCapReached;

  return {
    dhakaDate: dhakaToday,
    rewardEnabled: Boolean(settings.rewardEnabled),
    rewardConfigPending,
    rewardsActive,
    dailyCapReached,
    rewardPointsPerBlock_x100000: rewardPerBlock_x100000,
    eligibleSecondsPerBlock: secondsPerBlock,
    dailyActiveLimitMinutes: dailyLimitMinutes,
    dailyActiveLimitSeconds: dailyLimitSeconds,
    dailyMaxPoints_x100000,
    activeSecondsToday: progress.activeSecondsToday,
    blocksAwardedToday: progress.blocksAwardedToday,
    pointsAwardedToday_x100000: progress.pointsAwardedToday_x100000,
    remainderSeconds: progress.remainderSeconds,
    secondsUntilNextPoint: Math.max(1, secondsPerBlock - (progress.remainderSeconds % secondsPerBlock)),
    totalEligibleSeconds: progress.totalEligibleSeconds,
    totalPointsEarned_x100000: progress.totalPointsEarned_x100000,
  };
}

export async function startTvViewingSession(
  db: FirestoreStore,
  uid: string,
  params: {
    channelId: string;
    deviceType?: TvDeviceType;
    nowMsOverride?: number;
    dhakaDateOverride?: string;
  }
) {
  const userDoc = await db.getDoc('users', uid);
  if (userDoc && userDoc.status === 'suspended') {
    throw new Error('ACCOUNT_SUSPENDED');
  }

  const channel = await getPublicTvChannelById(db, params.channelId);
  if (!channel) {
    throw new Error('TV_CHANNEL_NOT_FOUND');
  }

  const nowMs = params.nowMsOverride ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const dhakaToday = params.dhakaDateOverride || getDhakaDate(new Date(nowMs));
  const deviceType: TvDeviceType =
    params.deviceType && VALID_TV_DEVICES.has(params.deviceType) ? params.deviceType : 'desktop';

  // Close any previously active viewing sessions so a user cannot farm overlapping TV sessions
  const existingSessions = await db.queryByUser('tvViewingSessions', 'userId', uid, 25);
  const closeWrites: AtomicWrite[] = [];
  for (const s of existingSessions) {
    if (s.status === 'active' && s.sessionId) {
      closeWrites.push({
        collection: 'tvViewingSessions',
        docId: String(s.sessionId),
        data: {
          ...s,
          status: 'ended',
          endedAt: nowIso,
          updatedAt: nowIso,
        },
      });
    }
  }

  const sessionId = `tvsess_${uid.slice(0, 8)}_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
  const sessionDoc = {
    sessionId,
    userId: uid,
    channelId: String(channel.id),
    channelName: String(channel.name || ''),
    deviceType,
    status: 'active',
    dhakaDate: dhakaToday,
    startedAt: nowIso,
    startedAtMs: nowMs,
    lastSliceAtMs: nowMs,
    lastSequence: 0,
    eligibleSeconds: 0,
    pointsEarned_x100000: 0,
    processedKeys: [] as string[],
    updatedAt: nowIso,
  };

  await db.commitAtomic([
    ...closeWrites,
    {
      collection: 'tvViewingSessions',
      docId: sessionId,
      mustNotExist: true,
      data: sessionDoc,
    },
  ]);

  const summary = await getTvRewardsSummary(db, uid, dhakaToday);
  return {
    session: sessionDoc,
    summary,
  };
}

export async function processTvViewingSlice(
  db: FirestoreStore,
  uid: string,
  params: {
    sessionId: string;
    sequence: number;
    idempotencyKey?: string;
    eventType: 'heartbeat' | 'pause' | 'resume' | 'end';
    isVisible: boolean;
    isFocused: boolean;
    isPlaying: boolean;
    isPaused: boolean;
    isShowingAd: boolean;
    isBuffering: boolean;
    hasError: boolean;
    nowMsOverride?: number;
    dhakaDateOverride?: string;
  }
) {
  const session = await db.getDoc('tvViewingSessions', params.sessionId);
  if (!session || session.userId !== uid) {
    throw new Error('TV_SESSION_NOT_FOUND');
  }

  const processedKeys = Array.isArray(session.processedKeys)
    ? session.processedKeys.map((k) => String(k))
    : [];
  if (params.idempotencyKey && processedKeys.includes(params.idempotencyKey)) {
    const summary = await getTvRewardsSummary(db, uid, params.dhakaDateOverride);
    return {
      deduplicated: true,
      acceptedActiveSeconds: 0,
      blocksAwarded: 0,
      pointsAwarded_x100000: 0,
      session,
      summary,
    };
  }

  if (session.status !== 'active') {
    throw new Error('TV_SESSION_ENDED');
  }

  if (!Number.isInteger(params.sequence) || params.sequence <= Number(session.lastSequence ?? 0)) {
    throw new Error('STALE_TV_SESSION_EVENT');
  }

  const nowMs = params.nowMsOverride ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const dhakaToday = params.dhakaDateOverride || getDhakaDate(new Date(nowMs));
  const [settings, progressDoc, channel] = await Promise.all([
    getTvSettings(db),
    db.getDoc('tvUserProgress', uid),
    getPublicTvChannelById(db, String(session.channelId || '')),
  ]);

  const progress = normalizeTvUserProgress(progressDoc, uid, dhakaToday);
  const lastSliceAtMs = Number(session.lastSliceAtMs ?? session.startedAtMs ?? nowMs);
  const rawElapsedSec = Math.max(0, Math.floor((nowMs - lastSliceAtMs) / 1000));
  const cappedElapsedSec = Math.min(rawElapsedSec, LIVE_TV_MAX_HEARTBEAT_DELTA_SEC);

  const isEligible =
    params.eventType !== 'pause' &&
    Boolean(channel) &&
    params.isVisible &&
    params.isFocused &&
    params.isPlaying &&
    !params.isPaused &&
    !params.isShowingAd &&
    !params.isBuffering &&
    !params.hasError &&
    Boolean(settings.enabled) &&
    !Boolean(settings.maintenanceMode) &&
    Boolean(settings.rewardEnabled) &&
    Number(settings.dailyActiveLimitMinutes ?? 0) > 0;

  const rewardCalc = calculateLiveTvBlockRewards({
    previousRemainderSeconds: progress.remainderSeconds,
    deltaActiveSeconds: isEligible ? cappedElapsedSec : 0,
    blocksAwardedToday: progress.blocksAwardedToday,
    pointsAwardedToday_x100000: progress.pointsAwardedToday_x100000,
    activeSecondsToday: progress.activeSecondsToday,
    dailyActiveLimitMinutes: Number(settings.dailyActiveLimitMinutes ?? 0),
    rewardPointsPerBlock_x100000: Number(settings.rewardPointsPerBlock_x100000 ?? LIVE_TV_REWARD_PER_BLOCK_X100000),
    eligibleSecondsPerBlock: Number(settings.eligibleSecondsPerBlock ?? LIVE_TV_SECONDS_PER_BLOCK),
    rewardEnabled: Boolean(settings.rewardEnabled),
  });

  const nextKeys = params.idempotencyKey
    ? [...processedKeys.slice(-49), params.idempotencyKey]
    : processedKeys;

  const updatedSession = {
    ...session,
    status: params.eventType === 'end' ? 'ended' : 'active',
    lastSliceAtMs: nowMs,
    lastSequence: params.sequence,
    eligibleSeconds: Number(session.eligibleSeconds ?? 0) + rewardCalc.acceptedActiveSeconds,
    pointsEarned_x100000: Number(session.pointsEarned_x100000 ?? 0) + rewardCalc.pointsAwarded_x100000,
    processedKeys: nextKeys,
    ...(params.eventType === 'end' ? { endedAt: nowIso } : {}),
    updatedAt: nowIso,
  };

  const updatedProgress = {
    ...progress,
    dhakaDate: dhakaToday,
    activeSecondsToday: rewardCalc.newActiveSecondsToday,
    blocksAwardedToday: rewardCalc.newBlocksAwardedToday,
    pointsAwardedToday_x100000: rewardCalc.newPointsAwardedToday_x100000,
    remainderSeconds: rewardCalc.newRemainderSeconds,
    totalEligibleSeconds: progress.totalEligibleSeconds + rewardCalc.acceptedActiveSeconds,
    totalPointsEarned_x100000: progress.totalPointsEarned_x100000 + rewardCalc.pointsAwarded_x100000,
    updatedAt: nowIso,
  };

  const extraWrites: AtomicWrite[] = [
    {
      collection: 'tvViewingSessions',
      docId: params.sessionId,
      data: updatedSession,
    },
    {
      collection: 'tvUserProgress',
      docId: uid,
      data: updatedProgress,
    },
  ];

  let transactionId: string | undefined;

  if (rewardCalc.pointsAwarded_x100000 > 0) {
    const ledgerId = `tvrew_${params.sessionId}_${params.sequence}`;
    extraWrites.push({
      collection: 'tvRewardLedger',
      docId: ledgerId,
      mustNotExist: true,
      data: {
        ledgerId,
        userId: uid,
        sessionId: params.sessionId,
        channelId: String(session.channelId || ''),
        channelName: String(session.channelName || ''),
        blocksAwarded: rewardCalc.blocksAwarded,
        eligibleSecondsAdded: rewardCalc.acceptedActiveSeconds,
        pointsAwarded_x100000: rewardCalc.pointsAwarded_x100000,
        dhakaDate: dhakaToday,
        createdAt: nowIso,
      },
    });

    const ledgerRes = await applyAtomicWalletLedger(db, {
      userId: uid,
      type: 'LIVE_TV_REWARD',
      pointsDelta_x100000: rewardCalc.pointsAwarded_x100000,
      source: 'live_tv_watch',
      referenceId: params.sessionId,
      idempotencyKey: `tv_${params.sessionId}_${params.sequence}`,
      description: `Live TV watch reward (+${formatX100000(rewardCalc.pointsAwarded_x100000)} pts for ${rewardCalc.blocksAwarded * 10} active min)`,
      metadata: {
        channelId: session.channelId,
        channelName: session.channelName,
        blocksAwarded: rewardCalc.blocksAwarded,
        dhakaDate: dhakaToday,
      },
      extraWrites,
      dhakaDateOverride: dhakaToday,
    });
    transactionId = ledgerRes.transactionId;
  } else {
    await db.commitAtomic(extraWrites);
  }

  const summary = await getTvRewardsSummary(db, uid, dhakaToday);
  return {
    deduplicated: false,
    acceptedActiveSeconds: rewardCalc.acceptedActiveSeconds,
    blocksAwarded: rewardCalc.blocksAwarded,
    pointsAwarded_x100000: rewardCalc.pointsAwarded_x100000,
    ...(transactionId ? { transactionId } : {}),
    session: updatedSession,
    summary,
  };
}
