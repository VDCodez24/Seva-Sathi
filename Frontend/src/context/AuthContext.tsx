import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { BloodGroup, UserRole, UserSession } from '../types';
import type { OrganizationStatus } from '../types/organization';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useAppStore } from '../store/appStore';
import {
  mapRoleString,
  formatAuthErrorMessage,
  getRoleDisplayLabel,
} from '../utils/authRouting';

export interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
  orgName?: string;
  staffTitle?: string;
  phone?: string;
  bloodGroup?: BloodGroup;
  city?: string;
  address?: string;
  licenseNumber?: string;
  registrationNumber?: string;
  consentEmergencyAlerts?: boolean;
  consentFutureDrives?: boolean;
}

export interface SignUpResult {
  requiresEmailConfirmation: boolean;
  session: UserSession | null;
  profileRecoveryWarning?: string;
}

interface AuthContextType {
  user: UserSession | null;
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  login: (email: string, password: string, intendedRole?: UserRole) => Promise<UserSession>;
  signUp: (params: SignUpParams) => Promise<SignUpResult>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserVerification: (status: OrganizationStatus) => void;
  updateUserHospital: (orgId: string, orgName: string) => void;
  updateUserProfile: (profileData: {
    userName?: string;
    orgName?: string;
    staffTitle?: string;
    phone?: string;
    address?: string;
    city?: string;
  }) => void;
  loginAsRegisteredOrganization: (params: {
    email: string;
    role: UserRole;
    orgId: string;
    orgName: string;
    userName: string;
    verificationStatus?: OrganizationStatus;
  }) => UserSession;
}

