import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, KeyRound, ArrowRight, AlertTriangle, CheckCircle2, Loader2, LogOut } from 'lucide-react';
import ApiService from '../services/api';
import SetuLogo from '../components/SetuLogo';
import SetuNavbar from '../components/SetuNavbar';

export default function LoginPage() {
  const navigate = useNavigate();
  const [session, setSession] = useState(() => ApiService.getAuthSession());
  const [step, setStep] = useState('email'); // 'email' | 'otp'
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [devIdentities, setDevIdentities] = useState(null);
  const [devRole, setDevRole] = useState('volunteer');
  const [devId, setDevId] = useState('');

  useEffect(() => {
    let active = true;
    ApiService.getDevIdentities().then((res) => {
      if (!active || !res.ok || !res.data) return;
      const vols = Array.isArray(res.data.volunteers) ? res.data.volunteers : [];
      const ngos = Array.isArray(res.data.ngos) ? res.data.ngos : [];
      if (vols.length === 0 && ngos.length === 0) return;
      setDevIdentities({ volunteers: vols, ngos });
      if (vols.length > 0) {
        setDevRole('volunteer');
        setDevId(vols[0].id);
      } else {
        setDevRole('ngo');
        setDevId(ngos[0].id);
      }
    });
    return () => { active = false; };
  }, []);

  const handleDevLogin = async () => {
    if (!devId) return;
    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const res = await ApiService.devLogin(devRole, devId);
      if (res.ok && res.data?.token) {
        setSession(ApiService.getAuthSession());
        navigate(res.data.role === 'ngo' ? '/ngo-dashboard' : '/volunteer-dashboard');
      } else {
        setError(res.error || 'Could not sign in with that account.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned) {
      setError('Please enter your registered email address.');
      return;
    }

    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const res = await ApiService.sendOtp(cleaned);
      if (res.ok) {
        setStep('otp');
        setOtp('');
        setNotice(`Verification code sent to ${cleaned}. Check your inbox.`);
      } else {
        setError(res.error || 'Could not send verification code. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleanedEmail = email.trim().toLowerCase();
    const cleanedOtp = otp.trim();
    if (!cleanedOtp) {
      setError('Please enter the verification code from your email.');
      return;
    }

    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const res = await ApiService.verifyOtp(cleanedEmail, cleanedOtp);
      if (res.ok && res.data?.token) {
        const nextSession = ApiService.getAuthSession();
        setSession(nextSession);
        const role = res.data.role;
        if (role === 'ngo') navigate('/ngo-dashboard');
        else if (role === 'volunteer') navigate('/volunteer-dashboard');
        else if (role === 'admin') navigate('/admin');
        else navigate('/dashboard');
      } else {
        setError(res.error || res.data?.message || 'Invalid or expired verification code.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const res = await ApiService.sendOtp(email.trim().toLowerCase());
      if (res.ok) {
        setNotice('A new verification code has been sent.');
      } else {
        setError(res.error || 'Could not resend verification code.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    ApiService.logout();
    setSession(null);
    setStep('email');
    setOtp('');
    setNotice('You have signed out.');
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#17324F] flex flex-col">
      <SetuNavbar activePage="login" />

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E1E8F0] shadow-sm p-5 sm:p-7 space-y-6">
          <div className="space-y-1.5 text-center">
            <div className="w-12 h-12 rounded-xl bg-teal-50 text-[#16877F] border border-teal-200 flex items-center justify-center mx-auto">
              {step === 'email' ? <Mail className="w-6 h-6" /> : <KeyRound className="w-6 h-6" />}
            </div>
            <h1 className="text-2xl font-extrabold text-[#17324F] tracking-tight">
              Email Code Sign In
            </h1>
            <p className="text-sm text-[#526277]">
              {session?.token
                ? 'You are currently signed in to SETU.'
                : step === 'email'
                ? 'Enter your registered volunteer, NGO, or admin email to receive a one-time code.'
                : `Enter the 6-digit code sent to ${email.trim().toLowerCase()}.`}
            </p>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div role="status" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{notice}</span>
            </div>
          )}

          {session?.token ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E1E8F0] text-sm space-y-1">
                <div className="font-bold text-[#17324F]">{session.email || session.id}</div>
                <div className="text-xs uppercase font-bold tracking-wider text-[#16877F]">
                  Role: {session.role || 'authenticated'}
                </div>
              </div>
              <div className="flex flex-col gap-2.5">
                <Link
                  to={session.role === 'ngo' ? '/ngo-dashboard' : session.role === 'volunteer' ? '/volunteer-dashboard' : session.role === 'admin' ? '/admin' : '/dashboard'}
                  className="w-full min-h-[46px] px-4 py-2.5 bg-[#16877F] hover:bg-teal-800 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition"
                >
                  <span>Go to Workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full min-h-[46px] px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-[#17324F] font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : step === 'email' ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label htmlFor="otp-email" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Email Address
                </label>
                <input
                  id="otp-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.org"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-[#17324F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16877F]"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[46px] px-5 py-2.5 bg-[#16877F] hover:bg-teal-800 disabled:opacity-60 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending Code...</span>
                  </>
                ) : (
                  <>
                    <span>Send Verification Code</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label htmlFor="otp-code" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  One-Time Code
                </label>
                <input
                  id="otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="6-digit code"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-base font-mono tracking-widest text-center text-[#17324F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16877F]"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[46px] px-5 py-2.5 bg-[#17324F] hover:bg-[#0E2338] disabled:opacity-60 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <span>Verify &amp; Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
              <div className="flex items-center justify-between text-xs font-semibold pt-1">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => { setStep('email'); setError(null); setNotice(null); }}
                  className="text-[#526277] hover:text-[#17324F]"
                >
                  Change email
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleResend}
                  className="text-[#16877F] hover:underline"
                >
                  Resend code
                </button>
              </div>
            </form>
          )}

          {!session?.token && devIdentities && (
            <div className="pt-5 border-t border-slate-200 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-800">
                Developer Quick Login
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                <select
                  aria-label="Developer role"
                  value={devRole}
                  onChange={(e) => {
                    const nextRole = e.target.value;
                    setDevRole(nextRole);
                    const list = nextRole === 'ngo' ? devIdentities.ngos : devIdentities.volunteers;
                    setDevId(list[0]?.id || '');
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-[#17324F]"
                >
                  <option value="volunteer">Volunteer</option>
                  <option value="ngo">NGO</option>
                </select>
                <select
                  aria-label="Developer account"
                  value={devId}
                  onChange={(e) => setDevId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm text-[#17324F]"
                >
                  {(devRole === 'ngo' ? devIdentities.ngos : devIdentities.volunteers).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.id})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isLoading || !devId}
                  onClick={handleDevLogin}
                  className="w-full min-h-[42px] px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition"
                >
                  Quick Sign In
                </button>
              </div>
            </div>
          )}
          {!session?.token && (
            <p className="text-center text-xs text-[#526277]">
              New to SETU?{' '}
              <Link to="/signup" className="font-bold text-[#16877F] hover:underline">
                Create an account
              </Link>
            </p>
          )}
        </div>
      </main>

      <footer className="bg-[#17324F] border-t border-slate-800 py-6 text-xs text-slate-300 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SetuLogo variant="dark" iconSize={24} showTagline={false} />
            <span>SETU Disaster Response System • Built with Bharat 4.0</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 font-semibold text-teal-300">
            <Link to="/ngo-dashboard" className="hover:underline hover:text-white">NGO Depot</Link>
            <Link to="/volunteer-dashboard" className="hover:underline hover:text-white">Volunteer Hub</Link>
            <Link to="/dashboard" className="hover:underline hover:text-white">Coordinator Panel</Link>
            <Link to="/privacy" className="hover:underline hover:text-white">Privacy Policy</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
