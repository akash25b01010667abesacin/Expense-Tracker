import { useState } from 'react';
import { ArrowRight, Database, KeyRound, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const {
    login,
    register,
    forgotPassword,
    completePasswordRecovery,
    loginDemo,
    isRecoveryMode,
    supabaseStatus,
  } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currency, setCurrency] = useState<'INR' | 'USD' | 'EUR' | 'GBP'>('INR');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (isRecoveryMode) {
        const res = await completePasswordRecovery(password);
        setNotice(res.message);
        setPassword('');
        setMode('login');
      } else if (mode === 'login') {
        await login(email, password);
      } else if (mode === 'register') {
        const res = await register(fullName, email, password, currency);
        if (res.requiresEmailConfirmation) {
          setNotice(res.message || 'Check your email to confirm your Supabase account.');
          setMode('login');
          setPassword('');
        }
      } else {
        const res = await forgotPassword(email, password);
        setNotice(res.message);
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await loginDemo();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign into demo account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-10">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12">
        {/* Left Brand & Fintech Overview */}
        <div className="flex flex-col justify-between bg-slate-900 p-8 text-white lg:col-span-6 lg:p-10">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-lg font-bold tracking-tight text-white">
                FinLedger Smart Finance
              </span>
              {supabaseStatus.configured && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                  <Database className="h-3 w-3" />
                  Supabase Connected
                </span>
              )}
            </div>
            <h1 className="mt-6 text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
              Intelligent personal expense tracking, budget alerts, and ML forecasting.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Sign in with your Supabase account to save user credentials, profile preferences, transactions, budgets, and savings goals directly in your Supabase project.
            </p>
          </div>

          <div className="mt-8 space-y-4 border-t border-slate-800 pt-6 text-xs text-slate-300">
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
              <div>
                <div className="font-semibold text-white">Supabase Auth &amp; Row-Level Security</div>
                <div className="text-slate-400">
                  Every user account is stored in Supabase Auth with per-user PostgreSQL RLS policies.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <KeyRound className="h-4 w-4 shrink-0 text-blue-400 mt-0.5" />
              <div>
                <div className="font-semibold text-white">50/75/85/100% Smart Budget Monitoring</div>
                <div className="text-slate-400">
                  Automatic refund deduction, income exclusion, and duplicate-safe alert logs.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Auth Form */}
        <div className="p-8 lg:col-span-6 lg:p-10 flex flex-col justify-center">
          {!isRecoveryMode && (
            <div className="mb-6 flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
              {[
                { id: 'login', label: 'Sign In' },
                { id: 'register', label: 'Create Account' },
                { id: 'forgot', label: 'Reset Password' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setMode(t.id as typeof mode);
                    setError(null);
                    setNotice(null);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          <h2 className="text-xl font-bold text-slate-900">
            {isRecoveryMode
              ? 'Choose a new password'
              : mode === 'login'
                ? 'Sign in to your account'
                : mode === 'register'
                  ? 'Create your FinLedger account'
                  : 'Reset your password'}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {isRecoveryMode
              ? 'Enter your new password to complete Supabase password recovery.'
              : mode === 'login'
                ? 'Authenticates securely against your Supabase project.'
                : mode === 'register'
                  ? 'Registers your account in Supabase Auth and prepares your private ledger.'
                  : supabaseStatus.configured
                    ? 'Enter your email and Supabase will send a secure password reset link.'
                    : 'Enter your registered email and choose a new password.'}
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {notice && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {!isRecoveryMode && mode === 'register' && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-xs sm:col-span-2">
                  <span className="font-medium text-slate-700">Full Name</span>
                  <div className="relative mt-1">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Currency</span>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as typeof currency)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </label>
              </div>
            )}

            {!isRecoveryMode && (
              <label className="block text-xs">
                <span className="font-medium text-slate-700">Email Address</span>
                <div className="relative mt-1">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </label>
            )}

            {(isRecoveryMode || mode !== 'forgot' || !supabaseStatus.configured) && (
              <label className="block text-xs">
                <span className="font-medium text-slate-700">
                  {isRecoveryMode || mode === 'forgot'
                    ? 'New Password (min 6 characters)'
                    : 'Password'}
                </span>
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </label>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {loading
                ? 'Please wait...'
                : isRecoveryMode
                  ? 'Save New Password'
                  : mode === 'login'
                    ? 'Sign In'
                    : mode === 'register'
                      ? 'Create Supabase Account'
                      : supabaseStatus.configured
                        ? 'Send Password Reset Email'
                        : 'Update Password'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-5">
            <button
              type="button"
              onClick={handleDemo}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
            >
              Continue with Sample Portfolio Account (592 Transactions)
            </button>
            <p className="mt-2 text-center text-[11px] text-slate-500">
              Explores 12 months of realistic 2026 banking transactions locally without creating a Supabase account.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
