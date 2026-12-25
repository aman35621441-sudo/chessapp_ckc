import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import {
  connectEnterpriseApi,
  type CrmLead,
  type CrmTicket,
} from '@/services/connectEnterpriseApi';
import { useTheme } from '@/theme/ThemeProvider';

export default function StaffCrmScreen() {
  const { palette } = useTheme();
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [tickets, setTickets] = useState<CrmTicket[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadType, setLeadType] = useState('player');

  const [ticketPlayer, setTicketPlayer] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');

  const loadCrm = useCallback(async () => {
    try {
      const [l, t] = await Promise.all([
        connectEnterpriseApi.getLeads().catch(() => ({ leads: [] })),
        connectEnterpriseApi.getTickets().catch(() => ({ tickets: [] })),
      ]);
      setLeads(l.leads ?? []);
      setTickets(t.tickets ?? []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCrm();
  }, [loadCrm]);

  return (
    <ScreenShell
      showBack
      title="CRM & Support"
      subtitle="Leads, Sponsorships & Player Tickets"
      refreshing={refreshing}
      onRefresh={() => void loadCrm()}
    >
      <GlassCard goldBorder style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Add Lead</Text>
        <FormField label="Name *" value={leadName} onChangeText={setLeadName} placeholder="Player / School / Sponsor" />
        <FormField label="Phone" value={leadPhone} onChangeText={setLeadPhone} placeholder="+91 98XXXXXXXX" keyboardType="phone-pad" />
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
          {['player', 'sponsorship', 'school'].map((lt) => (
            <SpringButton
              key={lt}
              title={lt}
              variant={leadType === lt ? 'primary' : 'outline'}
              onPress={() => setLeadType(lt)}
            />
          ))}
        </View>
        <SpringButton
          title="Save Lead"
          onPress={async () => {
            if (!leadName.trim()) return;
            await connectEnterpriseApi.createLead({
              name: leadName.trim(),
              phone: leadPhone.trim() || undefined,
              leadType,
            });
            setLeadName('');
            setLeadPhone('');
            await loadCrm();
          }}
        />
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Active Leads ({leads.length})</Text>
        {leads.slice(0, 12).map((l) => (
          <View key={l.id} style={[styles.rowItem, { borderColor: palette.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, { color: palette.text }]}>{l.name}</Text>
              <Text style={[styles.itemMeta, { color: palette.textMuted }]}>
                {l.lead_type} • {l.phone || l.email || 'No contact'}
              </Text>
            </View>
            <View style={{ gap: 6, alignItems: 'flex-end' }}>
              <StatusPill label={l.stage} tone={l.stage === 'converted' ? 'success' : 'gold'} />
              {l.phone ? (
                <SpringButton
                  title="Call"
                  variant="outline"
                  onPress={() => void Linking.openURL(`tel:${l.phone}`)}
                />
              ) : null}
            </View>
          </View>
        ))}
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Create Support Ticket</Text>
        <FormField label="Player Name *" value={ticketPlayer} onChangeText={setTicketPlayer} placeholder="Player name" />
        <FormField label="Subject *" value={ticketSubject} onChangeText={setTicketSubject} placeholder="Registration / Payment query" />
        <FormField label="Description *" value={ticketDesc} onChangeText={setTicketDesc} placeholder="Issue details..." />
        <SpringButton
          title="Open Ticket"
          variant="outline"
          onPress={async () => {
            if (!ticketPlayer.trim() || !ticketSubject.trim() || !ticketDesc.trim()) return;
            await connectEnterpriseApi.createTicket({
              playerName: ticketPlayer.trim(),
              subject: ticketSubject.trim(),
              description: ticketDesc.trim(),
            });
            setTicketPlayer('');
            setTicketSubject('');
            setTicketDesc('');
            await loadCrm();
          }}
        />
        {tickets.slice(0, 8).map((tk) => (
          <View key={tk.id} style={[styles.rowItem, { borderColor: palette.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemTitle, { color: palette.text }]}>
                {tk.subject} ({tk.player_name})
              </Text>
              <Text style={[styles.itemMeta, { color: palette.textMuted }]}>{tk.description}</Text>
            </View>
            <SpringButton
              title={tk.status === 'resolved' ? 'Resolved' : 'Resolve'}
              variant={tk.status === 'resolved' ? 'outline' : 'primary'}
              disabled={tk.status === 'resolved'}
              onPress={() =>
                void connectEnterpriseApi.updateTicket(tk.id, { status: 'resolved' }).then(() => loadCrm())
              }
            />
          </View>
        ))}
      </GlassCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  rowItem: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, paddingVertical: 10, gap: 10 },
  itemTitle: { fontSize: 14, fontWeight: '700' },
  itemMeta: { fontSize: 12, marginTop: 2 },
});
