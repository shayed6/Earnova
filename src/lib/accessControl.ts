import { UserProfile } from '../types/rewards';

export type AppMode = 'guest' | 'sandbox' | 'firebase';
export type AccessRole = 'guest' | 'registered' | 'admin';

export interface AccessPermissions {
  role: AccessRole;
  isGuest: boolean;
  isRegistered: boolean;
  isAdmin: boolean;
  canPlayQuiz: boolean;
  canWatchPublicVideo: boolean;
  canBrowseLeaderboard: boolean;
  canBrowseRewardsCatalog: boolean;
  canEarnPoints: boolean;
  canUseWallet: boolean;
  canRedeemRewards: boolean;
  canClaimCheckin: boolean;
  canEarnReferrals: boolean;
  canClaimVideoAds: boolean;
  canReceiveSocialRewards: boolean;
  canViewTransactionHistory: boolean;
}

/**
 * Centralized UI access-control matrix.
 * NOTE: Frontend permissions are strictly for UI gating and conversion prompts.
 * Cloudflare Workers and Firestore Security Rules independently enforce every boundary.
 */
export function getAccessPermissions(mode: AppMode, user: UserProfile | null): AccessPermissions {
  const isRegistered = mode !== 'guest' && Boolean(user);
  const isAdmin = isRegistered && Boolean(user?.isAdmin);
  const role: AccessRole = isAdmin ? 'admin' : isRegistered ? 'registered' : 'guest';

  if (!isRegistered) {
    return {
      role: 'guest',
      isGuest: true,
      isRegistered: false,
      isAdmin: false,
      canPlayQuiz: true,
      canWatchPublicVideo: true,
      canBrowseLeaderboard: true,
      canBrowseRewardsCatalog: true,
      canEarnPoints: false,
      canUseWallet: false,
      canRedeemRewards: false,
      canClaimCheckin: false,
      canEarnReferrals: false,
      canClaimVideoAds: false,
      canReceiveSocialRewards: false,
      canViewTransactionHistory: false,
    };
  }

  return {
    role,
    isGuest: false,
    isRegistered: true,
    isAdmin,
    canPlayQuiz: true,
    canWatchPublicVideo: true,
    canBrowseLeaderboard: true,
    canBrowseRewardsCatalog: true,
    canEarnPoints: true,
    canUseWallet: true,
    canRedeemRewards: true,
    canClaimCheckin: true,
    canEarnReferrals: true,
    canClaimVideoAds: true,
    canReceiveSocialRewards: true,
    canViewTransactionHistory: true,
  };
}
