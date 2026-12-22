import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { auth, googleProvider } from '../../firebase/config';
import { parseFriendlyFirebaseError } from '../../firebase/errors';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { XeliLogo } from '../common/XeliLogo';

type AuthMode = 'login' | 'register';

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(parseFriendlyFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Please enter both your email and password.');
      return;
    }
    if (mode === 'register' && displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 40) });
        try {
          await sendEmailVerification(cred.user);
          setInfo('Account created! Please check your inbox to verify your email.');
        } catch {
          // verification email optional fallback
        }
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (err) {
      setError(parseFriendlyFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative h-screen w-screen overflow-y-auto bg-[#05080D] text-[#F5F8FC] flex items-center justify-center p-4 sm:p-8">
      {/* Flowing electric blue & cyan background ribbons */}
      <svg
        className="pointer-events-none fixed inset-0 w-full h-full opacity-55"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="authGlowL" cx="18%" cy="22%" r="48%">
            <stop offset="0%" stopColor="#0A84FF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#05080D" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="authGlowR" cx="84%" cy="76%" r="50%">
            <stop offset="0%" stopColor="#00D4FF" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#05080D" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="authRibbon1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00D4FF" stopOpacity="0" />
            <stop offset="50%" stopColor="#0A84FF" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#00D4FF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="1440" height="900" fill="url(#authGlowL)" />
        <rect width="1440" height="900" fill="url(#authGlowR)" />
        <path
          d="M-120 620 C 240 420, 560 760, 960 510 C 1220 350, 1410 420, 1580 340"
          fill="none"
          stroke="url(#authRibbon1)"
          strokeWidth="2.5"
        />
        <path
          d="M-80 280 C 280 120, 620 440, 1020 220 C 1280 80, 1430 160, 1580 110"
          fill="none"
          stroke="url(#authRibbon1)"
          strokeWidth="1.5"
          opacity="0.6"
        />
      </svg>

      <div className="relative z-10 w-full max-w-[960px] grid lg:grid-cols-2 bg-[#090E16]/95 border border-white/10 rounded-3xl overflow-hidden shadow-2xl shadow-black/70">
        {/* Left brand showcase panel */}
        <div className="hidden lg:flex flex-col justify-between p-10 bg-gradient-to-br from-[#060C16] via-[#081326] to-[#05080D] border-r border-white/[0.07]">
          <div className="flex items-center gap-3">
            <XeliLogo size={42} />
            <span className="font-display text-2xl font-extrabold tracking-tight">
              <span className="text-[#00D4FF]">Xeli</span>{' '}
              <span className="text-white">Talk</span>
            </span>
          </div>

          <div className="space-y-6 my-8">
            <h1 className="font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-balance">
              Connect. <span className="text-[#00D4FF]">Chat.</span>{' '}
              <span className="text-[#F5C451]">Create.</span>
            </h1>
            <p className="text-[#9BA8BC] text-sm leading-relaxed max-w-sm">
              Real-time community servers, private direct messages, custom roles, and WebRTC voice, video, and screen sharing in a dark obsidian workspace.
            </p>
            <div className="space-y-3 pt-2 text-sm text-[#CBD5E1]">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-[#00D4FF] shrink-0" />
                <span>Instant text, announcement, and voice channels</span>
              </div>
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-[#00D4FF] shrink-0" />
                <span>Live camera calls and screen sharing via WebRTC</span>
              </div>
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-[#F5C451] shrink-0" />
                <span>Granular server roles, permissions, and moderation</span>
              </div>
            </div>
          </div>

          <div className="text-xs text-[#64748B]">
            XELI TALK · Real-Time Community Platform
          </div>
        </div>

        {/* Right authentication card */}
        <div className="p-7 sm:p-10 flex flex-col justify-center">
          <div className="flex lg:hidden items-center justify-between gap-2.5 mb-6">
            <div className="flex items-center gap-2.5">
              <XeliLogo size={34} />
              <span className="font-display text-xl font-extrabold">
                <span className="text-[#00D4FF]">Xeli</span> Talk
              </span>
            </div>
            <PWAInstallButton compact />
          </div>

          <div className="hidden lg:flex justify-end mb-4">
            <PWAInstallButton compact />
          </div>

          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-white">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="text-sm text-[#9BA8BC] mt-1">
              {mode === 'login'
                ? 'Sign in to jump back into your servers and conversations.'
                : 'Join XELI TALK and build your community space.'}
            </p>
          </div>

          {/* Primary Google Sign-In */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busy}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-gradient-to-r from-[#0A84FF] to-[#00A3FF] hover:from-[#0073E6] hover:to-[#0090E6] text-white font-semibold text-sm transition-all shadow-lg shadow-[#0A84FF]/25 disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                opacity="0.88"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                opacity="0.78"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
              />
              <path
                fill="currentColor"
                opacity="0.92"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-3 my-5">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-xs text-[#64748B]">or use email</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 p-1 bg-[#05080D] rounded-xl border border-white/[0.06] mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-[#111A27] text-white shadow-sm'
                  : 'text-[#9BA8BC] hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-[#111A27] text-white shadow-sm'
                  : 'text-[#9BA8BC] hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-2.5 text-xs text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{info}</span>
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">
                  Display Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. AlexNova"
                    maxLength={40}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white placeholder:text-[#64748B] transition-colors"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  autoComplete="email"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white placeholder:text-[#64748B] transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white placeholder:text-[#64748B] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#111A27] hover:bg-[#162233] border border-[#00D4FF]/30 text-white font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              <span>{busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}</span>
              <ArrowRight className="w-4 h-4 text-[#00D4FF]" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
