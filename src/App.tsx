import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { RewardsProvider, useRewards } from './context/RewardsContext';
import { AuthGate } from './components/AuthGate';
import { LayoutShell } from './components/LayoutShell';
import { GuestHomeView } from './components/GuestHomeView';
import { DashboardView } from './components/DashboardView';
import { QuizChallengeView } from './components/QuizChallengeView';
import { GamesView } from './components/GamesView';
import { LiveTvView } from './components/liveTv/LiveTvView';
import { VideosHubView } from './components/VideosHubView';
import { RewardedAdsView } from './components/RewardedAdsView';
import { DailyCheckinView } from './components/DailyCheckinView';
import { SocialVideoView } from './components/SocialVideoView';
import { ReferralView } from './components/ReferralView';
import { WalletTransactionsView } from './components/WalletTransactionsView';
import { RedeemView } from './components/RedeemView';
import { LeaderboardView } from './components/LeaderboardView';
import { ProfileView } from './components/ProfileView';
import { AdminRouteGuard } from './components/AdminRouteGuard';
import { RestrictedFeatureGate } from './components/RestrictedFeatureGate';

const AppRouter: React.FC = () => {
  const { t } = useLanguage();
  const { authReady, authChecking, permissions } = useRewards();

  if (!authReady || authChecking) {
    return (
      <div className="min-h-screen bg-[#F4F7FC] flex items-center justify-center">
        <div className="glass-surface rounded-2xl px-6 py-4 text-sm font-semibold text-[#0B1F45]">
          Initializing {t.brandName}...
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/auth" element={<AuthGate />} />
      <Route path="/rw-ops-9x4k" element={<AdminRouteGuard />} />
      <Route
        path="*"
        element={
          <LayoutShell>
            <Routes>
              <Route
                path="/"
                element={
                  permissions.isGuest ? (
                    <GuestHomeView />
                  ) : permissions.isAdmin ? (
                    <Navigate to="/rw-ops-9x4k" replace />
                  ) : (
                    <DashboardView />
                  )
                }
              />
              <Route
                path="/dashboard"
                element={
                  permissions.isGuest ? (
                    <GuestHomeView />
                  ) : permissions.isAdmin ? (
                    <Navigate to="/rw-ops-9x4k" replace />
                  ) : (
                    <DashboardView />
                  )
                }
              />
              <Route path="/quiz" element={<QuizChallengeView />} />
              <Route path="/games" element={<GamesView />} />
              <Route path="/live-tv" element={<LiveTvView />} />
              <Route path="/videos" element={<VideosHubView />} />
              <Route
                path="/watch-ads"
                element={
                  permissions.isGuest ? (
                    <RestrictedFeatureGate feature={t.nav.watchAds} targetPath="/watch-ads" />
                  ) : (
                    <RewardedAdsView />
                  )
                }
              />
              <Route
                path="/checkin"
                element={
                  permissions.isGuest ? (
                    <RestrictedFeatureGate feature={t.nav.checkin} targetPath="/checkin" />
                  ) : (
                    <DailyCheckinView />
                  )
                }
              />
              <Route
                path="/social-video"
                element={
                  permissions.isGuest ? (
                    <VideosHubView initialTab="social" />
                  ) : (
                    <SocialVideoView />
                  )
                }
              />
              <Route
                path="/referrals"
                element={
                  permissions.isGuest ? (
                    <RestrictedFeatureGate feature={t.nav.referrals} targetPath="/referrals" />
                  ) : (
                    <ReferralView />
                  )
                }
              />
              <Route
                path="/wallet"
                element={
                  permissions.isGuest ? (
                    <RestrictedFeatureGate feature={t.nav.wallet} targetPath="/wallet" />
                  ) : (
                    <WalletTransactionsView />
                  )
                }
              />
              <Route path="/redeem" element={<RedeemView />} />
              <Route path="/rewards" element={<RedeemView />} />
              <Route
                path="/transactions"
                element={
                  permissions.isGuest ? (
                    <RestrictedFeatureGate feature={t.nav.transactions} targetPath="/transactions" />
                  ) : (
                    <WalletTransactionsView focusLedger />
                  )
                }
              />
              <Route path="/leaderboard" element={<LeaderboardView />} />
              <Route
                path="/profile"
                element={
                  permissions.isGuest ? (
                    <RestrictedFeatureGate feature={t.nav.profile} targetPath="/profile" />
                  ) : (
                    <ProfileView />
                  )
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </LayoutShell>
        }
      />
    </Routes>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <RewardsProvider>
          <BrowserRouter>
            <AppRouter />
          </BrowserRouter>
        </RewardsProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
