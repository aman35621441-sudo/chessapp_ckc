import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { Msg91MobileVerifier } from '@/components/Msg91MobileVerifier';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useAppActivityStore } from '@/state/appActivityStore';
import { useAppControlStore } from '@/state/appControlStore';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { emailSchema, otpVerifySchema, signUpProfileSchema } from '@/validation/schemas';

const SIGNUP_DRAFT_KEY = 'ckc.signup.draft.v1';

export default function SignUpScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const setSession = useAuthStore((s) => s.setSession);
  const control = useAppControlStore((s) => s.control);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Step 1: Email OTP
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [verificationToken, setVerificationToken] = useState('');

  // Step 2: Mobile OTP (MSG91) + Personal + Password + KYC
  const [mobileVerificationToken, setMobileVerificationToken] = useState('');
  const [smsPromotionalOptIn, setSmsPromotionalOptIn] = useState(false);

  // Step 2: Personal + Password + KYC
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [address, setAddress] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [agreed, setAgreed] = useState(true);

  // Step 3: Celebratory issued CKC ID
  const [createdCkcId, setCreatedCkcId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(SIGNUP_DRAFT_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const saved = JSON.parse(raw) as Record<string, unknown>;
        if (typeof saved.email === 'string') setEmail(saved.email);
        if (typeof saved.verificationToken === 'string' && saved.verificationToken) {
          setVerificationToken(saved.verificationToken);
          setStep(2);
        }
        if (typeof saved.firstName === 'string') setFirstName(saved.firstName);
        if (typeof saved.lastName === 'string') setLastName(saved.lastName);
        if (typeof saved.fatherName === 'string') setFatherName(saved.fatherName);
        if (typeof saved.motherName === 'string') setMotherName(saved.motherName);
        if (typeof saved.dateOfBirth === 'string') setDateOfBirth(saved.dateOfBirth);
        if (typeof saved.district === 'string') setDistrict(saved.district);
        if (typeof saved.stateName === 'string') setStateName(saved.stateName);
        if (typeof saved.address === 'string') setAddress(saved.address);
        if (typeof saved.phone === 'string') setPhone(saved.phone);
        if (typeof saved.mobileVerificationToken === 'string' && saved.mobileVerificationToken) {
          setMobileVerificationToken(saved.mobileVerificationToken);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (step === 3) return;
    if (!email && !verificationToken && !firstName) return;
    AsyncStorage.setItem(
      SIGNUP_DRAFT_KEY,
      JSON.stringify({
        email,
        verificationToken,
        mobileVerificationToken,
        firstName,
        lastName,
        fatherName,
        motherName,
        dateOfBirth,
        district,
        stateName,
        address,
        phone,
      }),
    ).catch(() => undefined);
  }, [
    step,
    email,
    verificationToken,
    firstName,
    lastName,
    fatherName,
    motherName,
    dateOfBirth,
    district,
    stateName,
    address,
    phone,
    mobileVerificationToken,
  ]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const handleSendOtp = async () => {
    setErrorMsg(null);
    const parsed = emailSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter a valid email');
      return;
    }
    setLoading(true);
    useAppActivityStore.getState().beginOperation('player_signup');
    try {
      const res = await ckcApi.sendRegistrationOtp(parsed.data.email);
      setOtpSent(true);
      setCooldown(res.resendCooldownSeconds ?? 120);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to send OTP.');
    } finally {
      useAppActivityStore.getState().endOperation('player_signup');
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMsg(null);
    const parsed = otpVerifySchema.safeParse({ email, otp });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter your OTP');
      return;
    }
    setLoading(true);
    useAppActivityStore.getState().beginOperation('player_signup');
    try {
      const res = await ckcApi.verifyRegistrationOtp(
        parsed.data.email,
        parsed.data.otp,
      );
      if (!res.verified || !res.verificationToken) {
        setErrorMsg('Verification failed. Check your OTP and retry.');
        return;
      }
      setVerificationToken(res.verificationToken);
      setStep(2);
      void ckcApi
        .savePendingRegistration({
          email: parsed.data.email,
          phone: phone.trim() || undefined,
          emailVerificationToken: res.verificationToken,
          mobileVerificationToken: mobileVerificationToken || undefined,
          draftPayload: {
            firstName,
            lastName,
            fatherName,
            motherName,
            dateOfBirth,
            district,
            state: stateName,
            address,
          },
        })
        .catch(() => undefined);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Invalid or expired OTP.');
    } finally {
      useAppActivityStore.getState().endOperation('player_signup');
      setLoading(false);
    }
  };

  const handlePickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg('Photo library permission is needed to attach a player portrait.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.35,
      exif: false,
      base64: true,
    });
    if (!result.canceled && result.assets[0]?.base64) {
      if (result.assets[0].base64.length > 650_000) {
        setErrorMsg('Selected photo is too large. Please choose a smaller portrait image.');
        return;
      }
      const mime = result.assets[0].mimeType || 'image/jpeg';
      setPhotoDataUrl(`data:${mime};base64,${result.assets[0].base64}`);
    }
  };

  const handleRegister = async () => {
    if (loading) return;
    setErrorMsg(null);
    const parsed = signUpProfileSchema.safeParse({
      firstName,
      lastName,
      password,
      phone,
      dateOfBirth,
      fatherName: fatherName || undefined,
      motherName: motherName || undefined,
      district,
      state: stateName,
      address,
      aadhaarNumber: aadhaarNumber || undefined,
      agreedToClubTerms: agreed,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Review your details');
      return;
    }
    if (!mobileVerificationToken) {
      setErrorMsg('Please verify your Indian mobile number via SMS OTP before registering.');
      return;
    }

    setLoading(true);
    useAppActivityStore.getState().beginOperation('player_signup');
    try {
      const res = await ckcApi.registerPlayer({
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        email: email.trim().toLowerCase(),
        password: parsed.data.password,
        emailVerificationToken: verificationToken,
        mobileVerificationToken,
        smsPromotionalOptIn,
        fatherName: parsed.data.fatherName,
        motherName: parsed.data.motherName,
        dateOfBirth: parsed.data.dateOfBirth,
        aadhaarNumber: parsed.data.aadhaarNumber?.replace(/\s+/g, ''),
        district: parsed.data.district,
        state: parsed.data.state,
        address: parsed.data.address,
        phone: parsed.data.phone,
        playerPhotoDataUrl: photoDataUrl,
      });

      await AsyncStorage.removeItem(SIGNUP_DRAFT_KEY).catch(() => undefined);
      await setSession(res.token, res.user, 'player');
      setCreatedCkcId(res.user.ckcPlayerId ?? 'ALLOCATED');
      setStep(3);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Registration could not complete. Your verified email & details are saved — tap Issue My CKC Player ID to retry.',
      );
    } finally {
      useAppActivityStore.getState().endOperation('player_signup');
      setLoading(false);
    }
  };

  if (control.readOnlyMode || !control.allowNewRegistrations) {
    return (
      <ScreenShell showBack title="Create Player Account" subtitle="Official CKC ID Enrollment">
        <GlassCard goldBorder>
          <StatusPill label="Enrollment Paused" tone="warning" />
          <Text style={[styles.errText, { color: palette.text, marginTop: 10 }]}>
            {control.readOnlyMode
              ? control.readOnlyMessage
              : 'New mobile account creation is temporarily paused by Chess Knight Club administration.'}
          </Text>
        </GlassCard>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell
      showBack={step !== 3}
      title="Create Player Account"
      subtitle={`Step ${step} of 3 • Official CKC ID Enrollment`}
    >
      {errorMsg ? (
        <GlassCard
          style={{
            backgroundColor: palette.dangerSoft,
            borderColor: `${palette.danger}66`,
          }}
        >
          <Text style={[styles.errText, { color: palette.danger }]}>{errorMsg}</Text>
        </GlassCard>
      ) : null}

      {step === 1 ? (
        <GlassCard goldBorder style={styles.card}>
          <StatusPill label="Email Verification" tone="gold" />
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Verify Your Email Address
          </Text>
          <Text style={[styles.sectionDesc, { color: palette.textMuted }]}>
            We send a one-time passcode to activate your official Chess Knight Club Player ID.
          </Text>
          <FormField
            label="Email Address"
            leftIcon="mail-outline"
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="player@example.com"
            value={email}
            onChangeText={setEmail}
          />
          <SpringButton
            title={
              cooldown > 0
                ? `Resend OTP in ${cooldown}s`
                : otpSent
                  ? 'Resend OTP'
                  : 'Send Verification OTP'
            }
            variant={otpSent ? 'outline' : 'primary'}
            disabled={cooldown > 0}
            loading={loading && !otpSent}
            onPress={handleSendOtp}
          />

          {otpSent ? (
            <>
              <FormField
                label="Enter OTP"
                leftIcon="key-outline"
                keyboardType="number-pad"
                placeholder="6-digit OTP"
                value={otp}
                onChangeText={setOtp}
              />
              <SpringButton
                title="Verify & Continue"
                loading={loading}
                onPress={handleVerifyOtp}
              />
            </>
          ) : null}
        </GlassCard>
      ) : null}

      {step === 2 ? (
        <GlassCard goldBorder style={styles.card}>
          <StatusPill label="Player KYC & Club Profile" tone="info" />
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Personal &amp; Guardian Information
          </Text>

          <FormField
            label="First Name *"
            value={firstName}
            onChangeText={setFirstName}
            placeholder="e.g. Aarav"
          />
          <FormField
            label="Last Name *"
            value={lastName}
            onChangeText={setLastName}
            placeholder="e.g. Sharma"
          />
          <FormField
            label="Create Password (min 8 chars) *"
            isPassword
            value={password}
            onChangeText={setPassword}
            placeholder="Choose a strong password"
          />
          <Msg91MobileVerifier
            mode="register"
            phone={phone}
            email={email}
            verified={Boolean(mobileVerificationToken)}
            disabled={loading}
            onPhoneChange={(v) => {
              setPhone(v);
              if (mobileVerificationToken) setMobileVerificationToken('');
            }}
            onVerified={({ phoneE164, mobileVerificationToken: tok }) => {
              setPhone(phoneE164);
              if (tok) {
                setMobileVerificationToken(tok);
                void ckcApi
                  .savePendingRegistration({
                    email: email.trim().toLowerCase(),
                    phone: phoneE164,
                    emailVerificationToken: verificationToken || undefined,
                    mobileVerificationToken: tok,
                    draftPayload: {
                      firstName,
                      lastName,
                      fatherName,
                      motherName,
                      dateOfBirth,
                      district,
                      state: stateName,
                      address,
                    },
                  })
                  .catch(() => undefined);
              }
              setErrorMsg(null);
            }}
            onError={(msg) => setErrorMsg(msg)}
          />
          <Pressable
            onPress={() => setSmsPromotionalOptIn((v) => !v)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}
          >
            <Ionicons
              name={smsPromotionalOptIn ? 'checkbox' : 'square-outline'}
              size={18}
              color={palette.gold}
            />
            <Text style={{ flex: 1, fontSize: 12, color: palette.textMuted }}>
              Receive optional tournament alerts & reminders via SMS.
            </Text>
          </Pressable>
          <FormField
            label="Date of Birth (YYYY-MM-DD) *"
            value={dateOfBirth}
            onChangeText={setDateOfBirth}
            placeholder="2009-05-14"
          />
          <FormField
            label="Father's Name (Recommended for Junior Categories)"
            value={fatherName}
            onChangeText={setFatherName}
            placeholder="Parent / Guardian name"
          />
          <FormField
            label="Mother's Name (Optional)"
            value={motherName}
            onChangeText={setMotherName}
            placeholder="Mother's name"
          />
          <FormField
            label="District *"
            value={district}
            onChangeText={setDistrict}
            placeholder="e.g. Firozabad"
          />
          <FormField
            label="State *"
            value={stateName}
            onChangeText={setStateName}
            placeholder="e.g. Uttar Pradesh"
          />
          <FormField
            label="Full Postal Address *"
            multiline
            value={address}
            onChangeText={setAddress}
            placeholder="House/Street, Locality, PIN Code"
          />
          <FormField
            label="Aadhaar Number (Optional — Masked on server, never stored locally)"
            keyboardType="number-pad"
            value={aadhaarNumber}
            onChangeText={setAadhaarNumber}
            placeholder="12 digits (optional)"
          />

          <View style={styles.photoRow}>
            <Pressable
              onPress={handlePickPhoto}
              style={[
                styles.photoBtn,
                { backgroundColor: palette.surface, borderColor: palette.borderGold },
              ]}
            >
              <Ionicons name="camera-outline" size={20} color={palette.gold} />
              <Text style={[styles.photoBtnText, { color: palette.text }]}>
                {photoDataUrl ? 'Change Player Photo' : 'Attach Player Photo (Optional)'}
              </Text>
            </Pressable>
            {photoDataUrl ? (
              <Image source={{ uri: photoDataUrl }} style={styles.thumb} />
            ) : null}
          </View>

          <Pressable
            onPress={() => setAgreed((v) => !v)}
            style={styles.termsRow}
          >
            <Ionicons
              name={agreed ? 'checkbox' : 'square-outline'}
              size={22}
              color={agreed ? palette.gold : palette.textMuted}
            />
            <Text style={[styles.termsText, { color: palette.textMuted }]}>
              I confirm my details are accurate and agree to Chess Knight Club tournament fair-play rules.
            </Text>
          </Pressable>

          <SpringButton
            title="Issue My CKC Player ID"
            loading={loading}
            onPress={handleRegister}
          />
        </GlassCard>
      ) : null}

      {step === 3 ? (
        <GlassCard goldBorder style={styles.card}>
          <View style={styles.successIconWrap}>
            <Ionicons name="ribbon-outline" size={44} color={palette.goldBright} />
          </View>
          <Text style={[styles.successHeading, { color: palette.text }]}>
            Welcome to Chess Knight Club!
          </Text>
          <Text style={[styles.sectionDesc, { color: palette.textMuted }]}>
            Your permanent official CKC Player ID has been allocated and activated:
          </Text>
          <View
            style={[
              styles.idPlate,
              { backgroundColor: palette.goldSoft, borderColor: palette.borderGold },
            ]}
          >
            <Text style={[styles.idPlateText, { color: palette.goldBright }]}>
              {createdCkcId}
            </Text>
          </View>
          <SpringButton
            title="Open Player Workspace"
            onPress={() => router.replace('/(player)')}
          />
        </GlassCard>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 14,
  },
  errText: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  sectionDesc: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  photoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  photoBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 4,
  },
  termsText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  successIconWrap: {
    alignItems: 'center',
    paddingTop: 8,
  },
  successHeading: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  idPlate: {
    borderWidth: 1.5,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  idPlateText: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.8,
  },
});
