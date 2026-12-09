import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarCheck2,
  Gamepad2,
  Gift,
  Globe,
  HelpCircle,
  History,
  Home,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Menu,
  PlaySquare,
  Trophy,
  Tv,
  User as UserIcon,
  Users,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { SANDBOX_AVATAR_URL } from '../data/mockSandbox';
import { formatPointsX100000 } from '../utils/points';
import { ConversionModal } from './ConversionModal';

export const LayoutShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { language, toggleLanguage, t } = useLanguage();
  const navigate = useNavigate();
  const {
    mode,
    permissions,
    user,
    wallet,
    notifications,
    markNotificationRead,
    exitToAuth,
    resendVerificationEmail,
    requireAuthOrPrompt,
    openAuthModal,
  } = useRewards();
  const location = useLocation();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems = [
    {
      to: permissions.isGuest ? '/' : '/dashboard',
      label: permissions.isGuest ? t.nav.home : t.nav.dashboard,
      icon: permissions.isGuest ? Home : LayoutDashboard,
      requiresAuth: false,
    },
    { to: '/quiz', label: t.nav.quiz, icon: HelpCircle, requiresAuth: false },
    { to: '/games', label: t.nav.games, icon: Gamepad2, requiresAuth: false },
    { to: '/live-tv', label: t.nav.liveTv, icon: Tv, requiresAuth: false },
    { to: '/videos', label: t.nav.videos, icon: PlaySquare, requiresAuth: false },
    { to: '/rewards', label: t.nav.rewards, icon: Gift, requiresAuth: false },
    { to: '/leaderboard', label: t.nav.leaderboard, icon: Trophy, requiresAuth: false },
    { to: '/checkin', label: t.nav.checkin, icon: CalendarCheck2, requiresAuth: true },
    { to: '/referrals', label: t.nav.referrals, icon: Users, requiresAuth: true },
    { to: '/wallet', label: t.nav.wallet, icon: WalletIcon, requiresAuth: true },
    { to: '/transactions', label: t.nav.transactions, icon: History, requiresAuth: true },
    { to: '/profile', label: t.nav.profile, icon: UserIcon, requiresAuth: true },
  ];

  const currentNav =
    navItems.find((n) =>
      n.to === '/'
        ? location.pathname === '/'
        : location.pathname.startsWith(n.to)
    ) ||
    (location.pathname.startsWith('/redeem')
      ? { label: t.nav.rewards }
      : location.pathname.startsWith('/watch-ads')
        ? { label: t.nav.watchAds }
        : location.pathname.startsWith('/social-video')
          ? { label: t.nav.socialVideo }
          : { label: t.brandName });

  const handleLogout = async () => {
    setMobileDrawerOpen(false);
    await exitToAuth();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#0B1F45] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-[#174EA6]/10 sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-[#174EA6]/10 flex items-center justify-between">
          <NavLink
            to={permissions.isGuest ? '/' : '/dashboard'}
            className="flex flex-col"
          >
            <span className="text-lg font-bold tracking-tight text-[#0B1F45] whitespace-nowrap">
              {t.brandName}
            </span>
            <span className="text-[11px] font-medium text-[#174EA6]/75">
              {t.tagline}
            </span>
          </NavLink>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const lockedForGuest = permissions.isGuest && item.requiresAuth;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={(e) => {
                  if (lockedForGuest) {
                    e.preventDefault();
                    requireAuthOrPrompt(item.to, item.label);
                  }
                }}
                className={({ isActive }) =>
                  `min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                    isActive && !lockedForGuest
                      ? 'bg-[#0B1F45] text-white shadow-sm'
                      : 'text-[#0B1F45]/75 hover:bg-[#EAF1FC] hover:text-[#174EA6]'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate flex-1">{item.label}</span>
                {lockedForGuest && <Lock className="w-3.5 h-3.5 opacity-40 shrink-0" />}
              </NavLink>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        {permissions.isGuest ? (
          <div className="p-4 border-t border-[#174EA6]/10 bg-[#F4F7FC]/75 space-y-2.5">
            <div>
              <div className="text-xs font-bold text-[#0B1F45]">{t.common.guestBadge}</div>
              <div className="text-[11px] text-[#0B1F45]/60">0 {t.common.pts} · Explore freely</div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openAuthModal('login', location.pathname)}
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white border border-[#174EA6]/20 text-xs font-semibold text-[#0B1F45] hover:bg-[#EAF1FC]"
              >
                {t.common.signIn}
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('register', location.pathname)}
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg glossy-primary-btn text-white text-xs font-semibold"
              >
                {t.common.signUp}
              </button>
            </div>
          </div>
        ) : (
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
                  {formatPointsX100000(wallet.availablePoints_x100000)} {t.common.pts}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-[#174EA6]/15 bg-white text-xs font-medium text-[#0B1F45]/80 hover:text-[#E34B5B] hover:border-[#E34B5B]/30 inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t.common.signOut}
            </button>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/85 backdrop-blur-md border-b border-[#174EA6]/10 px-4 lg:px-8 flex items-center justify-between gap-3">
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

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline text-xs font-medium text-[#0B1F45]/60 whitespace-nowrap mr-1">
              {mode === 'guest'
                ? t.common.guestBadge
                : mode === 'firebase'
                  ? t.common.liveFirebaseBadge
                  : t.common.sandboxBadge}
            </span>

            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EAF1FC] hover:bg-[#dce8fb] text-xs font-semibold text-[#174EA6] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5" />
              {language === 'en' ? 'বাংলা' : 'EN'}
            </button>

            {permissions.isGuest ? (
              <>
                <button
                  type="button"
                  onClick={() => openAuthModal('login', location.pathname)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC] text-xs font-semibold text-[#0B1F45] whitespace-nowrap shrink-0"
                >
                  {t.common.signIn}
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('register', location.pathname)}
                  className="hidden sm:inline-flex min-h-[38px] px-3.5 py-1.5 rounded-xl glossy-primary-btn text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  {t.common.signUp}
                </button>
              </>
            ) : (
              <>
                <NavLink
                  to="/wallet"
                  className="hidden sm:inline-flex min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#174EA6]/15 text-xs font-mono font-bold text-[#174EA6] items-center gap-1.5 tabular-nums whitespace-nowrap"
                >
                  <WalletIcon className="w-3.5 h-3.5" />
                  {formatPointsX100000(wallet.availablePoints_x100000)} {t.common.pts}
                </NavLink>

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
              </>
            )}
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
        <NavLink
          to={permissions.isGuest ? '/' : '/dashboard'}
          end
          className={({ isActive }) =>
            `h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
              isActive ? 'text-[#2878F0]' : 'text-[#0B1F45]/60'
            }`
          }
        >
          {permissions.isGuest ? <Home className="w-5 h-5" /> : <LayoutDashboard className="w-5 h-5" />}
          <span className="truncate max-w-[68px]">
            {permissions.isGuest ? t.nav.home : t.nav.dashboard}
          </span>
        </NavLink>

        <NavLink
          to="/quiz"
          className={({ isActive }) =>
            `h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
              isActive ? 'text-[#2878F0]' : 'text-[#0B1F45]/60'
            }`
          }
        >
          <HelpCircle className="w-5 h-5" />
          <span className="truncate max-w-[68px]">{t.nav.quiz}</span>
        </NavLink>

        <NavLink
          to="/videos"
          className={({ isActive }) =>
            `h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
              isActive ? 'text-[#2878F0]' : 'text-[#0B1F45]/60'
            }`
          }
        >
          <PlaySquare className="w-5 h-5" />
          <span className="truncate max-w-[68px]">{t.nav.videos}</span>
        </NavLink>

        <NavLink
          to="/rewards"
          className={({ isActive }) =>
            `h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
              isActive ? 'text-[#2878F0]' : 'text-[#0B1F45]/60'
            }`
          }
        >
          <Gift className="w-5 h-5" />
          <span className="truncate max-w-[68px]">{t.nav.rewards}</span>
        </NavLink>

        {permissions.isGuest ? (
          <button
            type="button"
            onClick={() => openAuthModal('login', location.pathname)}
            className="h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[#174EA6]"
          >
            <LogIn className="w-5 h-5" />
            <span className="truncate max-w-[68px]">{t.common.signIn}</span>
          </button>
        ) : (
          <NavLink
            to="/profile"
            className={({ isActive }) =>
              `h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                isActive ? 'text-[#2878F0]' : 'text-[#0B1F45]/60'
              }`
            }
          >
            <UserIcon className="w-5 h-5" />
            <span className="truncate max-w-[68px]">{t.nav.profile}</span>
          </NavLink>
        )}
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
              <div>
                <div className="text-lg font-bold text-[#0B1F45]">{t.brandName}</div>
                <div className="text-[11px] text-[#174EA6]/75">{t.tagline}</div>
              </div>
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
                const lockedForGuest = permissions.isGuest && item.requiresAuth;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={(e) => {
                      setMobileDrawerOpen(false);
                      if (lockedForGuest) {
                        e.preventDefault();
                        requireAuthOrPrompt(item.to, item.label);
                      }
                    }}
                    className={({ isActive }) =>
                      `min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 ${
                        isActive && !lockedForGuest
                          ? 'bg-[#0B1F45] text-white'
                          : 'text-[#0B1F45]/80 hover:bg-[#EAF1FC]'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="flex-1">{item.label}</span>
                    {lockedForGuest && <Lock className="w-3.5 h-3.5 opacity-45 shrink-0" />}
                  </NavLink>
                );
              })}
            </div>
            <div className="p-4 border-t border-[#174EA6]/10">
              {permissions.isGuest ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      openAuthModal('login', location.pathname);
                    }}
                    className="min-h-[42px] rounded-xl border border-[#174EA6]/20 text-xs font-semibold text-[#0B1F45]"
                  >
                    {t.common.signIn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      openAuthModal('register', location.pathname);
                    }}
                    className="min-h-[42px] rounded-xl glossy-primary-btn text-white text-xs font-semibold"
                  >
                    {t.common.signUp}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full min-h-[44px] rounded-xl border border-[#174EA6]/15 text-sm font-semibold text-[#E34B5B] flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  {t.common.signOut}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Guest Conversion & Auth Modal */}
      <ConversionModal />
    </div>
  );
};
