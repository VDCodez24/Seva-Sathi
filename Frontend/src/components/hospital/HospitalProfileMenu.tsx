import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useRegistration } from '../../context/RegistrationContext';
import { useAppStore } from '../../store/appStore';
import { Button } from '../common/Button';
import {
  Building2,
  Phone,
  Mail,
  MapPin,
  ShieldCheck,
  Edit3,
  LogOut,
  ChevronDown,
  X,
  Check,
  ExternalLink,
  Copy,
} from 'lucide-react';

interface HospitalProfileMenuProps {
  onProfileUpdated?: () => void;
}

export const HospitalProfileMenu: React.FC<HospitalProfileMenuProps> = ({ onProfileUpdated }) => {
  const navigate = useNavigate();
  const { user, logout, updateUserProfile } = useAuth();
  const { data: regData, updateOrganizationData } = useRegistration();
  const { state: appState, mutate } = useAppStore();

  const [isOpen, setIsOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Derive authoritative facility & user info
  const effectiveOrgId = user?.orgId || regData.organizationId || 'ORG-HOSP-01';
  const matchedOrg = appState.organizations.find((o) => o.id === effectiveOrgId);

  const orgName = user?.orgName || regData.organizationName || matchedOrg?.name || 'Metropolitan Trauma & General Hospital';
  const adminName = user?.userName || regData.adminName || matchedOrg?.verifiedBy || 'Dr. Rajesh Verma';
  const email = user?.email || regData.email || matchedOrg?.contact.email || 'hospital.admin@raktsetu.org';
  const phone = user?.phone || regData.contactNumber || matchedOrg?.contact.primaryPhone || '+91 712 245 8800';
  const address = user?.address || regData.address || matchedOrg?.location.address || 'Medical Square, Central Corridor';
  const city = user?.city || regData.city || matchedOrg?.location.city || 'Nagpur';
  const staffTitle = user?.staffTitle || (user?.role === 'hospital_staff' ? 'Senior Transfusion Officer' : 'Chief Medical Superintendent');
  const roleLabel = user?.role === 'hospital_staff' ? 'Transfusion Staff' : 'Hospital Administrator';
  const isVerified = user?.verificationStatus === 'VERIFIED' || matchedOrg?.status === 'VERIFIED';

  // Form edit state
  const [formData, setFormData] = useState({
    adminName,
    orgName,
    staffTitle,
    phone,
    address,
    city,
  });

  // Re-sync form data whenever underlying user changes
  useEffect(() => {
    setFormData({
      adminName,
      orgName,
      staffTitle,
      phone,
      address,
      city,
    });
  }, [adminName, orgName, staffTitle, phone, address, city]);

  // Click-outside listener
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Handle Logout
  const handleLogout = () => {
    sessionStorage.setItem('raktsetu_explicit_logout', 'true');
    setIsOpen(false);
    logout();
    navigate('/login');
  };

  // Handle Copy Email
  const handleCopyEmail = () => {
    if (email) {
      navigator.clipboard.writeText(email);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    }
  };

  // Save profile changes
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      // 1. Update AuthContext session (persists to localStorage)
      updateUserProfile({
        userName: formData.adminName,
        orgName: formData.orgName,
        staffTitle: formData.staffTitle,
        phone: formData.phone,
        address: formData.address,
        city: formData.city,
      });

      // 2. Update RegistrationContext if applicable
      updateOrganizationData({
        adminName: formData.adminName,
        organizationName: formData.orgName,
        contactNumber: formData.phone,
        address: formData.address,
        city: formData.city,
      });

      // 3. Update in AppStore Canonical State
      mutate((draft) => {
        const org = draft.organizations.find((o) => o.id === effectiveOrgId);
        if (org) {
          org.name = formData.orgName;
          org.contact.primaryPhone = formData.phone;
          org.location.address = formData.address;
          org.location.city = formData.city;
        }
        if (draft.session.organizationId === effectiveOrgId) {
          draft.session.organizationName = formData.orgName;
          draft.session.userName = formData.adminName;
        }
      }, 'ORGANIZATION_UPDATED');

      setSaveSuccessNotice(true);
      setTimeout(() => setSaveSuccessNotice(false), 3000);
      setIsEditModalOpen(false);
      setIsOpen(false);

      if (onProfileUpdated) {
        onProfileUpdated();
      }
    } catch (err) {
      console.error('Error saving profile changes:', err);
    } finally {
      setIsSaving(false);
    }
  };

  // Compute 2-letter initials
  const initials = adminName
    .split(' ')
    .filter(Boolean)
    .map((n: string) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'HA';

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Dynamic Profile Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 pl-2 pr-1.5 py-1 rounded-lg border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50 transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[#1E4C8A]/20"
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label="User Profile Menu"
      >
        <div className="relative">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#1E4C8A] to-[#0F2E5A] text-white flex items-center justify-center text-xs font-mono font-bold shadow-xs">
            {initials}
          </div>
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
              isVerified ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
            title={isVerified ? 'Verified Hospital Node' : 'Verification Pending'}
          />
        </div>

        <div className="hidden sm:flex flex-col text-left leading-tight">
          <span className="text-xs font-semibold text-[#0F172A] group-hover:text-[#1E4C8A] transition-colors truncate max-w-[120px]">
            {adminName}
          </span>
          <span className="text-[10px] font-mono text-slate-500 truncate max-w-[120px]">
            {roleLabel}
          </span>
        </div>

        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Floating Profile Dropdown with Overlay */}
      {isOpen && (
        <>
          {/* Subtle dismiss backdrop */}
          <div
            className="fixed inset-0 z-40 bg-slate-900/10"
            onClick={() => setIsOpen(false)}
          />

          <div
            style={{ backgroundColor: '#ffffff', opacity: 1 }}
            className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden ring-1 ring-slate-900/10 text-[#0F172A]"
          >
            {/* Top Banner & Avatar Header */}
            <div
              style={{ backgroundColor: '#0F172A' }}
              className="bg-[#0F172A] p-5 text-white relative border-b border-slate-800"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#1E4C8A] to-[#C1272D] border border-white/20 text-white flex items-center justify-center text-base font-mono font-bold shadow-md">
                    {initials}
                  </div>
                  <div>
                    <h4 className="font-poppins font-bold text-sm tracking-tight text-white leading-snug">
                      {adminName}
                    </h4>
                    <p className="text-[11px] text-slate-300 font-mono mt-0.5">
                      {staffTitle}
                    </p>
                    <span className="inline-flex items-center gap-1.5 mt-1.5 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      {isVerified ? 'Verified Facility Node' : 'Pending Verification'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="text-slate-400 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
                  aria-label="Close profile menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Info Grid - 100% Solid & High Contrast */}
            <div
              style={{ backgroundColor: '#F8FAFC' }}
              className="p-4 bg-[#F8FAFC] border-b border-slate-200 text-xs space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-[#1E4C8A] flex items-center justify-center shrink-0 border border-blue-100">
                  <Building2 className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono font-semibold text-slate-500 uppercase block tracking-wider">Hospital Facility</span>
                  <span className="font-semibold text-[#0F172A] block truncate">{orgName}</span>
                  <span className="text-[10px] font-mono text-[#1E4C8A] font-medium">{effectiveOrgId}</span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-100">
                  <Mail className="w-3.5 h-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-mono font-semibold text-slate-500 uppercase block tracking-wider">Official Email</span>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-slate-800 font-medium truncate">{email}</span>
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      className="text-slate-500 hover:text-[#1E4C8A] p-1 rounded hover:bg-slate-200 transition-colors cursor-pointer shrink-0"
                      title="Copy email"
                    >
                      {copySuccess ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-red-50 text-[#C1272D] flex items-center justify-center shrink-0 border border-red-100">
                  <Phone className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono font-semibold text-slate-500 uppercase block tracking-wider">Emergency Dispatch Phone</span>
                  <span className="font-mono text-slate-800 font-medium">{phone}</span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 border border-slate-200">
                  <MapPin className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono font-semibold text-slate-500 uppercase block tracking-wider">Location / Campus</span>
                  <span className="text-slate-800 font-medium">{address}, {city}</span>
                </div>
              </div>
            </div>

            {/* Action Menu Links - Solid White Background with High Contrast */}
            <div
              style={{ backgroundColor: '#FFFFFF' }}
              className="p-2 space-y-1 bg-white"
            >
              <button
                type="button"
                onClick={() => {
                  setIsEditModalOpen(true);
                  setIsOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold text-slate-800 hover:text-[#1E4C8A] hover:bg-blue-50/80 rounded-xl transition-all cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-6 h-6 rounded-md bg-[#1E4C8A]/10 text-[#1E4C8A] flex items-center justify-center">
                    <Edit3 className="w-3.5 h-3.5" />
                  </div>
                  <span>Edit Profile & Facility Info</span>
                </div>
                <span className="text-[10px] font-mono font-bold text-[#1E4C8A] bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md">Edit</span>
              </button>

              <Link
                to="/"
                onClick={() => setIsOpen(false)}
                className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold text-slate-800 hover:text-[#1E4C8A] hover:bg-slate-50 rounded-xl transition-all"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-6 h-6 rounded-md bg-slate-100 text-slate-600 flex items-center justify-center">
                    <ExternalLink className="w-3.5 h-3.5" />
                  </div>
                  <span>Open Public Portal</span>
                </div>
              </Link>

              <div className="pt-1 mt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50/80 rounded-xl transition-all cursor-pointer"
                >
                  <div className="w-6 h-6 rounded-md bg-rose-100 text-rose-700 flex items-center justify-center">
                    <LogOut className="w-3.5 h-3.5" />
                  </div>
                  <span>Sign Out of Dashboard</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Interactive Edit Profile Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/70">
          <div
            style={{ backgroundColor: '#ffffff', opacity: 1 }}
            className="bg-white rounded-2xl border border-slate-300 shadow-2xl max-w-lg w-full overflow-hidden text-[#0F172A]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            {/* Modal Header */}
            <div
              style={{ backgroundColor: '#F8FAFC' }}
              className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#1E4C8A]/10 text-[#1E4C8A] flex items-center justify-center border border-[#1E4C8A]/20">
                  <Edit3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="modal-title" className="font-poppins font-bold text-base text-[#0F172A]">
                    Edit Hospital Profile
                  </h3>
                  <p className="text-xs text-slate-500 font-mono">
                    Update clinical administrator and hospital facility metadata
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                aria-label="Close edit modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveProfile} className="p-6 space-y-4 bg-white">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Administrator Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.adminName}
                    onChange={(e) => setFormData({ ...formData, adminName: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-[#0F172A]"
                    placeholder="e.g. Dr. Rajesh Verma"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Staff Designation / Title
                  </label>
                  <input
                    type="text"
                    value={formData.staffTitle}
                    onChange={(e) => setFormData({ ...formData, staffTitle: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-[#0F172A]"
                    placeholder="e.g. Senior Transfusion Officer"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Hospital / Organization Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.orgName}
                  onChange={(e) => setFormData({ ...formData, orgName: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-[#0F172A]"
                  placeholder="e.g. Metropolitan Trauma & General Hospital"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Emergency Dispatch Phone <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-[#0F172A]"
                    placeholder="e.g. +91 712 245 8800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    City / Region <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-[#0F172A]"
                    placeholder="e.g. Nagpur"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Facility Address
                </label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E4C8A] text-[#0F172A]"
                  placeholder="e.g. Plot 10, Medical Square, Central Corridor"
                />
              </div>

              {/* Readonly info card */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs font-mono space-y-1.5 text-slate-600">
                <div className="flex justify-between">
                  <span className="text-slate-400">ORGANIZATION NODE ID:</span>
                  <span className="font-semibold text-[#1E4C8A]">{effectiveOrgId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">OFFICIAL ACCOUNT EMAIL:</span>
                  <span className="text-slate-700 truncate max-w-[200px]">{email}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isSaving}
                  rightIcon={<Check className="w-3.5 h-3.5" />}
                >
                  Save Profile Data
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Save Notification Toast */}
      {saveSuccessNotice && (
        <div className="fixed bottom-5 right-5 z-50 bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-premium-lg border border-emerald-500 flex items-center gap-2.5 text-xs animate-in slide-in-from-bottom-2 duration-200">
          <Check className="w-4 h-4 text-emerald-200" />
          <span className="font-medium">Hospital profile updated and synced successfully!</span>
        </div>
      )}
    </div>
  );
};
