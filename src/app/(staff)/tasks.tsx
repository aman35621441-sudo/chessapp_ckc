import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import {
  connectEnterpriseApi,
  type WorkspacePoll,
  type WorkspaceTask,
} from '@/services/connectEnterpriseApi';
import { useTheme } from '@/theme/ThemeProvider';

const STATUS_NEXT: Record<WorkspaceTask['status'], WorkspaceTask['status']> = {
  todo: 'in_progress',
  in_progress: 'review',
  review: 'done',
  done: 'todo',
};

export default function StaffTasksScreen() {
  const { palette } = useTheme();
  const [tasks, setTasks] = useState<WorkspaceTask[]>([]);
  const [polls, setPolls] = useState<WorkspacePoll[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [title, setTitle] = useState('');
  const [departmentKey, setDepartmentKey] = useState('tournament_ops');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('high');
  const [creating, setCreating] = useState(false);

  const loadWorkspace = useCallback(async () => {
    try {
      const [tRes, pRes] = await Promise.all([
        connectEnterpriseApi.getTasks('all').catch(() => ({ tasks: [] })),
        connectEnterpriseApi.getPolls().catch(() => ({ polls: [] })),
      ]);
      setTasks(tRes.tasks ?? []);
      setPolls(pRes.polls ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleCreateTask = async () => {
    if (!title.trim() || creating) return;
    setCreating(true);
    try {
      await connectEnterpriseApi.createTask({
        title: title.trim(),
        departmentKey,
        priority,
      });
      setTitle('');
      await loadWorkspace();
    } finally {
      setCreating(false);
    }
  };

  const handleAdvanceStatus = async (task: WorkspaceTask) => {
    const next = STATUS_NEXT[task.status] ?? 'in_progress';
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: next } : t)));
    await connectEnterpriseApi.updateTask(task.id, { status: next }).catch(() => undefined);
  };

  return (
    <ScreenShell
      title="CKC Workspace"
      subtitle="Department Tasks, Kanban & Polls"
      refreshing={refreshing}
      onRefresh={() => void loadWorkspace()}
    >
      <GlassCard goldBorder style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Create Task</Text>
        <FormField
          label="Task Title *"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Verify Season 2 DGT clocks & hall boards"
        />
        <View style={styles.row}>
          <FormField
            label="Department"
            value={departmentKey}
            onChangeText={setDepartmentKey}
            placeholder="tournament_ops"
          />
        </View>
        <View style={styles.priorityRow}>
          {(['low', 'medium', 'high', 'urgent'] as const).map((p) => (
            <SpringButton
              key={p}
              title={p.toUpperCase()}
              variant={priority === p ? 'primary' : 'outline'}
              onPress={() => setPriority(p)}
            />
          ))}
        </View>
        <SpringButton title="Assign Task" loading={creating} onPress={() => void handleCreateTask()} />
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Active Tasks ({tasks.length})</Text>
        {tasks.map((t) => (
          <View key={t.id} style={[styles.itemRow, { borderColor: palette.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, { color: palette.text }]}>{t.title}</Text>
              <Text style={[styles.itemMeta, { color: palette.textMuted }]}>
                {t.department_key} • Priority: {t.priority.toUpperCase()}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 6 }}>
              <StatusPill
                label={t.status.replace('_', ' ')}
                tone={t.status === 'done' ? 'success' : t.priority === 'urgent' ? 'danger' : 'gold'}
              />
              <SpringButton
                title="Advance"
                variant="outline"
                onPress={() => void handleAdvanceStatus(t)}
              />
            </View>
          </View>
        ))}
        {tasks.length === 0 ? (
          <Text style={[styles.empty, { color: palette.textMuted }]}>No tasks created yet.</Text>
        ) : null}
      </GlassCard>

      {polls.length > 0 ? (
        <GlassCard style={styles.card}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Team Polls</Text>
          {polls.map((poll) => {
            const opts: string[] = Array.isArray(poll.options)
              ? poll.options
              : JSON.parse(String(poll.options || '[]'));
            return (
              <View key={poll.id} style={[styles.pollBox, { borderColor: palette.border }]}>
                <Text style={[styles.itemTitle, { color: palette.text }]}>{poll.question}</Text>
                <View style={{ gap: 6, marginTop: 8 }}>
                  {opts.map((opt, idx) => (
                    <SpringButton
                      key={`${poll.id}_${idx}`}
                      title={opt}
                      variant="outline"
                      onPress={() =>
                        void connectEnterpriseApi.votePoll(poll.id, idx).then(() => loadWorkspace())
                      }
                    />
                  ))}
                </View>
              </View>
            );
          })}
        </GlassCard>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  row: { marginBottom: 8 },
  priorityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  itemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, gap: 10 },
  itemTitle: { fontSize: 14, fontWeight: '700' },
  itemMeta: { fontSize: 12, marginTop: 2 },
  empty: { fontSize: 12, paddingVertical: 8 },
  pollBox: { borderTopWidth: 1, paddingTop: 10, marginTop: 8 },
});
