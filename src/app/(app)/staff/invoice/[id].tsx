import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  getStaffBuildings,
  getStaffInvoice,
  getStaffInvoiceDetail,
  getStaffLease,
  getStaffProperties,
  getStaffPropertyTypes,
  getStaffTenant,
  getStaffUnits,
  type StaffInvoiceDetail,
} from '@/api/staff';
import { useAppSession } from '@/auth/use-app-session';
import { AppText } from '@/components/app-text';
import { Page } from '@/components/page';
import { Button, Card, DetailRow, Details, Onward, Pill, SectionHeader } from '@/components/ui';
import { useLanguage } from '@/i18n';
import { longDate, omr } from '@/lib/format';
import {
  byLang,
  effectiveInvoiceStatus,
  formatUnitTrail,
  invoicePeriod,
  invoiceStatusAccent,
  leaseDates,
  translateChargeType,
  translateInvoiceStatus,
  translatePaymentMethod,
} from '@/lib/staff-helpers';
import { space, usePalette } from '@/theme/tokens';

/** The invoice with everything that says whom, what and when it is for. A part that cannot be read is left null. */
async function loadInvoice(id: string) {
  const invoice = await getStaffInvoice(id);
  const quiet = <T,>(p: Promise<T>) => p.catch(() => null);
  const [detail, tenant, lease, units, buildings, properties, propertyTypes] = await Promise.all([
    quiet(getStaffInvoiceDetail(id)),
    quiet(getStaffTenant(invoice.tenantId)),
    invoice.leaseId ? quiet(getStaffLease(invoice.leaseId)) : null,
    quiet(getStaffUnits()),
    quiet(getStaffBuildings()),
    quiet(getStaffProperties()),
    quiet(getStaffPropertyTypes()),
  ]);
  return {
    invoice,
    detail,
    tenant,
    lease,
    unit: units?.find((u) => u.id === lease?.unitId),
    property: properties?.find((p) => p.id === invoice.propertyId),
    buildings: buildings ?? [],
    properties: properties ?? [],
    propertyTypes: propertyTypes ?? [],
  };
}

type InvoiceData = Awaited<ReturnType<typeof loadInvoice>>;

/** Whom or what the invoice is for; it opens that record for a role that may see it. */
function LinkCard({ label, value, detail, onPress }: { label: string; value: string; detail?: string; onPress?: () => void }) {
  return (
    <Card onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" tone="secondary">
          {label}
        </AppText>
        <AppText variant="bodyLarge" weight="bold" tone={onPress ? 'primary' : 'default'}>
          {value}
        </AppText>
        {detail ? (
          <AppText variant="caption" tone="muted">
            {detail}
          </AppText>
        ) : null}
      </View>
      {onPress ? <Onward /> : null}
    </Card>
  );
}

export default function InvoiceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const code = language.code;
  const { accessTo } = useAppSession();

  const [data, setData] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const show = useCallback((res: InvoiceData) => {
    setData(res);
    setError(null);
  }, []);
  const fail = useCallback((e: unknown) => setError(e instanceof Error ? e.message : t('common.errorLoad')), [t]);
  const done = useCallback(() => {
    setLoading(false);
    setRefreshing(false);
  }, []);

  const fetchData = (isRefresh = false) => {
    if (!id) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    loadInvoice(id).then(show).catch(fail).finally(done);
  };

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    loadInvoice(id)
      .then((res) => !cancelled && show(res))
      .catch((e) => !cancelled && fail(e))
      .finally(() => !cancelled && done());
    return () => {
      cancelled = true;
    };
  }, [id, show, fail, done]);

  const invoice = data?.invoice;
  const open = (page: string, recordId?: string | null) =>
    recordId && accessTo(`/staff/${page}`) !== null ? () => router.push(`/staff/${page}/${recordId}` as any) : undefined;

  const breadcrumbs = [
    ...(accessTo('/staff/finance') !== null
      ? [{ label: t('tabs.finance'), onPress: () => router.push('/staff/finance' as any) }]
      : []),
    { label: invoice?.invoiceNumber || t('staff.invoiceDetails') },
  ];

  const unitTrail =
    data &&
    formatUnitTrail(data.unit, data.property, {
      code,
      propertyById: new Map(data.properties.map((p) => [p.id, p])),
      propertyTypeById: new Map(data.propertyTypes.map((pt) => [pt.id, pt])),
      buildingById: new Map(data.buildings.map((b) => [b.id, b])),
    });
  const period = invoice ? invoicePeriod(invoice, code) : null;

  return (
    <Page
      title={invoice?.invoiceNumber || t('staff.invoiceDetails')}
      breadcrumbs={breadcrumbs}
      loading={loading}
      refreshing={refreshing}
      onRefresh={() => fetchData(true)}
      error={error}
      onRetry={() => fetchData()}>
      {data && invoice && (
        <View style={{ gap: space.md }}>
          <Card style={{ gap: space.md }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>
              <AppText variant="bodyLarge" weight="bold">
                {invoice.invoiceNumber}
              </AppText>
              <Pill
                accent={invoiceStatusAccent(effectiveInvoiceStatus(invoice))}
                label={translateInvoiceStatus(t, effectiveInvoiceStatus(invoice))}
              />
            </View>

            <View style={{ gap: space.xs }}>
              <AppText variant="caption" tone="secondary">
                {t('staff.totalAmount')}
              </AppText>
              <AppText variant="heading" weight="bold" tone="primary">
                {omr(invoice.totalAmount, code)}
              </AppText>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.sm }}>
              <View style={{ gap: space.xs }}>
                <AppText variant="caption" tone="secondary">
                  {t('staff.paidAmount')}
                </AppText>
                <AppText weight="semibold" tone="success">
                  {omr(invoice.paidAmount, code)}
                </AppText>
              </View>
              <View style={{ gap: space.xs }}>
                <AppText variant="caption" tone="secondary">
                  {t('staff.outstanding')}
                </AppText>
                <AppText weight="semibold" tone={invoice.outstandingAmount > 0 ? 'danger' : 'secondary'}>
                  {omr(invoice.outstandingAmount, code)}
                </AppText>
              </View>
            </View>
          </Card>

          {data.tenant ? (
            <LinkCard
              label={t('staff.tenant')}
              value={byLang(code, data.tenant.displayNameEn, data.tenant.displayNameAr)}
              detail={[data.tenant.tenantNumber, data.tenant.primaryMobile].filter(Boolean).join(' • ')}
              onPress={open('tenant', data.tenant.id)}
            />
          ) : null}
          {data.unit ? (
            <LinkCard label={t('staff.unit')} value={unitTrail || data.unit.unitCode} onPress={open('unit', data.unit.id)} />
          ) : data.property ? (
            <LinkCard
              label={t('staff.property')}
              value={byLang(code, data.property.propertyNameEn, data.property.propertyNameAr)}
              onPress={open('property', data.property.id)}
            />
          ) : null}
          {data.lease ? (
            <LinkCard
              label={t('staff.lease')}
              value={data.lease.leaseNumber}
              detail={leaseDates(data.lease, code)}
              onPress={open('lease', data.lease.id)}
            />
          ) : null}

          <Details
            title={t('staff.invoiceDetails')}
            rows={[
              ...(period ? ([[t('staff.period'), period]] as [string, string][]) : []),
              [t('staff.invoiceDate'), invoice.invoiceDate ? longDate(invoice.invoiceDate, code) : '—'],
              [t('staff.dueDate'), invoice.dueDate ? longDate(invoice.dueDate, code) : '—'],
              ...(invoice.notes ? ([[t('staff.notes'), invoice.notes]] as [string, string][]) : []),
            ]}
          />

          {data.detail ? (
            <LinesAndPayments data={data} detail={data.detail} />
          ) : (
            // not shown as empty: that would say nothing has been paid
            <Card style={{ alignItems: 'center', paddingVertical: space.lg, gap: space.md }}>
              <AppText tone="secondary" align="center">
                {t('common.errorLoad')}
              </AppText>
              <Button label={t('common.retry')} tone="outline" compact onPress={() => fetchData(true)} />
            </Card>
          )}
        </View>
      )}
    </Page>
  );
}

