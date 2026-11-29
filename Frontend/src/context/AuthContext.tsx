import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { UserRole, UserSession } from '../types';
import type { OrganizationStatus } from '../types/organization';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../store/appStore';

export interface SignUpParams {
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
  orgName?: string;
  staffTitle?: string;
}

export interface SignUpResult {
  requiresEmailConfirmation: boolean;
  session: UserSession | null;
}

interface AuthContextType {
  user: UserSession | null;
  isAuthenticated: boolean;
  login: (email: string, password: string, intendedRole: UserRole) => Promise<UserSession>;
  signUp: (params: SignUpParams) => Promise<SignUpResult>;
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

  // Keep verification status updated in realtime when store organization status changes
  useEffect(() => {
    if (user && user.orgId) {
      const matchedOrg = appState.organizations.find((o) => o.id === user.orgId);
      if (matchedOrg && matchedOrg.status !== user.verificationStatus) {
        setUser((prev) => (prev ? { ...prev, verificationStatus: matchedOrg.status } : null));
      }
    }
  }, [appState.organizations, user]);

  /**
   * Real Authentication via Supabase with Strict Role Enforcement
   */
  const mapRoleString = (raw: string, fallback: UserRole): UserRole => {
    const r = (raw || '').toLowerCase();
    if (r === 'admin' || r.includes('admin')) return 'admin';
    if (r === 'hospital_staff' || r.includes('staff')) return 'hospital_staff';
    if (r === 'blood_bank' || r.includes('bank')) return 'blood_bank';
    if (r === 'ngo' || r.includes('ngo')) return 'ngo';
    if (r === 'donor' || r.includes('donor')) return 'donor';
    if (r === 'hospital' || r.includes('hospital')) return 'hospital';
    return fallback;
  };

  const login = async (
    email: string,
    password: string,
    intendedRole: UserRole
  ): Promise<UserSession> => {
    const cleanEmail = email.trim().toLowerCase();

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      throw new Error(error.message || 'Invalid email or password.');
    }

    const token = data.session?.access_token || '';
    const meta = (data.user?.user_metadata || {}) as Record<string, string | undefined>;

    let actualRole: UserRole = intendedRole;
    let actualOrgId = meta.organization_id || '';
    let actualOrgName = meta.org_name || 'SevaSetu Network Member';
    let actualUserName = meta.full_name || cleanEmail;
    let staffTitle: string | undefined = meta.staff_title;
    let verificationStatus: OrganizationStatus = 'VERIFIED';

    // Fetch user profile from Supabase
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (profile) {
      actualRole = mapRoleString(profile.role, intendedRole);
      actualUserName = profile.full_name || actualUserName;
      actualOrgId = profile.organization_id || actualOrgId;
      staffTitle = profile.staff_title || staffTitle;
    } else if (meta.role) {
      actualRole = mapRoleString(meta.role, intendedRole);
    }

    // Strict Role Enforcement: selected portal role must match authenticated user's role
    const isHospitalMatch =
      (intendedRole === 'hospital' && (actualRole === 'hospital' || actualRole === 'hospital_staff')) ||
      (intendedRole === 'hospital_staff' && actualRole === 'hospital_staff');

    const roleMatches =
      actualRole === intendedRole ||
      (intendedRole === 'hospital' && actualRole === 'hospital_staff');

    if (!roleMatches && !isHospitalMatch) {
      await supabase.auth.signOut().catch(() => {});
      let roleLabel = 'Hospital';
      if (actualRole === 'blood_bank') roleLabel = 'Blood Bank';
      else if (actualRole === 'admin') roleLabel = 'Admin';
      else if (actualRole === 'ngo') roleLabel = 'NSS Organization';
      else if (actualRole === 'donor') roleLabel = 'Donor';

      throw new Error(
        `This account is registered as a ${roleLabel} account. Please use the ${roleLabel} login option.`
      );
    }

    // Find current organization verification status from store
    const currentOrg = actualOrgId ? appState.organizations.find((o) => o.id === actualOrgId) : undefined;
    if (currentOrg) {
      verificationStatus = currentOrg.status;
      actualOrgName = currentOrg.name;
    }

    if (verificationStatus === 'SUSPENDED') {
      console.warn(`[Auth] Facility ${actualOrgName} is currently SUSPENDED.`);
    }

    const session: UserSession = {
      email: cleanEmail,
      role: actualRole,
      userName: actualUserName,
      staffTitle,
      orgName: actualOrgName,
      orgId: actualOrgId,
      verificationStatus,
      token,
    };

    sessionStorage.removeItem('raktsetu_explicit_logout');
    setAppStoreSession(actualRole, cleanEmail, actualOrgName);
    setUser(session);
    return session;
  };

  /**
   * Real First-Time User Sign Up via Supabase Auth
   */
  const signUp = async (params: SignUpParams): Promise<SignUpResult> => {
    const cleanEmail = params.email.trim().toLowerCase();
    const roleUpper = params.role.toUpperCase();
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
        data: {
          full_name: params.fullName.trim(),
          role: params.role,
          org_name: orgName,
          staff_title: params.staffTitle,
        },
      },
    });

    if (error) {
      throw new Error(error.message || 'Unable to create account.');
    }

    // Best-effort profile record sync (works immediately when session is active)
    if (data.session) {
      await supabase
        .from('profiles')
        .upsert(
          {
            email: cleanEmail,
            full_name: params.fullName.trim(),
            role: roleUpper,
            staff_title: params.staffTitle || null,
            status: 'ACTIVE',
            last_active_at: new Date().toISOString(),
          },
          { onConflict: 'email' }
        )
        .then(() => {}, () => {});

      const session: UserSession = {
        email: cleanEmail,
        role: params.role,
        userName: params.fullName.trim(),
        staffTitle: params.staffTitle,
        orgName,
        orgId: '',
        verificationStatus: 'VERIFIED',
        token: data.session.access_token,
      };

      sessionStorage.removeItem('raktsetu_explicit_logout');
      setAppStoreSession(params.role, cleanEmail, orgName);
      setUser(session);
      return { requiresEmailConfirmation: false, session };
    }

    return { requiresEmailConfirmation: true, session: null };
  };

  /**
   * Logout
   */
  const logout = async () => {
    try {
      await supabase.auth.signOut();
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
    }): UserSession => {
      const cleanEmail = params.email.trim().toLowerCase();
      const session: UserSession = {
        email: cleanEmail,
        role: params.role,
        userName: params.userName,
        orgName: params.orgName,
        orgId: params.orgId,
        verificationStatus: 'VERIFIED',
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

        // Also update local registered org if present
        try {
          const rawReg = localStorage.getItem('raktsetu_registered_org_v1');
          if (rawReg) {
            const regData = JSON.parse(rawReg);
            if (profileData.orgName) regData.organizationName = profileData.orgName;
            if (profileData.userName) regData.adminName = profileData.userName;
            if (profileData.phone) regData.contactNumber = profileData.phone;
            if (profileData.address) regData.address = profileData.address;
            if (profileData.city) regData.city = profileData.city;
            localStorage.setItem('raktsetu_registered_org_v1', JSON.stringify(regData));
          }
        } catch {}

        // Also attempt non-blocking background Supabase sync
        if (prev.email) {
          Promise.resolve(
            supabase
              .from('profiles')
              .update({
                full_name: updated.userName,
                staff_title: updated.staffTitle,
              })
              .eq('email', prev.email)
          ).catch(() => {});
        }
        if (prev.orgId) {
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
        login,
        signUp,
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
