import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Globe, Lock, Mail, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { HERO_CRYSTAL_URL } from '../data/mockSandbox';

export const AuthGate: React.FC = () => {
  const { language, toggleLanguage, t } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    permissions,
    authChecking,
    lastError,
    clearError,
    signInWithGoogle,
    loginWithEmail,
    registerWithEmail,
    sendResetPassword,
    enterSandbox,
    consumeRedirectPath,
    busyAction,
  } = useRewards();

  const initialTab =
    searchParams.get('tab') === 'register'
      ? 'register'
      : searchParams.get('tab') === 'forgot'
        ? 'forgot'
        : 'login';

  const rawNext = searchParams.get('next');
  const safeNext =
    rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : null;

  const [tab, setTab] = useState<'login' | 'register' | 'forgot'>(initialTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!authChecking && permissions.isRegistered) {
      const pending = consumeRedirectPath();
      if (permissions.isAdmin) {
        navigate('/rw-ops-9x4k', { replace: true });
        return;
      }
      const candidate = pending || safeNext;
      const target =
        candidate && candidate !== '/auth' && candidate !== '/'
          ? candidate
          : '/dashboard';
      navigate(target, { replace: true });
    }
  }, [
    authChecking,
    permissions.isRegistered,
    permissions.isAdmin,
    consumeRedirectPath,
    navigate,
    safeNext,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    clearError();
    if (tab === 'login') {
      const res = await loginWithEmail(email, password);
      if (!res.ok) setFeedback({ ok: false, text: res.message });
    } else if (tab === 'register') {
      if (!name.trim()) {
        setFeedback({ ok: false, text: 'Please enter your full name.' });
        return;
      }
      const res = await registerWithEmail(name, email, password, referralCode);
      setFeedback({ ok: res.ok, text: res.message });
    } else {
      const res = await sendResetPassword(email);
      setFeedback({ ok: res.ok, text: res.message });
    }
  };

  const handleGoogle = async () => {
    setFeedback(null);
    clearError();
    const res = await signInWithGoogle();
    if (!res.ok) setFeedback({ ok: false, text: res.message });
  };

  return (
    <div className="min-h-screen bg-[#F4F7FC] flex flex-col">
      {/* Top Bar */}
      <header className="w-full max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="text-xl font-bold tracking-tight text-[#0B1F45] whitespace-nowrap shrink-0 inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4 text-[#174EA6]" />
          {t.brandName}
        </button>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleLanguage}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#174EA6]/15 text-xs font-semibold text-[#0B1F45] hover:bg-[#EAF1FC] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Globe className="w-4 h-4 text-[#2878F0]" />
            {language === 'en' ? 'বাংলা' : 'English'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-[#174EA6] bg-[#EAF1FC] hover:bg-[#dbe8fb] transition-colors whitespace-nowrap shrink-0"
          >
            {t.common.continueAsGuest}
          </button>
        </div>
      </header>

      {/* Main Split Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Brand & Crystal Hero */}
        <section className="lg:col-span-7 flex flex-col justify-between glossy-navy-card rounded-3xl p-8 md:p-10 text-white overflow-hidden relative">
          <div className="relative z-10">
            <p className="text-xs font-medium text-[#EAF1FC]/80 mb-3">
              {t.brandName} · {t.tagline} · Bangladesh &amp; Global
            </p>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight leading-tight max-w-xl mb-4 [text-wrap:balance]">
              {t.auth.welcomeTitle}
            </h1>
            <p className="text-sm md:text-base text-white/80 max-w-xl leading-relaxed mb-8">
              {t.auth.welcomeSubtitle}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
              <div className="rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-md">
                <div className="text-xs text-white/70 mb-1">Telecom Operators</div>
                <div className="text-sm font-semibold tabular-nums">GP · Robi · BL · Airtel · TT</div>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-md">
                <div className="text-xs text-white/70 mb-1">Social Video Rate</div>
                <div className="text-sm font-semibold tabular-nums">500 Views = 30 pts</div>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-md">
                <div className="text-xs text-white/70 mb-1">Security Model</div>
                <div className="text-sm font-semibold">Immutable Ledger</div>
              </div>
            </div>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-white/5 h-56 md:h-64">
            <img
              src={HERO_CRYSTAL_URL}
              alt="Rewardly crystal emblem"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F45]/75 via-transparent to-transparent flex items-end p-5">
              <div className="flex items-center gap-2 text-xs font-medium text-white/90">
                <ShieldCheck className="w-4 h-4 text-[#16A36A]" />
                <span>Server-verified rewards, Asia/Dhaka streak tracking, and role-protected admin controls.</span>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Auth Card */}
        <section className="lg:col-span-5 glass-surface rounded-3xl p-7 md:p-9 flex flex-col justify-center">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#EAF1FC] rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setFeedback(null);
              }}
              className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                tab === 'login' ? 'bg-white text-[#0B1F45] shadow-sm' : 'text-[#0B1F45]/65 hover:text-[#0B1F45]'
              }`}
            >
              {t.auth.loginTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setFeedback(null);
              }}
              className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                tab === 'register' ? 'bg-white text-[#0B1F45] shadow-sm' : 'text-[#0B1F45]/65 hover:text-[#0B1F45]'
              }`}
            >
              {t.auth.registerTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('forgot');
                setFeedback(null);
              }}
              className={`min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                tab === 'forgot' ? 'bg-white text-[#0B1F45] shadow-sm' : 'text-[#0B1F45]/65 hover:text-[#0B1F45]'
              }`}
            >
              {t.auth.forgotTab}
            </button>
          </div>

          {(feedback || lastError) && (
            <div
              className={`mb-5 rounded-xl p-3.5 text-xs font-medium border ${
                feedback?.ok
                  ? 'bg-[#16A36A]/10 border-[#16A36A]/25 text-[#16A36A]'
                  : 'bg-[#E34B5B]/10 border-[#E34B5B]/25 text-[#E34B5B]'
              }`}
            >
              {feedback?.text || lastError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {tab === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1.5">
                  {t.auth.nameLabel}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#0B1F45]/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nusrat Jahan"
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#174EA6]/15 text-sm text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1.5">
                {t.auth.emailLabel}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#0B1F45]/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#174EA6]/15 text-sm text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
                />
              </div>
            </div>

            {tab !== 'forgot' && (
              <div>
                <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1.5">
                  {t.auth.passwordLabel}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#0B1F45]/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#174EA6]/15 text-sm text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
                  />
                </div>
              </div>
            )}

            {tab === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1.5">
                  {t.auth.referralInputLabel}
                </label>
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                  placeholder="RW8842"
                  className="w-full h-11 px-4 rounded-xl bg-white border border-[#174EA6]/15 text-sm font-mono uppercase text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busyAction === 'auth'}
              className="w-full h-11 glossy-primary-btn text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.99] disabled:opacity-60"
            >
              {tab === 'login' && t.auth.loginTab}
              {tab === 'register' && t.auth.registerTab}
              {tab === 'forgot' && t.auth.sendResetLink}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#174EA6]/10" />
            <span className="text-xs text-[#0B1F45]/45">or</span>
            <div className="h-px flex-1 bg-[#174EA6]/10" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleGoogle}
              disabled={busyAction === 'auth'}
              className="w-full h-11 rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC]/60 text-sm font-semibold text-[#0B1F45] inline-flex items-center justify-center gap-2.5 transition-colors"
            >
              <span className="w-4 h-4 rounded-full bg-[#2878F0] text-white text-[10px] font-bold flex items-center justify-center">
                G
              </span>
              {t.auth.continueGoogle}
            </button>

            <button
              type="button"
              onClick={() => enterSandbox(false)}
              className="w-full h-11 rounded-xl bg-[#EAF1FC] hover:bg-[#dce8fb] text-sm font-semibold text-[#174EA6] inline-flex items-center justify-center gap-2 transition-colors"
            >
              {t.auth.exploreSandbox}
            </button>

            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full h-10 rounded-xl text-xs font-semibold text-[#0B1F45]/65 hover:bg-[#F4F7FC]"
            >
              {t.common.continueAsGuest}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
