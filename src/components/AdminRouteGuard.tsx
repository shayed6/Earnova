import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Lock, LogIn, LogOut, ShieldAlert } from 'lucide-react';
import { useRewards } from '../context/RewardsContext';
import { LayoutShell } from './LayoutShell';
import { AdminDashboardView } from './AdminDashboardView';

export const AdminRouteGuard: React.FC = () => {
  const navigate = useNavigate();
  const {
    authReady,
    authChecking,
    permissions,
    mode,
    firebaseUser,
    adminVerificationError,
    resendVerificationEmail,
    exitToAuth,
  } = useRewards();
  const [verifyFeedback, setVerifyFeedback] = React.useState<string | null>(null);

  useEffect(() => {
    const existing = document.querySelector('meta[name="robots"]');
    const previousContent = existing?.getAttribute('content') || null;
    const meta = existing || document.createElement('meta');
    meta.setAttribute('name', 'robots');
    meta.setAttribute('content', 'noindex, nofollow');
    if (!existing) {
      document.head.appendChild(meta);
    }
    return () => {
      if (!existing && meta.parentNode) {
        meta.parentNode.removeChild(meta);
      } else if (existing && previousContent !== null) {
        existing.setAttribute('content', previousContent);
      }
    };
  }, []);

  if (!authReady || authChecking) {
    return (
      <div className="min-h-screen bg-[#F4F7FC] flex items-center justify-center p-4">
        <div className="glass-surface rounded-2xl px-6 py-4 text-sm font-semibold text-[#0B1F45]">
          Verifying administrator session...
        </div>
      </div>
    );
  }

  if (permissions.isGuest) {
    return (
      <div className="min-h-screen bg-[#F4F7FC] flex items-center justify-center p-4">
        <div className="w-full max-w-md glass-surface rounded-3xl p-7 md:p-8 border border-[#174EA6]/15 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF1FC] text-[#174EA6] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-[#0B1F45]">Administrator Login Required</h1>
            <p className="text-xs text-[#0B1F45]/70 leading-relaxed">
              This private operations console requires an authorized administrator session verified by Cloudflare Workers.
            </p>
          </div>
          <div className="space-y-2.5 pt-1">
            <Link
              to="/auth?next=%2Frw-ops-9x4k"
              className="w-full min-h-[44px] rounded-xl glossy-primary-btn text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              Sign In to Continue
            </Link>
            <Link
              to="/"
              className="w-full min-h-[40px] rounded-xl bg-white border border-[#174EA6]/15 hover:bg-[#EAF1FC] text-xs font-semibold text-[#0B1F45] inline-flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!permissions.isAdmin || mode !== 'firebase') {
    return (
      <div className="min-h-screen bg-[#F4F7FC] flex items-center justify-center p-4">
        <div className="w-full max-w-md glass-surface rounded-3xl p-7 md:p-8 border border-[#E34B5B]/20 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#E34B5B]/10 text-[#E34B5B] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-[#0B1F45]">Access Denied</h1>
            <p className="text-xs text-[#0B1F45]/70 leading-relaxed">
              Your account is not authorized to access the Rewardly operations console. Protected admin requests are strictly enforced server-side.
            </p>
            {adminVerificationError && (
              <p className="text-[11px] text-[#E34B5B] bg-[#E34B5B]/8 border border-[#E34B5B]/20 rounded-xl px-3 py-2 mt-2">
                {adminVerificationError}
              </p>
            )}
            {verifyFeedback && (
              <p className="text-[11px] text-[#174EA6] bg-[#EAF1FC] border border-[#174EA6]/20 rounded-xl px-3 py-2 mt-2">
                {verifyFeedback}
              </p>
            )}
          </div>
          <div className="space-y-2.5 pt-1">
            {firebaseUser && !firebaseUser.emailVerified && (
              <button
                type="button"
                onClick={async () => {
                  const res = await resendVerificationEmail();
                  setVerifyFeedback(res.message);
                }}
                className="w-full min-h-[40px] rounded-xl bg-[#EAF1FC] hover:bg-[#dbe8fb] text-xs font-semibold text-[#174EA6] inline-flex items-center justify-center gap-2"
              >
                Resend Verification Email
              </button>
            )}
            <Link
              to="/dashboard"
              className="w-full min-h-[44px] rounded-xl glossy-primary-btn text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to User Dashboard
            </Link>
            <button
              type="button"
              onClick={async () => {
                await exitToAuth();
                navigate('/auth?next=%2Frw-ops-9x4k', { replace: true });
              }}
              className="w-full min-h-[40px] rounded-xl bg-white border border-[#174EA6]/15 hover:bg-[#EAF1FC] text-xs font-semibold text-[#0B1F45] inline-flex items-center justify-center gap-2"
            >
              <LogOut className="w-3.5 h-3.5" />
              Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <LayoutShell>
      <AdminDashboardView />
    </LayoutShell>
  );
};
