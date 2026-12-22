import { useState } from 'react';
import {
  Crosshair,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  MailCheck,
  UserPlus,
} from 'lucide-react';
import { supabase } from '../config/supabase';
import { createPlayerProfile } from '../lib/multiplayer';
import type { PlayerProfile } from '../game/types';

interface AuthScreenProps {
  mode: 'auth' | 'profile-setup';
  userId?: string;
  schemaMissing?: boolean;
  onAuthenticated: () => void;
  onProfileCreated: (profile: PlayerProfile) => void;
  onOpenSetup: () => void;
  onStartPractice: () => void;
  onSignOut: () => void;
}

function formatAuthError(message: string): {
  text: string;
  needsConfirm: boolean;
  invalidCreds: boolean;
} {
  const lower = message.toLowerCase();
  if (lower.includes('email not confirmed')) {
    return {
      text: 'Your email is not confirmed yet. Click the link in your inbox (check spam) or click "Resend confirmation email" below.',
      needsConfirm: true,
      invalidCreds: false,
    };
  }
  if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials')) {
    return {
      text: 'Incorrect email or password. If you just signed up, make sure there are no typos in your password and confirm your email first (or turn off "Confirm email" in Supabase Auth).',
      needsConfirm: false,
      invalidCreds: true,
    };
  }
  if (lower.includes('user already registered')) {
    return {
      text: 'An account with this email already exists. Switch to Sign In or use "Forgot password?".',
      needsConfirm: false,
      invalidCreds: false,
    };
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return {
      text: 'Too many attempts right now. Please wait a minute and try again.',
      needsConfirm: false,
      invalidCreds: false,
    };
  }
  return { text: message, needsConfirm: false, invalidCreds: false };
}

