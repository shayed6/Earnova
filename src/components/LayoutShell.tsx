import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Bell,
  CalendarCheck2,
  Gift,
  Globe,
  HelpCircle,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PlaySquare,
  Shield,
  Tv,
  User as UserIcon,
  Users,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { SANDBOX_AVATAR_URL } from '../data/mockSandbox';

export const LayoutShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { language, toggleLanguage, t } = useLanguage();
  const {
    mode,
    user,
    wallet,
    notifications,
    markNotificationRead,
    exitToAuth,
    resendVerificationEmail,
  } = useRewards();
  const location = useLocation();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems = [
    { to: '/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { to: '/quiz', label: t.nav.quiz, icon: HelpCircle },
    { to: '/watch-ads', label: t.nav.watchAds, icon: Tv },
    { to: '/checkin', label: t.nav.checkin, icon: CalendarCheck2 },
    { to: '/social-video', label: t.nav.socialVideo, icon: PlaySquare },
    { to: '/referrals', label: t.nav.referrals, icon: Users },
    { to: '/wallet', label: t.nav.wallet, icon: WalletIcon },
    { to: '/redeem', label: t.nav.redeem, icon: Gift },
    { to: '/transactions', label: t.nav.transactions, icon: History },
    { to: '/profile', label: t.nav.profile, icon: UserIcon },
  ];

  const currentNav =
    navItems.find((n) => location.pathname.startsWith(n.to)) ||
    (location.pathname.startsWith('/admin')
      ? { label: t.nav.admin }
      : { label: t.nav.dashboard });

  const mobilePrimaryTabs = [
    { to: '/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { to: '/quiz', label: t.nav.quiz, icon: HelpCircle },
    { to: '/social-video', label: t.nav.socialVideo, icon: PlaySquare },
    { to: '/redeem', label: t.nav.redeem, icon: Gift },
    { to: '/wallet', label: t.nav.wallet, icon: WalletIcon },
  ];

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#0B1F45] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-[#174EA6]/10 sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-[#174EA6]/10 flex items-center justify-between">
          <NavLink to="/dashboard" className="text-lg font-bold tracking-tight text-[#0B1F45] whitespace-nowrap">
            {t.brandName}
          </NavLink>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#0B1F45] text-white shadow-sm'
                      : 'text-[#0B1F45]/75 hover:bg-[#EAF1FC] hover:text-[#174EA6]'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}

          {user?.isAdmin && (
            <div className="pt-3 mt-3 border-t border-[#174EA6]/10">
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#174EA6] text-white'
                      : 'text-[#174EA6] bg-[#EAF1FC]/70 hover:bg-[#EAF1FC]'
                  }`
                }
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.nav.admin}</span>
              </NavLink>
            </div>
          )}
        </nav>

        {/* Sidebar Footer User Card */}
        <div className="p-4 border-t border-[#174EA6]/10 bg-[#F4F7FC]/60">
          <div className="flex items-center gap-3 mb-3">
            <img
              src={SANDBOX_AVATAR_URL}
              alt={user?.displayName || 'Member'}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover border border-[#174EA6]/15 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#0B1F45] truncate">
                {user?.displayName || 'Member'}
              </div>
              <div className="text-[11px] text-[#0B1F45]/60 tabular-nums truncate">
                {wallet.availablePoints.toLocaleString()} {t.common.pts}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={exitToAuth}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-[#174EA6]/15 bg-white text-xs font-medium text-[#0B1F45]/80 hover:text-[#E34B5B] hover:border-[#E34B5B]/30 inline-flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.common.signOut}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Bar (Compact 52px mobile, 64px desktop) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/85 backdrop-blur-md border-b border-[#174EA6]/10 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open menu"
              className="lg:hidden min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#0B1F45] hover:bg-[#EAF1FC]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm lg:text-base font-bold text-[#0B1F45] truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline text-xs font-medium text-[#0B1F45]/60 whitespace-nowrap">
              {mode === 'firebase' ? t.common.liveFirebaseBadge : t.common.sandboxBadge}
            </span>

            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EAF1FC] hover:bg-[#dce8fb] text-xs font-semibold text-[#174EA6] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5" />
              {language === 'en' ? 'বাংলা' : 'EN'}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white border border-[#174EA6]/15 hover:bg-[#EAF1FC] flex items-center justify-center relative"
              >
                <Bell className="w-4 h-4 text-[#0B1F45]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#2878F0] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-[#174EA6]/15 shadow-xl p-4 z-50">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-[#0B1F45]">Notifications</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-[#0B1F45]/50 hover:text-[#0B1F45]"
                    >
                      Close
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="text-xs text-[#0B1F45]/60 py-4 text-center">No notifications yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {notifications.map((n) => (
                        <button
                          key={n.notificationId}
                          type="button"
                          onClick={() => markNotificationRead(n.notificationId)}
                          className={`w-full text-left p-2.5 rounded-xl border text-xs transition-colors ${
                            n.read
                              ? 'bg-[#F4F7FC]/60 border-transparent text-[#0B1F45]/70'
                              : 'bg-[#EAF1FC]/70 border-[#2878F0]/20 text-[#0B1F45]'
                          }`}
                        >
                          <div className="font-semibold mb-0.5">
                            {language === 'bn' ? n.titleBn : n.title}
                          </div>
                          <div className="text-[11px] opacity-80">
                            {language === 'bn' ? n.bodyBn : n.body}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Unverified Email Notice (Firebase Live Mode) */}
        {mode === 'firebase' && user && !user.emailVerified && (
          <div className="bg-[#F5A623]/12 border-b border-[#F5A623]/25 px-4 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#0B1F45]">
              {t.auth.verificationNotice} {verifyFeedback ? `(${verifyFeedback})` : ''}
            </p>
            <button
              type="button"
              onClick={async () => {
                const res = await resendVerificationEmail();
                setVerifyFeedback(res.message);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#0B1F45] text-white text-xs font-semibold whitespace-nowrap"
            >
              {t.auth.resendVerification}
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-8 py-6">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (60px height, <=15% mobile viewport) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-white/95 backdrop-blur-md border-t border-[#174EA6]/15 grid grid-cols-5 items-center">
        {mobilePrimaryTabs.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                  isActive ? 'text-[#2878F0]' : 'text-[#0B1F45]/60'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[68px]">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Mobile Full Navigation Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#0B1F45]/45 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col z-10 shadow-2xl">
            <div className="px-5 py-4 border-b border-[#174EA6]/10 flex items-center justify-between">
              <span className="text-lg font-bold text-[#0B1F45]">{t.brandName}</span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#0B1F45]/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={({ isActive }) =>
                      `min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 ${
                        isActive ? 'bg-[#0B1F45] text-white' : 'text-[#0B1F45]/80 hover:bg-[#EAF1FC]'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              {user?.isAdmin && (
                <NavLink
                  to="/admin"
                  onClick={() => setMobileDrawerOpen(false)}
                  className={({ isActive }) =>
                    `min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-3 mt-2 ${
                      isActive ? 'bg-[#174EA6] text-white' : 'bg-[#EAF1FC] text-[#174EA6]'
                    }`
                  }
                >
                  <Shield className="w-4 h-4" />
                  <span>{t.nav.admin}</span>
                </NavLink>
              )}
            </div>
            <div className="p-4 border-t border-[#174EA6]/10">
              <button
                type="button"
                onClick={exitToAuth}
                className="w-full min-h-[44px] rounded-xl border border-[#174EA6]/15 text-sm font-semibold text-[#E34B5B] flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                {t.common.signOut}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
