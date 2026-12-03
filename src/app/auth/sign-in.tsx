import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CkcLogoHeader } from '@/components/CkcLogoHeader';
import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { isStaffUser } from '@/permissions/rbac';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { signInSchema } from '@/validation/schemas';

export default function SignInScreen() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isStaffRequested = mode === 'staff';
  const router = useRouter();
  const { palette } = useTheme();
  const setSession = useAuthStore((s) => s.setSession);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string;
    password?: string;
  }>({});

  const handleSubmit = async () => {
    setErrorText(null);
    const parsed = signInSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      const errs = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        identifier: errs.identifier?.[0],
        password: errs.password?.[0],
      });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await ckcApi.login(parsed.data.identifier, parsed.data.password);
      const staffCapable = isStaffUser(res.user);
      const targetWorkspace =
        isStaffRequested && staffCapable
          ? 'staff'
          : isStaffRequested && !staffCapable
            ? 'player'
            : staffCapable
              ? 'staff'
              : 'player';

      await setSession(res.token, res.user, targetWorkspace);

      if (targetWorkspace === 'staff') {
        router.replace('/(staff)');
      } else {
        router.replace('/(player)');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorText(err.message);
      } else {
        setErrorText('Unable to sign in. Please verify your credentials and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenShell
      showBack
      title={isStaffRequested ? 'Staff & Official Login' : 'Sign In to CKC'}
      subtitle={
        isStaffRequested
          ? 'Server-verified role & panel access'
          : 'Player ID, Entry Passes & Live Pairings'
      }
    >
      <GlassCard goldBorder style={styles.brandCard}>
        <CkcLogoHeader size="sm" />
        <Text style={[styles.securityNote, { color: palette.textMuted }]}>
          Sessions use encrypted device storage and server-enforced CKC permissions.
        </Text>
      </GlassCard>

      <GlassCard style={styles.formCard}>
        <FormField
          label="Email Address or Username"
          leftIcon="person-outline"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder="you@example.com or ckc username"
          value={identifier}
          onChangeText={setIdentifier}
          error={fieldErrors.identifier}
          editable={!submitting}
        />

        <FormField
          label="Password"
          leftIcon="lock-closed-outline"
          isPassword
          placeholder="Enter your password"
          value={password}
          onChangeText={setPassword}
          error={fieldErrors.password}
          editable={!submitting}
        />

        {errorText ? (
          <View
            style={[
              styles.errorBanner,
              {
                backgroundColor: palette.dangerSoft,
                borderColor: `${palette.danger}55`,
              },
            ]}
          >
            <Ionicons name="alert-circle-outline" size={18} color={palette.danger} />
            <Text style={[styles.errorBannerText, { color: palette.danger }]}>
              {errorText}
            </Text>
          </View>
        ) : null}

        <SpringButton
          title={isStaffRequested ? 'Sign In to Operations Desk' : 'Sign In'}
          loading={submitting}
          onPress={handleSubmit}
        />

        <View style={styles.bottomLinks}>
          <Pressable onPress={() => router.push('/auth/forgot-password')}>
            <Text style={[styles.linkText, { color: palette.gold }]}>
              Forgot Password?
            </Text>
          </Pressable>
          <Pressable onPress={() => router.push('/auth/sign-up')}>
            <Text style={[styles.linkText, { color: palette.textMuted }]}>
              New Player? <Text style={{ color: palette.gold }}>Create Account</Text>
            </Text>
          </Pressable>
        </View>
      </GlassCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  brandCard: {
    gap: 10,
  },
  securityNote: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  formCard: {
    gap: 14,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  errorBannerText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  bottomLinks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
