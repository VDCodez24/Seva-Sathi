import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  PUBLIC_REGISTRATION_ROLES,
  getDashboardRouteForRole,
  type PublicRegistrationRole,
} from '../utils/authRouting';
import { ALL_BLOOD_GROUPS } from '../data/mockData';
import type { BloodGroup } from '../types';
import {
  Building2,
  Boxes,
  Users,
  Heart,
  Mail,
  Lock,
  User,
  Phone,
  MapPin,
  FileBadge2,
  ArrowRight,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  Droplet,
  Clock,
} from 'lucide-react';

interface RoleOptionMeta {
  id: PublicRegistrationRole;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  orgNameLabel: string;
  orgNamePlaceholder: string;
  repNameLabel: string;
  repNamePlaceholder: string;
  licenseLabel: string;
  licensePlaceholder: string;
}

const ROLE_META: Record<PublicRegistrationRole, RoleOptionMeta> = {
  donor: {
    id: 'donor',
    label: 'Donor',
    subtitle: 'Voluntary blood donor & emergency responder',
    icon: Heart,
    orgNameLabel: '',
    orgNamePlaceholder: '',
    repNameLabel: 'Full Name',
    repNamePlaceholder: 'e.g. Aarav Sharma',
    licenseLabel: '',
    licensePlaceholder: '',
  },
  hospital: {
    id: 'hospital',
    label: 'Hospital',
    subtitle: 'Clinical hospital or trauma center',
    icon: Building2,
    orgNameLabel: 'Hospital Name',
    orgNamePlaceholder: 'e.g. Apex Trauma Center',
    repNameLabel: 'Authorized Representative Name',
    repNamePlaceholder: 'e.g. Dr. Aris Thorne',
    licenseLabel: 'Hospital Registration / License Number',
    licensePlaceholder: 'e.g. HOSP-MH-9021',
  },
  blood_bank: {
    id: 'blood_bank',
    label: 'Blood Bank',
    subtitle: 'Licensed blood bank & component depot',
    icon: Boxes,
    orgNameLabel: 'Blood Bank Name',
    orgNamePlaceholder: 'e.g. Vidarbha Regional Blood Bank',
    repNameLabel: 'Authorized Representative Name',
    repNamePlaceholder: 'e.g. Dr. Meera Deshmukh',
    licenseLabel: 'SBTC / Drug License Verification Number',
    licensePlaceholder: 'e.g. BB-SBTC-4410',
  },
  ngo: {
    id: 'ngo',
    label: 'NSS Organization',
    subtitle: 'NSS unit or blood donation camp organizer',
    icon: Users,
    orgNameLabel: 'Organization / NSS Unit Name',
    orgNamePlaceholder: 'e.g. NSS Unit — VNIT Nagpur',
    repNameLabel: 'Authorized Coordinator Name',
    repNamePlaceholder: 'e.g. Rohan Kulkarni',
    licenseLabel: 'Organization / NSS Verification ID',
    licensePlaceholder: 'e.g. NSS-UNIT-204',
  },
};

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { signUp } = useAuth();

  const searchParams = new URLSearchParams(location.search);
  const roleParam = searchParams.get('role') as PublicRegistrationRole | null;
  const initialRole: PublicRegistrationRole =
    roleParam && PUBLIC_REGISTRATION_ROLES.includes(roleParam) ? roleParam : 'donor';

  const [selectedRole, setSelectedRole] = useState<PublicRegistrationRole>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Donor-specific fields
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [consentEmergencyAlerts, setConsentEmergencyAlerts] = useState(true);
  const [consentFutureDrives, setConsentFutureDrives] = useState(true);

  // Organization-specific fields
  const [orgName, setOrgName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [pendingNotice, setPendingNotice] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const meta = ROLE_META[selectedRole];
  const isOrganizationRole = selectedRole !== 'donor';

  const handleRoleSelect = (role: PublicRegistrationRole) => {
    setSelectedRole(role);
    setErrors({});
    setSubmitError('');
    setSuccessMessage('');
    setPendingNotice('');
  };

  const validate = (): boolean => {
    const nextErrors: Record<string, string> = {};

    if (!fullName.trim()) {
      nextErrors.fullName = isOrganizationRole
        ? 'Authorized representative name is required.'
        : 'Full name is required.';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!phone.trim() || phone.trim().length < 7) {
      nextErrors.phone = 'Please enter a valid phone number.';
    }
    if (!password || password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }
    if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (selectedRole === 'donor') {
      if (!city.trim()) {
        nextErrors.city = 'City is required for local drive matching.';
      }
      if (!consentEmergencyAlerts) {
        nextErrors.consent = 'Please confirm donor network consent to register.';
      }
    } else {
      if (!orgName.trim()) {
        nextErrors.orgName = `${meta.orgNameLabel} is required.`;
      }
      if (!address.trim()) {
        nextErrors.address = 'Facility location / address is required.';
      }
      if (!city.trim()) {
        nextErrors.city = 'City is required.';
      }
      if (!licenseNumber.trim()) {
        nextErrors.licenseNumber = `${meta.licenseLabel} is required.`;
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    setSubmitError('');
    setSuccessMessage('');
    setPendingNotice('');

    if (!validate()) return;

    setIsLoading(true);
    try {
      const result = await signUp({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        role: selectedRole,
        orgName: isOrganizationRole ? orgName.trim() : undefined,
        phone: phone.trim(),
        bloodGroup: selectedRole === 'donor' ? bloodGroup : undefined,
        city: city.trim(),
        address: isOrganizationRole ? address.trim() : undefined,
        licenseNumber: isOrganizationRole ? licenseNumber.trim() : undefined,
        registrationNumber: isOrganizationRole ? licenseNumber.trim() : undefined,
        consentEmergencyAlerts: selectedRole === 'donor' ? consentEmergencyAlerts : undefined,
        consentFutureDrives: selectedRole === 'donor' ? consentFutureDrives : undefined,
      });

      if (result.requiresEmailConfirmation) {
        setSuccessMessage(
          'Account created! Please check your email inbox to verify your email address, then sign in.'
        );
        if (isOrganizationRole) {
          setPendingNotice(
            'Your organization account will be marked Pending Verification until reviewed by state administrators.'
          );
        }
        return;
      }

      if (result.profileRecoveryWarning) {
        setPendingNotice(result.profileRecoveryWarning);
      } else if (isOrganizationRole) {
        setPendingNotice(
          'Your organization registration is submitted with PENDING approval status.'
        );
      }

      if (result.session) {
        setSuccessMessage('Registration complete! Redirecting to your portal...');
        const target = getDashboardRouteForRole(result.session.role);
        setTimeout(() => {
          navigate(target, { replace: true });
        }, 600);
      } else {
        navigate('/login', { replace: true });
      }
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to complete registration. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-140px)] py-12 px-4 sm:px-6 lg:px-8 font-inter">
      <div className="max-w-2xl w-full mx-auto space-y-6">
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
            Create Your SevaSetu Account
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
            Register as a voluntary blood donor, hospital, blood bank, or NSS camp organizer.
          </p>
        </div>

        {/* Registration Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          {!isSupabaseConfigured && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold block">Backend Configuration Required</span>
                <span>
                  Set <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> in <code className="font-mono">.env</code> to enable account creation.
                </span>
              </div>
            </div>
          )}

          {/* Role Selection (Admin intentionally excluded) */}
          <div>
            <label className="block text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-500 mb-2">
              Select Account Role <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PUBLIC_REGISTRATION_ROLES.map((roleKey) => {
                const conf = ROLE_META[roleKey];
                const Icon = conf.icon;
                const isSelected = selectedRole === roleKey;

                return (
                  <button
                    key={roleKey}
                    type="button"
                    onClick={() => handleRoleSelect(roleKey)}
                    className={`p-3 rounded-xl border text-left flex flex-col gap-1.5 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C1272D] ${
                      isSelected
                        ? 'bg-rose-50 border-[#C1272D] text-[#C1272D] ring-2 ring-[#C1272D]/20 shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                        isSelected
                          ? 'bg-[#C1272D] text-white'
                          : 'bg-white text-slate-500 border border-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-bold leading-tight">{conf.label}</span>
                    <span className="text-[10px] text-slate-500 leading-snug">{conf.subtitle}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {successMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <span className="font-bold block">Registration Successful</span>
                <p>{successMessage}</p>
                <Link
                  to="/login"
                  className="inline-block font-semibold text-emerald-800 underline hover:text-emerald-950"
                >
                  Go to Sign In &rarr;
                </Link>
              </div>
            </div>
          )}

          {pendingNotice && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Approval Status</span>
                <span>{pendingNotice}</span>
              </div>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Registration Error</span>
                <span>{submitError}</span>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs" noValidate>
            {/* Organization Fields */}
            {isOrganizationRole && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-org-name" className="block font-semibold text-slate-800 mb-1">
                    {meta.orgNameLabel} <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-org-name"
                      type="text"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder={meta.orgNamePlaceholder}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900"
                    />
                  </div>
                  {errors.orgName && <p className="text-[11px] text-rose-600 mt-1">{errors.orgName}</p>}
                </div>

                <div>
                  <label htmlFor="reg-license" className="block font-semibold text-slate-800 mb-1">
                    {meta.licenseLabel} <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <FileBadge2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-license"
                      type="text"
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      placeholder={meta.licensePlaceholder}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900 font-mono"
                    />
                  </div>
                  {errors.licenseNumber && (
                    <p className="text-[11px] text-rose-600 mt-1">{errors.licenseNumber}</p>
                  )}
                </div>
              </div>
            )}

            {/* Common Name & Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-full-name" className="block font-semibold text-slate-800 mb-1">
                  {meta.repNameLabel} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="reg-full-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={meta.repNamePlaceholder}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900"
                  />
                </div>
                {errors.fullName && <p className="text-[11px] text-rose-600 mt-1">{errors.fullName}</p>}
              </div>

              <div>
                <label htmlFor="reg-phone" className="block font-semibold text-slate-800 mb-1">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="reg-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900 font-mono"
                  />
                </div>
                {errors.phone && <p className="text-[11px] text-rose-600 mt-1">{errors.phone}</p>}
              </div>
            </div>

            {/* Email */}
            <div>
              <label htmlFor="reg-email" className="block font-semibold text-slate-800 mb-1">
                Email Address <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isOrganizationRole ? 'official@organization.org' : 'you@example.com'}
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900 font-mono"
                />
              </div>
              {errors.email && <p className="text-[11px] text-rose-600 mt-1">{errors.email}</p>}
            </div>

            {/* Donor Blood Group & City OR Organization Address & City */}
            {selectedRole === 'donor' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-blood-group" className="block font-semibold text-slate-800 mb-1">
                    Blood Group <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Droplet className="w-4 h-4 text-rose-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <select
                      id="reg-blood-group"
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900 font-semibold"
                    >
                      {ALL_BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-city" className="block font-semibold text-slate-800 mb-1">
                    City <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-city"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Nagpur"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900"
                    />
                  </div>
                  {errors.city && <p className="text-[11px] text-rose-600 mt-1">{errors.city}</p>}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="reg-address" className="block font-semibold text-slate-800 mb-1">
                    Location / Street Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="reg-address"
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="e.g. Civil Lines Medical Corridor"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900"
                    />
                  </div>
                  {errors.address && <p className="text-[11px] text-rose-600 mt-1">{errors.address}</p>}
                </div>

                <div>
                  <label htmlFor="reg-city" className="block font-semibold text-slate-800 mb-1">
                    City <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="reg-city"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Nagpur"
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900"
                  />
                  {errors.city && <p className="text-[11px] text-rose-600 mt-1">{errors.city}</p>}
                </div>
              </div>
            )}

            {/* Passwords */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-password" className="block font-semibold text-slate-800 mb-1">
                  Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && <p className="text-[11px] text-rose-600 mt-1">{errors.password}</p>}
              </div>

              <div>
                <label htmlFor="reg-confirm-password" className="block font-semibold text-slate-800 mb-1">
                  Confirm Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="reg-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-slate-900 font-mono"
                  />
                </div>
                {errors.confirmPassword && (
                  <p className="text-[11px] text-rose-600 mt-1">{errors.confirmPassword}</p>
                )}
              </div>
            </div>

            {/* Donor Consent */}
            {selectedRole === 'donor' && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentEmergencyAlerts}
                    onChange={(e) => setConsentEmergencyAlerts(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#C1272D] focus:ring-[#C1272D]"
                  />
                  <span className="text-[11px] text-slate-700 leading-relaxed">
                    I consent to receive verified emergency blood shortage alerts matching my blood group and city.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentFutureDrives}
                    onChange={(e) => setConsentFutureDrives(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#C1272D] focus:ring-[#C1272D]"
                  />
                  <span className="text-[11px] text-slate-700 leading-relaxed">
                    Notify me about upcoming NSS / community blood donation drives nearby.
                  </span>
                </label>
                {errors.consent && <p className="text-[11px] text-rose-600">{errors.consent}</p>}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#C1272D] hover:bg-[#A61E24] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>{isLoading ? 'Creating Account...' : `Register as ${meta.label}`}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Footer Navigation */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <span>
              Already have an account?{' '}
              <Link to="/login" className="text-[#C1272D] font-semibold hover:underline">
                Sign in here
              </Link>
            </span>
            {(selectedRole === 'hospital' || selectedRole === 'blood_bank') && (
              <Link to="/register/hospital" className="text-[#1E4C8A] font-semibold hover:underline">
                Full Hospital Onboarding &rarr;
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
