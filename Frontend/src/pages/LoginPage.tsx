import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { resolvePostLoginRedirect } from '../utils/authRouting';
import type { UserRole } from '../types';
import {
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  Building2,
  Boxes,
  Users,
  Heart,
  AlertTriangle,
  Clock,
  Eye,
  EyeOff,
  CheckCircle2,
  UserPlus,
} from 'lucide-react';

export type LoginRole = 'hospital' | 'admin' | 'ngo' | 'donor' | 'blood_bank';

interface RoleConfig {
  id: LoginRole;
  targetRole: UserRole;
  label: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  heading: string;
  subheading: string;
  emailPlaceholder: string;
}

const ROLE_CONFIGS: Record<LoginRole, RoleConfig> = {
  hospital: {
    id: 'hospital',
    targetRole: 'hospital',
    label: 'Hospital',
    badge: 'Clinical',
    icon: Building2,
    heading: 'Hospital & Clinical Staff Login',
    subheading: 'Clinical blood inventory, emergency requisition & cold-chain intake',
    emailPlaceholder: 'name@hospital.org',
  },
  blood_bank: {
    id: 'blood_bank',
    targetRole: 'blood_bank',
    label: 'Blood Bank',
    badge: 'Depot',
    icon: Boxes,
    heading: 'Blood Bank Account Login',
    subheading: 'Regional blood component storage, testing labs & apheresis depots',
    emailPlaceholder: 'officer@bloodbank.org',
  },
  ngo: {
    id: 'ngo',
    targetRole: 'ngo',
    label: 'NSS Organization',
    badge: 'Youth & NGO',
    icon: Users,
    heading: 'NSS Organization Coordinator Login',
    subheading: 'Youth donation drives, camp registration & volunteer turnout telemetry',
    emailPlaceholder: 'coordinator@organization.org',
  },
  donor: {
    id: 'donor',
    targetRole: 'donor',
    label: 'Donor',
    badge: 'Lifesaver',
    icon: Heart,
    heading: 'Donor Account Login',
    subheading: 'Voluntary blood donor hub, emergency alert matching & digital passes',
    emailPlaceholder: 'you@example.com',
  },
  admin: {
    id: 'admin',
    targetRole: 'admin',
    label: 'Admin',
    badge: 'Command',
    icon: ShieldCheck,
    heading: 'Administrator Login',
    subheading: 'State healthcare command center, facility verification & audit oversight',
    emailPlaceholder: 'admin@organization.org',
  },
};

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, resetPassword } = useAuth();

  const searchParams = new URLSearchParams(location.search);
  const initialRoleParam = searchParams.get('role') as LoginRole | null;
  const validInitialRole: LoginRole =
    initialRoleParam && initialRoleParam in ROLE_CONFIGS ? initialRoleParam : 'hospital';

  const [selectedRole, setSelectedRole] = useState<LoginRole>(validInitialRole);
  const [showPassword, setShowPassword] = useState(false);
  const [isForgotMode, setIsForgotMode] = useState(false);

  const currentConfig = ROLE_CONFIGS[selectedRole];

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const handleRoleChange = (newRole: LoginRole) => {
    setSelectedRole(newRole);
    setError('');
    setPendingNotice(null);
    setSuccessNotice(null);
  };

  const handleSuccessfulRedirect = (role: UserRole) => {
    const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
    const destination = resolvePostLoginRedirect(role, fromPath);
    navigate(destination, { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    setError('');
    setPendingNotice(null);
    setSuccessNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (isForgotMode) {
      setIsLoading(true);
      try {
        await resetPassword(trimmedEmail);
        setSuccessNotice(
          'Password reset instructions have been sent to your email address if an account exists.'
        );
        setIsForgotMode(false);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to send password reset email.');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setIsLoading(true);
    try {
      // Authenticate and let trusted backend/database profile determine the actual role
      const session = await login(trimmedEmail, password);

      if (session.verificationStatus === 'PENDING') {
        setPendingNotice(
          'Your organization profile is currently pending administrative verification. Full network requisition may be restricted until approved.'
        );
      }

      handleSuccessfulRedirect(session.role);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Authentication failed. Please verify your credentials.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const registerRoleParam = selectedRole === 'admin' ? '' : `?role=${selectedRole}`;

  return (
    <div className="min-h-[calc(100vh-140px)] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 font-inter">
      <div className="max-w-xl w-full mx-auto space-y-6">
        {/* Branding Header */}
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5 group mb-3">
            <div className="w-10 h-10 rounded-xl bg-[#C1272D] flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform">
              <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
                <path
                  d="M12 2.5C12 2.5 5 10.5 5 15.5C5 19.366 8.134 22.5 12 22.5C15.866 22.5 19 19.366 19 15.5C19 10.5 12 2.5 12 2.5Z"
                  fill="currentColor"
                />
                <circle cx="12" cy="14" r="2" fill="#FFFFFF" />
              </svg>
            </div>
            <span className="font-poppins font-bold text-2xl text-slate-900 tracking-tight">
              SevaSetu
            </span>
          </Link>

          <h1 className="font-poppins font-bold text-xl sm:text-2xl text-slate-900 tracking-tight">
            Intelligent Healthcare Network Access
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
            Coordinated emergency blood orchestration, regional donation campaigns, and life-saving transfusions.
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          {!isSupabaseConfigured && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold block">Backend Configuration Required</span>
                <span>
                  Supabase environment variables (<code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>) are not configured.
                </span>
              </div>
            </div>
          )}

          {/* Portal Context Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500">
                Portal Overview
              </label>
              <span className="text-[10px] font-mono text-slate-400">
                Auto-routed by verified account role
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Select Portal Role"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2"
            >
              {(Object.keys(ROLE_CONFIGS) as LoginRole[]).map((roleKey, idx) => {
                const conf = ROLE_CONFIGS[roleKey];
                const Icon = conf.icon;
                const isSelected = selectedRole === roleKey;
                const isLastOnMobile = idx === 4;

                return (
                  <button
                    key={roleKey}
                    type="button"
                    role="tab"
                    id={`role-tab-${roleKey}`}
                    aria-selected={isSelected}
                    onClick={() => handleRoleChange(roleKey)}
                    className={`p-2.5 rounded-xl border text-center flex flex-col items-center justify-between gap-1.5 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C1272D] focus-visible:ring-offset-2 ${
                      isLastOnMobile ? 'col-span-2 sm:col-span-1' : ''
                    } ${
                      isSelected
                        ? 'bg-rose-50 border-[#C1272D] text-[#C1272D] ring-2 ring-[#C1272D]/20 shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-[#C1272D] text-white shadow-xs'
                          : 'bg-white text-slate-500 border border-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span
                      className={`text-xs leading-tight tracking-tight block ${
                        isSelected ? 'font-bold text-[#C1272D]' : 'font-medium text-slate-700'
                      }`}
                    >
                      {conf.label}
                    </span>
                    <span
                      className={`text-[9px] font-mono px-1.5 py-0.2 rounded uppercase tracking-wider font-semibold ${
                        isSelected ? 'bg-rose-200/80 text-rose-900' : 'bg-slate-200/70 text-slate-500'
                      }`}
                    >
                      {conf.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Role Header Banner */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900 font-poppins">
                {isForgotMode ? 'Reset Account Password' : currentConfig.heading}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.2 rounded-full bg-slate-200/80 text-slate-700 font-semibold">
                {currentConfig.label} Portal
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {isForgotMode
                ? 'Enter your registered email address and we will send a password recovery link.'
                : currentConfig.subheading}
            </p>
          </div>

          {/* Success Notice */}
          {successNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold block">Success:</span>
                <span>{successNotice}</span>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in"
            >
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold block">Authentication Error:</span>
                <span>{error}</span>
              </div>
            </div>
          )}

          {/* Pending Verification Notice */}
          {pendingNotice && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5 animate-in fade-in">
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold block">Pending Verification Notice:</span>
                <span>{pendingNotice}</span>
              </div>
            </div>
          )}

          {/* Credentials Form */}
          <form onSubmit={handleSubmit} className="space-y-4 text-xs" noValidate>
            <div>
              <label htmlFor="login-email" className="block font-semibold text-slate-800 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900 font-mono"
                  placeholder={currentConfig.emailPlaceholder}
                />
              </div>
            </div>

            {!isForgotMode && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="login-password" className="block font-semibold text-slate-800">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsForgotMode(true);
                      setError('');
                      setSuccessNotice(null);
                    }}
                    className="text-[11px] font-semibold text-[#1E4C8A] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900 font-mono"
                    placeholder="••••••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className={`w-full py-2.5 px-4 rounded-xl text-white text-xs font-semibold shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                selectedRole === 'admin'
                  ? 'bg-slate-900 hover:bg-slate-800'
                  : selectedRole === 'blood_bank'
                  ? 'bg-[#0F2E5A] hover:bg-[#1E4C8A]'
                  : selectedRole === 'donor'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : selectedRole === 'ngo'
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-[#C1272D] hover:bg-[#A61E24]'
              }`}
            >
              <span>
                {isLoading
                  ? isForgotMode
                    ? 'Sending Reset Link...'
                    : 'Signing In...'
                  : isForgotMode
                  ? 'Send Password Reset Link'
                  : 'Sign In to SevaSetu'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            {isForgotMode && (
              <button
                type="button"
                onClick={() => {
                  setIsForgotMode(false);
                  setError('');
                }}
                className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                &larr; Back to Sign In
              </button>
            )}
          </form>

          {/* Prominent Register Action */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-slate-500">New to SevaSetu?</span>
            <Link
              to={`/register${registerRoleParam}`}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#C1272D]" />
              <span>Create an Account (Register)</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
