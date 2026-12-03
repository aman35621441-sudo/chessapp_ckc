import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { StatusPill } from '@/components/StatusPill';
import { getStaffCapabilities } from '@/permissions/rbac';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { formatInr } from '@/utils/format';

type DirectoryMode = 'registrations' | 'players';

export default function StaffPlayersAndRegistrationsScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const caps = getStaffCapabilities(user);

  const [mode, setMode] = useState<DirectoryMode>('registrations');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const regsQuery = useQuery({
    queryKey: ['admin-registrations'],
    enabled: caps.canManageRegistrations && mode === 'registrations',
    queryFn: () => ckcApi.getAdminRegistrations(),
  });

  const playersQuery = useQuery({
    queryKey: ['admin-players', search],
    enabled: caps.canManagePlayers && mode === 'players',
    queryFn: () => ckcApi.getAdminPlayers(search || undefined),
  });

  const filteredRegs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = regsQuery.data?.registrations ?? [];
    if (!q) return list;
    return list.filter(
      (r) =>
        r.playerName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (r.ckcPlayerId ?? '').toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q),
    );
  }, [regsQuery.data?.registrations, search]);

  if (!caps.canManageRegistrations && !caps.canManagePlayers) {
    return (
      <ScreenShell title="Players & Entries" bottomPadding={104}>
        <GlassCard goldBorder>
          <StatusPill label="Permission Restricted" tone="danger" />
          <Text style={[styles.restrictedText, { color: palette.textMuted }]}>
            Your staff role does not include player roster or registration management permissions.
          </Text>
        </GlassCard>
      </ScreenShell>
    );
  }

  const updateReg = (
    regId: string,
    patch: {
      paymentStatus?: string;
      registrationStatus?: string;
      attendanceStatus?: string;
    },
    confirmLabel: string,
  ) => {
    Alert.alert('Confirm Roster Action', confirmLabel, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Proceed',
        onPress: async () => {
          setBusyId(regId);
          setBanner(null);
          try {
            await ckcApi.updateAdminRegistration(regId, patch);
            setBanner('Registration updated cleanly on server.');
            queryClient.invalidateQueries({ queryKey: ['admin-registrations'] });
            queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
          } catch (err) {
            setBanner(err instanceof ApiError ? err.message : 'Update failed.');
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  return (
    <ScreenShell
      title="Players & Entries"
      subtitle="Verify Entries, Payments & Roster"
      refreshing={regsQuery.isRefetching || playersQuery.isRefetching}
      onRefresh={() => {
        if (mode === 'registrations') regsQuery.refetch();
        else playersQuery.refetch();
      }}
      bottomPadding={104}
    >
      <View style={styles.modeRow}>
        {caps.canManageRegistrations ? (
          <Pressable
            onPress={() => setMode('registrations')}
            style={[
              styles.modeBtn,
              {
                backgroundColor:
                  mode === 'registrations' ? palette.goldSoft : palette.surface,
                borderColor:
                  mode === 'registrations' ? palette.borderGold : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.modeText,
                {
                  color:
                    mode === 'registrations' ? palette.goldBright : palette.textMuted,
                },
              ]}
            >
              REGISTRATIONS
            </Text>
          </Pressable>
        ) : null}

        {caps.canManagePlayers ? (
          <Pressable
            onPress={() => setMode('players')}
            style={[
              styles.modeBtn,
              {
                backgroundColor: mode === 'players' ? palette.goldSoft : palette.surface,
                borderColor: mode === 'players' ? palette.borderGold : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.modeText,
                { color: mode === 'players' ? palette.goldBright : palette.textMuted },
              ]}
            >
              CKC DIRECTORY
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View
        style={[
          styles.searchBox,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Ionicons name="search-outline" size={18} color={palette.textMuted} />
        <TextInput
          placeholder="Search name, CKC ID, email, registration ID..."
          placeholderTextColor={palette.textSubtle}
          value={search}
          onChangeText={setSearch}
          style={[styles.searchInput, { color: palette.text }]}
        />
      </View>

      {banner ? (
        <GlassCard goldBorder>
          <Text style={[styles.banner, { color: palette.goldBright }]}>{banner}</Text>
        </GlassCard>
      ) : null}

      {mode === 'registrations' ? (
        regsQuery.isLoading ? (
          <SkeletonBlock height={160} />
        ) : filteredRegs.length === 0 ? (
          <GlassCard>
            <Text style={[styles.empty, { color: palette.textMuted }]}>
              No matching tournament registrations found.
            </Text>
          </GlassCard>
        ) : (
          filteredRegs.slice(0, 40).map((reg) => (
            <GlassCard key={reg.id} style={styles.itemCard}>
              <View style={styles.itemTop}>
                <Text style={[styles.name, { color: palette.text }]}>
                  {reg.playerName}
                </Text>
                <StatusPill label={reg.registrationStatus} />
              </View>
              <Text style={[styles.meta, { color: palette.textMuted }]}>
                {reg.categoryName || reg.categoryId} • {reg.ckcPlayerId || reg.id}
                {'\n'}Pay: {reg.paymentStatus.toUpperCase()} • Fee:{' '}
                {formatInr(reg.finalFeeInr ?? reg.feeInr ?? 0)}
                {reg.attendanceStatus ? ` • Desk: ${reg.attendanceStatus}` : ''}
              </Text>
              <View style={styles.actionsRow}>
                <Pressable
                  disabled={busyId === reg.id}
                  onPress={() =>
                    updateReg(
                      reg.id,
                      { registrationStatus: 'confirmed' },
                      `Confirm entry for ${reg.playerName}?`,
                    )
                  }
                  style={[styles.actPill, { borderColor: palette.success }]}
                >
                  <Text style={[styles.actText, { color: palette.success }]}>Confirm</Text>
                </Pressable>
                <Pressable
                  disabled={busyId === reg.id}
                  onPress={() =>
                    updateReg(
                      reg.id,
                      { paymentStatus: 'paid', registrationStatus: 'confirmed' },
                      `Verify & mark PAID for ${reg.playerName}?`,
                    )
                  }
                  style={[styles.actPill, { borderColor: palette.gold }]}
                >
                  <Text style={[styles.actText, { color: palette.goldBright }]}>
                    Mark Paid
                  </Text>
                </Pressable>
                <Pressable
                  disabled={busyId === reg.id}
                  onPress={() =>
                    updateReg(
                      reg.id,
                      { attendanceStatus: 'present' },
                      `Mark ${reg.playerName} present at venue?`,
                    )
                  }
                  style={[styles.actPill, { borderColor: palette.info }]}
                >
                  <Text style={[styles.actText, { color: palette.info }]}>Present</Text>
                </Pressable>
              </View>
            </GlassCard>
          ))
        )
      ) : playersQuery.isLoading ? (
        <SkeletonBlock height={160} />
      ) : (
        (playersQuery.data?.players ?? []).slice(0, 40).map((p) => (
          <GlassCard key={p.id} style={styles.itemCard}>
            <View style={styles.itemTop}>
              <Text style={[styles.name, { color: palette.text }]}>{p.fullName}</Text>
              <StatusPill label={p.ckcPlayerId || 'No CKC ID'} tone="gold" />
            </View>
            <Text style={[styles.meta, { color: palette.textMuted }]}>
              {p.email}
              {p.district ? ` • ${p.district}` : ''}
              {p.state ? `, ${p.state}` : ''}
            </Text>
          </GlassCard>
        ))
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  restrictedText: { fontSize: 13.5, marginTop: 8, lineHeight: 20 },
  modeRow: { flexDirection: 'row', gap: 10 },
  modeBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  modeText: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.7 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14 },
  banner: { fontSize: 13, fontWeight: '700' },
  empty: { textAlign: 'center', fontSize: 13, paddingVertical: 12 },
  itemCard: { gap: 8 },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  name: { fontSize: 15.5, fontWeight: '800', flex: 1 },
  meta: { fontSize: 12.5, lineHeight: 18 },
  actionsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 },
  actPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  actText: { fontSize: 11.5, fontWeight: '800' },
});