export function AuthScreen({
  mode,
  userId,
  schemaMissing = false,
  onAuthenticated,
  onProfileCreated,
  onOpenSetup,
  onStartPractice,
  onSignOut,
}: AuthScreenProps) {
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [showResend, setShowResend] = useState(false);
  const [showResetHint, setShowResetHint] = useState(false);

  const normalizedEmail = email.trim().toLowerCase();

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setShowResend(false);
    setShowResetHint(false);

    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (authTab === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match. Re-enter both fields carefully.');
      return;
    }

    setBusy(true);
    try {
      if (authTab === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
          },
        });
        if (err) {
          const parsed = formatAuthError(err.message);
          setError(parsed.text);
          setShowResend(parsed.needsConfirm);
          setShowResetHint(parsed.invalidCreds);
        } else if (data.session) {
          onAuthenticated();
        } else if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setInfo(
            'This email is already registered. Switch to Sign In with your existing password, or use "Forgot password?" to set a new one.'
          );
          setAuthTab('login');
          setShowResetHint(true);
        } else {
          setInfo(
            'Account created! Check your email inbox (and spam folder) to confirm your account before signing in — or turn off "Confirm email" in Supabase Auth → Providers → Email for instant login.'
          );
          setShowResend(true);
          setAuthTab('login');
        }
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (err) {
          const parsed = formatAuthError(err.message);
          setError(parsed.text);
          setShowResend(parsed.needsConfirm);
          setShowResetHint(parsed.invalidCreds);
        } else {
          onAuthenticated();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setError('Enter your email address first.');
      return;
    }
    setResendBusy(true);
    setError(null);
    try {
      const { error: err } = await supabase.auth.resend({
        type: 'signup',
        email: normalizedEmail,
        options: { emailRedirectTo: window.location.origin },
      });
      if (err) {
        setError(formatAuthError(err.message).text);
      } else {
        setInfo(`Confirmation email sent to ${normalizedEmail}. Check inbox and spam.`);
      }
    } finally {
      setResendBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setError('Type your email address above, then click "Forgot password?".');
      return;
    }
    setResetBusy(true);
    setError(null);
    try {
      const { error: err } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: window.location.origin,
      });
      if (err) {
        setError(formatAuthError(err.message).text);
      } else {
        setInfo(`Password reset link sent to ${normalizedEmail}. Check inbox and spam.`);
      }
    } finally {
      setResetBusy(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    setError(null);
    setBusy(true);
    try {
      const res = await createPlayerProfile(userId, username);
      if (res.profile) {
        onProfileCreated(res.profile);
      } else {
        setError(res.error || 'Could not create player profile.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-center bg-gradient-to-t from-[#0b0e14]/92 via-[#0b0e14]/55 to-[#0b0e14]/70 p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="inline-flex items-center gap-2 text-amber-400">
            <Crosshair className="h-6 w-6" />
            <span className="font-display text-3xl font-bold tracking-wider text-white sm:text-4xl">
              APEX STRIKE
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-300">
            Tactical Arena · 2v2 · 4v4 · Free-For-All
          </p>
        </div>

        <div className="hud-panel-strong rounded-xl p-6 shadow-2xl">
          {mode === 'auth' ? (
            <>
              <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-white/5 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setError(null);
                    setInfo(null);
                    setShowResend(false);
                    setShowResetHint(false);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    authTab === 'login'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signup');
                    setError(null);
                    setInfo(null);
                    setShowResend(false);
                    setShowResetHint(false);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    authTab === 'signup'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Sign Up
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="player@squad.com"
                    autoComplete="email"
                    className="hud-input w-full rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
                    required
                  />
                </div>
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-300">
                      Password
                    </label>
                    {authTab === 'login' && (
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        disabled={resetBusy}
                        className="text-[11px] font-medium text-amber-300/90 hover:text-amber-200 whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        {resetBusy ? 'Sending...' : 'Forgot password?'}
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                      className="hud-input w-full rounded-lg py-2.5 pl-3.5 pr-10 text-sm text-white placeholder:text-slate-500"
                      required
                      minLength={6}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-white"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {authTab === 'signup' && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-300">
                      Confirm Password
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      className="hud-input w-full rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
                      required
                      minLength={6}
                    />
                  </div>
                )}

                {error && (
                  <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 leading-relaxed">
                    {error}
                  </p>
                )}
                {info && (
                  <p className="rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100 leading-relaxed">
                    {info}
                  </p>
                )}

                {(showResend || showResetHint) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {showResend && (
                      <button
                        type="button"
                        onClick={handleResendConfirmation}
                        disabled={resendBusy}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <MailCheck className="h-3.5 w-3.5" />
                        {resendBusy ? 'Sending...' : 'Resend confirmation email'}
                      </button>
                    )}
                    {showResetHint && authTab === 'login' && (
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        disabled={resetBusy}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        {resetBusy ? 'Sending...' : 'Send password reset link'}
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 font-display text-sm font-semibold tracking-wide text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {authTab === 'login' ? 'Enter Lobby' : 'Create Account'}
                </button>
              </form>
            </>
          ) : (
            <form onSubmit={handleProfileSubmit} className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Choose Your Gamertag
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  A unique 6-character Friend Code will be generated automatically so friends can add you.
                </p>
              </div>

              {schemaMissing && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                  Supabase tables are not initialized yet. Open Setup Guide and run the SQL script once in your Supabase SQL Editor.
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Username
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Viper_07"
                  maxLength={18}
                  className="hud-input w-full rounded-lg px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
                  required
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  3–18 characters · letters, numbers, and underscore only
                </p>
              </div>

              {error && (
                <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {error}
                </p>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={busy}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 font-display text-sm font-semibold tracking-wide text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Profile
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="rounded-lg border border-white/15 px-3.5 py-2.5 text-xs font-medium text-slate-300 whitespace-nowrap shrink-0 transition-colors hover:bg-white/10"
                >
                  Sign Out
                </button>
              </div>
            </form>
          )}

          <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={onStartPractice}
              className="flex items-center gap-1.5 text-xs font-medium text-amber-300 whitespace-nowrap shrink-0 transition-colors hover:text-amber-200"
            >
              <Crosshair className="h-3.5 w-3.5" />
              Play Firing Range
            </button>
            <button
              type="button"
              onClick={onOpenSetup}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap shrink-0 transition-colors hover:text-white"
            >
              <Database className="h-3.5 w-3.5" />
              Setup & SQL Guide
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
