import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SpringButton } from '@/components/SpringButton';
import { isStaffUser } from '@/permissions/rbac';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { signInSchema } from '@/validation/schemas';

const CKC_LOGO = require('../../../assets/branding/ckc-logo.jpg');

export default function SignInScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useTheme();
  const setSession = useAuthStore((s) => s.setSession);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string;
    password?: string;
  }>({});

  const handleSubmit = async () => {
    if (submitting) return;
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
      const targetWorkspace = isStaffUser(res.user) ? 'staff' : 'player';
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
        setErrorText('Unable to sign in. Check your credentials and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <LinearGradient
      colors={['#09090B', '#181012', '#09090B']}
      style={styles.flex}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: insets.top + 36,
              paddingBottom: insets.bottom + 28,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Original CKC Logo */}
          <View style={styles.logoWrap}>
            <View style={styles.logoFrame}>
              <Image source={CKC_LOGO} style={styles.logo} resizeMode="contain" />
            </View>
            <Text style={styles.wordmark}>CHESS KNIGHT CLUB</Text>
          </View>

          {/* Minimal Unified Auth Form */}
          <View style={styles.form}>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Username or Email</Text>
              <View
                style={[
                  styles.inputWrap,
                  fieldErrors.identifier && styles.inputWrapErr,
                ]}
              >
                <Ionicons name="person-outline" size={18} color="#A1A1AA" />
                <TextInput
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  placeholder="you@example.com or username"
                  placeholderTextColor="#71717A"
                  editable={!submitting}
                  returnKeyType="next"
                  style={styles.input}
                />
              </View>
              {fieldErrors.identifier ? (
                <Text style={styles.fieldErr}>{fieldErrors.identifier}</Text>
              ) : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Password</Text>
              <View
                style={[
                  styles.inputWrap,
                  fieldErrors.password && styles.inputWrapErr,
                ]}
              >
                <Ionicons name="lock-closed-outline" size={18} color="#A1A1AA" />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  placeholder="Enter password"
                  placeholderTextColor="#71717A"
                  editable={!submitting}
                  returnKeyType="done"
                  onSubmitEditing={handleSubmit}
                  style={styles.input}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  onPress={() => setShowPassword((v) => !v)}
                  hitSlop={10}
                  style={styles.eyeBtn}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={19}
                    color="#C8A45D"
                  />
                  <Text style={styles.eyeText}>{showPassword ? 'Hide' : 'Show'}</Text>
                </Pressable>
              </View>
              {fieldErrors.password ? (
                <Text style={styles.fieldErr}>{fieldErrors.password}</Text>
              ) : null}
            </View>

            {errorText ? (
              <View style={[styles.errBox, { borderColor: `${palette.danger}66` }]}>
                <Ionicons name="alert-circle-outline" size={17} color="#F87171" />
                <Text style={styles.errText}>{errorText}</Text>
              </View>
            ) : null}

            <SpringButton
              title="Sign In"
              variant="gold"
              loading={submitting}
              onPress={handleSubmit}
              style={styles.submitBtn}
            />

            <View style={styles.linksBlock}>
              <Pressable onPress={() => router.push('/auth/forgot-password')}>
                <Text style={styles.goldLink}>Forgot Password?</Text>
              </Pressable>

              <Pressable onPress={() => router.push('/auth/sign-up')}>
                <Text style={styles.mutedLink}>
                  Create New Account
                </Text>
              </Pressable>

              <Pressable onPress={() => router.push('/support/contact')}>
                <Text style={styles.subtleLink}>Contact CKC Support</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 26,
    gap: 32,
  },
  logoWrap: {
    alignItems: 'center',
    gap: 14,
  },
  logoFrame: {
    width: 92,
    height: 92,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(200, 164, 93, 0.45)',
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logo: {
    width: 82,
    height: 82,
  },
  wordmark: {
    color: '#F5EFE3',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 2.2,
  },
  form: {
    gap: 16,
  },
  fieldGroup: {
    gap: 7,
  },
  label: {
    color: '#D4D4D8',
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.3,
    marginLeft: 4,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 14,
  },
  inputWrapErr: {
    borderColor: '#F87171',
  },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    paddingVertical: 12,
  },
  eyeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 6,
  },
  eyeText: {
    color: '#C8A45D',
    fontSize: 12,
    fontWeight: '700',
  },
  fieldErr: {
    color: '#F87171',
    fontSize: 12,
    marginLeft: 4,
  },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
  },
  errText: {
    color: '#FCA5A5',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  submitBtn: {
    marginTop: 6,
  },
  linksBlock: {
    alignItems: 'center',
    gap: 14,
    marginTop: 8,
  },
  goldLink: {
    color: '#C8A45D',
    fontSize: 13.5,
    fontWeight: '700',
  },
  mutedLink: {
    color: '#F5EFE3',
    fontSize: 14,
    fontWeight: '700',
  },
  subtleLink: {
    color: '#A1A1AA',
    fontSize: 12.5,
    fontWeight: '600',
  },
});
