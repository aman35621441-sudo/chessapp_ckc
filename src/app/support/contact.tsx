import React, { useState } from 'react';
import { Linking, StyleSheet, Text } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { inquirySchema } from '@/validation/schemas';

export default function ContactSupportScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);

  const [name, setName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [organization, setOrganization] = useState('');
  const [inquiryType, setInquiryType] = useState('General Inquiry');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  const handleSubmit = async () => {
    setErrorText(null);
    const parsed = inquirySchema.safeParse({
      name,
      email,
      phone,
      organization,
      inquiryType,
      message,
    });
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? 'Review your inquiry details.');
      return;
    }

    setSubmitting(true);
    try {
      await ckcApi.submitInquiry({
        ...parsed.data,
        referenceEmail: 'business@chessknightclub.in',
      });
      setSubmittedOk(true);
      setMessage('');
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : 'Unable to submit inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenShell
      showBack
      title="Contact Support"
      subtitle="Chess Knight Club Helpdesk"
    >
      <GlassCard goldBorder style={styles.card}>
        <Text style={[styles.infoTitle, { color: palette.text }]}>
          Official CKC Communication Channels
        </Text>
        <Text style={[styles.infoSub, { color: palette.textMuted }]}>
          Business, Schools &amp; Sponsorships: business@chessknightclub.in
          {'\n'}Instagram: @chessknightclub
        </Text>
        <SpringButton
          title="Email business@chessknightclub.in"
          variant="outline"
          onPress={() => Linking.openURL('mailto:business@chessknightclub.in')}
        />
      </GlassCard>

      {submittedOk ? (
        <GlassCard goldBorder style={styles.card}>
          <StatusPill label="Inquiry Saved & Dispatched" tone="success" />
          <Text style={[styles.infoTitle, { color: palette.text }]}>
            Thank you for contacting Chess Knight Club
          </Text>
          <Text style={[styles.infoSub, { color: palette.textMuted }]}>
            Your message has been logged with the club operations team.
          </Text>
        </GlassCard>
      ) : null}

      {errorText ? (
        <GlassCard style={{ backgroundColor: palette.dangerSoft, borderColor: palette.danger }}>
          <Text style={[styles.err, { color: palette.danger }]}>{errorText}</Text>
        </GlassCard>
      ) : null}

      <GlassCard style={styles.card}>
        <FormField label="Full Name *" value={name} onChangeText={setName} />
        <FormField
          label="Email Address *"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={setEmail}
        />
        <FormField
          label="Phone / WhatsApp (Optional)"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
        />
        <FormField
          label="School / College / Organization (Optional)"
          value={organization}
          onChangeText={setOrganization}
        />
        <FormField
          label="Inquiry Type"
          value={inquiryType}
          onChangeText={setInquiryType}
        />
        <FormField
          label="Message *"
          multiline
          value={message}
          onChangeText={setMessage}
          placeholder="Describe your tournament question, academy request, or issue..."
        />
        <SpringButton
          title="Submit Inquiry"
          loading={submitting}
          onPress={handleSubmit}
        />
      </GlassCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  infoTitle: { fontSize: 16.5, fontWeight: '800' },
  infoSub: { fontSize: 13, lineHeight: 20 },
  err: { fontSize: 13, fontWeight: '700' },
});
