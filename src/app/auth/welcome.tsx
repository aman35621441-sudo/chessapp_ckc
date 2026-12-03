import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CkcLogoHeader } from '@/components/CkcLogoHeader';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { useI18n } from '@/utils/i18n';

export default function WelcomeScreen() {
  const { palette } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const enterGuestMode = useAuthStore((s) => s.enterGuestMode);
  const downtimeMessage = useAuthStore((s) => s.downtimeMessage);

  return (
    <ScreenShell bottomPadding={32}>
      <View style={styles.heroWrap}>
        <CkcLogoHeader size="lg" />
        <Text style={[styles.headline, { color: palette.text }]}>
          Official Championship &amp; Player Operations Platform
        </Text>
        <Text style={[styles.subcopy, { color: palette.textMuted }]}>
          Manage your CKC Player ID, digital tournament entry passes, live pairings, academy training, and official staff operations in one native app.
        </Text>
      </View>

      {downtimeMessage ? (
        <GlassCard style={{ borderColor: `${palette.warning}66`, backgroundColor: palette.warningSoft }}>
          <Text style={[styles.maintenanceTitle, { color: palette.warning }]}>
            Scheduled Maintenance Notice
          </Text>
          <Text style={[styles.maintenanceBody, { color: palette.text }]}>
            {downtimeMessage}
          </Text>
        </GlassCard>
      ) : null}

      <GlassCard goldBorder style={styles.actionCard}>
        <SpringButton
          title={t('signIn')}
          leftIcon={<Ionicons name="log-in-outline" size={19} color="#171717" />}
          onPress={() => router.push('/auth/sign-in')}
        />
        <SpringButton
          title={t('createAccount')}
          variant="burgundy"
          leftIcon={<Ionicons name="person-add-outline" size={18} color="#F5EFE3" />}
          onPress={() => router.push('/auth/sign-up')}
        />
        <SpringButton
          title={t('staffLogin')}
          variant="outline"
          leftIcon={<Ionicons name="shield-outline" size={18} color={palette.gold} />}
          onPress={() =>
            router.push({ pathname: '/auth/sign-in', params: { mode: 'staff' } })
          }
        />
        <SpringButton
          title={t('exploreGuest')}
          variant="ghost"
          leftIcon={<Ionicons name="compass-outline" size={18} color={palette.gold} />}
          onPress={() => {
            enterGuestMode();
            router.replace('/(public)');
          }}
        />
      </GlassCard>

      <View style={styles.linksRow}>
        <Pressable
          onPress={() => router.push('/verify')}
          style={[
            styles.quickLink,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Ionicons name="checkmark-done-circle-outline" size={18} color={palette.gold} />
          <Text style={[styles.quickText, { color: palette.text }]}>
            Verify Player ID / Certificate
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.push('/support/contact')}
          style={[
            styles.quickLink,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Ionicons name="help-circle-outline" size={18} color={palette.gold} />
          <Text style={[styles.quickText, { color: palette.text }]}>
            Contact CKC Support
          </Text>
        </Pressable>
      </View>

      <Text style={[styles.footerNote, { color: palette.textSubtle }]}>
        Chess Knight Club • Founded by Aman Kumar • www.chessknightclub.in
      </Text>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heroWrap: {
    marginTop: 10,
    gap: 12,
  },
  headline: {
    fontSize: 27,
    fontWeight: '800',
    lineHeight: 34,
    marginTop: 6,
  },
  subcopy: {
    fontSize: 14.5,
    lineHeight: 21,
  },
  maintenanceTitle: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 4,
  },
  maintenanceBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  actionCard: {
    gap: 12,
    padding: 18,
  },
  linksRow: {
    gap: 10,
  },
  quickLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  quickText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  footerNote: {
    textAlign: 'center',
    fontSize: 11.5,
    marginTop: 6,
  },
});
