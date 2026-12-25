import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CKC_CHAT, formatChatTime, getChatTheme } from '@/components/chat/chatTheme';
import { ckcApi } from '@/services/apiClient';
import { useTheme } from '@/theme/ThemeProvider';
import { getInitials } from '@/utils/format';

type InboxFilter = 'all' | 'unread' | 'individual' | 'groups' | 'departments' | 'archived';

const FILTERS: { key: InboxFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'individual', label: 'Individual' },
  { key: 'groups', label: 'Groups' },
  { key: 'departments', label: 'Departments' },
  { key: 'archived', label: 'Archived' },
];

export default function ChatsInboxScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isDark } = useTheme();
  const theme = getChatTheme(isDark);

  const [filter, setFilter] = useState<InboxFilter>('all');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [longPressedConv, setLongPressedConv] = useState<{
    id: string;
    title: string;
    isPinned: boolean;
    isMuted: boolean;
    isArchived: boolean;
  } | null>(null);

  const {
    data: boot,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ['ckc-connect-v2-bootstrap'],
    queryFn: ckcApi.getConnectV2Bootstrap,
    refetchInterval: 12_000,
  });

  const directoryOnlineMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const d of boot?.directory ?? []) map.set(d.id, Boolean(d.isOnline));
    return map;
  }, [boot?.directory]);

  const conversations = useMemo(() => {
    const list = boot?.conversations ?? [];
    const q = searchQuery.trim().toLowerCase();

    return list
      .filter((c) => {
        if (filter === 'archived') return c.isArchived;
        if (c.isArchived) return false;
        if (filter === 'unread' && c.unreadCount <= 0) return false;
        if (filter === 'individual' && c.type !== 'dm') return false;
        if (filter === 'groups' && c.type !== 'group' && c.type !== 'announcement') return false;
        if (filter === 'departments' && (!c.department || c.type === 'dm')) return false;
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          (c.lastMessage?.bodyText ?? '').toLowerCase().includes(q) ||
          (c.department ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return Date.parse(b.lastMessageAt || '0') - Date.parse(a.lastMessageAt || '0');
      });
  }, [boot?.conversations, filter, searchQuery]);

  return (
    <View style={[styles.root, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      {/* Compact Chats Header */}
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Chats</Text>
          <Text style={[styles.headerSub, { color: CKC_CHAT.gold }]}>CKC Connect</Text>
        </View>
        <Pressable onPress={() => setShowSearch((v) => !v)} style={styles.iconBtn}>
          <Ionicons name="search" size={20} color={theme.text} />
        </Pressable>
        <Pressable onPress={() => router.push('/chat/new' as never)} style={styles.iconBtn}>
          <Ionicons name="create-outline" size={21} color={CKC_CHAT.gold} />
        </Pressable>
        <Pressable onPress={() => setShowMoreMenu(true)} style={styles.iconBtn}>
          <Ionicons name="ellipsis-vertical" size={20} color={theme.text} />
        </Pressable>
      </View>

      {showSearch && (
        <View style={[styles.searchWrap, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <View style={[styles.searchBox, { backgroundColor: theme.surfaceAlt }]}>
            <Ionicons name="search" size={16} color={theme.muted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search conversations or messages..."
              placeholderTextColor={theme.muted}
              style={[styles.searchInput, { color: theme.text }]}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={16} color={theme.muted} />
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Filter Pills */}
      <View style={[styles.filterBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? CKC_CHAT.burgundy : theme.surfaceAlt,
                    borderColor: active ? CKC_CHAT.burgundy : theme.border,
                  },
                ]}
              >
                <Text style={{ color: active ? CKC_CHAT.white : theme.text, fontSize: 12, fontWeight: '700' }}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Conversation List */}
      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={CKC_CHAT.gold} />
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={CKC_CHAT.gold} />
          }
          contentContainerStyle={{ paddingBottom: Math.max(120, insets.bottom + 100), flexGrow: 1 }}
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="chatbubbles-outline" size={40} color={CKC_CHAT.gold} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>No conversations found</Text>
              <Text style={[styles.emptySub, { color: theme.muted }]}>
                Tap the button below to message a staff member or start a group.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isOnline = item.type === 'dm' && item.peerUserId ? directoryOnlineMap.get(item.peerUserId) : false;
            return (
              <Pressable
                onPress={() => router.push(`/chat/${encodeURIComponent(item.id)}` as never)}
                onLongPress={() => {
                  Haptics.selectionAsync().catch(() => undefined);
                  setLongPressedConv({
                    id: item.id,
                    title: item.title,
                    isPinned: item.isPinned,
                    isMuted: item.isMuted,
                    isArchived: item.isArchived,
                  });
                }}
                style={[styles.convRow, { borderBottomColor: theme.border }]}
              >
                <View style={styles.avatar}>
                  {item.type === 'dm' ? (
                    <Text style={styles.avatarText}>{getInitials(item.title)}</Text>
                  ) : (
                    <Ionicons
                      name={item.type === 'announcement' ? 'megaphone' : 'people'}
                      size={20}
                      color={CKC_CHAT.ivory}
                    />
                  )}
                  {isOnline && <View style={styles.onlineDot} />}
                </View>

                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.rowTop}>
                    <Text style={[styles.convTitle, { color: theme.text }]} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={[styles.timeText, { color: item.unreadCount > 0 ? CKC_CHAT.gold : theme.muted }]}>
                      {item.lastMessageAt ? formatChatTime(item.lastMessageAt) : ''}
                    </Text>
                  </View>

                  <View style={styles.rowBottom}>
                    <Text
                      style={[
                        styles.previewText,
                        { color: item.draftText ? CKC_CHAT.gold : theme.muted },
                      ]}
                      numberOfLines={1}
                    >
                      {item.draftText
                        ? `Draft: ${item.draftText}`
                        : item.lastMessage?.bodyText || 'No messages yet'}
                    </Text>
                    <View style={styles.badges}>
                      {item.isMuted && <Ionicons name="volume-mute" size={14} color={theme.muted} />}
                      {item.isPinned && <Ionicons name="pin" size={14} color={CKC_CHAT.gold} />}
                      {item.unreadCount > 0 && (
                        <View style={styles.unreadBadge}>
                          <Text style={styles.unreadTxt}>{item.unreadCount}</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      {/* Floating New Chat Button positioned cleanly above FloatingTabBar */}
      <Pressable
        onPress={() => router.push('/chat/new' as never)}
        style={[styles.fab, { bottom: Math.max(88, insets.bottom + 80) }]}
      >
        <Ionicons name="chatbubble-ellipses" size={23} color={CKC_CHAT.black} />
      </Pressable>

      {/* Long-Press Conversation Options */}
      <Modal visible={Boolean(longPressedConv)} transparent animationType="fade" onRequestClose={() => setLongPressedConv(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setLongPressedConv(null)}>
          <View style={[styles.sheetCard, { backgroundColor: theme.surface, paddingBottom: Math.max(16, insets.bottom) }]}>
            <Text style={[styles.sheetTitle, { color: theme.text }]} numberOfLines={1}>
              {longPressedConv?.title}
            </Text>
            <Pressable
              style={styles.sheetRow}
              onPress={async () => {
                if (!longPressedConv) return;
                await ckcApi.updateConnectV2ConversationPrefs(longPressedConv.id, { isPinned: !longPressedConv.isPinned });
                setLongPressedConv(null);
                await queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-bootstrap'] });
              }}
            >
              <Ionicons name="pin-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>
                {longPressedConv?.isPinned ? 'Unpin Conversation' : 'Pin Conversation'}
              </Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={async () => {
                if (!longPressedConv) return;
                await ckcApi.updateConnectV2ConversationPrefs(longPressedConv.id, { isMuted: !longPressedConv.isMuted });
                setLongPressedConv(null);
                await queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-bootstrap'] });
              }}
            >
              <Ionicons name="volume-mute-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>
                {longPressedConv?.isMuted ? 'Unmute Notifications' : 'Mute Notifications'}
              </Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={async () => {
                if (!longPressedConv) return;
                await ckcApi.updateConnectV2ConversationPrefs(longPressedConv.id, { isArchived: !longPressedConv.isArchived });
                setLongPressedConv(null);
                await queryClient.invalidateQueries({ queryKey: ['ckc-connect-v2-bootstrap'] });
              }}
            >
              <Ionicons name="archive-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>
                {longPressedConv?.isArchived ? 'Unarchive' : 'Archive Conversation'}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Top-right 3-dot Menu */}
      <Modal visible={showMoreMenu} transparent animationType="fade" onRequestClose={() => setShowMoreMenu(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setShowMoreMenu(false)}>
          <View style={[styles.sheetCard, { backgroundColor: theme.surface, paddingBottom: Math.max(16, insets.bottom) }]}>
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                setShowMoreMenu(false);
                router.push('/chat/new' as never);
              }}
            >
              <Ionicons name="person-add-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>New Individual Chat</Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                setShowMoreMenu(false);
                router.push('/chat/new?mode=group' as never);
              }}
            >
              <Ionicons name="people-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>Create Staff Group</Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                setShowMoreMenu(false);
                setFilter((prev) => (prev === 'archived' ? 'all' : 'archived'));
              }}
            >
              <Ionicons name="archive-outline" size={20} color={theme.text} />
              <Text style={[styles.sheetTxt, { color: theme.text }]}>
                {filter === 'archived' ? 'View Active Chats' : 'View Archived Chats'}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 4,
  },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  headerSub: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  searchWrap: { paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 2 },
  filterBar: { borderBottomWidth: 1 },
  filterRow: { paddingHorizontal: 12, paddingVertical: 8, gap: 7 },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 10 },
  emptySub: { fontSize: 12, textAlign: 'center', marginTop: 4 },
  convRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: CKC_CHAT.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: CKC_CHAT.ivory, fontSize: 15, fontWeight: '700' },
  onlineDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: CKC_CHAT.success,
    borderWidth: 2,
    borderColor: CKC_CHAT.white,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  convTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  timeText: { fontSize: 11, fontWeight: '600' },
  rowBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  previewText: { fontSize: 13, flex: 1 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: CKC_CHAT.gold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadTxt: { color: CKC_CHAT.black, fontSize: 11, fontWeight: '800' },
  fab: {
    position: 'absolute',
    right: 18,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: CKC_CHAT.gold,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 5,
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheetCard: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, gap: 6 },
  sheetTitle: { fontSize: 16, fontWeight: '800', marginBottom: 6 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  sheetTxt: { fontSize: 14, fontWeight: '600' },
});
