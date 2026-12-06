import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRegistration } from '../context/RegistrationContext';
import { useAuth } from '../context/AuthContext';
import { useAppStore } from '../store/appStore';
import { supabaseService } from '../lib/supabase';
import { inventoryService } from '../services/inventoryService';
import { BloodBankService } from '../services/bloodBankService';
import { localEventBus } from '../sync/localEventBus';
import type { BloodGroup, UserRole } from '../types';
import type { Organization } from '../types/organization';
import type { HospitalInventoryItem } from '../data/hospitalInventory';
import type { BloodBank } from '../types/matching';
import { ALL_BLOOD_GROUPS, DEFAULT_INVENTORY_PRESET } from '../data/mockData';
import { BloodGroupCard } from '../components/common/BloodGroupCard';
import { Button } from '../components/common/Button';
import { ArrowLeft, Check, Droplet, AlertCircle } from 'lucide-react';

export const SetupInventoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { data, updateInventory, setAllInventory, completeRegistration } = useRegistration();
  const { loginAsRegisteredOrganization } = useAuth();
  const { mutate } = useAppStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const inventory = data.inventory || DEFAULT_INVENTORY_PRESET;

  // Calculate totals
  const totalUnits = ALL_BLOOD_GROUPS.reduce((acc, g) => acc + (inventory[g] || 0), 0);
  const totalLiters = (totalUnits * 0.45).toFixed(1);

  const handleGroupChange = (group: BloodGroup, units: number) => {
    updateInventory(group, units);
  };

  const handleApplyPreset = (presetType: 'balanced' | 'low' | 'clear') => {
    if (presetType === 'balanced') {
      setAllInventory({ ...DEFAULT_INVENTORY_PRESET });
    } else if (presetType === 'low') {
      setAllInventory({
        'A+': 5,
        'A-': 1,
        'B+': 6,
        'B-': 1,
        'AB+': 2,
        'AB-': 0,
        'O+': 8,
        'O-': 2,
      });
    } else {
      setAllInventory({
        'A+': 0,
        'A-': 0,
        'B+': 0,
        'B-': 0,
        'AB+': 0,
        'AB-': 0,
        'O+': 0,
        'O-': 0,
      });
    }
  };

  const handleComplete = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      // 1. Persist directly to Supabase (organizations, inventories, profiles, auth)
      const res = await supabaseService.registerOrganizationAndInventory(data, inventory);
      if (!res.success && res.error) {
        setErrorMessage(res.error);
        return;
      }
      const effectiveOrgId = res.orgId || data.organizationId || ('ORG-' + Math.random().toString(36).substring(2, 7).toUpperCase());
      const effectiveOrgName = data.organizationName || 'New Medical Facility';
      const userRole: UserRole = data.organizationType === 'blood_bank' ? 'blood_bank' : 'hospital';

      // 2. Prepare new Organization record for local store
      const newOrg: Organization = {
        id: effectiveOrgId,
        name: effectiveOrgName,
        code: effectiveOrgId.substring(0, 32),
        type: data.organizationType || 'hospital',
        status: 'PENDING',
        joinCode: effectiveOrgId + '-7842',
        licenseNumber: data.organizationId || ('LIC-' + Date.now()),
        location: {
          address: data.address || 'Central Healthcare Boulevard',
          city: data.city || 'Regional Center',
          state: 'Maharashtra',
          pincode: '440001',
          coordinates: { lat: 21.1458, lng: 79.0882, x: 50, y: 50 },
        },
        contact: {
          primaryPhone: data.contactNumber || '+91 712 2500000',
          emergencyPhone: data.contactNumber || '+91 712 2500000',
          email: data.email || 'director@facility.org',
          website: 'https://' + effectiveOrgName.toLowerCase().replace(/[^a-z0-9]/g, '') + '.org',
        },
        registeredAt: new Date().toISOString(),
        verifiedAt: new Date().toISOString(),
        verifiedBy: 'State Medical Administrator',
        stats: {
          totalInventoryUnits: totalUnits,
          criticalStockGroups: ALL_BLOOD_GROUPS.filter((g) => (inventory[g] || 0) <= 2),
          activeRequestsCount: 0,
          completedTransfersCount: 0,
          lastActiveAt: new Date().toISOString(),
        },
        notes: 'Autonomous real-time node registered via SevaSetu onboarding.',
      };

      // 3. Update local services and in-memory stores
      if (data.organizationType === 'blood_bank') {
        const bankInventories: BloodBank['inventories'] = {} as BloodBank['inventories'];
        ALL_BLOOD_GROUPS.forEach((group) => {
          const units = inventory[group] || 0;
          const physical = Math.round(units * 0.45 * 10) / 10;
          bankInventories[group] = {
            bloodGroup: group,
            physicalStock: physical,
            reservedStock: 0.0,
            availableStock: physical,
            predictedDemand24h: Math.round(physical * 0.3 * 10) / 10,
            shortageRisk: physical < 2 ? 'high' : physical < 4 ? 'monitor' : 'low',
          };
        });

        const newBloodBank: BloodBank = {
          id: effectiveOrgId,
          name: effectiveOrgName,
          city: data.city || 'Regional Center',
          address: data.address || 'Central Healthcare Boulevard',
          distanceKm: 5.0,
          coordinates: { lat: 21.1458, lng: 79.0882 },
          contactPhone: data.contactNumber || '+91 712 2500000',
          rating: 5.0,
          responseTimeMinutes: 15,
          networkDemand: 'Low',
          inventories: bankInventories,
        };

        const bbService = new BloodBankService();
        const existingBanks = await bbService.getAllBanks();
        const filtered = existingBanks.filter((b) => b.id !== effectiveOrgId);
        bbService.saveBanks([newBloodBank, ...filtered]);

        mutate((draft) => {
          draft.organizations = draft.organizations.filter((o) => o.id !== effectiveOrgId);
          draft.organizations.unshift(newOrg);
          draft.bloodBanks = draft.bloodBanks.filter((b) => b.id !== effectiveOrgId);
          draft.bloodBanks.unshift(newBloodBank);
        }, 'ORGANIZATION_UPDATED');

        localEventBus.emit('organization.updated', newOrg);
      } else {
        // Hospital inventory items
        const hospitalItems: HospitalInventoryItem[] = ALL_BLOOD_GROUPS.map((group) => {
          const units = inventory[group] || 0;
          const availLiters = Math.round(units * 0.45 * 10) / 10;
          const status = inventoryService.calculateStatus(availLiters, 'Medium');
          return {
            id: 'inv-' + group.toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + Math.random().toString(36).substring(2, 6),
            organizationId: effectiveOrgId,
            bloodGroup: group,
            availableQuantity: availLiters,
            reservedQuantity: 0.0,
            unit: 'L',
            expiryDate: new Date(Date.now() + 35 * 86400000).toISOString().split('T')[0],
            demandLevel: 'Medium',
            status,
            prediction: {
              predictedDepletionHours: availLiters <= 1 ? 12 : 48,
              trend: availLiters <= 1 ? 'depleting' : 'stable',
            },
            updatedAt: new Date().toISOString(),
          };
        });

        inventoryService.saveInventory(hospitalItems);
        localEventBus.emit('inventory.updated', hospitalItems);

        mutate((draft) => {
          draft.organizations = draft.organizations.filter((o) => o.id !== effectiveOrgId);
          draft.organizations.unshift(newOrg);
          draft.hospitalInventory = hospitalItems;
        }, 'ORGANIZATION_UPDATED');

        localEventBus.emit('organization.updated', newOrg);
      }

      // 4. Mark registration completed in context
      completeRegistration();

      // 5. Establish authenticated user session only if email confirmation is not pending
      if (!res.requiresEmailConfirmation) {
        loginAsRegisteredOrganization({
          email: data.email || 'director@facility.org',
          role: userRole,
          orgId: effectiveOrgId,
          orgName: effectiveOrgName,
          userName: data.adminName || effectiveOrgName,
          verificationStatus: 'PENDING',
        });
      }

      // 6. Navigate to confirmation page
      navigate('/setup-complete');
    } catch (err: unknown) {
      console.error('Registration completion error:', err);
      setErrorMessage(err instanceof Error ? err.message : 'Failed to complete registration. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="py-12 sm:py-16 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      {/* Step Indicator */}
      <div className="mb-8">
        <div className="flex items-center justify-between text-xs font-mono text-slate-500 mb-2">
          <span className="font-semibold text-[#C1272D]">STEP 02 OF 02</span>
          <span>INITIAL INVENTORY MAPPING</span>
        </div>
        <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden">
          <div className="w-full h-full bg-[#C1272D] rounded-full" />
        </div>
      </div>

      {/* Main Container */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-10 shadow-subtle">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-6 border-b border-slate-100">
          <div>
            <span className="text-xs font-mono font-semibold text-[#1E4C8A] uppercase block mb-1">
              ORGANIZATION: {data.organizationName || 'New Facility Node'}
            </span>
            <h1 className="font-poppins font-bold text-2xl sm:text-3xl text-[#0F172A] tracking-tight">
              Set up your starting inventory
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-1">
              Enter verified blood units currently present in your cold storage units.
            </p>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleApplyPreset('balanced')}
              className="text-[11px] font-mono text-slate-600 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded transition-colors cursor-pointer"
            >
              Standard Preset
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('low')}
              className="text-[11px] font-mono text-rose-700 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded transition-colors cursor-pointer"
            >
              Low Reserve
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('clear')}
              className="text-[11px] font-mono text-slate-500 hover:text-slate-800 px-2 py-1 rounded transition-colors cursor-pointer"
            >
              Zero Out
            </button>
          </div>
        </div>

        {/* 8 Blood Groups Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          {ALL_BLOOD_GROUPS.map((group) => (
            <BloodGroupCard
              key={group}
              group={group}
              units={inventory[group] || 0}
              interactive={true}
              onChange={(newUnits) => handleGroupChange(group, newUnits)}
            />
          ))}
        </div>

        {/* Summary Metric Ribbon */}
        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#C1272D]/10 text-[#C1272D] flex items-center justify-center shrink-0">
              <Droplet className="w-5 h-5 fill-current" />
            </div>
            <div>
              <span className="text-xs font-mono text-slate-400 uppercase block">
                AGGREGATE INVENTORY CAPACITY
              </span>
              <span className="font-mono text-lg font-bold text-[#0F172A]">
                {totalUnits} Units <span className="text-xs text-slate-500 font-normal">({totalLiters} Liters equivalent)</span>
              </span>
            </div>
          </div>

          <div className="text-xs font-mono text-slate-500 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Ready for ledger initialization</span>
          </div>
        </div>

        {/* Error Alert if any */}
        {errorMessage && (
          <div className="mb-6 p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-3 text-xs">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
            <div>
              <span className="font-semibold block mb-0.5">Registration Error</span>
              <span>{errorMessage}</span>
            </div>
          </div>
        )}

        {/* Action Controls */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/register')}
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Organization Details</span>
          </button>

          <Button
            type="button"
            variant="accent"
            size="lg"
            isLoading={isSubmitting}
            onClick={handleComplete}
            rightIcon={<Check className="w-4 h-4" />}
          >
            Complete Setup
          </Button>
        </div>
      </div>
    </div>
  );
};
