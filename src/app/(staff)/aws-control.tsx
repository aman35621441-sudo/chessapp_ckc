import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { StatusPill } from '@/components/StatusPill';
import { connectEnterpriseApi } from '@/services/connectEnterpriseApi';
import { useTheme } from '@/theme/ThemeProvider';

export default function AdminAwsControlScreen() {
  const { palette } = useTheme();
  const [data, setData] = useState<Awaited<ReturnType<typeof connectEnterpriseApi.getAwsControl>> | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const loadAws = useCallback(async () => {
    try {
      const res = await connectEnterpriseApi.getAwsControl();
      setError('');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin access required for AWS Control Centre.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    connectEnterpriseApi
      .getAwsControl()
      .then((res) => {
        if (!active) return;
        setError('');
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Admin access required for AWS Control Centre.');
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <ScreenShell
      showBack
      title="AWS Control Centre"
      subtitle="Mumbai (ap-south-1) Budgets & Services"
      refreshing={refreshing}
      onRefresh={() => void loadAws()}
    >
      {error ? (
        <GlassCard style={styles.card}>
          <Text style={{ color: palette.danger, fontSize: 13 }}>{error}</Text>
        </GlassCard>
      ) : null}

      {data ? (
        <>
          <GlassCard goldBorder style={styles.card}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Monthly AWS Budget: ${data.overallBudgetUsd.toFixed(2)} USD
            </Text>
            <Text style={[styles.meta, { color: palette.textMuted }]}>
              SMS Spent ({data.smsBudget.month_key}): $
              {(data.smsBudget.essential_spent_usd + data.smsBudget.custom_spent_usd).toFixed(4)} / $
              {data.smsBudget.sms_limit_usd.toFixed(2)}
            </Text>
            <Text style={[styles.meta, { color: palette.textMuted }]}>
              AI Spent ({data.aiUsage.month_key}): ${data.aiUsage.estimated_spent_usd.toFixed(4)} / $
              {data.aiUsage.monthly_cap_usd.toFixed(2)}
            </Text>
          </GlassCard>

          <GlassCard style={styles.card}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>Enabled Services ({data.region})</Text>
            {data.services.map((s) => (
              <View key={s.name} style={[styles.rowItem, { borderColor: palette.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTitle, { color: palette.text }]}>{s.name}</Text>
                  <Text style={[styles.meta, { color: palette.textMuted }]}>
                    {s.bucket || s.routeMode || 'ap-south-1'}
                  </Text>
                </View>
                <StatusPill
                  label={s.status}
                  tone={s.status === 'active' || s.status === 'configured' ? 'success' : 'gold'}
                />
              </View>
            ))}
          </GlassCard>
        </>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  meta: { fontSize: 12, marginTop: 3 },
  rowItem: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, paddingVertical: 10, gap: 10 },
  itemTitle: { fontSize: 14, fontWeight: '700' },
});