/** What the invoice charges for, how it adds up, and the payments received against it. */
function LinesAndPayments({ data: { invoice }, detail }: { data: InvoiceData; detail: StaffInvoiceDetail }) {
  const { t } = useTranslation();
  const palette = usePalette();
  const { language } = useLanguage();
  const code = language.code;
  const lines = [...detail.lines].sort((a, b) => a.lineNo - b.lineNo);
  const total = (label: string, amount: number) => <DetailRow label={label} value={omr(amount, code, true)} />;
  return (
    <>
      <View style={{ gap: space.sm }}>
        <SectionHeader title={t('staff.invoiceLines')} count={lines.length} />
        <Card style={{ gap: 0, paddingVertical: space.xs }}>
          {lines.map((line, i) => {
            // rent raised by the billing run is worded "Rent", so it is shown in the reader's language
            const worded = line.description && line.description.toLowerCase() !== line.chargeType.toLowerCase();
            const name = worded ? line.description : translateChargeType(t, line.chargeType);
            return (
              // the wording takes the width, since an amount is always short
              <View
                key={line.id}
                style={{ flexDirection: 'row', gap: space.md, paddingVertical: space.md, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: palette.border }}>
                <AppText variant="small" tone="secondary" style={{ flex: 1 }}>
                  {line.quantity > 1 ? `${name} × ${line.quantity}` : name}
                </AppText>
                <AppText variant="small" weight="medium">
                  {omr(line.unitPrice * line.quantity, code, true)}
                </AppText>
              </View>
            );
          })}
          {invoice.taxAmount || invoice.discountAmount ? total(t('staff.subtotal'), invoice.subtotal ?? 0) : null}
          {invoice.taxAmount ? total(t('staff.tax'), invoice.taxAmount) : null}
          {invoice.discountAmount ? total(t('staff.discount'), -invoice.discountAmount) : null}
          <DetailRow
            first={lines.length === 0}
            label={t('staff.total')}
            value={
              <AppText variant="small" weight="bold" tone="primary">
                {omr(invoice.totalAmount, code, true)}
              </AppText>
            }
          />
        </Card>
      </View>

      <View style={{ gap: space.sm }}>
        <SectionHeader title={t('staff.paymentsReceived')} count={detail.payments.length} />
        {detail.payments.length === 0 ? (
          <Card style={{ alignItems: 'center', paddingVertical: space.lg }}>
            <AppText tone="secondary">{t('staff.noPayments')}</AppText>
          </Card>
        ) : (
          detail.payments.map((pay) => (
            <Card key={pay.receiptId} style={{ gap: space.xs }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>
                <AppText weight="bold">{pay.receiptNumber}</AppText>
                <AppText variant="small" weight="bold" tone="success">
                  {omr(pay.amount, code, true)}
                </AppText>
              </View>
              <AppText variant="caption" tone="muted">
                {translatePaymentMethod(t, pay.paymentMethod)} • {pay.receiptDate ? longDate(pay.receiptDate, code) : '—'}
              </AppText>
            </Card>
          ))
        )}
      </View>
    </>
  );
}
