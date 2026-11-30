import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cloud,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Mail,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { AccountSource, LandingSection, UserRole } from '../types';
import { BrandLogo } from '../components/BrandLogo';

interface AuthPageProps {
  storeName: string;
  workspaceSubtitle: string;
  onLogin: (email: string, password: string) => { ok: boolean; error?: string };
  onSignUp: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department: string;
    accountSource: AccountSource;
  }) => { ok: boolean; error?: string };
  onResetPassword?: (email: string, nextPassword: string) => { ok: boolean; error?: string };
  onOpenLanding?: (section?: LandingSection) => void;
}

const DEMO_ACCOUNTS: {
  role: UserRole;
  source: AccountSource;
  email: string;
  password: string;
}[] = [
  { role: 'Admin', source: 'Cloud', email: 'arb32433@imcc.edu.ph', password: 'admin123' },
  { role: 'Manager', source: 'Cloud', email: 'elena.vance@hearthledger.app', password: 'manager123' },
  { role: 'Staff', source: 'Local', email: 'marcus.chen@local.device', password: 'staff123' },
];

const ROLE_SUMMARIES: Record<UserRole, string> = {
  Admin: 'Full access to financial ledger, inventory, POS, settings & team accounts.',
  Manager: 'Manage inventory thresholds, view reports, and run POS checkout.',
  Staff: 'Run Sales & POS checkout and update daily stock quantities.',
};

