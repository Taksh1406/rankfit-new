import React, {useState} from 'react';
import type {User} from 'firebase/auth';
import {ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldCheck} from 'lucide-react';
import type {AuthActionResult} from '../hooks/useRankFit';

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthGate({
  user,
  onSignInWithGoogle,
  onSignInWithEmail,
  onCreateAccount,
  onSendPasswordReset,
  onLinkOrSetPassword,
  onSkipPasswordSetup,
  onSignOut,
}: {
  user: User | null;
  onSignInWithGoogle: () => Promise<AuthActionResult>;
  onSignInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  onCreateAccount: (email: string, password: string, displayName?: string) => Promise<AuthActionResult>;
  onSendPasswordReset: (email: string) => Promise<AuthActionResult>;
  onLinkOrSetPassword: (password: string) => Promise<AuthActionResult>;
  onSkipPasswordSetup: () => void;
  onSignOut: () => Promise<void>;
}) {
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Step 2: Signed in via Google, prompt user to create their own RankFit password
  if (user) {
    const handleSetPassword = async (e: React.FormEvent) => {
      e.preventDefault();
      setError('');
      setNotice('');
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setBusy(true);
      const res = await onLinkOrSetPassword(password);
      setBusy(false);
      if (!res.ok && res.error) {
        setError(res.error);
      } else if (res.message) {
        setNotice(res.message);
      }
    };

    return (
      <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-4 pt-safe pb-safe">
        <div className="w-full max-w-[440px] rounded-3xl bg-surface border border-line shadow-xl overflow-hidden animate-rf-view">
          <div className="bg-ink text-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-display text-2xl font-extrabold tracking-tight text-volt">
                RankFit
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/75">
                <ShieldCheck className="w-4 h-4 text-volt" /> Account setup
              </span>
            </div>

            <div className="flex items-center gap-3 pt-1">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border-2 border-volt shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-volt text-ink font-display text-lg font-extrabold flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-base font-bold text-white truncate">
                  Welcome{user.displayName ? `, ${user.displayName.split(' ')[0]}` : ''}!
                </p>
                <p className="text-xs text-white/70 truncate">{user.email}</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSetPassword} className="p-6 space-y-4">
            <div>
              <h1 className="font-display text-xl font-extrabold text-ink">
                Create your RankFit password
              </h1>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Link a password to your Gmail account so you can sign in with either Google or your email and password anytime.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="setup-password" className="block text-xs font-semibold text-ink-muted mb-1">
                  New password (8+ characters)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="setup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full h-11 rounded-xl bg-canvas border border-line pl-10 pr-11 text-sm text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="setup-password-confirm" className="block text-xs font-semibold text-ink-muted mb-1">
                  Confirm password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="setup-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Repeat your password"
                    className="w-full h-11 rounded-xl bg-canvas border border-line pl-10 pr-4 text-sm text-ink"
                  />
                </div>
              </div>
            </div>

            {error && (
              <p className="text-xs font-medium text-coral bg-[#FFF3F0] border border-coral/25 rounded-xl px-3 py-2.5 leading-relaxed">
                {error}
              </p>
            )}
            {notice && (
              <p className="text-xs font-medium text-emerald bg-[#ECFDF5] border border-emerald/25 rounded-xl px-3 py-2.5 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl bg-volt hover:bg-volt-hover text-ink font-extrabold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
            >
              {busy ? 'Saving password…' : 'Save password & continue'}
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={onSkipPasswordSetup}
                className="text-xs font-semibold text-ink-muted hover:text-ink underline underline-offset-2"
              >
                Skip for now
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="text-xs font-semibold text-ink-subtle hover:text-coral"
              >
                Use another account
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Step 1: First-time Sign In / Create Account gate
  const handleGoogle = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    const res = await onSignInWithGoogle();
    setBusy(false);
    if (!res.ok && res.error) setError(res.error);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (mode === 'signup') {
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setBusy(true);
      const res = await onCreateAccount(email, password, displayName);
      setBusy(false);
      if (!res.ok && res.error) setError(res.error);
      else if (res.message) setNotice(res.message);
    } else {
      setBusy(true);
      const res = await onSignInWithEmail(email, password);
      setBusy(false);
      if (!res.ok && res.error) setError(res.error);
    }
  };

  const handleReset = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    const res = await onSendPasswordReset(email);
    setBusy(false);
    if (!res.ok && res.error) setError(res.error);
    else if (res.message) setNotice(res.message);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex items-center justify-center p-4 pt-safe pb-safe">
      <div className="w-full max-w-[440px] rounded-3xl bg-surface border border-line shadow-xl overflow-hidden animate-rf-view">
        {/* Hero Brand Strip */}
        <div className="bg-ink text-white px-6 py-7 space-y-2">
          <span className="font-display text-3xl font-extrabold tracking-tight text-volt">
            RankFit
          </span>
          <h1 className="font-display text-2xl font-extrabold text-white leading-tight pt-1">
            Train, fuel, and climb your rank.
          </h1>
          <p className="text-xs text-white/70 leading-relaxed">
            Sign in with Gmail or create your personal account to sync workouts, meals, steps, and progress across every device.
          </p>
        </div>

        <div className="p-6 space-y-5">
          {/* Primary Google / Gmail Sign-In */}
          <button
            type="button"
            onClick={() => void handleGoogle()}
            disabled={busy}
            className="w-full h-12 rounded-xl bg-white border border-line hover:border-ink/40 hover:bg-canvas text-ink font-bold text-sm inline-flex items-center justify-center gap-3 transition-colors disabled:opacity-60 shadow-sm"
          >
            <GoogleMark />
            Continue with Google (Gmail)
          </button>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-line" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
              or email &amp; password
            </span>
            <div className="flex-1 h-px bg-line" />
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-canvas border border-line">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
                setNotice('');
              }}
              className={`h-9 rounded-lg text-xs font-bold transition-colors ${
                mode === 'signup' ? 'bg-ink text-volt' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Create account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError('');
                setNotice('');
              }}
              className={`h-9 rounded-lg text-xs font-bold transition-colors ${
                mode === 'signin' ? 'bg-ink text-volt' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Sign in
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold text-ink-muted mb-1">
                  Display name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  className="w-full h-11 rounded-xl bg-canvas border border-line px-3.5 text-sm text-ink"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-ink-muted mb-1">
                Email (Gmail or any email)
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full h-11 rounded-xl bg-canvas border border-line pl-10 pr-4 text-sm text-ink"
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-ink-muted mb-1">
                Password {mode === 'signup' ? '(8+ characters)' : ''}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'Create a password' : 'Enter your password'}
                  className="w-full h-11 rounded-xl bg-canvas border border-line pl-10 pr-11 text-sm text-ink"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-confirm" className="block text-xs font-semibold text-ink-muted mb-1">
                  Confirm password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Repeat your password"
                    className="w-full h-11 rounded-xl bg-canvas border border-line pl-10 pr-4 text-sm text-ink"
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs font-medium text-coral bg-[#FFF3F0] border border-coral/25 rounded-xl px-3 py-2.5 leading-relaxed">
                {error}
              </p>
            )}
            {notice && (
              <p className="text-xs font-medium text-emerald bg-[#ECFDF5] border border-emerald/25 rounded-xl px-3 py-2.5 flex items-center gap-2 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl bg-volt hover:bg-volt-hover text-ink font-extrabold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
            >
              {busy
                ? mode === 'signup'
                  ? 'Creating account…'
                  : 'Signing in…'
                : mode === 'signup'
                  ? 'Create account'
                  : 'Sign in'}
              <ArrowRight className="w-4 h-4" />
            </button>

            {mode === 'signin' && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => void handleReset()}
                  disabled={busy}
                  className="text-xs font-semibold text-ink-muted hover:text-ink underline underline-offset-2"
                >
                  Forgot password?
                </button>
              </div>
            )}
          </form>

          <p className="text-[11px] text-ink-subtle text-center leading-relaxed">
            Your passwords are secured by Firebase Authentication and never stored in app data.
          </p>
        </div>
      </div>
    </div>
  );
}
