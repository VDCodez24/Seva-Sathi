-- ============================================================================
-- SEVASETU: Authentication, Registration & Strict RBAC Repair Migration
-- Migration: 20261206_sevasetu_auth_registration_fix.sql
-- Fixes:
--   1. Extends profiles.role CHECK constraint to allow NGO and DONOR.
--   2. Adds profiles.phone column for unified contact storage.
--   3. Adds secure auth.users -> public.profiles trigger (blocks self-admin).
--   4. Adds safe INSERT/UPDATE RLS policies for profiles, organizations, donors.
-- ============================================================================

-- 1. Extend profiles table to support all 6 SevaSetu roles & phone
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone VARCHAR(64);

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('ADMIN', 'HOSPITAL', 'BLOOD_BANK', 'HOSPITAL_STAFF', 'NGO', 'DONOR'));

-- Ensure organizations.type supports ngo as well
ALTER TABLE public.organizations
  DROP CONSTRAINT IF EXISTS organizations_type_check;

ALTER TABLE public.organizations
  ADD CONSTRAINT organizations_type_check
  CHECK (type IN ('hospital', 'blood_bank', 'ngo'));

-- 2. Secure Trigger: Auto-create profile (and donor/org records) on auth.users signup
--    Never allows public self-assignment of ADMIN role.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw_role TEXT;
  v_safe_role VARCHAR(32);
  v_full_name VARCHAR(255);
  v_email VARCHAR(255);
  v_phone VARCHAR(64);
  v_org_id VARCHAR(64);
  v_org_name VARCHAR(255);
  v_org_type VARCHAR(32);
  v_city VARCHAR(128);
  v_address TEXT;
  v_license VARCHAR(128);
  v_blood_group VARCHAR(8);
  v_staff_title VARCHAR(128);
  v_donor_id VARCHAR(64);
