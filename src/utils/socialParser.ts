import { SocialPlatform } from '../types/rewards';

export interface ParsedSocialVideo {
  valid: boolean;
  platform?: SocialPlatform;
  videoId?: string;
  canonicalUrl?: string;
  embedUrl?: string;
  embedSupported: boolean;
  error?: string;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const NUMERIC_ID_REGEX = /^[0-9]{6,30}$/;
const IG_SHORTCODE_REGEX = /^[a-zA-Z0-9_-]{5,32}$/;

/**
 * Strictly parses and validates public social video URLs against an explicit host allowlist.
 * Prevents javascript:, data:, private IPs, and non-HTTPS schemes.
 */
export function parseSocialVideoUrl(rawUrl: string): ParsedSocialVideo {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, embedSupported: false, error: 'Please enter a video URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, embedSupported: false, error: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, embedSupported: false, error: 'Only HTTPS public URLs are accepted.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  // 1. YouTube
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/shorts/')[1]?.split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/embed/')[1]?.split('/')[0] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }

    if (!YOUTUBE_ID_REGEX.test(videoId)) {
      return { valid: false, embedSupported: false, error: 'Could not extract a valid 11-character YouTube video ID.' };
    }

    return {
      valid: true,
      platform: 'youtube',
      videoId,
      canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&playsinline=1`,
      embedSupported: true,
    };
  }

  // 2. TikTok
  if (host === 'tiktok.com' || host === 'vm.tiktok.com' || host === 'm.tiktok.com') {
    const match = parsed.pathname.match(/\/video\/([0-9]{6,30})/);
    const videoId = match?.[1] || '';
    if (!NUMERIC_ID_REGEX.test(videoId)) {
      return {
        valid: false,
        embedSupported: false,
        error: 'Use a full TikTok video URL containing /video/{id}.',
      };
    }

    return {
      valid: true,
      platform: 'tiktok',
      videoId,
      canonicalUrl: `https://www.tiktok.com/video/${videoId}`,
      embedUrl: `https://www.tiktok.com/embed/v2/${videoId}`,
      embedSupported: true,
    };
  }

  // 3. Instagram
  if (host === 'instagram.com' || host === 'm.instagram.com') {
    const match = parsed.pathname.match(/^\/(?:reel|p|tv)\/([a-zA-Z0-9_-]{5,32})/);
    const videoId = match?.[1] || '';
    if (!IG_SHORTCODE_REGEX.test(videoId)) {
      return {
        valid: false,
        embedSupported: false,
        error: 'Provide a public Instagram Reel or video post URL (/reel/... or /p/...).',
      };
    }

    return {
      valid: true,
      platform: 'instagram',
      videoId,
      canonicalUrl: `https://www.instagram.com/reel/${videoId}/`,
      embedUrl: `https://www.instagram.com/p/${videoId}/embed`,
      embedSupported: true,
    };
  }

  // 4. Facebook
  if (host === 'facebook.com' || host === 'm.facebook.com' || host === 'fb.watch') {
    let videoId = '';
    const reelMatch = parsed.pathname.match(/\/(?:reel|videos)\/([0-9]{6,30})/);
    if (reelMatch?.[1]) {
      videoId = reelMatch[1];
    } else if (parsed.searchParams.get('v') && NUMERIC_ID_REGEX.test(parsed.searchParams.get('v') || '')) {
      videoId = parsed.searchParams.get('v')!;
    } else if (host === 'fb.watch') {
      const slug = parsed.pathname.split('/').filter(Boolean)[0] || '';
      if (/^[a-zA-Z0-9_-]{5,32}$/.test(slug)) {
        videoId = slug;
      }
    }

    if (!videoId) {
      return {
        valid: false,
        embedSupported: false,
        error: 'Provide a public Facebook Reel or Video URL (/reel/{id} or /videos/{id}).',
      };
    }

    const canonicalUrl = `https://www.facebook.com/watch/?v=${videoId}`;
    return {
      valid: true,
      platform: 'facebook',
      videoId,
      canonicalUrl,
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(canonicalUrl)}&show_text=false`,
      embedSupported: true,
    };
  }

  return {
    valid: false,
    embedSupported: false,
    error: 'Unsupported domain. Supported platforms: YouTube, Facebook, TikTok, Instagram.',
  };
}

/**
 * Exact 500 views = 30 points (3,000,000 in points_x100000) formula with cumulative carry-forward remainder.
 * Never double-credits previously credited views and guards against regression.
 */
export function calculateSocialViewRewards(
  verifiedViews: number,
  previouslyCreditedViews: number,
  pointsPer500Views_x100000 = 3000000
) {
  if (verifiedViews < previouslyCreditedViews) {
    return {
      regressionDetected: true,
      eligibleNewBlocks: 0,
      newlyCreditedViews: 0,
      newlyEarnedPoints_x100000: 0,
      newCreditedViews: previouslyCreditedViews,
      remainderViews: 0,
      viewsToNextMilestone: 500,
    };
  }

  const totalEligibleBlocks = Math.floor(verifiedViews / 500);
  const alreadyCreditedBlocks = Math.floor(previouslyCreditedViews / 500);
  const eligibleNewBlocks = Math.max(0, totalEligibleBlocks - alreadyCreditedBlocks);
  const newlyCreditedViews = eligibleNewBlocks * 500;
  const newlyEarnedPoints_x100000 = eligibleNewBlocks * pointsPer500Views_x100000;
  const newCreditedViews = totalEligibleBlocks * 500;
  const remainderViews = verifiedViews - newCreditedViews;
  const viewsToNextMilestone = 500 - remainderViews;

  return {
    regressionDetected: false,
    eligibleNewBlocks,
    newlyCreditedViews,
    newlyEarnedPoints_x100000,
    newCreditedViews,
    remainderViews,
    viewsToNextMilestone,
  };
}

export function getSocialCanonicalKey(item: {
  platform: SocialPlatform | string;
  videoId: string;
}): string {
  return `${String(item.platform).toLowerCase()}:${String(item.videoId).trim()}`;
}

/**
 * Deduplicates feed items preserving order so duplicate videos never render twice in the same feed.
 */
export function deduplicateSocialFeed<
  T extends { submissionId: string; platform: SocialPlatform | string; videoId: string }
>(items: T[]): T[] {
  const seenIds = new Set<string>();
  const seenCanonical = new Set<string>();
  const out: T[] = [];

  for (const item of items) {
    const canonicalKey = getSocialCanonicalKey(item);
    if (seenIds.has(item.submissionId) || seenCanonical.has(canonicalKey)) {
      continue;
    }
    seenIds.add(item.submissionId);
    seenCanonical.add(canonicalKey);
    out.push(item);
  }

  return out;
}

export function getSocialEmbedConfig(platform: SocialPlatform): {
  label: string;
  aspectClass: string;
  frameWrapperClass: string;
  allowPolicy: string;
} {
  if (platform === 'tiktok' || platform === 'instagram') {
    return {
      label: platform === 'tiktok' ? 'TikTok' : 'Instagram',
      aspectClass: 'aspect-[9/16]',
      frameWrapperClass: 'w-full max-w-[340px] mx-auto aspect-[9/16]',
      allowPolicy: 'clipboard-write; encrypted-media; picture-in-picture; web-share',
    };
  }
  return {
    label: platform === 'youtube' ? 'YouTube' : 'Facebook',
    aspectClass: 'aspect-video',
    frameWrapperClass: 'w-full aspect-video',
    allowPolicy: 'clipboard-write; encrypted-media; picture-in-picture; web-share',
  };
}
