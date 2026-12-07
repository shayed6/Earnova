import React, { useState } from 'react';
import { CheckCircle2, Globe, Mail, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useRewards } from '../context/RewardsContext';
import { SANDBOX_AVATAR_URL } from '../data/mockSandbox';

export const ProfileView: React.FC = () => {
  const { language, setLanguage, t } = useLanguage();
  const { user, updateUserProfileData, resendVerificationEmail, exitToAuth } = useRewards();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [country, setCountry] = useState(user?.country || 'Bangladesh');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateUserProfileData({
      displayName: displayName.trim(),
      phone: phone.trim(),
      country: country.trim(),
      language,
    });
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-[#0B1F45]">{t.profile.title}</h2>
        <p className="text-sm text-[#0B1F45]/65 mt-0.5">{t.profile.subtitle}</p>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl p-4 border text-sm font-semibold ${
            feedback.ok
              ? 'bg-[#16A36A]/10 border-[#16A36A]/25 text-[#16A36A]'
              : 'bg-[#E34B5B]/10 border-[#E34B5B]/25 text-[#E34B5B]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSave} className="lg:col-span-7 glass-surface rounded-3xl p-6 space-y-5">
          <div className="flex items-center gap-4 pb-5 border-b border-[#174EA6]/10">
            <img
              src={SANDBOX_AVATAR_URL}
              alt={user?.displayName || 'Profile'}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border border-[#174EA6]/15"
            />
            <div>
              <h3 className="text-base font-bold text-[#0B1F45]">{user?.displayName}</h3>
              <p className="text-xs text-[#0B1F45]/60 font-mono">
                UID: {user?.uid} · Ref: {user?.referralCode}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1.5">
                {t.auth.nameLabel}
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#0B1F45]/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#174EA6]/15 text-sm text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1.5">
                Mobile Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="w-full h-11 px-4 rounded-xl bg-white border border-[#174EA6]/15 text-sm font-mono text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1.5">Country</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full h-11 px-4 rounded-xl bg-white border border-[#174EA6]/15 text-sm text-[#0B1F45] focus:outline-none focus:border-[#2878F0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0B1F45]/75 mb-1.5">
                {t.profile.languagePreference}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`h-11 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 ${
                    language === 'en'
                      ? 'bg-[#0B1F45] text-white border-[#0B1F45]'
                      : 'bg-white text-[#0B1F45] border-[#174EA6]/15'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('bn')}
                  className={`h-11 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5 ${
                    language === 'bn'
                      ? 'bg-[#0B1F45] text-white border-[#0B1F45]'
                      : 'bg-white text-[#0B1F45] border-[#174EA6]/15'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  বাংলা
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="min-h-[44px] px-6 py-2.5 rounded-xl glossy-primary-btn text-white text-sm font-semibold"
          >
            {t.common.save}
          </button>
        </form>

        {/* Security & Account Status */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-surface rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0B1F45]">
              <ShieldCheck className="w-4 h-4 text-[#174EA6]" />
              <span>{t.profile.securityStatus}</span>
            </div>

            <div className="flex items-center justify-between text-xs py-2 border-b border-[#174EA6]/10">
              <span className="text-[#0B1F45]/65">Email</span>
              <span className="font-medium text-[#0B1F45]">{user?.email}</span>
            </div>

            <div className="flex items-center justify-between text-xs py-2 border-b border-[#174EA6]/10">
              <span className="text-[#0B1F45]/65">Verification</span>
              <span
                className={`font-semibold inline-flex items-center gap-1 ${
                  user?.emailVerified ? 'text-[#16A36A]' : 'text-[#F5A623]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {user?.emailVerified ? t.common.verified : t.common.unverified}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs py-2">
              <span className="text-[#0B1F45]/65">{t.profile.accountStatus}</span>
              <span className="font-semibold capitalize text-[#16A36A]">{user?.status}</span>
            </div>

            {!user?.emailVerified && (
              <button
                type="button"
                onClick={async () => {
                  const res = await resendVerificationEmail();
                  setFeedback({ ok: res.ok, text: res.message });
                }}
                className="w-full min-h-[40px] rounded-xl bg-[#EAF1FC] text-[#174EA6] text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Mail className="w-3.5 h-3.5" />
                {t.auth.resendVerification}
              </button>
            )}

            <button
              type="button"
              onClick={exitToAuth}
              className="w-full min-h-[42px] rounded-xl border border-[#E34B5B]/25 text-[#E34B5B] hover:bg-[#E34B5B]/5 text-xs font-semibold"
            >
              {t.common.signOut}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
