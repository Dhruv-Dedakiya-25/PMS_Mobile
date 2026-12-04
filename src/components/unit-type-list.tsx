import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import type { StaffFloorZone, StaffLease, StaffTenant, StaffUnit, StaffUnitType } from '@/api/staff';
import { AppText } from '@/components/app-text';
import { Card, Onward, Pill, ProgressBar, SectionHeader } from '@/components/ui';
import { omr } from '@/lib/format';
import {
  byLang,
  formatUnitsSummary,
  isCurrentLease,
  summarizeUnits,
  translateRentFrequency,
  translateUnitStatus,
  unitStatusAccent,
} from '@/lib/staff-helpers';
import { space, usePalette } from '@/theme/tokens';

const MONTHS_PER_PERIOD: Record<string, number> = { Quarterly: 3, HalfYearly: 6, Annual: 12 };

/** What a lease brings in a month: its rent is per billing period (as the website and dashboard count it). */
const monthlyRent = (l: StaffLease) => (l.rentAmount || 0) / (MONTHS_PER_PERIOD[l.rentFrequency] ?? 1);

/**
 * A building's units by type (2 Bedroom, 3 Bedroom, Villa…), each with its units, occupied,
 * vacant and monthly rent: a tower of thirty floors reads as a few cards. A card opens to
 * its units, and a unit opens its own screen.
 */
export function UnitTypeList({
  units,
  leases,
  unitTypes,
  tenants,
  floors,
  code,
  title,
}: {
  units: StaffUnit[];
  leases: StaffLease[];
  unitTypes: StaffUnitType[];
  tenants: StaffTenant[];
  floors: StaffFloorZone[];
  code: string;
  /** The section's name; "Unit types" unless the units are, say, a property's villas and shops. */
  title?: string;
}) {
  const { t } = useTranslation();
  const palette = usePalette();
  const [open, setOpen] = useState<string | null>(null);

  const groups = useMemo(() => {
    const typeName = new Map(unitTypes.map((x) => [x.id, byLang(code, x.nameEn, x.nameAr)]));
    const byType = new Map<string, StaffUnit[]>();
    units.forEach((u) => byType.set(u.unitTypeId, [...(byType.get(u.unitTypeId) ?? []), u]));
    return [...byType.entries()]
      .map(([id, list]) => {
        const ids = new Set(list.map((u) => u.id));
        const rent = leases
          .filter((l) => ids.has(l.unitId) && isCurrentLease(l) && (l.status === 'Active' || l.status === 'NoticePeriod'))
          .reduce((n, l) => n + monthlyRent(l), 0);
        return {
          id,
          name: typeName.get(id) ?? '—',
          units: [...list].sort((a, b) => a.unitCode.localeCompare(b.unitCode, undefined, { numeric: true })),
          stats: summarizeUnits(list, leases),
          rent,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }, [units, leases, unitTypes, code]);

  const leaseByUnit = useMemo(() => new Map(leases.filter((l) => isCurrentLease(l)).map((l) => [l.unitId, l])), [leases]);
  const tenantById = useMemo(() => new Map(tenants.map((x) => [x.id, x])), [tenants]);
  const floorById = useMemo(() => new Map(floors.map((f) => [f.id, f])), [floors]);

  if (!groups.length) return null;
  return (
    <View style={{ gap: space.sm }}>
      <SectionHeader title={title ?? t('staff.unitTypesSection')} count={title ? units.length : groups.length} />
      {groups.map((g) => {
        const expanded = open === g.id;
        return (
          <Card key={g.id} onPress={() => setOpen(expanded ? null : g.id)} style={{ gap: space.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
              <AppText weight="bold" style={{ flex: 1 }}>
                {g.name}
              </AppText>
              {g.rent > 0 ? (
                <AppText variant="caption" weight="semibold" tone="primary">
                  {omr(g.rent, code)} / {translateRentFrequency(t, 'Monthly')}
                </AppText>
              ) : null}
            </View>
            <AppText variant="caption" tone="muted">
              {formatUnitsSummary(g.stats, t)}
            </AppText>
            <ProgressBar percent={g.stats.occupancyPct} color={palette.success} />
            {expanded ? (
              <View style={{ gap: space.xs, marginTop: space.xs }}>
                {g.units.map((u) => {
                  const lease = leaseByUnit.get(u.id);
                  const tenant = lease ? tenantById.get(lease.tenantId) : undefined;
                  const floor = u.floorZoneId ? floorById.get(u.floorZoneId) : undefined;
                  return (
                    <Pressable
                      key={u.id}
                      accessibilityRole="link"
                      onPress={() => router.push(`/staff/unit/${u.id}` as any)}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: space.sm,
                        paddingVertical: space.xs,
                        borderTopWidth: 1,
                        borderTopColor: palette.border,
                        opacity: pressed ? 0.6 : 1,
                      })}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <AppText weight="semibold">
                          {u.unitCode}
                          {floor ? ` · ${byLang(code, floor.nameEn, floor.nameAr)}` : ''}
                        </AppText>
                        {tenant ? (
                          <AppText variant="caption" tone="secondary">
                            {byLang(code, tenant.displayNameEn, tenant.displayNameAr)}
                          </AppText>
                        ) : null}
                      </View>
                      <Pill accent={unitStatusAccent(u.status)} label={translateUnitStatus(t, u.status)} />
                      <Onward />
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </Card>
        );
      })}
    </View>
  );
}