const STORAGE_KEY = 'raktsetu_session_v2';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { setSession: setAppStoreSession, logout: appStoreLogout, state: appState } = useAppStore();

  const [user, setUser] = useState<UserSession | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(isSupabaseConfigured);

  // Sync user state to localStorage and AppStore
  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
        setAppStoreSession(user.role, user.email, user.orgName);
      } else {
        localStorage.removeItem(STORAGE_KEY);
        appStoreLogout();
      }
    } catch (e) {
      console.error('Failed to sync auth state', e);
    }
  }, [user, setAppStoreSession, appStoreLogout]);

  /**
   * Resolves a verified UserSession from Supabase `profiles` + `organizations`
   * with safe profile-recovery if the profile row was not yet created.
   */
  const buildSessionFromAuthUser = useCallback(
    async (authUser: { id: string; email?: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> }, accessToken: string): Promise<UserSession> => {
      const cleanEmail = (authUser.email || '').trim().toLowerCase();
      const userMeta = (authUser.user_metadata || {}) as Record<string, unknown>;
      const appMeta = (authUser.app_metadata || {}) as Record<string, unknown>;

      // Query profiles by auth_user_id first, then by email
      let { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('*')
        .or(`auth_user_id.eq.${authUser.id},email.eq.${cleanEmail}`)
        .limit(1)
        .maybeSingle();

      if (profileErr) {
        console.warn('[Auth] Profile lookup warning:', profileErr.message);
      }

      // Determine safe fallback role (never allow self-escalation to admin from user_metadata)
      const appMetaRole = typeof appMeta.role === 'string' ? mapRoleString(appMeta.role, 'donor') : null;
      const rawUserMetaRole = typeof userMeta.role === 'string' ? mapRoleString(userMeta.role, 'donor') : 'donor';
      const safeMetaRole: UserRole =
        appMetaRole === 'admin'
          ? 'admin'
          : rawUserMetaRole === 'admin'
          ? 'donor'
          : rawUserMetaRole;

      // Recovery mechanism: if authenticated in Supabase Auth but profile row is missing,
      // attempt to provision the profile from metadata so the user isn't stuck.
      if (!profile && cleanEmail) {
        const recoveredFullName =
          (typeof userMeta.full_name === 'string' && userMeta.full_name.trim()) ||
          cleanEmail.split('@')[0];
        const recoveredOrgId =
          typeof userMeta.organization_id === 'string' && userMeta.organization_id.trim()
            ? userMeta.organization_id.trim()
            : null;
        const recoveredPhone =
          typeof userMeta.phone === 'string' && userMeta.phone.trim()
            ? userMeta.phone.trim()
            : null;

        const { data: insertedProfile, error: recoveryErr } = await supabase
          .from('profiles')
          .upsert(
            {
              auth_user_id: authUser.id,
              email: cleanEmail,
              full_name: recoveredFullName,
              role: safeMetaRole.toUpperCase(),
              organization_id: recoveredOrgId,
              phone: recoveredPhone,
              status: 'ACTIVE',
              last_active_at: new Date().toISOString(),
            },
            { onConflict: 'email' }
          )
          .select('*')
          .maybeSingle();

        if (!recoveryErr && insertedProfile) {
          profile = insertedProfile;
        } else if (recoveryErr) {
          console.warn('[Auth] Profile recovery notice:', recoveryErr.message);
        }
      }

      if (profile && profile.status === 'DEACTIVATED') {
        await supabase.auth.signOut().catch(() => {});
        throw new Error('This account has been deactivated. Please contact your administrator.');
      }

      if (profile && profile.status === 'SUSPENDED') {
        await supabase.auth.signOut().catch(() => {});
        throw new Error('This account is currently suspended pending compliance review.');
      }

      const actualRole: UserRole = profile
        ? mapRoleString(profile.role, safeMetaRole)
        : safeMetaRole;

      let actualOrgId: string =
        (profile?.organization_id as string) ||
        (typeof userMeta.organization_id === 'string' ? userMeta.organization_id : '') ||
        '';
      let actualOrgName: string =
        (typeof userMeta.org_name === 'string' && userMeta.org_name) ||
        (actualRole === 'donor'
          ? 'Volunteer Blood Donor Network'
          : actualRole === 'admin'
          ? 'State Directorate of Health'
          : 'SevaSetu Network Member');
      const actualUserName: string =
        (profile?.full_name as string) ||
        (typeof userMeta.full_name === 'string' && userMeta.full_name) ||
        cleanEmail;
      const staffTitle: string | undefined =
        (profile?.staff_title as string | undefined) ||
        (typeof userMeta.staff_title === 'string' ? userMeta.staff_title : undefined);
      let verificationStatus: OrganizationStatus = 'VERIFIED';

      // Look up organization status from Supabase first, then local store
      if (actualOrgId) {
        const { data: orgRecord } = await supabase
          .from('organizations')
          .select('id, name, status')
          .eq('id', actualOrgId)
          .maybeSingle();

        if (orgRecord) {
          actualOrgName = orgRecord.name || actualOrgName;
          verificationStatus = (orgRecord.status as OrganizationStatus) || 'PENDING';
        } else {
          const storeOrg = appState.organizations.find((o) => o.id === actualOrgId);
          if (storeOrg) {
            actualOrgName = storeOrg.name;
            verificationStatus = storeOrg.status;
          }
        }
      }

      return {
        email: cleanEmail,
        role: actualRole,
        userName: actualUserName,
        staffTitle,
        orgName: actualOrgName,
        orgId: actualOrgId,
        phone: (profile?.phone as string | undefined) || (typeof userMeta.phone === 'string' ? userMeta.phone : undefined),
        verificationStatus,
        token: accessToken,
      };
    },
    [appState.organizations]
  );

  // Restore Supabase Auth session on mount & listen for auth state changes
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsAuthLoading(false);
      return;
    }

    let mounted = true;

    const restoreSession = async () => {
      try {
        if (sessionStorage.getItem('raktsetu_explicit_logout') === 'true') {
          if (mounted) {
            setUser(null);
            setIsAuthLoading(false);
          }
          return;
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user && mounted) {
          const restored = await buildSessionFromAuthUser(session.user, session.access_token);
          if (mounted) {
            setUser(restored);
          }
        } else if (mounted) {
          // Clear stale fake/expired local session if Supabase has no active session
          setUser((prev) => (prev && prev.token?.startsWith('auth_') ? prev : null));
        }
      } catch (err) {
        console.warn('[Auth] Session restoration error:', err);
      } finally {
        if (mounted) setIsAuthLoading(false);
      }
    };

    restoreSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        setUser(null);
        return;
      }
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.user) {
        try {
          const refreshed = await buildSessionFromAuthUser(session.user, session.access_token);
          if (mounted) {
            sessionStorage.removeItem('raktsetu_explicit_logout');
            setUser(refreshed);
          }
        } catch (err) {
          console.warn('[Auth] Auth state refresh error:', err);
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [buildSessionFromAuthUser]);

  /**
   * Real Authentication via Supabase
   * Determines the user's actual role from trusted database/profile records.
   */
  const login = async (
    email: string,
    password: string,
    intendedRole?: UserRole
  ): Promise<UserSession> => {
    if (!isSupabaseConfigured) {
      throw new Error(
        'Authentication service is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.'
      );
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      throw new Error('Please enter both your email address and password.');
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error || !data.user || !data.session) {
      throw new Error(formatAuthErrorMessage(error?.message));
    }

    const session = await buildSessionFromAuthUser(data.user, data.session.access_token);

    // Optional strict portal check only when caller explicitly requests a specific role
    if (intendedRole) {
      const isHospitalMatch =
        intendedRole === 'hospital' &&
        (session.role === 'hospital' || session.role === 'hospital_staff');
      if (session.role !== intendedRole && !isHospitalMatch) {
        await supabase.auth.signOut().catch(() => {});
        const label = getRoleDisplayLabel(session.role);
        throw new Error(
          `This account is registered as a ${label} account. Please sign in using the ${label} portal.`
        );
      }
    }

    sessionStorage.removeItem('raktsetu_explicit_logout');
    setAppStoreSession(session.role, cleanEmail, session.orgName);
    setUser(session);
    return session;
  };

  /**
   * Real First-Time User Sign Up via Supabase Auth + Profile & Organization Creation
   */
  const signUp = async (params: SignUpParams): Promise<SignUpResult> => {
    if (params.role === 'admin') {
      throw new Error('Administrator accounts cannot be created via public registration.');
    }

    if (!isSupabaseConfigured) {
      throw new Error(
        'Authentication service is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.'
      );
    }

    const cleanEmail = params.email.trim().toLowerCase();
    const roleUpper = params.role.toUpperCase();
    const isOrgRole = params.role === 'hospital' || params.role === 'blood_bank' || params.role === 'ngo';
    const generatedOrgId = isOrgRole
      ? 'ORG-' +
        (params.role === 'blood_bank' ? 'BANK-' : params.role === 'ngo' ? 'NGO-' : 'HOSP-') +
        Math.random().toString(36).substring(2, 8).toUpperCase()
      : '';

    const orgName =
      params.orgName?.trim() ||
      (params.role === 'donor'
        ? 'Volunteer Blood Donor Network'
        : params.role === 'ngo'
        ? 'NSS / Voluntary Organization'
        : 'SevaSetu Member Facility');

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: params.password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: {
          full_name: params.fullName.trim(),
          role: params.role,
          org_name: orgName,
          organization_id: generatedOrgId || undefined,
          staff_title: params.staffTitle,
          phone: params.phone?.trim(),
          blood_group: params.bloodGroup,
          city: params.city?.trim(),
          address: params.address?.trim(),
          license_number: params.licenseNumber?.trim(),
          registration_number: params.registrationNumber?.trim(),
          consent_emergency_alerts: params.consentEmergencyAlerts ?? true,
          consent_future_drives: params.consentFutureDrives ?? true,
        },
      },
    });

    if (error) {
      throw new Error(formatAuthErrorMessage(error.message));
    }

    // Supabase returns a user with empty identities array when email is already registered (if confirmation is enabled)
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('An account with this email already exists. Please sign in instead.');
    }

    // If email confirmation is required, the DB trigger on auth.users creates the profile/org
    if (!data.session || !data.user) {
      return { requiresEmailConfirmation: true, session: null };
    }

    let profileRecoveryWarning: string | undefined;
    let verificationStatus: OrganizationStatus = isOrgRole ? 'PENDING' : 'VERIFIED';

    // 1. Create PENDING organization record if this is an organization role
    if (isOrgRole && generatedOrgId) {
      const { error: orgErr } = await supabase.from('organizations').upsert(
        {
          id: generatedOrgId,
          name: orgName,
          code: generatedOrgId.substring(0, 32),
          type: params.role,
          status: 'PENDING',
          license_number: params.licenseNumber?.trim() || params.registrationNumber?.trim() || 'LIC-' + Date.now(),
          registration_number: params.registrationNumber?.trim() || params.licenseNumber?.trim() || 'REG-' + Date.now(),
          address: params.address?.trim() || 'Pending Address Verification',
          city: params.city?.trim() || 'Nagpur',
          state: 'Maharashtra',
          pincode: '440001',
          primary_phone: params.phone?.trim() || 'Not Provided',
          email: cleanEmail,
          contact_person: params.fullName.trim(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );

      if (orgErr) {
        console.warn('[SignUp] Organization record warning:', orgErr.message);
        profileRecoveryWarning =
          'Your account was created, but organization details could not be fully synced. You can complete your profile after signing in.';
      }
    }

    // 2. Create/update profile record
    const { error: profErr } = await supabase.from('profiles').upsert(
      {
        auth_user_id: data.user.id,
        email: cleanEmail,
        full_name: params.fullName.trim(),
        role: roleUpper,
        organization_id: generatedOrgId || null,
        staff_title: params.staffTitle || null,
        phone: params.phone?.trim() || null,
        status: 'ACTIVE',
        last_active_at: new Date().toISOString(),
      },
      { onConflict: 'email' }
    );

    if (profErr) {
      console.warn('[SignUp] Profile record warning:', profErr.message);
      profileRecoveryWarning =
        profileRecoveryWarning ||
        'Your account was created, but your profile record is still syncing. Please refresh or sign in again.';
    }

    // 3. Create donor_profiles record if role === 'donor'
    if (params.role === 'donor') {
      const donorId = 'DNR-' + data.user.id.replace(/-/g, '').substring(0, 8).toUpperCase();
      const { error: donorErr } = await supabase.from('donor_profiles').upsert(
        {
          id: donorId,
          full_name: params.fullName.trim(),
          email: cleanEmail,
          phone: params.phone?.trim() || 'Not Provided',
          blood_group: params.bloodGroup || 'O+',
          city: params.city?.trim() || 'Nagpur',
          consent_emergency_alerts: params.consentEmergencyAlerts ?? true,
          consent_future_drives: params.consentFutureDrives ?? true,
        },
        { onConflict: 'email' }
      );

      if (donorErr) {
        console.warn('[SignUp] Donor profile warning:', donorErr.message);
      }
    }

    const session: UserSession = {
      email: cleanEmail,
      role: params.role,
      userName: params.fullName.trim(),
      staffTitle: params.staffTitle,
      orgName,
      orgId: generatedOrgId,
      phone: params.phone?.trim(),
      address: params.address?.trim(),
      city: params.city?.trim(),
      verificationStatus,
      token: data.session.access_token,
    };

    sessionStorage.removeItem('raktsetu_explicit_logout');
    setAppStoreSession(params.role, cleanEmail, orgName);
    setUser(session);
    return { requiresEmailConfirmation: false, session, profileRecoveryWarning };
  };

  /**
   * Password Reset via Supabase Auth
   */
  const resetPassword = async (email: string): Promise<void> => {
    if (!isSupabaseConfigured) {
      throw new Error(
        'Authentication service is not configured. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.'
      );
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      throw new Error('Please enter your email address to receive a password reset link.');
    }

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/login`,
    });

    if (error) {
      throw new Error(formatAuthErrorMessage(error.message));
    }
  };

  /**
   * Logout
   */
  const logout = async () => {
    try {
      if (isSupabaseConfigured) {
        await supabase.auth.signOut();
      }
    } catch {
      // ignore
    }
    sessionStorage.setItem('raktsetu_explicit_logout', 'true');
    setUser(null);
    appStoreLogout();
  };

  const updateUserVerification = useCallback((status: OrganizationStatus) => {
    setUser((prev) => (prev ? { ...prev, verificationStatus: status } : null));
  }, []);

  const updateUserHospital = useCallback((orgId: string, orgName: string) => {
    setUser((prev) => {
      if (!prev) return null;
      const updated: UserSession = { ...prev, orgId, orgName };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        setAppStoreSession(updated.role, updated.email, orgName);
      } catch (e) {
        console.error('Failed to update user hospital linkage', e);
      }
      return updated;
    });
  }, [setAppStoreSession]);

  const loginAsRegisteredOrganization = useCallback(
    (params: {
      email: string;
      role: UserRole;
      orgId: string;
      orgName: string;
      userName: string;
      verificationStatus?: OrganizationStatus;
    }): UserSession => {
      const cleanEmail = params.email.trim().toLowerCase();
      const session: UserSession = {
        email: cleanEmail,
        role: params.role,
        userName: params.userName,
        orgName: params.orgName,
        orgId: params.orgId,
        verificationStatus: params.verificationStatus || 'PENDING',
        token: 'auth_' + Math.random().toString(36).substring(2),
      };

      sessionStorage.removeItem('raktsetu_explicit_logout');
      setAppStoreSession(params.role, cleanEmail, params.orgName);
      setUser(session);
      return session;
    },
    [setAppStoreSession]
  );

  const updateUserProfile = useCallback(
    (profileData: {
      userName?: string;
      orgName?: string;
      staffTitle?: string;
      phone?: string;
      address?: string;
      city?: string;
    }) => {
      setUser((prev) => {
        if (!prev) return null;
        const updated: UserSession = {
          ...prev,
          userName: profileData.userName !== undefined ? profileData.userName : prev.userName,
          orgName: profileData.orgName !== undefined ? profileData.orgName : prev.orgName,
          staffTitle: profileData.staffTitle !== undefined ? profileData.staffTitle : prev.staffTitle,
          phone: profileData.phone !== undefined ? profileData.phone : prev.phone,
          address: profileData.address !== undefined ? profileData.address : prev.address,
          city: profileData.city !== undefined ? profileData.city : prev.city,
        };

        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
          setAppStoreSession(updated.role, updated.email, updated.orgName);
        } catch (e) {
          console.error('Failed to sync updated profile state', e);
        }

        // Also attempt non-blocking background Supabase sync
        if (prev.email && isSupabaseConfigured) {
          Promise.resolve(
            supabase
              .from('profiles')
              .update({
                full_name: updated.userName,
                staff_title: updated.staffTitle,
                phone: updated.phone,
              })
              .eq('email', prev.email)
          ).catch(() => {});
        }
        if (prev.orgId && isSupabaseConfigured) {
          Promise.resolve(
            supabase
              .from('organizations')
              .update({
                name: updated.orgName,
                primary_phone: updated.phone,
                address: updated.address,
                city: updated.city,
                contact_person: updated.userName,
              })
              .eq('id', prev.orgId)
          ).catch(() => {});
        }

        return updated;
      });
    },
    [setAppStoreSession]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isAuthLoading,
        login,
        signUp,
        resetPassword,
        logout,
        updateUserVerification,
        updateUserHospital,
        updateUserProfile,
        loginAsRegisteredOrganization,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
