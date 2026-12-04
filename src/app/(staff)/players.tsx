import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { usePublicTournaments } from '@/hooks/usePortalData';
import { getStaffCapabilities } from '@/permissions/rbac';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { AuthUser } from '@/types/api';
import { formatInr } from '@/utils/format';

type DirectoryMode = 'registrations' | 'players';

export default function StaffPlayersAndRegistrationsScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const caps = getStaffCapabilities(user);
  const { data: tournaments = [] } = usePublicTournaments();

  const [mode, setMode] = useState<DirectoryMode>('registrations');
  const [search, setSearch] = useState('');
  const [filterTournamentId, setFilterTournamentId] = useState<string>('');
  const [onlyNotRegistered, setOnlyNotRegistered] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [waTarget, setWaTarget] = useState<AuthUser | null>(null);
  const [waMessage, setWaMessage] = useState('');
  const [editTarget, setEditTarget] = useState<
    (AuthUser & { isMinor?: boolean }) | null
  >(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    phone: '',
    district: '',
    state: '',
    address: '',
    lichessUsername: '',
    isActive: true,
    showOnWebsite: true,
  });

  const regsQuery = useQuery({
    queryKey: ['admin-registrations'],
    enabled: caps.canManageRegistrations && mode === 'registrations',
    queryFn: () => ckcApi.getAdminRegistrations(),
  });

  const activeFilterTid = filterTournamentId || tournaments[0]?.id || '';
  const selectedTournamentObj = tournaments.find((t) => t.id === activeFilterTid);

  const playersQuery = useQuery({
    queryKey: ['admin-players', search, onlyNotRegistered ? activeFilterTid : 'all'],
    enabled: caps.canManagePlayers && mode === 'players',
    queryFn: () =>
      ckcApi.getAdminPlayers(
        search || undefined,
        onlyNotRegistered && activeFilterTid ? activeFilterTid : undefined,
      ),
  });

  const handleCallPlayer = async (p: AuthUser & { isMinor?: boolean }) => {
    const cleanPhone = (p.phone ?? '').replace(/[^\d+]/g, '');
    if (cleanPhone.length < 7) {
      Alert.alert('No Phone Available', 'This member does not have a phone number on record.');
      return;
    }
    const doDial = async () => {
      await ckcApi
        .logPlayerOutreach({
          playerId: p.id,
          channel: 'call',
          tournamentId: activeFilterTid || undefined,
        })
        .catch(() => undefined);
      await Linking.openURL(`tel:${cleanPhone}`);
    };
    if (p.isMinor) {
      Alert.alert(
        'Junior Player Notice (<18)',
        `Always speak with ${p.fatherName || p.motherName || 'the registered parent/guardian'} first.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Dialer', onPress: doDial },
        ],
      );
      return;
    }
    await doDial();
  };

  const openWhatsAppInvite = (p: AuthUser) => {
    const tName = selectedTournamentObj?.title ?? 'Chess Knight Club Tournament';
    const tDate = selectedTournamentObj?.startDateLabel ?? 'Upcoming Date';
    setWaTarget(p);
    setWaMessage(
      `Hello ${p.fullName}${p.ckcPlayerId ? ` (${p.ckcPlayerId})` : ''},\n\nYou are invited from Chess Knight Club to participate in ${tName} (${tDate})! Register cleanly via the Chess Knight Club app or www.chessknightclub.in.\n\nRegards,\nCKC Operations Desk`,
    );
  };

  const handleSendWhatsApp = async () => {
    if (!waTarget) return;
    let digits = (waTarget.phone ?? '').replace(/\D/g, '');
    if (digits.length === 10) digits = `91${digits}`;
    if (digits.length < 10) {
      Alert.alert('No WhatsApp Number', 'No valid 10-digit WhatsApp/phone number on record.');
      return;
    }
    await ckcApi
      .logPlayerOutreach({
        playerId: waTarget.id,
        channel: 'whatsapp',
        tournamentId: activeFilterTid || undefined,
        note: waMessage.slice(0, 100),
      })
      .catch(() => undefined);
    const url = `https://wa.me/${digits}?text=${encodeURIComponent(waMessage)}`;
    setWaTarget(null);
    await Linking.openURL(url);
  };

  const openEditPlayer = (p: AuthUser & { isMinor?: boolean }) => {
    setEditTarget(p);
    setEditForm({
      fullName: p.fullName ?? '',
      phone: p.phone ?? '',
      district: p.district ?? '',
      state: p.state ?? '',
      address: p.address ?? '',
      lichessUsername: p.lichessUsername ?? '',
      isActive: p.isActive !== false,
      showOnWebsite: p.showOnWebsite !== false,
    });
  };

  const handleSaveEditedPlayer = async () => {
    if (!editTarget) return;
    setBusyId(editTarget.id);
    try {
      await ckcApi.updateAdminPlayer(editTarget.id, editForm);
      setBanner(`Updated profile details for ${editForm.fullName} (Audit logged).`);
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin-players'] });
    } catch (err) {
      setBanner(err instanceof ApiError ? err.message : 'Unable to save player profile.');
    } finally {
      setBusyId(null);
    }
  };

  const filteredRegs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = regsQuery.data?.registrations ?? [];
    if (!q) return list;
    return list.filter(
      (r) =>
        String(r.playerName ?? '').toLowerCase().includes(q) ||
        String(r.email ?? '').toLowerCase().includes(q) ||
        String(r.ckcPlayerId ?? '').toLowerCase().includes(q) ||
        String(r.id ?? '').toLowerCase().includes(q),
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
                      { registrationStatus: 'approved' },
                      `Approve entry for ${reg.playerName}?`,
                    )
                  }
                  style={[styles.actPill, { borderColor: palette.success }]}
                >
                  <Text style={[styles.actText, { color: palette.success }]}>Approve</Text>
                </Pressable>
                <Pressable
                  disabled={busyId === reg.id}
                  onPress={() => {
                    Alert.alert(
                      'Record Offline Payment',
                      `Select payment method received for ${reg.playerName} (${formatInr(reg.finalFeeInr ?? reg.feeInr ?? 0)}):`,
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Cash (Verify Paid)',
                          onPress: async () => {
                            setBusyId(reg.id);
                            try {
                              await ckcApi.recordOfflinePayment(reg.id, {
                                amountInr: reg.finalFeeInr ?? reg.feeInr ?? 0,
                                paymentMethod: 'cash',
                                transactionReference: `CASH-${Date.now().toString().slice(-6)}`,
                                verificationStatus: 'paid_verified',
                                autoApproveRegistration: true,
                                allowUpdate: reg.paymentStatus === 'paid_verified',
                              });
                              setBanner(`Verified offline CASH payment for ${reg.playerName}.`);
                              queryClient.invalidateQueries({ queryKey: ['admin-registrations'] });
                              queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
                            } catch (err) {
                              setBanner(err instanceof ApiError ? err.message : 'Offline payment failed.');
                            } finally {
                              setBusyId(null);
                            }
                          },
                        },
                        {
                          text: 'Offline UPI (Verify Paid)',
                          onPress: async () => {
                            setBusyId(reg.id);
                            try {
                              await ckcApi.recordOfflinePayment(reg.id, {
                                amountInr: reg.finalFeeInr ?? reg.feeInr ?? 0,
                                paymentMethod: 'upi',
                                transactionReference: `UPI-${Date.now().toString().slice(-6)}`,
                                verificationStatus: 'paid_verified',
                                autoApproveRegistration: true,
                                allowUpdate: reg.paymentStatus === 'paid_verified',
                              });
                              setBanner(`Verified offline UPI payment for ${reg.playerName}.`);
                              queryClient.invalidateQueries({ queryKey: ['admin-registrations'] });
                              queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
                            } catch (err) {
                              setBanner(err instanceof ApiError ? err.message : 'Offline payment failed.');
                            } finally {
                              setBusyId(null);
                            }
                          },
                        },
                      ],
                    );
                  }}
                  style={[styles.actPill, { borderColor: palette.gold }]}
                >
                  <Text style={[styles.actText, { color: palette.goldBright }]}>
                    Verify Offline Pay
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
        <>
          <GlassCard style={styles.itemCard}>
            <View style={styles.itemTop}>
              <Text style={[styles.meta, { color: palette.text, fontWeight: '700', flex: 1 }]}>
                CKC Members Not Registered ({selectedTournamentObj?.title ?? 'Select Tournament'})
              </Text>
              <Switch
                value={onlyNotRegistered}
                onValueChange={setOnlyNotRegistered}
                trackColor={{ false: palette.surfaceHighlight, true: palette.gold }}
              />
            </View>
            {onlyNotRegistered && tournaments.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {tournaments.map((t) => {
                    const active = activeFilterTid === t.id;
                    return (
                      <Pressable
                        key={t.id}
                        onPress={() => setFilterTournamentId(t.id)}
                        style={[
                          styles.actPill,
                          {
                            backgroundColor: active ? palette.goldSoft : palette.surface,
                            borderColor: active ? palette.borderGold : palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.actText,
                            { color: active ? palette.goldBright : palette.textMuted },
                          ]}
                        >
                          {t.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            ) : null}
          </GlassCard>

          {(playersQuery.data?.players ?? []).slice(0, 60).map((p) => (
            <GlassCard key={p.id} style={styles.itemCard}>
              <View style={styles.itemTop}>
                <Text style={[styles.name, { color: palette.text }]}>{p.fullName}</Text>
                <StatusPill label={p.ckcPlayerId || 'No CKC ID'} tone="gold" />
              </View>
              {p.isMinor ? (
                <StatusPill label="Junior (<18) — Guardian Contact" tone="warning" />
              ) : null}
              <Text style={[styles.meta, { color: palette.textMuted }]}>
                {p.phone || 'No phone'} • {p.email}
                {p.district ? `\n${p.district}` : ''}
                {p.state ? `, ${p.state}` : ''}
              </Text>
              <View style={styles.actionsRow}>
                <Pressable
                  onPress={() => handleCallPlayer(p)}
                  style={[styles.actPill, { borderColor: palette.info }]}
                >
                  <Text style={[styles.actText, { color: palette.info }]}>Call Player</Text>
                </Pressable>
                <Pressable
                  onPress={() => openWhatsAppInvite(p)}
                  style={[styles.actPill, { borderColor: palette.success }]}
                >
                  <Text style={[styles.actText, { color: palette.success }]}>WhatsApp Invite</Text>
                </Pressable>
                <Pressable
                  onPress={() => openEditPlayer(p)}
                  style={[styles.actPill, { borderColor: palette.gold }]}
                >
                  <Text style={[styles.actText, { color: palette.goldBright }]}>Edit Profile</Text>
                </Pressable>
              </View>
            </GlassCard>
          ))}

          {/* Editable WhatsApp Invite Modal */}
          <Modal visible={Boolean(waTarget)} transparent animationType="slide">
            <View style={{ flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.75)', padding: 18 }}>
              <GlassCard goldBorder style={{ gap: 12 }}>
                <Text style={[styles.name, { color: palette.text }]}>
                  WhatsApp Invite -&gt; {waTarget?.fullName}
                </Text>
                <TextInput
                  multiline
                  numberOfLines={6}
                  value={waMessage}
                  onChangeText={setWaMessage}
                  style={{
                    color: palette.text,
                    borderWidth: 1,
                    borderColor: palette.border,
                    borderRadius: 12,
                    padding: 12,
                    minHeight: 120,
                    textAlignVertical: 'top',
                  }}
                />
                <View style={styles.modeRow}>
                  <View style={{ flex: 1 }}>
                    <SpringButton title="Cancel" variant="outline" onPress={() => setWaTarget(null)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <SpringButton title="Open WhatsApp" onPress={handleSendWhatsApp} />
                  </View>
                </View>
              </GlassCard>
            </View>
          </Modal>

          {/* Staff Player Profile Editor Modal (Strictly Zero Password Fields) */}
          <Modal visible={Boolean(editTarget)} transparent animationType="slide">
            <ScrollView
              contentContainerStyle={{
                flexGrow: 1,
                justifyContent: 'center',
                backgroundColor: 'rgba(0,0,0,0.8)',
                padding: 18,
              }}
            >
              <GlassCard goldBorder style={{ gap: 10 }}>
                <Text style={[styles.name, { color: palette.text }]}>
                  Edit Member Profile ({editTarget?.ckcPlayerId || 'Member'})
                </Text>
                <Text style={[styles.meta, { color: palette.textSubtle }]}>
                  Staff audit logged. Player passwords are strictly inaccessible to staff/admins.
                </Text>
                <FormField
                  label="Full Name"
                  value={editForm.fullName}
                  onChangeText={(v) => setEditForm((f) => ({ ...f, fullName: v }))}
                />
                <FormField
                  label="Phone / WhatsApp"
                  keyboardType="phone-pad"
                  value={editForm.phone}
                  onChangeText={(v) => setEditForm((f) => ({ ...f, phone: v }))}
                />
                <FormField
                  label="District"
                  value={editForm.district}
                  onChangeText={(v) => setEditForm((f) => ({ ...f, district: v }))}
                />
                <FormField
                  label="State"
                  value={editForm.state}
                  onChangeText={(v) => setEditForm((f) => ({ ...f, state: v }))}
                />
                <FormField
                  label="Address"
                  value={editForm.address}
                  onChangeText={(v) => setEditForm((f) => ({ ...f, address: v }))}
                />
                <View style={styles.itemTop}>
                  <Text style={[styles.meta, { color: palette.text }]}>Account Active</Text>
                  <Switch
                    value={editForm.isActive}
                    onValueChange={(v) => setEditForm((f) => ({ ...f, isActive: v }))}
                  />
                </View>
                <View style={styles.modeRow}>
                  <View style={{ flex: 1 }}>
                    <SpringButton title="Cancel" variant="outline" onPress={() => setEditTarget(null)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <SpringButton
                      title="Save Changes"
                      loading={busyId === editTarget?.id}
                      onPress={handleSaveEditedPlayer}
                    />
                  </View>
                </View>
              </GlassCard>
            </ScrollView>
          </Modal>
        </>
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
