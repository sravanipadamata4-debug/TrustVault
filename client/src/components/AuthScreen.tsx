import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api';
import type { User } from '../types';

interface AuthScreenProps {
  initialMode?: 'login' | 'register';
  onAuthenticated: (user: User) => void;
  onBackToLanding?: () => void;
  notice?: string | null;
}

export function AuthScreen({
  initialMode = 'login',
  onAuthenticated,
  onBackToLanding,
  notice,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && name.trim().length < 1) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email: email.trim(), password })
          : await api.register({ name: name.trim(), email: email.trim(), password });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="vault-grid-bg min-h-screen bg-[#060a14] text-slate-100 lg:grid lg:grid-cols-12">
      {/* Left Brand / Security Panel */}
      <div className="relative hidden flex-col justify-between border-r border-slate-800/80 bg-slate-950/60 p-10 lg:col-span-5 lg:flex">
        <div>
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 transition hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" /> Back to TrustVault Home
            </button>
          )}

          <div className="mt-10 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-violet-500 to-cyan-400 shadow-lg shadow-blue-500/25">
              <ShieldCheck className="h-6 w-6 text-white" />
            </span>
            <div>
              <p className="text-lg font-bold text-white">TrustVault</p>
              <p className="text-xs text-slate-400">Zero-Trust Document Control</p>
            </div>
          </div>

          <h2 className="mt-10 text-3xl font-bold leading-tight text-white">
            Confidential documents stay protected at every layer.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Authentication runs with server-side salted scrypt password hashing and HttpOnly session
            cookies stored as SHA-256 hashes.
          </p>

          <div className="mt-8 space-y-3.5">
            {[
              'Files private by default until explicitly shared',
              'Server-enforced View-Only vs. Download permissions',
              'Instant revocation across IDs and share links',
              'Immutable, hash-chained security audit trail',
            ].map((point) => (
              <div key={point} className="flex items-center gap-3 text-sm text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-cyan-400" />
                <span>{point}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-400">
          Every login and document access event is recorded in the append-only audit ledger.
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="flex min-h-screen flex-col justify-center px-4 py-10 sm:px-6 lg:col-span-7 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-white lg:hidden"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
            </button>
          )}

          <div className="glass-card animate-fade-slide rounded-2xl p-6 sm:p-8">
            <div className="flex items-center gap-3 lg:hidden">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-violet-500 to-cyan-400">
                <ShieldCheck className="h-5 w-5 text-white" />
              </span>
              <span className="text-lg font-bold text-white">TrustVault</span>
            </div>

            <h1 className="mt-4 text-2xl font-bold text-white lg:mt-0">
              {mode === 'login' ? 'Sign in to your vault' : 'Create your TrustVault account'}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {mode === 'login'
                ? 'Access your encrypted documents, shares, and audit trail.'
                : 'New accounts start with standard user permissions.'}
            </p>

            {/* Mode Switcher */}
            <div className="mt-6 grid grid-cols-2 rounded-xl border border-slate-800 bg-slate-950/70 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'login'
                    ? 'bg-blue-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'register'
                    ? 'bg-blue-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            {notice && (
              <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs font-medium text-cyan-200">
                <Lock className="h-4 w-4 shrink-0 text-cyan-400" />
                <span>{notice}</span>
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-medium text-rose-200">
                {error}
              </div>
            )}

            <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alice Sharma"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Password {mode === 'register' && <span className="text-slate-500">(min 8 characters)</span>}
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 py-2.5 pl-3.5 pr-10 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:text-white"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-gradient-to-r from-blue-600 via-violet-600 to-cyan-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:brightness-110 disabled:opacity-55"
              >
                {loading
                  ? mode === 'login'
                    ? 'Verifying credentials...'
                    : 'Creating account...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
