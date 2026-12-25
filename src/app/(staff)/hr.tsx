import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import {
  connectEnterpriseApi,
  type HrEmployee,
  type HrLeaveRecord,
  type HrPayslip,
  type HrWorkReport,
} from '@/services/connectEnterpriseApi';
import { useTheme } from '@/theme/ThemeProvider';

export default function StaffHrScreen() {
  const { palette } = useTheme();
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [leaves, setLeaves] = useState<HrLeaveRecord[]>([]);
  const [reports, setReports] = useState<HrWorkReport[]>([]);
  const [payslips, setPayslips] = useState<HrPayslip[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [leaveReason, setLeaveReason] = useState('');
  const [leaveStart, setLeaveStart] = useState('');
  const [leaveEnd, setLeaveEnd] = useState('');
  const [reportSummary, setReportSummary] = useState('');

  const loadHr = useCallback(async () => {
    try {
      const [dir, lv, rep, pay] = await Promise.all([
        connectEnterpriseApi.getHrDirectory().catch(() => ({ employees: [] })),
        connectEnterpriseApi.getLeaves().catch(() => ({ leaves: [] })),
        connectEnterpriseApi.getWorkReports().catch(() => ({ reports: [] })),
        connectEnterpriseApi.getPayslips().catch(() => ({ payslips: [] })),
      ]);
      setEmployees(dir.employees ?? []);
      setLeaves(lv.leaves ?? []);
      setReports(rep.reports ?? []);
      setPayslips(pay.payslips ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadHr();
  }, [loadHr]);

  return (
    <ScreenShell
      showBack
      title="HR & Employees"
      subtitle="Directory, Leaves, Reports & Payslips"
      refreshing={refreshing}
      onRefresh={() => void loadHr()}
    >
      <GlassCard goldBorder style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Apply for Leave</Text>
        <FormField label="Start Date (YYYY-MM-DD)" value={leaveStart} onChangeText={setLeaveStart} placeholder="2026-12-20" />
        <FormField label="End Date (YYYY-MM-DD)" value={leaveEnd} onChangeText={setLeaveEnd} placeholder="2026-12-21" />
        <FormField label="Reason" value={leaveReason} onChangeText={setLeaveReason} placeholder="Personal / Tournament travel" />
        <SpringButton
          title="Submit Leave Request"
          onPress={async () => {
            if (!leaveStart || !leaveEnd || !leaveReason.trim()) return;
            await connectEnterpriseApi.applyLeave({
              leaveType: 'casual',
              startDate: leaveStart.trim(),
              endDate: leaveEnd.trim(),
              reason: leaveReason.trim(),
            });
            setLeaveReason('');
            await loadHr();
          }}
        />
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Daily Work Report</Text>
        <FormField label="Summary *" value={reportSummary} onChangeText={setReportSummary} placeholder="Tasks completed today..." />
        <SpringButton
          title="Submit Daily Report"
          variant="outline"
          onPress={async () => {
            if (!reportSummary.trim()) return;
            await connectEnterpriseApi.submitWorkReport({
              departmentKey: 'management',
              reportType: 'daily',
              summary: reportSummary.trim(),
            });
            setReportSummary('');
            await loadHr();
          }}
        />
        {reports.slice(0, 4).map((r) => (
          <View key={r.id} style={[styles.rowItem, { borderColor: palette.border }]}>
            <Text style={[styles.itemTitle, { color: palette.text }]}>{r.period_label} ({r.report_type})</Text>
            <Text style={[styles.itemMeta, { color: palette.textMuted }]}>{r.summary}</Text>
          </View>
        ))}
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Leave Requests ({leaves.length})</Text>
        {leaves.slice(0, 8).map((l) => (
          <View key={l.id} style={[styles.rowItem, { borderColor: palette.border }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[styles.itemTitle, { color: palette.text }]}>
                {l.start_date} → {l.end_date}
              </Text>
              <StatusPill label={l.status} tone={l.status === 'approved' ? 'success' : l.status === 'rejected' ? 'danger' : 'gold'} />
            </View>
            <Text style={[styles.itemMeta, { color: palette.textMuted }]}>{l.reason}</Text>
          </View>
        ))}
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Payslips ({payslips.length})</Text>
        {payslips.map((p) => (
          <View key={p.id} style={[styles.rowItem, { borderColor: palette.border }]}>
            <Text style={[styles.itemTitle, { color: palette.text }]}>
              {p.month_key} • Net INR {p.net_pay_inr}
            </Text>
            <Text style={[styles.itemMeta, { color: palette.textMuted }]}>
              Base {p.base_salary_inr} + Incentive {p.incentive_inr} - Deductions {p.deductions_inr}
            </Text>
          </View>
        ))}
        {payslips.length === 0 ? <Text style={[styles.itemMeta, { color: palette.textMuted }]}>No payslips issued.</Text> : null}
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Employee Directory ({employees.length})</Text>
        {employees.map((e) => (
          <View key={e.id} style={[styles.rowItem, { borderColor: palette.border }]}>
            <Text style={[styles.itemTitle, { color: palette.text }]}>
              {e.fullName} ({e.employeeCode})
            </Text>
            <Text style={[styles.itemMeta, { color: palette.textMuted }]}>
              {e.department} • {e.designation} • {e.employmentStatus}
            </Text>
          </View>
        ))}
      </GlassCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  rowItem: { borderTopWidth: 1, paddingVertical: 8 },
  itemTitle: { fontSize: 14, fontWeight: '700' },
  itemMeta: { fontSize: 12, marginTop: 2 },
});
