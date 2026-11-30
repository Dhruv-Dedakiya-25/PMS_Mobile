import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { StaffInvoice } from '@/api/staff';
import { useAppSession } from '@/auth/use-app-session';
import { AppText } from '@/components/app-text';
import { Button, Card, Onward, Pill } from '@/components/ui';
import { useLanguage } from '@/i18n';
import { longDate, omr } from '@/lib/format';
import { effectiveInvoiceStatus, invoiceStatusAccent, translateInvoiceStatus } from '@/lib/staff-helpers';
import { space } from '@/theme/tokens';

/** How many records a list on an Overview tab starts with. */
export const OVERVIEW_STEP = 5;

/** Records a few at a time, with a button for the next ones, so a long list does not stretch the screen. */
export function MoreList<T extends { id: string }>({ items, step, empty, row }: { items: T[]; step: number; empty: string; row: (item: T) => ReactNode }) {
  const { t } = useTranslation();
  const [limit, setLimit] = useState(step);
  if (items.length === 0) {
    return (
      <Card style={{ alignItems: 'center', paddingVertical: space.lg }}>
        <AppText tone="secondary">{empty}</AppText>
      </Card>
    );
  }
  return (
    <>
      {items.slice(0, limit).map(row)}
      {items.length > limit ? (
        <Button tone="outline" compact label={t('staff.showMore', { count: items.length - limit })} onPress={() => setLimit((n) => n + step)} />
      ) : null}
    </>
  );
}

/** One invoice in a list; it opens the invoice for a role that may see it. */
export function InvoiceCard({ invoice: inv }: { invoice: StaffInvoice }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { accessTo } = useAppSession();
  const canOpen = accessTo('/staff/invoice') !== null;
  const eff = effectiveInvoiceStatus(inv);
  return (
    <Card onPress={canOpen ? () => router.push(`/staff/invoice/${inv.id}` as any) : undefined} style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
        <AppText weight="bold">{inv.invoiceNumber}</AppText>
        <Pill accent={invoiceStatusAccent(eff)} label={translateInvoiceStatus(t, eff)} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>
        <AppText variant="small" weight="bold" tone="primary">
          {omr(inv.totalAmount, language.code)}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
          <AppText variant="caption" tone="muted">
            {t('staff.dueDate')}: {inv.dueDate ? longDate(inv.dueDate, language.code) : '—'}
          </AppText>
          {canOpen ? <Onward /> : null}
        </View>
      </View>
      {inv.outstandingAmount > 0 ? (
        <AppText variant="caption" tone="danger">
          {t('staff.outstanding')}: {omr(inv.outstandingAmount, language.code)}
        </AppText>
      ) : null}
    </Card>
  );
}