function evaluatePasswordStrength(pw: string): {
  level: 0 | 1 | 2 | 3;
  label: string;
} {
  if (!pw) return { level: 0, label: 'Enter at least 6 characters' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 9 && /[A-Z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
  if (pw.length >= 10 && /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { level: 1, label: 'Weak' };
  if (score === 2) return { level: 2, label: 'Fair' };
  return { level: 3, label: 'Strong' };
}

export const AuthPage: React.FC<AuthPageProps> = ({
  storeName,
  workspaceSubtitle,
  onLogin,
  onSignUp,
  onResetPassword,
  onOpenLanding,
}) => {
  const [mode, setMode] = useState<'login' | 'signup' | 'recover'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [department, setDepartment] = useState('Operations');
  const [role, setRole] = useState<UserRole>('Admin');
  const [accountSource, setAccountSource] = useState<AccountSource>('Cloud');
  const [agreedTerms, setAgreedTerms] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const switchMode = (nextMode: 'login' | 'signup' | 'recover') => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
    setConfirmPassword('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === 'login') {
      const res = onLogin(email.trim(), password);
      if (!res.ok) {
        setError(res.error ?? 'Incorrect email address or password.');
      }
      return;
    }

    if (mode === 'recover') {
      if (password.length < 6) {
        setError('New password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (!onResetPassword) {
        setError('Password recovery is unavailable.');
        return;
      }
      const res = onResetPassword(email.trim(), password);
      if (!res.ok) {
        setError(res.error ?? 'No registered account matches that email.');
        return;
      }
      setMode('login');
      setConfirmPassword('');
      setPassword('');
      setNotice('Password updated. You can now log in with your new password.');
      return;
    }

    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!agreedTerms) {
      setError('Please confirm workspace access guidelines to continue.');
      return;
    }

    const res = onSignUp({
      name: name.trim(),
      email: email.trim(),
      password,
      role,
      department: department.trim() || 'Operations',
      accountSource,
    });
    if (!res.ok) {
      setError(res.error ?? 'Could not create account.');
    }
  };

  const fillDemoAccount = (demoRole: UserRole) => {
    const match = DEMO_ACCOUNTS.find((d) => d.role === demoRole);
    if (!match) return;
    setMode('login');
    setEmail(match.email);
    setPassword(match.password);
    setError(null);
    setNotice(null);
  };

  return (
    <div className="min-h-screen bg-[#1F221B] text-[#F5F2EB] flex flex-col justify-between selection:bg-[#B89260]/30 selection:text-[#F5F2EB]">
      {/* Top Minimal Header */}
      <header className="flex items-center justify-between px-6 py-5 sm:px-10 sm:py-6">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => onOpenLanding?.('overview')}
            className="flex items-center gap-2.5 text-left text-[#A5A89C] hover:text-[#F5F2EB] transition-colors"
          >
            <BrandLogo size="sm" surface="dark" />
            <span className="font-serif text-[16px] font-medium tracking-tight text-[#D7D4CA]">
              {storeName}
            </span>
          </button>

          {onOpenLanding && (
            <nav
              aria-label="Product pages"
              className="hidden sm:flex items-center gap-5 text-[11.5px] text-[#8E9285]"
            >
              <button
                type="button"
                onClick={() => onOpenLanding('overview')}
                className="hover:text-[#E6E2D8] transition-colors whitespace-nowrap"
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => onOpenLanding('features')}
                className="hover:text-[#E6E2D8] transition-colors whitespace-nowrap"
              >
                Features
              </button>
              <button
                type="button"
                onClick={() => onOpenLanding('subscription')}
                className="hover:text-[#E6E2D8] transition-colors whitespace-nowrap"
              >
                Subscription
              </button>
              <button
                type="button"
                onClick={() => onOpenLanding('download')}
                className="hover:text-[#E6E2D8] transition-colors whitespace-nowrap"
              >
                Download
              </button>
              <button
                type="button"
                onClick={() => onOpenLanding('docs')}
                className="hover:text-[#E6E2D8] transition-colors whitespace-nowrap"
              >
                Docs
              </button>
            </nav>
          )}
        </div>

        <button
          type="button"
          onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
          className="rounded-full border border-[#B89260]/60 px-4 py-1.5 text-[10.5px] font-medium tracking-[0.16em] uppercase text-[#E6E2D8] hover:border-[#B89260] hover:bg-[#B89260]/15 transition-colors whitespace-nowrap shrink-0"
        >
          {mode === 'login' ? 'Sign Up' : 'Log In'}
        </button>
      </header>

      {/* Centered Two-Column Split Modal Panel */}
      <main className="flex flex-1 items-center justify-center px-4 py-6 sm:px-8">
        <div className="w-full max-w-[900px] border border-[#2D3227] bg-[#161813] px-7 py-10 sm:px-14 sm:py-13 shadow-[0_28px_72px_rgba(0,0,0,0.45)]">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-14 items-start md:items-center">
            {/* Left Column — Editorial Brand & Mode Anchor */}
            <div className="flex flex-col justify-between">
              <div>
                <div className="text-[10.5px] font-medium tracking-[0.2em] uppercase text-[#7E8276]">
                  {workspaceSubtitle}
                </div>
                <h1 className="mt-3 font-serif text-[30px] sm:text-[34px] font-semibold tracking-tight text-[#F5F2EB] leading-[1.12]">
                  {storeName}
                </h1>
                <p className="mt-4 max-w-[330px] text-[13px] leading-[1.65] text-[#9A9E92]">
                  {mode === 'signup'
                    ? 'Create your business account first, then customize your store currency, ledger defaults, and starting dashboard.'
                    : mode === 'recover'
                      ? 'Reset the local sign-in password for any registered workspace account email.'
                      : 'Access your financial ledger, live inventory tables, sales register, and team administration from a single workspace.'}
                </p>
              </div>

              {/* Dual Square Icon Controls */}
              <div className="mt-8 flex items-center gap-3">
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

                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  title="Switch to Account Setup"
                  aria-label="Sign Up mode"
                  className={`flex h-10 w-10 items-center justify-center border transition-colors ${
                    mode === 'signup'
                      ? 'border-[#B89260] bg-[#B89260]/15 text-[#F5F2EB]'
                      : 'border-[#32372C] bg-[#1D2019] text-[#8E9285] hover:border-[#525949] hover:text-[#D7D4CA]'
                  }`}
                >
                  <UserPlus className="h-4 w-4" />
                </button>

                {mode === 'signup' && (
                  <span className="ml-1 text-[11.5px] text-[#9A9E92]">
                    Step 1 of 2 · Account Details
                  </span>
                )}
              </div>

              {/* Quick Demo Role Switcher in Log In mode */}
              {mode === 'login' && (
                <div className="mt-6 border-t border-[#272B22] pt-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#7E8276]">
                    <KeyRound className="h-3.5 w-3.5 text-[#B89260]" />
                    <span>Quick fill demo role</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {DEMO_ACCOUNTS.map((demo) => {
                      const isFilled =
                        email.trim().toLowerCase() === demo.email.toLowerCase();
                      return (
                        <button
                          key={demo.role}
                          type="button"
                          onClick={() => fillDemoAccount(demo.role)}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                            isFilled
                              ? 'border-[#B89260] bg-[#B89260]/15 text-[#F5F2EB]'
                              : 'border-[#32372C] bg-[#1D2019] text-[#9A9E92] hover:border-[#525949] hover:text-[#F5F2EB]'
                          }`}
                        >
                          {demo.source === 'Cloud' ? (
                            <Cloud className="h-3 w-3 text-[#B89260]" />
                          ) : (
                            <HardDrive className="h-3 w-3 text-[#8E9285]" />
                          )}
                          <span>
                            {demo.role} · {demo.source}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column — Minimalist Underline Form */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-medium tracking-[0.18em] uppercase text-[#7E8276]">
                  {mode === 'login'
                    ? `Log in to ${storeName}`
                    : mode === 'recover'
                      ? 'Reset local account password'
                      : `Create account · Step 1 of 2`}
                </span>
              </div>

              {notice && (
                <div
                  role="status"
                  className="mt-4 flex items-center gap-2 border border-[#2D4A32] bg-[#1A2B1D] px-3 py-2 text-[12px] text-[#7BC488]"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span>{notice}</span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mt-4 border border-[#7A3832] bg-[#2D1A18] px-3 py-2 text-[12px] text-[#F1B8B3]"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                {mode === 'signup' && (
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
                )}

                <div className="relative">
                  <label htmlFor="auth-email" className="sr-only">
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={
                      mode === 'recover' ? 'Registered Account Email' : 'Email Address'
                    }
                    className="w-full border-0 border-b border-[#34392E] bg-transparent pb-2.5 pt-1 pr-7 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064] focus:border-[#B89260] focus:outline-none transition-colors"
                  />
                  <Mail
                    className="pointer-events-none absolute right-0.5 top-2 h-3.5 w-3.5 text-[#6B7064]"
                    aria-hidden="true"
                  />
                </div>

                <div>
                  <div className="relative">
                    <label htmlFor="auth-password" className="sr-only">
                      {mode === 'recover' ? 'New Password' : 'Password'}
                    </label>
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={mode === 'login' ? undefined : 6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === 'recover'
                          ? 'New Password (min 6 chars)'
                          : mode === 'signup'
                            ? 'Password (min 6 chars)'
                            : 'Password'
                      }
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

                  {mode === 'login' && onResetPassword && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => switchMode('recover')}
                        className="text-[11px] text-[#8E9285] hover:text-[#B89260] transition-colors"
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

                  {mode === 'signup' && password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="grid grid-cols-3 gap-1.5">
                        {[1, 2, 3].map((seg) => (
                          <div
                            key={seg}
                            className={`h-1 rounded-full transition-colors ${
                              strength.level >= seg
                                ? strength.level === 1
                                  ? 'bg-[#D9776C]'
                                  : strength.level === 2
                                    ? 'bg-[#B89260]'
                                    : 'bg-[#7BC488]'
                                : 'bg-[#272B22]'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="text-[11px] text-[#8E9285]">
                        Strength:{' '}
                        <span
                          className={
                            strength.level === 3
                              ? 'text-[#7BC488]'
                              : strength.level === 2
                                ? 'text-[#D4AE78]'
                                : 'text-[#F1B8B3]'
                          }
                        >
                          {strength.label}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {(mode === 'signup' || mode === 'recover') && (
                  <div>
                    <label htmlFor="auth-confirm-password" className="sr-only">
                      Confirm Password
                    </label>
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm Password"
                      className="w-full border-0 border-b border-[#34392E] bg-transparent pb-2.5 pt-1 text-[13.5px] text-[#F5F2EB] placeholder-[#6B7064] focus:border-[#B89260] focus:outline-none transition-colors"
                    />
                  </div>
                )}

                {mode === 'signup' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setAccountSource('Cloud')}
                        className={`flex items-center gap-2 border px-3 py-2 text-left text-[12px] transition-colors ${
                          accountSource === 'Cloud'
                            ? 'border-[#B89260] bg-[#B89260]/15 text-[#F5F2EB]'
                            : 'border-[#32372C] bg-[#1D2019] text-[#9A9E92] hover:border-[#525949]'
                        }`}
                      >
                        <Cloud className="h-3.5 w-3.5 shrink-0 text-[#B89260]" />
                        <span>Cloud Account</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAccountSource('Local')}
                        className={`flex items-center gap-2 border px-3 py-2 text-left text-[12px] transition-colors ${
                          accountSource === 'Local'
                            ? 'border-[#B89260] bg-[#B89260]/15 text-[#F5F2EB]'
                            : 'border-[#32372C] bg-[#1D2019] text-[#9A9E92] hover:border-[#525949]'
                        }`}
                      >
                        <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#8E9285]" />
                        <span>Local Account</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="auth-role" className="sr-only">
                          Role
                        </label>
                        <select
                          id="auth-role"
                          value={role}
                          onChange={(e) => setRole(e.target.value as UserRole)}
                          className="w-full border-0 border-b border-[#34392E] bg-[#161813] pb-2.5 pt-1 text-[13.5px] text-[#F5F2EB] focus:border-[#B89260] focus:outline-none transition-colors"
                        >
                          <option value="Admin">Admin</option>
                          <option value="Manager">Manager</option>
                          <option value="Staff">Staff</option>
                        </select>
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
                    <p className="text-[11px] leading-snug text-[#7E8276]">
                      {ROLE_SUMMARIES[role]}
                    </p>
                  </div>
                )}

                {mode === 'signup' && (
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
                    className="rounded-full border border-[#B89260] px-7 py-2.5 text-[10.5px] font-semibold tracking-[0.16em] uppercase text-[#F5F2EB] hover:bg-[#B89260] hover:text-[#161813] transition-colors whitespace-nowrap"
                  >
                    {mode === 'login'
                      ? 'Log In'
                      : mode === 'recover'
                        ? 'Update Password'
                        : 'Continue to Setup →'}
                  </button>

                  {mode === 'recover' ? (
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8E9285] hover:text-[#E6E2D8] transition-colors"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      <span>Back to Log In</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}
                      className="text-[11.5px] text-[#8E9285] hover:text-[#E6E2D8] transition-colors"
                    >
                      {mode === 'login'
                        ? 'Create an account →'
                        : 'Already registered? Log in →'}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Minimal Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-3 px-6 py-5 sm:px-10 sm:py-6 text-[10px] tracking-[0.16em] uppercase text-[#6D7265]">
        <div className="flex flex-wrap items-center gap-5">
          <button
            type="button"
            onClick={() => onOpenLanding?.('overview')}
            className="hover:text-[#D7D4CA] transition-colors uppercase"
          >
            Landing
          </button>
          <button
            type="button"
            onClick={() => onOpenLanding?.('subscription')}
            className="hover:text-[#D7D4CA] transition-colors uppercase"
          >
            Subscription
          </button>
          <button
            type="button"
            onClick={() => onOpenLanding?.('download')}
            className="hover:text-[#D7D4CA] transition-colors uppercase"
          >
            Download
          </button>
          <button
            type="button"
            onClick={() => onOpenLanding?.('docs')}
            className="hover:text-[#D7D4CA] transition-colors uppercase"
          >
            Documentation
          </button>
        </div>
        <span className="font-serif text-[13px] tracking-normal normal-case text-[#7E8276]">
          {storeName}.
        </span>
      </footer>
    </div>
  );
};
