import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useTheme } from '@/theme/ThemeProvider';
import {
  emailSchema,
  otpVerifySchema,
  resetPasswordSchema,
} from '@/validation/schemas';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { palette } = useTheme();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const sendOtp = async () => {
    setErrorMsg(null);
    const parsed = emailSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid email');
      return;
    }
    setLoading(true);
    try {
      await ckcApi.sendForgotPasswordOtp(parsed.data.email);
      setInfoMsg('Password recovery OTP sent to your email.');
      setStep(2);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to send recovery OTP.');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    setErrorMsg(null);
    const parsed = otpVerifySchema.safeParse({ email, otp });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter valid OTP');
      return;
    }
    setLoading(true);
    try {
      const res = await ckcApi.verifyForgotPasswordOtp(parsed.data.email, parsed.data.otp);
      if (!res.resetToken) {
        setErrorMsg('OTP could not be verified.');
        return;
      }
      setResetToken(res.resetToken);
      setStep(3);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Invalid or expired OTP.');
    } finally {
      setLoading(false);
    }
  };

  const resetPwd = async () => {
    setErrorMsg(null);
    const parsed = resetPasswordSchema.safeParse({ newPassword, confirmPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Review passwords');
      return;
    }
    setLoading(true);
    try {
      await ckcApi.resetPassword(email, resetToken, parsed.data.newPassword);
      router.replace('/auth/sign-in');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenShell showBack title="Reset Password" subtitle={`Recovery Step ${step} of 3`}>
      {errorMsg ? (
        <GlassCard style={{ backgroundColor: palette.dangerSoft, borderColor: palette.danger }}>
          <Text style={[styles.msg, { color: palette.danger }]}>{errorMsg}</Text>
        </GlassCard>
      ) : null}
      {infoMsg ? (
        <GlassCard style={{ backgroundColor: palette.successSoft, borderColor: palette.success }}>
          <Text style={[styles.msg, { color: palette.success }]}>{infoMsg}</Text>
        </GlassCard>
      ) : null}

      <GlassCard goldBorder style={styles.card}>
        {step === 1 ? (
          <>
            <FormField
              label="Registered Email Address"
              leftIcon="mail-outline"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
            />
            <SpringButton title="Send Recovery OTP" loading={loading} onPress={sendOtp} />
          </>
        ) : null}

        {step === 2 ? (
          <>
            <FormField
              label="Recovery OTP"
              leftIcon="key-outline"
              keyboardType="number-pad"
              value={otp}
              onChangeText={setOtp}
              placeholder="Enter OTP from email"
            />
            <SpringButton title="Verify Recovery OTP" loading={loading} onPress={verifyOtp} />
          </>
        ) : null}

        {step === 3 ? (
          <>
            <FormField
              label="New Password"
              isPassword
              leftIcon="lock-closed-outline"
              value={newPassword}
              onChangeText={setNewPassword}
            />
            <FormField
              label="Confirm New Password"
              isPassword
              leftIcon="lock-closed-outline"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
            />
            <SpringButton title="Update Password & Sign In" loading={loading} onPress={resetPwd} />
          </>
        ) : null}
      </GlassCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  msg: { fontSize: 13, fontWeight: '600' },
});
