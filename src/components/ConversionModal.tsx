import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail, Sparkles, User as UserIcon, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';

export const ConversionModal: React.FC = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const {
    permissions,
    authChecking,
    conversionPrompt,
    authModal,
    pendingRedirectPath,
    openAuthModal,
    closeConversionModal,
    closeAuthModal,
    consumeRedirectPath,
    signInWithGoogle,
    loginWithEmail,
    registerWithEmail,
    sendResetPassword,
    enterSandbox,
    busyAction,
  } = useRewards();

  const [tab, setTab] = useState<'login' | 'register' | 'forgot'>(authModal.tab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (authModal.open) {
      setTab(authModal.tab);
      setFeedback(null);
    }
  }, [authModal.open, authModal.tab]);

  useEffect(() => {
    if (!authChecking && permissions.isRegistered) {
      if (permissions.isAdmin) {
        consumeRedirectPath();
        navigate('/rw-ops-9x4k', { replace: true });
        return;
      }
      if (pendingRedirectPath) {
        const target = consumeRedirectPath();
        if (target && target !== '/auth') {
          navigate(target, { replace: true });
        }
      }
    }
  }, [
    authChecking,
    permissions.isRegistered,
    permissions.isAdmin,
    pendingRedirectPath,
    consumeRedirectPath,
    navigate,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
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
    const res = await signInWithGoogle();
    if (!res.ok) setFeedback({ ok: false, text: res.message });
  };

  return (
    <>
      {/* Guest Conversion Prompt Modal */}
      {conversionPrompt.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1F45]/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="conversion-modal-title"
        >
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#174EA6]/15 shadow-2xl p-6 md:p-7 relative">
            <button
              type="button"
              onClick={closeConversionModal}
              aria-label={t.common.cancel}
              className="absolute right-4 top-4 w-9 h-9 rounded-xl flex items-center justify-center text-[#0B1F45]/55 hover:bg-[#EAF1FC] hover:text-[#0B1F45]"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-[#EAF1FC] text-[#174EA6] flex items-center justify-center mb-4">
              <Sparkles className="w-6 h-6" />
            </div>

            {conversionPrompt.featureLabel && (
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#2878F0] mb-1">
                {conversionPrompt.featureLabel}
              </div>
            )}

            <h3 id="conversion-modal-title" className="text-xl font-bold text-[#0B1F45] mb-2">
              {t.conversionModal.title}
            </h3>

            <p className="text-xs text-[#0B1F45]/70 leading-relaxed mb-3">
              {t.conversionModal.subtitle}
            </p>

            <p className="text-[11px] font-medium text-[#174EA6] bg-[#EAF1FC]/75 rounded-xl px-3 py-2 mb-5">
              {t.conversionModal.featureNotice}
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => openAuthModal('register', conversionPrompt.targetPath)}
                className="w-full min-h-[44px] rounded-xl glossy-primary-btn text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {t.conversionModal.createAccountBtn}
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => openAuthModal('login', conversionPrompt.targetPath)}
                className="w-full min-h-[44px] rounded-xl bg-[#EAF1FC] hover:bg-[#dce8fb] text-[#174EA6] text-sm font-semibold"
              >
                {t.conversionModal.loginBtn}
              </button>

              <button
                type="button"
                onClick={closeConversionModal}
                className="w-full min-h-[40px] rounded-xl text-[#0B1F45]/65 hover:text-[#0B1F45] hover:bg-[#F4F7FC] text-xs font-semibold"
              >
                {t.conversionModal.continueBrowsingBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Embedded Auth Modal */}
      {authModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1F45]/55 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#174EA6]/15 shadow-2xl p-6 md:p-7 relative my-6">
            <button
              type="button"
              onClick={closeAuthModal}
              aria-label={t.common.cancel}
              className="absolute right-4 top-4 w-9 h-9 rounded-xl flex items-center justify-center text-[#0B1F45]/55 hover:bg-[#EAF1FC] hover:text-[#0B1F45]"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="mb-5">
              <div className="text-xs font-semibold text-[#174EA6]">
                {t.brandName} · {t.tagline}
              </div>
              <h3 id="auth-modal-title" className="text-lg font-bold text-[#0B1F45] mt-0.5">
                {tab === 'login'
                  ? t.auth.loginTab
                  : tab === 'register'
                    ? t.auth.registerTab
                    : t.auth.forgotTab}
              </h3>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 bg-[#EAF1FC] rounded-xl mb-5">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setFeedback(null);
                }}
                className={`min-h-[38px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  tab === 'login' ? 'bg-white text-[#0B1F45] shadow-sm' : 'text-[#0B1F45]/65'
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
                className={`min-h-[38px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  tab === 'register' ? 'bg-white text-[#0B1F45] shadow-sm' : 'text-[#0B1F45]/65'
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
                className={`min-h-[38px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  tab === 'forgot' ? 'bg-white text-[#0B1F45] shadow-sm' : 'text-[#0B1F45]/65'
                }`}
              >
                {t.auth.forgotTab}
              </button>
            </div>

            {feedback && (
              <div
                className={`mb-4 rounded-xl p-3 text-xs font-medium border ${
                  feedback.ok
                    ? 'bg-[#16A36A]/10 border-[#16A36A]/25 text-[#16A36A]'
                    : 'bg-[#E34B5B]/10 border-[#E34B5B]/25 text-[#E34B5B]'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1">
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
                      className="w-full h-10 pl-10 pr-3 rounded-xl bg-white border border-[#174EA6]/15 text-sm text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1">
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
                    className="w-full h-10 pl-10 pr-3 rounded-xl bg-white border border-[#174EA6]/15 text-sm text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
                  />
                </div>
              </div>

              {tab !== 'forgot' && (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1">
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
                      className="w-full h-10 pl-10 pr-3 rounded-xl bg-white border border-[#174EA6]/15 text-sm text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
                    />
                  </div>
                </div>
              )}

              {tab === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1">
                    {t.auth.referralInputLabel}
                  </label>
                  <input
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="RW8842"
                    className="w-full h-10 px-3 rounded-xl bg-white border border-[#174EA6]/15 text-sm font-mono uppercase text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busyAction === 'auth'}
                className="w-full h-11 glossy-primary-btn text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {tab === 'login' && t.auth.loginTab}
                {tab === 'register' && t.auth.registerTab}
                {tab === 'forgot' && t.auth.sendResetLink}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#174EA6]/10" />
              <span className="text-xs text-[#0B1F45]/45">or</span>
              <div className="h-px flex-1 bg-[#174EA6]/10" />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleGoogle}
                disabled={busyAction === 'auth'}
                className="w-full h-10 rounded-xl bg-white border border-[#174EA6]/20 hover:bg-[#EAF1FC]/60 text-xs font-semibold text-[#0B1F45] inline-flex items-center justify-center gap-2"
              >
                <span className="w-4 h-4 rounded-full bg-[#2878F0] text-white text-[10px] font-bold flex items-center justify-center">
                  G
                </span>
                {t.auth.continueGoogle}
              </button>

              <button
                type="button"
                onClick={() => enterSandbox(false)}
                className="w-full h-10 rounded-xl bg-[#EAF1FC] hover:bg-[#dce8fb] text-xs font-semibold text-[#174EA6]"
              >
                {t.auth.exploreSandbox}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
