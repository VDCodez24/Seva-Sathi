import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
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
  UserCheck,
  AlertTriangle,
  Clock,
  Eye,
  EyeOff,
  User,
  CheckCircle2,
} from 'lucide-react';

export type LoginRole = 'hospital' | 'admin' | 'ngo' | 'donor' | 'blood_bank';
type AuthMode = 'signin' | 'signup';

interface RoleConfig {
  id: LoginRole;
  targetRole: UserRole;
  label: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  heading: string;
  signupHeading: string;
  subheading: string;
  emailLabel: string;
  emailPlaceholder: string;
  buttonText: string;
  signupButtonText: string;
  dashboardRoute: string;
  allowSelfSignup: boolean;
  registerLink?: {
    prompt: string;
    text: string;
    url: string;
  };
}

const ROLE_CONFIGS: Record<LoginRole, RoleConfig> = {
  hospital: {
    id: 'hospital',
    targetRole: 'hospital',
    label: 'Hospital',
    badge: 'Clinical',
    icon: Building2,
    heading: 'Hospital Account Login',
    signupHeading: 'Create Hospital Account',
    subheading: 'Clinical blood inventory, emergency requisition & cold-chain intake',
    emailLabel: 'Hospital Administrator Email',
    emailPlaceholder: 'name@hospital.org',
    buttonText: 'Sign In as Hospital Administrator',
    signupButtonText: 'Create Hospital Account',
    dashboardRoute: '/hospital/dashboard',
    allowSelfSignup: true,
    registerLink: {
      prompt: 'New clinical healthcare facility?',
      text: 'Complete Full Facility Onboarding',
      url: '/register/hospital',
    },
  },
  admin: {
    id: 'admin',
    targetRole: 'admin',
    label: 'Admin',
    badge: 'Command',
    icon: ShieldCheck,
    heading: 'Administrator Login',
    signupHeading: 'Administrator Access',
    subheading: 'State healthcare command center, facility verification & audit oversight',
    emailLabel: 'State Administrator Email',
    emailPlaceholder: 'admin@organization.org',
    buttonText: 'Sign In as Administrator',
    signupButtonText: 'Sign In as Administrator',
    dashboardRoute: '/admin/command-center',
    allowSelfSignup: false,
    registerLink: {
      prompt: 'Administrative access inquiries?',
      text: 'Contact State Directorate of Health',
      url: '/about',
    },
  },
  ngo: {
    id: 'ngo',
    targetRole: 'ngo',
    label: 'NSS Organization',
    badge: 'Youth & NGO',
    icon: Users,
    heading: 'NSS Organization Coordinator Login',
    signupHeading: 'Create NSS Organization Account',
    subheading: 'Youth donation drives, camp registration & volunteer turnout telemetry',
    emailLabel: 'NSS Unit Coordinator Email',
    emailPlaceholder: 'coordinator@organization.org',
    buttonText: 'Sign In as NSS Coordinator',
    signupButtonText: 'Register NSS Coordinator Account',
    dashboardRoute: '/ngo/campaigns',
    allowSelfSignup: true,
    registerLink: {
      prompt: 'Need full organization & inventory setup?',
      text: 'Register Organization',
      url: '/register',
    },
  },
  donor: {
    id: 'donor',
    targetRole: 'donor',
    label: 'Donor',
    badge: 'Lifesaver',
    icon: Heart,
    heading: 'Donor Account Login',
    signupHeading: 'Join Volunteer Donor Network',
    subheading: 'Voluntary blood donor hub, emergency alert matching & digital passes',
    emailLabel: 'Donor Email Address',
    emailPlaceholder: 'you@example.com',
    buttonText: 'Sign In to Donor Portal',
    signupButtonText: 'Create Donor Account',
    dashboardRoute: '/donor/portal',
    allowSelfSignup: true,
  },
  blood_bank: {
    id: 'blood_bank',
    targetRole: 'blood_bank',
    label: 'Blood Bank',
    badge: 'Depot',
    icon: Boxes,
    heading: 'Blood Bank Account Login',
    signupHeading: 'Create Blood Bank Account',
    subheading: 'Regional blood component storage, testing labs & apheresis depots',
    emailLabel: 'Blood Bank Officer Email',
    emailPlaceholder: 'officer@bloodbank.org',
    buttonText: 'Sign In as Blood Bank Officer',
    signupButtonText: 'Create Blood Bank Account',
    dashboardRoute: '/blood-bank/dashboard',
    allowSelfSignup: true,
    registerLink: {
      prompt: 'New blood bank depot with initial stock?',
      text: 'Complete Full Depot Onboarding',
      url: '/register',
    },
  },
};

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, signUp } = useAuth();

  const searchParams = new URLSearchParams(location.search);
  const initialRoleParam = searchParams.get('role') as LoginRole | null;
  const initialModeParam = searchParams.get('mode') === 'signup' ? 'signup' : 'signin';

  const validInitialRole: LoginRole =
    initialRoleParam && initialRoleParam in ROLE_CONFIGS ? initialRoleParam : 'hospital';

  const [selectedRole, setSelectedRole] = useState<LoginRole>(validInitialRole);
  const [authMode, setAuthMode] = useState<AuthMode>(
    ROLE_CONFIGS[validInitialRole].allowSelfSignup ? initialModeParam : 'signin'
  );
  const [isStaffLogin, setIsStaffLogin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const currentConfig = ROLE_CONFIGS[selectedRole];

  const [fullName, setFullName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const handleRoleChange = (newRole: LoginRole) => {
    setSelectedRole(newRole);
    setIsStaffLogin(false);
    setError('');
    setPendingNotice(null);
    setSuccessNotice(null);
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    if (!ROLE_CONFIGS[newRole].allowSelfSignup && authMode === 'signup') {
      setAuthMode('signin');
    }
  };

  const handleModeChange = (mode: AuthMode) => {
    setAuthMode(mode);
    setError('');
    setPendingNotice(null);
    setSuccessNotice(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleStaffToggle = () => {
    setIsStaffLogin((prev) => !prev);
    setError('');
    setSuccessNotice(null);
  };

  const isAuthorizedForPath = (role: UserRole, path: string): boolean => {
    if (path.startsWith('/admin')) return role === 'admin';
    if (path.startsWith('/hospital')) return role === 'hospital' || role === 'hospital_staff';
    if (path.startsWith('/blood-bank') || path.startsWith('/near-expiry') || path.startsWith('/inventory')) {
      return role === 'blood_bank' || role === 'admin';
    }
    if (path.startsWith('/ngo') || path.startsWith('/organizer') || path.startsWith('/telemetry')) {
      return role === 'ngo' || role === 'admin';
    }
    if (path.startsWith('/donor')) return role === 'donor' || role === 'admin';
    return false;
  };

  const handleSuccessfulRedirect = (role: UserRole) => {
    const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
    if (fromPath && fromPath !== '/login' && fromPath !== '/unauthorized' && isAuthorizedForPath(role, fromPath)) {
      navigate(fromPath, { replace: true });
      return;
    }

    if (role === 'admin') {
      navigate('/admin/command-center', { replace: true });
    } else if (role === 'blood_bank') {
      navigate('/blood-bank/dashboard', { replace: true });
    } else if (role === 'hospital_staff') {
      navigate('/hospital/staff/dashboard', { replace: true });
    } else if (role === 'ngo') {
      navigate('/ngo/campaigns', { replace: true });
    } else if (role === 'donor') {
      navigate('/donor/portal', { replace: true });
    } else {
      navigate('/hospital/dashboard', { replace: true });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPendingNotice(null);
    setSuccessNotice(null);

    if (!email.trim() || !password) {
      setError('Please provide your email and password.');
      return;
    }

    const targetRole: UserRole = isStaffLogin ? 'hospital_staff' : currentConfig.targetRole;

    if (authMode === 'signup') {
      if (!fullName.trim()) {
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

      setIsLoading(true);
      try {
        const result = await signUp({
          email,
          password,
          fullName,
          role: targetRole,
          orgName: orgName.trim() || undefined,
        });
        setIsLoading(false);

        if (result.requiresEmailConfirmation) {
          setSuccessNotice(
            'Account created! Please check your email inbox to confirm your address, then sign in.'
          );
          setAuthMode('signin');
          setPassword('');
          setConfirmPassword('');
          return;
        }

        if (result.session) {
          handleSuccessfulRedirect(result.session.role);
        }
      } catch (err: unknown) {
        setIsLoading(false);
        setError(err instanceof Error ? err.message : 'Unable to create account.');
      }
      return;
    }

    setIsLoading(true);
    try {
      const session = await login(email, password, targetRole);
      setIsLoading(false);

      if (session.verificationStatus === 'PENDING') {
        setPendingNotice(
          'Your organization profile is currently UNDER VERIFICATION by state administrators. Full blood network requisition is restricted until approved.'
        );
      }

      handleSuccessfulRedirect(session.role);
    } catch (err: unknown) {
      setIsLoading(false);
      const msg = err instanceof Error ? err.message : 'Authentication failed. Please verify credentials.';
      setError(msg);
    }
  };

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
          {/* Role Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500">
                Select Portal Role:
              </label>
              <span className="text-[10px] font-mono text-slate-400">
                5 Authorized Portals
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Select Login Role"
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
                    aria-controls={`login-panel-${roleKey}`}
                    tabIndex={0}
                    onClick={() => handleRoleChange(roleKey)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleRoleChange(roleKey);
                      }
                    }}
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
                        isSelected ? 'bg-[#C1272D] text-white shadow-xs' : 'bg-white text-slate-500 border border-slate-200'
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

          {/* Sign In / Sign Up Mode Tabs */}
          {currentConfig.allowSelfSignup && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/70 text-xs">
              <button
                type="button"
                onClick={() => handleModeChange('signin')}
                className={`py-2 rounded-lg font-semibold transition-all cursor-pointer ${
                  authMode === 'signin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Sign In (Returning User)
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('signup')}
                className={`py-2 rounded-lg font-semibold transition-all cursor-pointer ${
                  authMode === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Create Account (First Time)
              </button>
            </div>
          )}

          {/* Role Header Banner */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900 font-poppins">
                {authMode === 'signup' ? currentConfig.signupHeading : currentConfig.heading}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.2 rounded-full bg-slate-200/80 text-slate-700 font-semibold">
                {currentConfig.label} Portal
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {currentConfig.subheading}
            </p>
          </div>

          {/* Hospital Staff Sub-toggle when Hospital selected */}
          {selectedRole === 'hospital' && (
            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs animate-in fade-in">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-slate-500" />
                <div>
                  <span className="font-semibold text-slate-800">Hospital Staff Account</span>
                  <span className="text-[10px] text-slate-400 block font-mono">
                    For clinical transfusion officers & ward technicians
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleStaffToggle}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                  isStaffLogin
                    ? 'bg-[#C1272D] text-white border-[#C1272D]'
                    : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {isStaffLogin ? 'Staff Active' : 'Switch to Staff'}
              </button>
            </div>
          )}

          {/* Success Notice */}
          {successNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold block">Registration Successful:</span>
                <span>{successNotice}</span>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 animate-in fade-in">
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
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {authMode === 'signup' && (
              <>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900"
                      placeholder="Enter your full name"
                    />
                  </div>
                </div>

                {selectedRole !== 'donor' && (
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Organization / Facility Name
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900"
                        placeholder="e.g. City General Hospital or NSS Unit"
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                {isStaffLogin ? 'Staff Member Official Email' : currentConfig.emailLabel}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900 font-mono"
                  placeholder={currentConfig.emailPlaceholder}
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900 font-mono"
                  placeholder="••••••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {authMode === 'signup' && (
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Confirm Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900 font-mono"
                    placeholder="Re-enter password"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className={`w-full py-2.5 px-4 rounded-xl text-white text-xs font-semibold shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 ${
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
                  ? authMode === 'signup'
                    ? 'Creating Account...'
                    : 'Verifying Credentials...'
                  : authMode === 'signup'
                  ? isStaffLogin
                    ? 'Create Hospital Staff Account'
                    : currentConfig.signupButtonText
                  : isStaffLogin
                  ? 'Sign In as Hospital Staff'
                  : currentConfig.buttonText}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>

        {/* Role-Contextual Registration Link */}
        {currentConfig.registerLink && (
          <div className="text-center text-xs text-slate-500">
            {currentConfig.registerLink.prompt}{' '}
            <Link
              to={currentConfig.registerLink.url}
              className="font-semibold text-[#1E4C8A] hover:underline"
            >
              {currentConfig.registerLink.text} &rarr;
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
