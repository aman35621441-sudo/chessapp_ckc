import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { ckcApi } from '@/services/apiClient';
import {
  connectEnterpriseApi,
  type FinanceExpenseRequest,
} from '@/services/connectEnterpriseApi';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';

export default function StaffFinanceScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const canApprove = user?.role === 'admin' || user?.role === 'founder';

  const [requests, setRequests] = useState<FinanceExpenseRequest[]>([]);
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [vendor, setVendor] = useState('');

  const loadFinance = useCallback(async () => {
    try {
      const [reqRes, finRes] = await Promise.all([
        connectEnterpriseApi.getExpenseRequests().catch(() => ({ requests: [] })),
        ckcApi.getAdminFinance().catch(() => null),
      ]);
      setRequests(reqRes.requests ?? []);
      setSummary(finRes as Record<string, unknown> | null);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  return (
    <ScreenShell
      showBack
      title="Finance & Approvals"
      subtitle="Revenue, Expense Requests & Invoices"
      refreshing={refreshing}
      onRefresh={() => void loadFinance()}
    >
      {summary ? (
        <GlassCard goldBorder style={styles.card}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Live Finance Overview</Text>
          <Text style={[styles.meta, { color: palette.textMuted }]}>
            Verified Revenue: INR {String((summary as { summary?: { totalVerifiedRevenueInr?: number } }).summary?.totalVerifiedRevenueInr ?? 0)}
          </Text>
          <Text style={[styles.meta, { color: palette.textMuted }]}>
            Total Expenses: INR {String((summary as { summary?: { totalExpensesInr?: number } }).summary?.totalExpensesInr ?? 0)}
          </Text>
        </GlassCard>
      ) : null}

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Submit Expense Request</Text>
        <FormField label="Expense Title *" value={title} onChangeText={setTitle} placeholder="e.g. Tournament Hall Sound System" />
        <FormField label="Amount (INR) *" value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="2500" />
        <FormField label="Vendor Name" value={vendor} onChangeText={setVendor} placeholder="Vendor / Supplier" />
        <SpringButton
          title="Submit for Approval"
          onPress={async () => {
            const amt = Number(amount);
            if (!title.trim() || !Number.isFinite(amt) || amt <= 0) return;
            await connectEnterpriseApi.createExpenseRequest({
              title: title.trim(),
              category: 'tournament_ops',
              departmentKey: 'tournament_ops',
              amountInr: amt,
              vendorName: vendor.trim() || undefined,
            });
            setTitle('');
            setAmount('');
            setVendor('');
            await loadFinance();
          }}
        />
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Expense Requests ({requests.length})</Text>
        {requests.map((r) => (
          <View key={r.id} style={[styles.rowItem, { borderColor: palette.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, { color: palette.text }]}>
                {r.title} • INR {r.amount_inr}
              </Text>
              <Text style={[styles.itemMeta, { color: palette.textMuted }]}>
                {r.department_key} {r.vendor_name ? `• ${r.vendor_name}` : ''}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 6 }}>
              <StatusPill label={r.status} tone={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'danger' : 'gold'} />
              {canApprove && r.status === 'pending' ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <SpringButton
                    title="Approve"
                    onPress={() =>
                      void connectEnterpriseApi.reviewExpenseRequest(r.id, 'approved').then(() => loadFinance())
                    }
                  />
                  <SpringButton
                    title="Reject"
                    variant="outline"
                    onPress={() =>
                      void connectEnterpriseApi.reviewExpenseRequest(r.id, 'rejected').then(() => loadFinance())
                    }
                  />
                </View>
              ) : null}
            </View>
          </View>
        ))}
      </GlassCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  meta: { fontSize: 13, marginTop: 4, fontWeight: '600' },
  rowItem: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, paddingVertical: 10, gap: 10 },
  itemTitle: { fontSize: 14, fontWeight: '700' },
  itemMeta: { fontSize: 12, marginTop: 2 },
});
