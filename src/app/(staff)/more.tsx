import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AboutApplicationCard } from '@/components/AboutApplicationCard';
import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { getStaffCapabilities } from '@/permissions/rbac';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDateTime } from '@/utils/format';

type StaffModuleTab = 'announcements' | 'inquiries' | 'finance' | 'audit';

export default function StaffMoreToolsScreen() {
  const { palette } = useTheme();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const switchWorkspace = useAuthStore((s) => s.switchWorkspace);
  const signOut = useAuthStore((s) => s.signOut);
  const caps = getStaffCapabilities(user);

  const [tab, setTab] = useState<StaffModuleTab>('announcements');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [banner, setBanner] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  const announcementsQuery = useQuery({
    queryKey: ['admin-announcements'],
    enabled: caps.canManageAnnouncements && tab === 'announcements',
    queryFn: () => ckcApi.getAdminAnnouncements(),
  });

  const inquiriesQuery = useQuery({
    queryKey: ['admin-inquiries'],
    enabled: caps.canManageInquiries && tab === 'inquiries',
    queryFn: () => ckcApi.getAdminInquiries(),
  });

  const financeQuery = useQuery({
    queryKey: ['admin-finance'],
    enabled: caps.canViewFinance && tab === 'finance',
    queryFn: () => ckcApi.getAdminFinance(),
  });

  const auditQuery = useQuery({
    queryKey: ['admin-audit-logs'],
    enabled: caps.canViewAuditLogs && tab === 'audit',
    queryFn: () => ckcApi.getAdminAuditLogs(),
  });

  const handlePublishAnnouncement = async () => {
    if (!title.trim() || !message.trim()) return;
    setPosting(true);
    setBanner(null);
    try {
      await ckcApi.createAdminAnnouncement({
        title: title.trim(),
        message: message.trim(),
      });
      setTitle('');
      setMessage('');
      setBanner('Announcement published cleanly.');
      announcementsQuery.refetch();
    } catch (err) {
      setBanner(err instanceof ApiError ? err.message : 'Unable to post announcement.');
    } finally {
      setPosting(false);
    }
  };

  return (
    <ScreenShell
      title="Operations Modules"
      subtitle="Permission-Gated CKC Controls"
      bottomPadding={104}
    >
      <View style={styles.tabRow}>
        {(
          [
            { id: 'announcements', label: 'Notices', allowed: caps.canManageAnnouncements },
            { id: 'inquiries', label: 'Inquiries', allowed: caps.canManageInquiries },
            { id: 'finance', label: 'Finance', allowed: caps.canViewFinance },
            { id: 'audit', label: 'Audit Logs', allowed: caps.canViewAuditLogs },
          ] as const
        )
          .filter((item) => item.allowed)
          .map((item) => {
            const active = tab === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setTab(item.id)}
                style={[
                  styles.tabChip,
                  {
                    backgroundColor: active ? palette.goldSoft : palette.surface,
                    borderColor: active ? palette.borderGold : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.tabText,
                    { color: active ? palette.goldBright : palette.textMuted },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
      </View>

      {banner ? (
        <GlassCard goldBorder>
          <Text style={[styles.banner, { color: palette.goldBright }]}>{banner}</Text>
        </GlassCard>
      ) : null}

      {tab === 'announcements' && caps.canManageAnnouncements ? (
        <GlassCard goldBorder style={styles.card}>
          <Text style={[styles.secTitle, { color: palette.text }]}>
            Broadcast Club Announcement
          </Text>
          <FormField label="Headline" value={title} onChangeText={setTitle} />
          <FormField
            label="Announcement Message"
            multiline
            value={message}
            onChangeText={setMessage}
          />
          <SpringButton
            title="Publish Announcement"
            loading={posting}
            onPress={handlePublishAnnouncement}
          />
          {(announcementsQuery.data?.announcements ?? []).slice(0, 6).map((a) => (
            <View key={a.id} style={[styles.rowBorder, { borderColor: palette.border }]}>
              <Text style={[styles.itemTitle, { color: palette.text }]}>{a.title}</Text>
              <Text style={[styles.itemSub, { color: palette.textMuted }]}>{a.message}</Text>
            </View>
          ))}
        </GlassCard>
      ) : null}

      {tab === 'inquiries' && caps.canManageInquiries ? (
        <GlassCard goldBorder style={styles.card}>
          <Text style={[styles.secTitle, { color: palette.text }]}>
            Support &amp; Partner Inquiries
          </Text>
          {(inquiriesQuery.data?.inquiries ?? []).slice(0, 15).map((inq, idx) => (
            <View
              key={String(inq.id ?? idx)}
              style={[styles.rowBorder, { borderColor: palette.border }]}
            >
              <Text style={[styles.itemTitle, { color: palette.text }]}>
                {String(inq.name ?? 'Inquiry')} ({String(inq.status ?? 'new')})
              </Text>
              <Text style={[styles.itemSub, { color: palette.textMuted }]}>
                {String(inq.email ?? '')} • {String(inq.message ?? '')}
              </Text>
            </View>
          ))}
        </GlassCard>
      ) : null}

      {tab === 'finance' && caps.canViewFinance ? (
        <GlassCard goldBorder style={styles.card}>
          <StatusPill label="Authorized Finance Summary" tone="gold" />
          <Text style={[styles.itemSub, { color: palette.text }]}>
            Finance records loaded from `/api/admin/finance` ({Object.keys(financeQuery.data ?? {}).length} sections active).
          </Text>
        </GlassCard>
      ) : null}

      {tab === 'audit' && caps.canViewAuditLogs ? (
        <GlassCard goldBorder style={styles.card}>
          <Text style={[styles.secTitle, { color: palette.text }]}>
            Security &amp; Operations Audit Trail
          </Text>
          {(auditQuery.data?.logs ?? []).slice(0, 20).map((log) => (
            <View key={log.id} style={[styles.rowBorder, { borderColor: palette.border }]}>
              <Text style={[styles.itemTitle, { color: palette.text }]}>
                {log.action}
              </Text>
              <Text style={[styles.itemSub, { color: palette.textMuted }]}>
                {log.actorName || log.actorEmail || 'System'} •{' '}
                {formatDateTime(log.createdAtIso)}
              </Text>
            </View>
          ))}
        </GlassCard>
      ) : null}

      <GlassCard style={styles.card}>
        <SpringButton
          title="App Permissions (Notifications / Camera / Mic)"
          variant="outline"
          onPress={() => router.push('/permissions' as never)}
        />
      </GlassCard>

      <AboutApplicationCard />

      <GlassCard style={styles.card}>
        {user?.role !== 'admin' ? (
          <SpringButton
            title="Switch to Player Workspace"
            variant="outline"
            onPress={() => {
              switchWorkspace('player');
              router.replace('/(player)');
            }}
          />
        ) : null}
        <SpringButton
          title="Sign Out"
          variant="ghost"
          onPress={async () => {
            await signOut();
            router.replace('/auth/welcome');
          }}
        />
      </GlassCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tabChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  tabText: { fontSize: 12, fontWeight: '800' },
  banner: { fontSize: 13, fontWeight: '700' },
  card: { gap: 12 },
  secTitle: { fontSize: 16.5, fontWeight: '800' },
  rowBorder: { paddingTop: 10, borderTopWidth: 1, gap: 4 },
  itemTitle: { fontSize: 14, fontWeight: '700' },
  itemSub: { fontSize: 12.5, lineHeight: 18 },
});
