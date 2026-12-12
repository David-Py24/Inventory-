import React, { useEffect, useState } from 'react';
import { Cloud, Eye, EyeOff, HardDrive, Mail, Moon, ShieldCheck, Sun, UserPlus } from 'lucide-react';
import { UserRole } from '../types';
import { isWebRuntime, type AuthMode } from '../api/client';
import { BrandLogo } from '../components/BrandLogo';
import './AuthPage.css';

interface AuthPageProps {
  storeName: string;
  workspaceSubtitle: string;
  initialAuthMode?: AuthMode;
  isOnline?: boolean;
  localSetupRequired?: boolean;
  localAccountsEnabled?: boolean;
  legacyDataAvailable?: boolean;
  onOpenLanding?: () => void;
  onLocalSetup: (payload: {
    name: string; username: string; email?: string; password: string; legacyChoice: 'assign' | 'fresh';
  }) => Promise<{ ok: boolean; error?: string; recoveryKey?: string }>;
  onCompleteLocalSetup: () => Promise<void>;
  onLocalRecover: (payload: { identifier: string; recoveryKey: string; newPassword: string }) => Promise<{ ok: boolean; error?: string; recoveryKey?: string }>;
  onLogin: (
    identifier: string,
    password: string,
    mode: AuthMode,
    syncFromCloud: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  onSignUp: (payload: {
    name: string;
    username?: string;
    email?: string;
    password: string;
    role: UserRole;
    department: string;
    mode: AuthMode;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  storeName,
  workspaceSubtitle,
  initialAuthMode = 'offline',
  isOnline = true,
  localSetupRequired = false,
  localAccountsEnabled = false,
  legacyDataAvailable = false,
  onOpenLanding,
  onLocalSetup,
  onCompleteLocalSetup,
  onLocalRecover,
  onLogin,
  onSignUp,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [formTheme, setFormTheme] = useState<'dark' | 'light'>('dark');
  const [authMode, setAuthMode] = useState<AuthMode>(isWebRuntime ? 'online' : initialAuthMode);
  const [syncFromCloud, setSyncFromCloud] = useState(false);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [department, setDepartment] = useState('Operations');
  const [role, setRole] = useState<UserRole>('Staff');
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [legacyChoice, setLegacyChoice] = useState<'assign' | 'fresh'>('assign');
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [recoveringLocalPassword, setRecoveringLocalPassword] = useState(false);
  const [recoveryInputKey, setRecoveryInputKey] = useState('');
  const [recoveryNewPassword, setRecoveryNewPassword] = useState('');
  const [rotatedRecoveryKey, setRotatedRecoveryKey] = useState<string | null>(null);
  const isLocalFirstRun = !isWebRuntime && authMode === 'offline' && localSetupRequired;
  const canOfferSignup = isWebRuntime || authMode === 'online' || localSetupRequired;

  useEffect(() => {
    if (localSetupRequired && !isWebRuntime && authMode === 'offline') setMode('signup');
  }, [localSetupRequired, authMode]);

  useEffect(() => {
    if (!isWebRuntime && !isOnline && authMode === 'online') {
      setAuthMode('offline');
      setSyncFromCloud(false);
      setError(null);
    }
  }, [isOnline, authMode]);

  const switchMode = (nextMode: 'login' | 'signup') => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    if (recoveryKey) return;
    if (recoveringLocalPassword) {
      if (!email.trim() || !recoveryInputKey.trim() || recoveryNewPassword.length < 8) {
        setError('Enter your username/email, recovery key, and a new password of at least 8 characters.');
        return;
      }
      setSubmitting(true);
      const result = await onLocalRecover({ identifier: email.trim(), recoveryKey: recoveryInputKey.trim(), newPassword: recoveryNewPassword });
      setSubmitting(false);
      if (!result.ok) setError(result.error ?? 'Password recovery failed.');
      else if (result.recoveryKey) setRotatedRecoveryKey(result.recoveryKey);
      return;
    }

    if (authMode === 'online' && !isOnline) {
      setError('No internet connection. Cloud sign-in/sign-up is temporarily disabled.');
      return;
    }

    if (mode === 'login') {
      setSubmitting(true);
      const res = await onLogin(email.trim(), password, authMode, syncFromCloud);
      setSubmitting(false);
      if (!res.ok) {
        setError(res.error ?? 'Incorrect email address or password.');
      }
      return;
    }

    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (authMode === 'offline' && !username.trim() && !email.trim()) {
      setError('Please enter a username (or email address) for local sign-in.');
      return;
    }
    if (authMode === 'online' && !email.trim()) {
      setError('Email address is required for Online (Cloud) registration.');
      return;
    }
    if (password.length < (isLocalFirstRun ? 8 : 6)) {
      setError(`Password must be at least ${isLocalFirstRun ? 8 : 6} characters.`);
      return;
    }
    if (!agreedTerms) {
      setError('Please confirm workspace access guidelines to continue.');
      return;
    }

    setSubmitting(true);
    if (isLocalFirstRun) {
      const result = await onLocalSetup({
        name: name.trim(), username: username.trim(), email: email.trim() || undefined,
        password, legacyChoice: legacyDataAvailable ? legacyChoice : 'fresh',
      });
      setSubmitting(false);
      if (!result.ok) setError(result.error ?? 'Could not set up the local administrator.');
      else if (result.recoveryKey) setRecoveryKey(result.recoveryKey);
      return;
    }
    const res = await onSignUp({
      name: name.trim(),
      username: username.trim() || undefined,
      email: email.trim() || undefined,
      password,
      role,
      department: department.trim() || 'Operations',
      mode: authMode,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Could not create account.');
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#161813] text-[#F5F2EB] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[3fr_2fr] selection:bg-[#B89260]/30 selection:text-[#F5F2EB]">
      {/* Left Column — Full-height Title & App Logo */}
      <section className="flex flex-col justify-between bg-[#1F221B] border-b border-[#2D3227] md:border-b-0 md:border-r px-8 py-8 sm:px-14 sm:py-12 lg:px-20 lg:py-16">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-[#A5A89C]">
            <BrandLogo size="lg" surface="dark" />
            <div>
              <div className="text-[10.5px] font-medium tracking-[0.2em] uppercase text-[#7E8276]">
                {workspaceSubtitle}
              </div>
              <span className="font-serif text-[20px] font-semibold tracking-tight text-[#F5F2EB]">
                {storeName}
              </span>
            </div>
          </div>

          {canOfferSignup && !isLocalFirstRun && (
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
              className="md:hidden rounded-full border border-[#B89260]/60 px-4 py-1.5 text-[10.5px] font-medium tracking-[0.16em] uppercase text-[#E6E2D8] hover:border-[#B89260] hover:bg-[#B89260]/15 transition-colors"
            >
              {mode === 'login' ? 'Sign Up' : 'Log In'}
            </button>
          )}
        </div>

        <div className="my-10 md:my-auto max-w-[440px]">
          <div className="text-[10.5px] font-medium tracking-[0.2em] uppercase text-[#7E8276]">
            {workspaceSubtitle}
          </div>
          <h1 className="mt-3 font-serif text-[36px] sm:text-[44px] font-semibold tracking-tight text-[#F5F2EB] leading-[1.08]">
            {storeName}
          </h1>
          <p className="mt-4 text-[14px] leading-[1.7] text-[#9A9E92]">
            Access your financial ledger, live inventory tables, performance reports, and
            team administration from a single unified workspace.
          </p>

          {/* Dual Square Icon Controls */}
          <div className="mt-8 flex items-center gap-3">
            {!isLocalFirstRun && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                title="Switch to Log In"
                aria-label="Log In mode"
                className={`flex h-10 w-10 items-center justify-center border transition-colors ${
                  mode === 'login'
                    ? 'border-[#B89260] bg-[#B89260]/15 text-[#F5F2EB]'
                    : 'border-[#32372C] bg-[#1D2019] text-[#8E9285] hover:border-[#525949] hover:text-[#D7D4CA]'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
              </button>
            )}

            {canOfferSignup && !isLocalFirstRun && (
              <button
                type="button"
                onClick={() => switchMode('signup')}
                title="Switch to Sign Up"
                aria-label="Sign Up mode"
                className={`flex h-10 w-10 items-center justify-center border transition-colors ${
                  mode === 'signup'
                    ? 'border-[#B89260] bg-[#B89260]/15 text-[#F5F2EB]'
                    : 'border-[#32372C] bg-[#1D2019] text-[#8E9285] hover:border-[#525949] hover:text-[#D7D4CA]'
                }`}
              >
                <UserPlus className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-[10px] tracking-[0.16em] uppercase text-[#6D7265]">
          <span>Account Access</span>
          <span>{isWebRuntime ? 'Web Workspace' : 'Local Workspace'}</span>
          {onOpenLanding && (
            <button
              type="button"
              onClick={onOpenLanding}
              className="text-[#C6A270] hover:text-[#F5F2EB] transition-colors tracking-[0.16em] uppercase"
            >
              Overview &amp; Docs ↗
            </button>
          )}
        </div>
      </section>

      {/* Right Column — Full-height Sign-in / Sign-up Form */}
      <main className="auth-form-panel flex flex-col justify-between bg-[#161813] px-5 py-8 sm:px-8 sm:py-12 lg:px-10 lg:py-16" data-theme={formTheme}>
        <div className="flex items-center justify-between gap-3 md:justify-end">
          <button
            type="button"
            onClick={() => setFormTheme((current) => current === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch form to ${formTheme === 'dark' ? 'light' : 'dark'} theme`}
            aria-pressed={formTheme === 'light'}
            className="inline-flex items-center gap-2 rounded-full border border-[#B89260]/60 px-3 py-1.5 text-[10.5px] font-medium tracking-[0.12em] uppercase text-[#E6E2D8] hover:border-[#B89260] hover:bg-[#B89260]/15 transition-colors"
          >
            {formTheme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {formTheme === 'dark' ? 'Light' : 'Dark'}
          </button>
          {canOfferSignup && !isLocalFirstRun && (
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
              className="rounded-full border border-[#B89260]/60 px-4 py-1.5 text-[10.5px] font-medium tracking-[0.16em] uppercase text-[#E6E2D8] hover:border-[#B89260] hover:bg-[#B89260]/15 transition-colors"
            >
              {mode === 'login' ? 'Sign Up' : 'Log In'}
            </button>
          )}
        </div>

        <div className="w-full max-w-[440px] mx-auto my-auto py-4">
          {/* Right Column Form Content */}
          <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-medium tracking-[0.18em] uppercase text-[#7E8276]">
                  {isLocalFirstRun
                    ? 'Create local administrator'
                    : mode === 'login'
                    ? `Log in to ${storeName}`
                    : `Sign me up for ${storeName}`}
                </span>
              </div>

              {/* Electron desktop can work offline; browser sessions use the online service. */}
              <div className="mt-4">
                {localAccountsEnabled ? (
                  <div className="border border-[#2D3227] bg-[#1D2019] px-3 py-2 text-[11px] text-[#B8B6AC]">
                    <span className="inline-flex items-center gap-2"><HardDrive className="h-3 w-3" /> Private local workspace · Offline</span>
                  </div>
                ) : isWebRuntime ? (
                  <div className="border border-[#2D3227] bg-[#1D2019] px-3 py-2 text-[11px] text-[#B8B6AC]">
                    <span className="inline-flex items-center gap-2">
                      <Cloud className="h-3 w-3" /> Web workspace · Online
                    </span>
                  </div>
                ) : (
                <div
                  role="group"
                  aria-label="Connection mode"
                  className="grid grid-cols-2 border border-[#2D3227] bg-[#1D2019] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('offline');
                      setSyncFromCloud(false);
                      setError(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium tracking-[0.06em] transition-colors ${
                      authMode === 'offline'
                        ? 'bg-[#2C3327] text-[#F5F2EB]'
                        : 'text-[#8E9285] hover:text-[#D7D4CA]'
                    }`}
                  >
                    <HardDrive className="h-3 w-3" />
                    <span>Offline (Local)</span>
                  </button>
                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() => {
                      if (!isOnline) return;
                      setAuthMode('online');
                      setError(null);
                    }}
                    title={!isOnline ? 'No internet connection. Cloud mode disabled.' : undefined}
                    className={`flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium tracking-[0.06em] transition-colors ${
                      !isOnline
                        ? 'opacity-40 cursor-not-allowed text-[#6B7064]'
                        : authMode === 'online'
                          ? 'bg-[#B89260]/25 text-[#F5F2EB]'
                          : 'text-[#8E9285] hover:text-[#D7D4CA]'
                    }`}
                  >
                    <Cloud className="h-3 w-3" />
                    <span>Online (Cloud)</span>
                  </button>
                </div>
                )}
                <p className="mt-1.5 text-[11px] text-[#7E8276]">
                  {isWebRuntime
                    ? 'Sign-in and store data use the online service.'
                    : authMode === 'offline'
                    ? 'Saved on this computer. Works without internet.'
                    : 'Connects to your online store account and supports cloud backups.'}
                </p>
                {!isOnline && (
                  <p className="mt-1.5 text-[11px] text-[#F1B8B3]">
                    You are offline. Online sign-in is unavailable until you reconnect.
                  </p>
                )}

                {authMode === 'online' && mode === 'login' && !isWebRuntime && (
                  <label className="mt-2 flex items-center gap-2 text-[11.5px] text-[#B8B6AC] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={syncFromCloud}
                      onChange={(e) => setSyncFromCloud(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#B89260]"
                    />
                    <span>Update with my latest online data when signing in</span>
                  </label>
                )}
              </div>

              {isLocalFirstRun && !recoveryKey && (
                <p className="mt-4 border border-[#3B4034] bg-[#1D2019] px-3 py-2 text-[11.5px] leading-relaxed text-[#B8B6AC]">
                  Set up the primary store owner account. This password is saved on this computer and is separate from any online login.
                </p>
              )}

              {error && (
                <div
                  role="alert"
                  className="mt-4 border border-[#7A3832] bg-[#2D1A18] px-3 py-2 text-[12px] text-[#F1B8B3]"
                >
                  {error}
                </div>
              )}

              {recoveryKey || rotatedRecoveryKey ? (
                <div className="mt-6 space-y-5" role="status">
                  <h2 className="text-[15px] font-medium text-[#F5F2EB]">Save your recovery key</h2>
                  <p className="text-[12px] leading-relaxed text-[#B8B6AC]">This key is shown once. Keep it somewhere private; it can reset this account's password if you forget it.</p>
                  <code className="block select-all break-all border border-[#3B4034] bg-[#1D2019] p-4 text-center text-[16px] tracking-[0.12em] text-[#E6E2D8]">{recoveryKey ?? rotatedRecoveryKey}</code>
                  <button type="button" onClick={() => void navigator.clipboard?.writeText(recoveryKey ?? rotatedRecoveryKey ?? '')} className="text-[11.5px] text-[#B89260] hover:text-[#E6E2D8]">Copy recovery key</button>
                  {recoveryKey ? (
                    <button type="button" onClick={() => void onCompleteLocalSetup()} className="block rounded-full border border-[#B89260] px-7 py-2.5 text-[10.5px] font-semibold tracking-[0.16em] uppercase text-[#F5F2EB] hover:bg-[#B89260] hover:text-[#161813]">I saved it — continue</button>
                  ) : (
                    <button type="button" onClick={() => { setRotatedRecoveryKey(null); setRecoveringLocalPassword(false); setError(null); }} className="block text-[11.5px] text-[#8E9285] underline">Return to sign in</button>
                  )}
                </div>
              ) : recoveringLocalPassword ? (
                <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                  <p className="text-[12px] leading-relaxed text-[#B8B6AC]">Enter your one-time recovery key and choose a new password. A replacement recovery key will be shown once.</p>
                  <input type="text" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Username or Email" autoComplete="username" className="w-full border-0 border-b border-[#34392E] bg-transparent pb-2.5 pt-1 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064]" />
                  <input type="text" required value={recoveryInputKey} onChange={(event) => setRecoveryInputKey(event.target.value)} placeholder="Recovery key" autoComplete="off" className="w-full border-0 border-b border-[#34392E] bg-transparent pb-2.5 pt-1 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064]" />
                  <input type="password" required minLength={8} value={recoveryNewPassword} onChange={(event) => setRecoveryNewPassword(event.target.value)} placeholder="New password (8+ characters)" autoComplete="new-password" className="w-full border-0 border-b border-[#34392E] bg-transparent pb-2.5 pt-1 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064]" />
                  <div className="flex items-center gap-4">
                    <button type="submit" disabled={submitting} className="rounded-full border border-[#B89260] px-7 py-2.5 text-[10.5px] font-semibold tracking-[0.16em] uppercase text-[#F5F2EB]">{submitting ? 'Resetting…' : 'Reset password'}</button>
                    <button type="button" onClick={() => { setRecoveringLocalPassword(false); setError(null); }} className="text-[11.5px] text-[#8E9285] underline">Cancel</button>
                  </div>
                </form>
              ) : <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                {mode === 'signup' && (
                  <>
                    <div>
                      <label htmlFor="auth-name" className="sr-only">
                        Full Name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Full Name"
                        className="w-full border-0 border-b border-[#34392E] bg-transparent pb-2.5 pt-1 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064] focus:border-[#B89260] focus:outline-none transition-colors"
                      />
                    </div>

                    <div>
                      <label htmlFor="auth-username" className="sr-only">
                        Username
                      </label>
                      <input
                        id="auth-username"
                        type="text"
                        required={authMode === 'offline'}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={
                          authMode === 'offline' ? 'Username' : 'Username (optional)'
                        }
                        className="w-full border-0 border-b border-[#34392E] bg-transparent pb-2.5 pt-1 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064] focus:border-[#B89260] focus:outline-none transition-colors"
                      />
                    </div>
                  </>
                )}

                {isLocalFirstRun && legacyDataAvailable && (
                  <fieldset className="space-y-3 border border-[#2D3227] p-3">
                    <legend className="px-1 text-[10.5px] font-medium tracking-[0.12em] uppercase text-[#9A9E92]">Existing workspace data found</legend>
                    <label className="flex gap-2 text-[11.5px] leading-relaxed text-[#B8B6AC]">
                      <input type="radio" name="legacy-choice" checked={legacyChoice === 'assign'} onChange={() => setLegacyChoice('assign')} className="mt-0.5 accent-[#B89260]" />
                      <span>Use the existing workspace for this administrator.</span>
                    </label>
                    <label className="flex gap-2 text-[11.5px] leading-relaxed text-[#B8B6AC]">
                      <input type="radio" name="legacy-choice" checked={legacyChoice === 'fresh'} onChange={() => setLegacyChoice('fresh')} className="mt-0.5 accent-[#B89260]" />
                      <span>Start with an empty workspace; keep the old data in a backup for later export.</span>
                    </label>
                  </fieldset>
                )}

                <div className="relative">
                  <label htmlFor="auth-email" className="sr-only">
                    {mode === 'login' ? 'Username or Email' : 'Email Address'}
                  </label>
                  <input
                    id="auth-email"
                    type={mode === 'login' ? 'text' : 'email'}
                    required={mode === 'login' || authMode === 'online'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={
                      mode === 'login'
                        ? authMode === 'offline'
                          ? 'Username or Email'
                          : 'Email or Username'
                        : authMode === 'offline'
                          ? 'Email Address (optional)'
                          : 'Email Address'
                    }
                    className="w-full border-0 border-b border-[#34392E] bg-transparent pb-2.5 pt-1 pr-7 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064] focus:border-[#B89260] focus:outline-none transition-colors"
                  />
                  <Mail
                    className="pointer-events-none absolute right-0.5 top-2 h-3.5 w-3.5 text-[#6B7064]"
                    aria-hidden="true"
                  />
                </div>

                <div className="relative">
                  <label htmlFor="auth-password" className="sr-only">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'signup' ? (isLocalFirstRun ? 8 : 6) : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? `Password (min ${isLocalFirstRun ? 8 : 6} chars)` : 'Password'}
                    className="w-full border-0 border-b border-[#34392E] bg-transparent pb-2.5 pt-1 pr-7 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064] focus:border-[#B89260] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-1.5 p-0.5 text-[#6B7064] hover:text-[#D7D4CA] transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {mode === 'signup' && !isLocalFirstRun && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="auth-role" className="sr-only">
                        Role
                      </label>
                      {isWebRuntime ? (
                        <p className="border-b border-[#34392E] py-2 text-[11px] text-[#8E9285]">
                          New web accounts are registered in the online workspace.
                        </p>
                      ) : (
                        <select
                          id="auth-role"
                          value={role}
                          onChange={(e) => setRole(e.target.value as UserRole)}
                          className="w-full border-0 border-b border-[#34392E] bg-[#161813] pb-2.5 pt-1 text-[13.5px] text-[#F5F2EB] focus:border-[#B89260] focus:outline-none transition-colors"
                        >
                          <option value="Staff">Staff</option>
                          <option value="Manager">Manager</option>
                          <option value="Admin">Admin</option>
                        </select>
                      )}
                    </div>

                    <div>
                      <label htmlFor="auth-dept" className="sr-only">
                        Department
                      </label>
                      <input
                        id="auth-dept"
                        type="text"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder="Department"
                        className="w-full border-0 border-b border-[#34392E] bg-transparent pb-2.5 pt-1 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064] focus:border-[#B89260] focus:outline-none transition-colors"
                      />
                    </div>
                  </div>
                )}

                {mode === 'signup' && !isLocalFirstRun && (
                  <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => setAgreedTerms(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#B89260] cursor-pointer"
                    />
                    <span className="text-[11.5px] text-[#8E9285]">
                      I agree to the{' '}
                      <span className="text-[#D7D4CA]">Workspace Terms & Access Policy</span>
                    </span>
                  </label>
                )}

                <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="submit"
                    className="rounded-full border border-[#B89260] px-7 py-2.5 text-[10.5px] font-semibold tracking-[0.16em] uppercase text-[#F5F2EB] hover:bg-[#B89260] hover:text-[#161813] transition-colors"
                  >
                    {isLocalFirstRun ? 'Create Administrator' : mode === 'login' ? 'Log In' : 'Create Account'}
                  </button>

                  {canOfferSignup && !isLocalFirstRun && <button
                    type="button"
                    onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
                    className="text-[11.5px] text-[#8E9285] hover:text-[#E6E2D8] transition-colors"
                  >
                    {mode === 'login' ? 'Create an account →' : 'Already registered? Log in →'}
                  </button>}
                </div>
              </form>}
              {localAccountsEnabled && authMode === 'offline' && mode === 'login' && !localSetupRequired && !recoveringLocalPassword && (
                <button type="button" onClick={() => { setRecoveringLocalPassword(true); setError(null); }} className="mt-4 text-[11.5px] text-[#8E9285] underline hover:text-[#E6E2D8]">Forgot local password? Use recovery key</button>
              )}
          </div>
        </div>

        <div className="flex items-center justify-end">
          <span className="font-serif text-[13px] tracking-normal text-[#7E8276]">
            {storeName}.
          </span>
        </div>
      </main>
    </div>
  );
};
