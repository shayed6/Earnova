import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LanguageProvider } from './context/LanguageContext';
import { RewardsProvider, useRewards } from './context/RewardsContext';
import { AuthGate } from './components/AuthGate';
import { LayoutShell } from './components/LayoutShell';
import { DashboardView } from './components/DashboardView';
import { QuizChallengeView } from './components/QuizChallengeView';
import { RewardedAdsView } from './components/RewardedAdsView';
import { DailyCheckinView } from './components/DailyCheckinView';
import { SocialVideoView } from './components/SocialVideoView';
import { ReferralView } from './components/ReferralView';
import { WalletTransactionsView } from './components/WalletTransactionsView';
import { RedeemView } from './components/RedeemView';
import { ProfileView } from './components/ProfileView';
import { AdminDashboardView } from './components/AdminDashboardView';

const AppRouter: React.FC = () => {
  const { authReady, mode } = useRewards();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F7FC] flex items-center justify-center">
        <div className="glass-surface rounded-2xl px-6 py-4 text-sm font-semibold text-[#0B1F45]">
          Initializing CrestPoints...
        </div>
      </div>
    );
  }

  if (mode === 'unauthenticated') {
    return <AuthGate />;
  }

  return (
    <LayoutShell>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardView />} />
        <Route path="/quiz" element={<QuizChallengeView />} />
        <Route path="/watch-ads" element={<RewardedAdsView />} />
        <Route path="/checkin" element={<DailyCheckinView />} />
        <Route path="/social-video" element={<SocialVideoView />} />
        <Route path="/referrals" element={<ReferralView />} />
        <Route path="/wallet" element={<WalletTransactionsView />} />
        <Route path="/redeem" element={<RedeemView />} />
        <Route path="/transactions" element={<WalletTransactionsView focusLedger />} />
        <Route path="/profile" element={<ProfileView />} />
        <Route path="/admin" element={<AdminDashboardView />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </LayoutShell>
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