BEGIN
  v_email := LOWER(COALESCE(NEW.email, ''));
  v_raw_role := LOWER(COALESCE(NEW.raw_user_meta_data ->> 'role', 'donor'));

  -- Strict security invariant: public signup can NEVER assign ADMIN
  IF v_raw_role = 'hospital' THEN
    v_safe_role := 'HOSPITAL';
    v_org_type := 'hospital';
  ELSIF v_raw_role = 'blood_bank' THEN
    v_safe_role := 'BLOOD_BANK';
    v_org_type := 'blood_bank';
  ELSIF v_raw_role = 'ngo' THEN
    v_safe_role := 'NGO';
    v_org_type := 'ngo';
  ELSIF v_raw_role = 'hospital_staff' THEN
    v_safe_role := 'HOSPITAL_STAFF';
  ELSE
    v_safe_role := 'DONOR';
  END IF;

  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    SPLIT_PART(v_email, '@', 1)
  );
  v_phone := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'phone'), '');
  v_org_id := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'organization_id'), '');
  v_org_name := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'org_name'), '');
  v_city := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'city'), ''), 'Nagpur');
  v_address := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'address'), ''), 'Pending Address Verification');
  v_license := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'license_number'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'registration_number'), ''),
    'REG-' || UPPER(SUBSTR(REPLACE(NEW.id::text, '-', ''), 1, 8))
  );
  v_blood_group := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'blood_group'), ''), 'O+');
  v_staff_title := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'staff_title'), '');

  -- Create PENDING organization record for organization roles if org_name provided
  IF v_safe_role IN ('HOSPITAL', 'BLOOD_BANK', 'NGO') AND v_org_name IS NOT NULL THEN
    IF v_org_id IS NULL THEN
      v_org_id := 'ORG-' ||
        CASE v_org_type
          WHEN 'blood_bank' THEN 'BANK-'
          WHEN 'ngo' THEN 'NGO-'
          ELSE 'HOSP-'
        END ||
        UPPER(SUBSTR(REPLACE(NEW.id::text, '-', ''), 1, 6));
    END IF;

    INSERT INTO public.organizations (
      id, name, code, type, status, license_number, registration_number,
      address, city, state, pincode, primary_phone, email, contact_person
    )
    VALUES (
      v_org_id,
      v_org_name,
      SUBSTR(v_org_id, 1, 32),
      v_org_type,
      'PENDING',
      v_license,
      v_license,
      v_address,
      v_city,
      'Maharashtra',
      '440001',
      COALESCE(v_phone, 'Not Provided'),
      v_email,
      v_full_name
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  -- Upsert user profile linked to auth.users(id)
  INSERT INTO public.profiles (
    auth_user_id, email, full_name, role, organization_id, staff_title, phone, status, last_active_at
  )
  VALUES (
    NEW.id,
    v_email,
    v_full_name,
    v_safe_role,
    v_org_id,
    v_staff_title,
    v_phone,
    'ACTIVE',
    NOW()
  )
  ON CONFLICT (email) DO UPDATE SET
    auth_user_id = COALESCE(public.profiles.auth_user_id, EXCLUDED.auth_user_id),
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
    phone = COALESCE(EXCLUDED.phone, public.profiles.phone),
    organization_id = COALESCE(public.profiles.organization_id, EXCLUDED.organization_id),
    updated_at = NOW();

  -- Create donor profile for DONOR accounts
  IF v_safe_role = 'DONOR' THEN
    v_donor_id := 'DNR-' || UPPER(SUBSTR(REPLACE(NEW.id::text, '-', ''), 1, 8));
    INSERT INTO public.donor_profiles (
      id, full_name, email, phone, blood_group, city,
      consent_emergency_alerts, consent_future_drives
    )
    VALUES (
      v_donor_id,
      v_full_name,
      v_email,
      COALESCE(v_phone, 'Not Provided'),
      v_blood_group,
      v_city,
      COALESCE((NEW.raw_user_meta_data ->> 'consent_emergency_alerts')::boolean, true),
      COALESCE((NEW.raw_user_meta_data ->> 'consent_future_drives')::boolean, true)
    )
    ON CONFLICT (email) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Tighten Profiles RLS (allow own insert without ADMIN, prevent role self-escalation)
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
FOR INSERT WITH CHECK (
  (
    auth.uid() = auth_user_id
    OR LOWER(email) = LOWER(auth.jwt() ->> 'email')
  )
  AND UPPER(role) <> 'ADMIN'
);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
FOR UPDATE USING (
  auth.uid() = id
  OR auth.uid() = auth_user_id
  OR LOWER(email) = LOWER(auth.jwt() ->> 'email')
  OR public.current_user_role() = 'admin'
)
WITH CHECK (
  public.current_user_role() = 'admin'
  OR (
    UPPER(role) <> 'ADMIN'
    AND role = COALESCE(
      (SELECT p.role FROM public.profiles p WHERE p.auth_user_id = auth.uid() LIMIT 1),
      role
    )
    AND organization_id IS NOT DISTINCT FROM (
      SELECT p.organization_id FROM public.profiles p WHERE p.auth_user_id = auth.uid() LIMIT 1
    )
  )
);

-- 4. Allow authenticated registration of PENDING organizations (cannot self-verify)
DROP POLICY IF EXISTS "organizations_authenticated_register_pending" ON public.organizations;
CREATE POLICY "organizations_authenticated_register_pending" ON public.organizations
FOR INSERT WITH CHECK (
  auth.role() = 'authenticated'
  AND status = 'PENDING'
);

-- 5. Enable RLS on donor_profiles with strict owner + clinical read access
ALTER TABLE public.donor_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "donor_profiles_select" ON public.donor_profiles;
CREATE POLICY "donor_profiles_select" ON public.donor_profiles
FOR SELECT USING (
  LOWER(email) = LOWER(auth.jwt() ->> 'email')
  OR public.current_user_role() IN ('admin', 'hospital', 'hospital_staff', 'blood_bank', 'ngo')
);

DROP POLICY IF EXISTS "donor_profiles_insert_own" ON public.donor_profiles;
CREATE POLICY "donor_profiles_insert_own" ON public.donor_profiles
FOR INSERT WITH CHECK (
  LOWER(email) = LOWER(auth.jwt() ->> 'email')
  OR public.current_user_role() = 'admin'
);

DROP POLICY IF EXISTS "donor_profiles_update_own" ON public.donor_profiles;
CREATE POLICY "donor_profiles_update_own" ON public.donor_profiles
FOR UPDATE USING (
  LOWER(email) = LOWER(auth.jwt() ->> 'email')
  OR public.current_user_role() = 'admin'
);
