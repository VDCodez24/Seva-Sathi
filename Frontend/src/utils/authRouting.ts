import type { UserRole } from '../types';

/**
 * Publicly self-registrable roles (Admin is strictly excluded).
 */
export type PublicRegistrationRole = 'donor' | 'hospital' | 'blood_bank' | 'ngo';

export const PUBLIC_REGISTRATION_ROLES: readonly PublicRegistrationRole[] = [
  'donor',
  'hospital',
  'blood_bank',
  'ngo',
] as const;

/**
 * Maps arbitrary role strings from database/JWT metadata to canonical UserRole.
 */
export function mapRoleString(raw: string | undefined | null, fallback: UserRole = 'donor'): UserRole {
  const r = (raw || '').trim().toLowerCase();
  if (r === 'admin' || r.includes('admin')) return 'admin';
  if (r === 'hospital_staff' || r.includes('staff')) return 'hospital_staff';
  if (r === 'blood_bank' || r.includes('bank')) return 'blood_bank';
  if (r === 'ngo' || r.includes('ngo') || r.includes('nss')) return 'ngo';
  if (r === 'donor' || r.includes('donor')) return 'donor';
  if (r === 'hospital' || r.includes('hospital')) return 'hospital';
  return fallback;
}

/**
 * Returns the canonical home dashboard route for each authenticated role.
 */
export function getDashboardRouteForRole(role: UserRole): string {
  switch (role) {
    case 'admin':
      return '/admin/command-center';
    case 'blood_bank':
      return '/blood-bank/dashboard';
    case 'hospital_staff':
      return '/hospital/staff/dashboard';
    case 'ngo':
      return '/ngo/campaigns';
    case 'donor':
      return '/donor/portal';
    case 'hospital':
    default:
      return '/hospital/dashboard';
  }
}

/**
 * Checks whether an authenticated role is authorized to visit a given pathname.
 */
export function isRoleAuthorizedForPath(role: UserRole, path: string): boolean {
  if (path.startsWith('/admin')) return role === 'admin';
  if (path === '/hospital/staff') return role === 'hospital' || role === 'admin';
  if (path.startsWith('/hospital')) return role === 'hospital' || role === 'hospital_staff' || role === 'admin';
  if (path.startsWith('/blood-bank') || path.startsWith('/near-expiry') || path.startsWith('/inventory')) {
    return role === 'blood_bank' || role === 'admin';
  }
  if (path.startsWith('/ngo') || path.startsWith('/organizer') || path.startsWith('/telemetry')) {
    return role === 'ngo' || role === 'admin';
  }
  if (path.startsWith('/donor')) return role === 'donor' || role === 'admin';
  return false;
}

/**
 * Resolves the safe post-login redirect path, preserving `requestedFrom` only if authorized.
 */
export function resolvePostLoginRedirect(role: UserRole, requestedFrom?: string): string {
  if (
    requestedFrom &&
    requestedFrom !== '/login' &&
    requestedFrom !== '/register' &&
    requestedFrom !== '/unauthorized' &&
    isRoleAuthorizedForPath(role, requestedFrom)
  ) {
    return requestedFrom;
  }
  return getDashboardRouteForRole(role);
}

/**
 * Human-readable label for a role.
 */
export function getRoleDisplayLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'hospital':
      return 'Hospital';
    case 'hospital_staff':
      return 'Hospital Staff';
    case 'blood_bank':
      return 'Blood Bank';
    case 'ngo':
      return 'NSS Organization';
    case 'donor':
      return 'Donor';
  }
}

/**
 * Translates raw Supabase Auth errors into clear, actionable user messages.
 */
export function formatAuthErrorMessage(rawMessage: string | undefined | null): string {
  const msg = (rawMessage || '').trim();
  const lower = msg.toLowerCase();

  if (!msg) {
    return 'Authentication failed. Please check your details and try again.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password. Please verify your credentials or register a new account.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email address is not verified yet. Please check your inbox for the confirmation link.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (lower.includes('password') && lower.includes('at least')) {
    return 'Password is too weak. Please use at least 6 characters.';
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('fetch')) {
    return 'Unable to reach the authentication server. Please check your internet connection and Supabase configuration.';
  }
  if (lower.includes('rate limit')) {
    return 'Too many authentication attempts. Please wait a moment and try again.';
  }
  return msg;
}
