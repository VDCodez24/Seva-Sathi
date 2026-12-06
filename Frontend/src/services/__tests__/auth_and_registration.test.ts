import { describe, it, expect } from 'vitest';
import {
  PUBLIC_REGISTRATION_ROLES,
  getDashboardRouteForRole,
  isRoleAuthorizedForPath,
  resolvePostLoginRedirect,
  mapRoleString,
  formatAuthErrorMessage,
} from '../../utils/authRouting';
import type { UserRole } from '../../types';
import fs from 'fs';
import path from 'path';

describe('SevaSetu: Authentication, Registration & Role Routing Verification', () => {
  describe('1. Public Registration Role Restrictions', () => {
    it('allows only Donor, Hospital, Blood Bank, and NSS Organization for public registration', () => {
      expect(PUBLIC_REGISTRATION_ROLES).toEqual(['donor', 'hospital', 'blood_bank', 'ngo']);
      expect(PUBLIC_REGISTRATION_ROLES).not.toContain('admin');
      expect(PUBLIC_REGISTRATION_ROLES).not.toContain('hospital_staff');
    });
  });

  describe('2. Role Mapping & Trusted Dashboard Redirection', () => {
    it('maps database/metadata role strings consistently to UserRole', () => {
      expect(mapRoleString('ADMIN')).toBe('admin');
      expect(mapRoleString('HOSPITAL')).toBe('hospital');
      expect(mapRoleString('HOSPITAL_STAFF')).toBe('hospital_staff');
      expect(mapRoleString('BLOOD_BANK')).toBe('blood_bank');
      expect(mapRoleString('NGO')).toBe('ngo');
      expect(mapRoleString('NSS Coordinator')).toBe('ngo');
      expect(mapRoleString('DONOR')).toBe('donor');
      expect(mapRoleString('', 'donor')).toBe('donor');
    });

    it('redirects each role to its dedicated dashboard', () => {
      const expected: Record<UserRole, string> = {
        donor: '/donor/portal',
        hospital: '/hospital/dashboard',
        hospital_staff: '/hospital/staff/dashboard',
        blood_bank: '/blood-bank/dashboard',
        ngo: '/ngo/campaigns',
        admin: '/admin/command-center',
      };

      (Object.keys(expected) as UserRole[]).forEach((role) => {
        expect(getDashboardRouteForRole(role)).toBe(expected[role]);
      });
    });

    it('blocks cross-role URL redirection and falls back to the authenticated user dashboard', () => {
      expect(resolvePostLoginRedirect('donor', '/admin/command-center')).toBe('/donor/portal');
      expect(resolvePostLoginRedirect('hospital', '/blood-bank/dashboard')).toBe('/hospital/dashboard');
      expect(resolvePostLoginRedirect('blood_bank', '/hospital/requests/new')).toBe('/blood-bank/dashboard');
      expect(resolvePostLoginRedirect('ngo', '/hospital/dashboard')).toBe('/ngo/campaigns');
      expect(resolvePostLoginRedirect('hospital_staff', '/hospital/staff')).toBe('/hospital/staff/dashboard');
    });

    it('preserves authorized deep-link destinations after login', () => {
      expect(resolvePostLoginRedirect('hospital', '/hospital/requests/new')).toBe('/hospital/requests/new');
      expect(resolvePostLoginRedirect('blood_bank', '/blood-bank/near-expiry')).toBe('/blood-bank/near-expiry');
      expect(resolvePostLoginRedirect('ngo', '/organizer/telemetry')).toBe('/organizer/telemetry');
      expect(resolvePostLoginRedirect('donor', '/donor/registrations')).toBe('/donor/registrations');
      expect(resolvePostLoginRedirect('admin', '/admin/organizations')).toBe('/admin/organizations');
    });

    it('enforces strict path authorization per role', () => {
      expect(isRoleAuthorizedForPath('donor', '/donor/portal')).toBe(true);
      expect(isRoleAuthorizedForPath('donor', '/hospital/dashboard')).toBe(false);
      expect(isRoleAuthorizedForPath('ngo', '/ngo/campaigns')).toBe(true);
      expect(isRoleAuthorizedForPath('ngo', '/admin/settings')).toBe(false);
      expect(isRoleAuthorizedForPath('hospital_staff', '/hospital/staff')).toBe(false);
      expect(isRoleAuthorizedForPath('hospital', '/hospital/staff')).toBe(true);
    });
  });

  describe('3. Authentication Error Formatting', () => {
    it('translates raw Supabase Auth errors into clear user-facing messages', () => {
      expect(formatAuthErrorMessage('Invalid login credentials')).toContain('Invalid email or password');
      expect(formatAuthErrorMessage('Email not confirmed')).toContain('not verified');
      expect(formatAuthErrorMessage('User already registered')).toContain('already exists');
      expect(formatAuthErrorMessage('Password should be at least 6 characters')).toContain('at least 6 characters');
      expect(formatAuthErrorMessage('Failed to fetch')).toContain('authentication server');
    });
  });

  describe('4. Production Code Hygiene (No Hardcoded Demo Credentials in Auth UI)', () => {
    it('LoginPage and RegisterPage contain no hardcoded demo login credentials', () => {
      const loginPath = path.resolve(process.cwd(), 'Frontend/src/pages/LoginPage.tsx');
      const registerPath = path.resolve(process.cwd(), 'Frontend/src/pages/RegisterPage.tsx');
      const loginSrc = fs.readFileSync(loginPath, 'utf-8');
      const registerSrc = fs.readFileSync(registerPath, 'utf-8');

      expect(loginSrc).not.toContain('demo@');
      expect(loginSrc).not.toContain('password123');
      expect(loginSrc).toContain('/register');
      expect(loginSrc).toContain('Forgot password');

      expect(registerSrc).not.toContain('demo@');
      expect(registerSrc).not.toContain('password123');
      expect(registerSrc).toContain('PUBLIC_REGISTRATION_ROLES');
    });
  });
});
