import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CKC_CHAT, getChatTheme } from '@/components/chat/chatTheme';
import { ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { getInitials } from '@/utils/format';

export default function NewChatScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const queryClient = useQueryClient();
  const { isDark } = useTheme();
  const theme = getChatTheme(isDark);
  const user = useAuthStore((s) => s.user);

  const [groupMode, setGroupMode] = useState(params.mode === 'group');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Group fields
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const groupDept = 'Operations';
  const [adminOnlyPost, setAdminOnlyPost] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data: boot, isLoading } = useQuery({
    queryKey: ['ckc-connect-v2-bootstrap'],
    queryFn: ckcApi.getConnectV2Bootstrap,
    staleTime: 30_000,
  });

  const directory = useMemo(() => {
    const list = (boot?.directory ?? []).filter((d) => d.id !== user?.id);
    const q = search.trim().toLowerCase();
    return list.filter((d) => {
      if (deptFilter !== 'All' && d.department !== deptFilter) return false;
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.department.toLowerCase().includes(q) ||
        d.designation.toLowerCase().includes(q)
      );
    });
  }, [boot?.directory, user?.id, search, deptFilter]);

  const departments = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const d of boot?.directory ?? []) {
      if (d.department) set.add(d.department);
    }
    return Array.from(set);
  }, [boot?.directory]);

  const handleOpenDm = async (peerUserId: string) => {
    if (busyId) return;
    setBusyId(peerUserId);
    try {
      const res = await ckcApi.openConnectDm(peerUserId);
      await queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-bootstrap'] });
      router.replace(`/chat/${res.conversation.id}` as never);
    } catch (err) {
      Alert.alert('Unable to start chat', err instanceof Error ? err.message : 'Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim()) {
      Alert.alert('Group Name Required', 'Please enter a name for the group.');
      return;
    }
    if (selectedIds.length === 0) {
      Alert.alert('Select Members', 'Choose at least one staff member to add.');
      return;
    }
    setBusyId('create-group');
    try {
      const res = await ckcApi.createConnectGroup({
        title: groupName.trim(),
        description: groupDesc.trim() || undefined,
        department: groupDept,
        memberIds: selectedIds,
        adminOnlyPost,
      });
      await queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-bootstrap'] });
      router.replace(`/chat/${res.conversation.id}` as never);
    } catch (err) {
      Alert.alert('Group Creation Failed', err instanceof Error ? err.message : 'Could not create group.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleMember = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]}>
            {groupMode ? 'New Staff Group' : 'New Conversation'}
          </Text>
          <Text style={[styles.sub, { color: theme.muted }]}>
            {directory.length} active staff members
          </Text>
        </View>
        <Pressable
          onPress={() => setGroupMode((v) => !v)}
          style={[styles.modeBtn, { backgroundColor: groupMode ? CKC_CHAT.burgundy : CKC_CHAT.goldSoft }]}
        >
          <Ionicons name={groupMode ? 'person' : 'people'} size={15} color={groupMode ? CKC_CHAT.white : CKC_CHAT.gold} />
          <Text style={{ color: groupMode ? CKC_CHAT.white : CKC_CHAT.gold, fontSize: 12, fontWeight: '700' }}>
            {groupMode ? 'Direct Chat' : 'New Group'}
          </Text>
        </Pressable>
      </View>

      {groupMode && (
        <View style={[styles.groupBox, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <TextInput
            value={groupName}
            onChangeText={setGroupName}
            placeholder="Group name (e.g. Arbiters Desk)..."
            placeholderTextColor={theme.muted}
            style={[styles.input, { color: theme.text, backgroundColor: theme.surfaceAlt }]}
          />
          <TextInput
            value={groupDesc}
            onChangeText={setGroupDesc}
            placeholder="Optional description..."
            placeholderTextColor={theme.muted}
            style={[styles.input, { color: theme.text, backgroundColor: theme.surfaceAlt }]}
          />
          <View style={styles.groupRow}>
            <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>
              Announcements only (Admins post)
            </Text>
            <Switch value={adminOnlyPost} onValueChange={setAdminOnlyPost} trackColor={{ true: CKC_CHAT.burgundy }} />
          </View>
        </View>
      )}

      <View style={[styles.searchWrap, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <View style={[styles.searchBox, { backgroundColor: theme.surfaceAlt }]}>
          <Ionicons name="search" size={16} color={theme.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search staff by name, role, or department..."
            placeholderTextColor={theme.muted}
            style={[styles.searchInput, { color: theme.text }]}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={theme.muted} />
            </Pressable>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.deptRow}>
          {departments.map((dept) => {
            const active = dept === deptFilter;
            return (
              <Pressable
                key={dept}
                onPress={() => setDeptFilter(dept)}
                style={[
                  styles.deptChip,
                  {
                    backgroundColor: active ? CKC_CHAT.burgundy : theme.surfaceAlt,
                    borderColor: active ? CKC_CHAT.burgundy : theme.border,
                  },
                ]}
              >
                <Text style={{ color: active ? CKC_CHAT.white : theme.text, fontSize: 11, fontWeight: '700' }}>
                  {dept}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={CKC_CHAT.gold} />
        </View>
      ) : (
        <FlatList
          data={directory}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: Math.max(90, insets.bottom + 70) }}
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="people-outline" size={36} color={CKC_CHAT.gold} />
              <Text style={{ color: theme.muted, marginTop: 8, fontSize: 13 }}>
                No matching active staff members found.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isSelected = selectedIds.includes(item.id);
            const isBusy = busyId === item.id;
            return (
              <Pressable
                onPress={() => (groupMode ? toggleMember(item.id) : void handleOpenDm(item.id))}
                style={[styles.row, { borderBottomColor: theme.border }]}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{getInitials(item.fullName)}</Text>
                  {item.isOnline && <View style={styles.onlineDot} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                    {item.fullName}
                  </Text>
                  <Text style={[styles.meta, { color: theme.muted }]} numberOfLines={1}>
                    {item.designation} • {item.department}
                  </Text>
                </View>
                {groupMode ? (
                  <Ionicons
                    name={isSelected ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={isSelected ? CKC_CHAT.gold : theme.muted}
                  />
                ) : isBusy ? (
                  <ActivityIndicator size="small" color={CKC_CHAT.gold} />
                ) : (
                  <Ionicons name="chatbubble-ellipses-outline" size={19} color={CKC_CHAT.gold} />
                )}
              </Pressable>
            );
          }}
        />
      )}

      {groupMode && (
        <View style={[styles.footer, { backgroundColor: theme.surface, borderTopColor: theme.border, paddingBottom: Math.max(12, insets.bottom) }]}>
          <Pressable
            onPress={() => void handleCreateGroup()}
            disabled={busyId === 'create-group'}
            style={[styles.createBtn, { opacity: busyId === 'create-group' ? 0.6 : 1 }]}
          >
            <Text style={styles.createBtnText}>
              {busyId === 'create-group' ? 'Creating Group...' : `Create Group (${selectedIds.length} selected)`}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 11 },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
  },
  groupBox: { padding: 12, gap: 8, borderBottomWidth: 1 },
  input: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13 },
  groupRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 },
  searchWrap: { paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, gap: 8 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 2 },
  deptRow: { gap: 6, paddingVertical: 2 },
  deptChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: CKC_CHAT.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: CKC_CHAT.ivory, fontSize: 15, fontWeight: '700' },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: CKC_CHAT.success,
    borderWidth: 2,
    borderColor: CKC_CHAT.white,
  },
  name: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 12, marginTop: 2 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  createBtn: {
    backgroundColor: CKC_CHAT.gold,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  createBtnText: { color: CKC_CHAT.black, fontSize: 14, fontWeight: '800' },
});
