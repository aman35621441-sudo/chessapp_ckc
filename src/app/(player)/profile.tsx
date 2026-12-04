import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { AboutApplicationCard } from '@/components/AboutApplicationCard';
import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { isStaffUser } from '@/permissions/rbac';
import { ApiError, ckcApi } from '@/services/apiClient';
import { requestCkcPermission } from '@/services/permissions';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { ThemeModePreference } from '@/theme/tokens';
import { useI18n } from '@/utils/i18n';
import { changePasswordSchema, profileUpdateSchema } from '@/validation/schemas';

export default function PlayerProfileScreen() {
  const { palette, preference, setPreference } = useTheme();
  const { language, setLanguage } = useI18n();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const refreshUser = useAuthStore((s) => s.refreshUser);
  const switchWorkspace = useAuthStore((s) => s.switchWorkspace);
  const biometricEnabled = useAuthStore((s) => s.biometricEnabled);
  const setBiometricEnabled = useAuthStore((s) => s.setBiometricEnabled);
  const signOut = useAuthStore((s) => s.signOut);

  const [draftOwnerId, setDraftOwnerId] = useState<string | undefined>(user?.id);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [districtDraft, setDistrictDraft] = useState<string | null>(null);
  const [stateDraft, setStateDraft] = useState<string | null>(null);
  const [addressDraft, setAddressDraft] = useState<string | null>(null);
  const [lichessDraft, setLichessDraft] = useState<string | null>(null);
  const [fatherDraft, setFatherDraft] = useState<string | null>(null);
  const [showOnWebDraft, setShowOnWebDraft] = useState<boolean | null>(null);
  const [photoDraftDataUrl, setPhotoDraftDataUrl] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailOtpInput, setEmailOtpInput] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);

  const sameOwner = draftOwnerId === user?.id;
  const phone = (sameOwner ? phoneDraft : null) ?? user?.phone ?? '';
  const district = (sameOwner ? districtDraft : null) ?? user?.district ?? '';
  const stateName = (sameOwner ? stateDraft : null) ?? user?.state ?? '';
  const address = (sameOwner ? addressDraft : null) ?? user?.address ?? '';
  const lichessUsername = (sameOwner ? lichessDraft : null) ?? user?.lichessUsername ?? '';
  const fatherName = (sameOwner ? fatherDraft : null) ?? user?.fatherName ?? '';
  const showOnWebsite = (sameOwner ? showOnWebDraft : null) ?? (user?.showOnWebsite !== false);
  const hasUnsavedProfileEdits =
    sameOwner &&
    (phoneDraft !== null ||
      districtDraft !== null ||
      stateDraft !== null ||
      addressDraft !== null ||
      lichessDraft !== null ||
      fatherDraft !== null ||
      showOnWebDraft !== null ||
      photoDraftDataUrl !== null);

  if (draftOwnerId !== user?.id) {
    setDraftOwnerId(user?.id);
    setPhoneDraft(null);
    setDistrictDraft(null);
    setStateDraft(null);
    setAddressDraft(null);
    setLichessDraft(null);
    setFatherDraft(null);
    setShowOnWebDraft(null);
    setPhotoDraftDataUrl(null);
  }

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const handlePickAvatar = async (source: 'camera' | 'library') => {
    if (source === 'camera') {
      const state = await requestCkcPermission('camera');
      if (state !== 'granted') {
        Alert.alert(
          'Camera Permission Needed',
          'Grant Camera permission in App Permissions to capture a profile photo.',
        );
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.65,
        base64: true,
      });
      if (!res.canceled && res.assets[0]?.base64) {
        setPhotoDraftDataUrl(`data:image/jpeg;base64,${res.assets[0].base64}`);
      }
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Photo Library Needed',
        'Allow Photo Library access to select a profile image.',
      );
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.65,
      base64: true,
    });
    if (!res.canceled && res.assets[0]?.base64) {
      setPhotoDraftDataUrl(`data:image/jpeg;base64,${res.assets[0].base64}`);
    }
  };

  const handleSaveProfile = async () => {
    setStatusBanner(null);
    const parsed = profileUpdateSchema.safeParse({
      phone,
      district,
      state: stateName,
      address,
    });
    if (!parsed.success) {
      setStatusBanner({
        tone: 'err',
        text: parsed.error.issues[0]?.message ?? 'Review your contact details.',
      });
      return;
    }
    setSavingProfile(true);
    try {
      await ckcApi.updateProfile({
        ...parsed.data,
        lichessUsername: lichessUsername.trim(),
        fatherName: fatherName.trim(),
        showOnWebsite,
        ...(photoDraftDataUrl ? { photoDataUrl: photoDraftDataUrl } : {}),
      });
      await refreshUser();
      setPhoneDraft(null);
      setDistrictDraft(null);
      setStateDraft(null);
      setAddressDraft(null);
      setLichessDraft(null);
      setFatherDraft(null);
      setShowOnWebDraft(null);
      setPhotoDraftDataUrl(null);
      setStatusBanner({ tone: 'ok', text: 'Profile & photo synced cleanly with CKC servers.' });
    } catch (err) {
      setStatusBanner({
        tone: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to save profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendEmailOtp = async () => {
    if (!newEmailInput.trim()) return;
    setSavingEmail(true);
    setStatusBanner(null);
    try {
      await ckcApi.sendEmailChangeOtp(newEmailInput.trim());
      setEmailOtpSent(true);
      setStatusBanner({
        tone: 'ok',
        text: `Verification OTP sent to ${newEmailInput.trim().toLowerCase()}.`,
      });
    } catch (err) {
      setStatusBanner({
        tone: 'err',
        text: err instanceof ApiError ? err.message : 'Could not send email OTP.',
      });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    if (!newEmailInput.trim() || !emailOtpInput.trim()) return;
    setSavingEmail(true);
    setStatusBanner(null);
    try {
      await ckcApi.verifyEmailChangeOtp(newEmailInput.trim(), emailOtpInput.trim());
      await refreshUser();
      setNewEmailInput('');
      setEmailOtpInput('');
      setEmailOtpSent(false);
      setStatusBanner({ tone: 'ok', text: 'Account email verified & updated.' });
    } catch (err) {
      setStatusBanner({
        tone: 'err',
        text: err instanceof ApiError ? err.message : 'OTP verification failed.',
      });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleChangePassword = async () => {
    setStatusBanner(null);
    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      setStatusBanner({
        tone: 'err',
        text: parsed.error.issues[0]?.message ?? 'Check password fields.',
      });
      return;
    }
    setSavingPwd(true);
    try {
      await ckcApi.changePassword(
        parsed.data.currentPassword,
        parsed.data.newPassword,
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatusBanner({ tone: 'ok', text: 'Password updated successfully.' });
    } catch (err) {
      setStatusBanner({
        tone: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to change password.',
      });
    } finally {
      setSavingPwd(false);
    }
  };

  const staffCapable = isStaffUser(user);

  return (
    <ScreenShell
      title="Player Profile"
      subtitle={user?.ckcPlayerId || user?.email}
      bottomPadding={104}
    >
      {statusBanner ? (
        <GlassCard
          style={{
            backgroundColor:
              statusBanner.tone === 'ok' ? palette.successSoft : palette.dangerSoft,
            borderColor: statusBanner.tone === 'ok' ? palette.success : palette.danger,
          }}
        >
          <Text
            style={[
              styles.bannerText,
              { color: statusBanner.tone === 'ok' ? palette.success : palette.danger },
            ]}
          >
            {statusBanner.text}
          </Text>
        </GlassCard>
      ) : null}

      {/* Account Summary */}
      <GlassCard goldBorder style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {photoDraftDataUrl || user?.photoUrl ? (
            <Image
              source={{ uri: photoDraftDataUrl ?? user?.photoUrl ?? '' }}
              style={{
                width: 68,
                height: 68,
                borderRadius: 20,
                borderWidth: 1.5,
                borderColor: palette.borderGold,
              }}
            />
          ) : (
            <View
              style={{
                width: 68,
                height: 68,
                borderRadius: 20,
                borderWidth: 1.5,
                borderColor: palette.borderGold,
                backgroundColor: palette.goldSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="person-outline" size={28} color={palette.goldBright} />
            </View>
          )}
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[styles.name, { color: palette.text }]}>{user?.fullName}</Text>
            <Text style={[styles.email, { color: palette.textMuted }]}>{user?.email}</Text>
          </View>
        </View>

        <View style={styles.segRow}>
          <SpringButton
            title="Camera Photo"
            variant="outline"
            onPress={() => handlePickAvatar('camera')}
            style={{ flex: 1 }}
          />
          <SpringButton
            title="Choose from Gallery"
            variant="outline"
            onPress={() => handlePickAvatar('library')}
            style={{ flex: 1 }}
          />
        </View>

        <View style={styles.pillRow}>
          <StatusPill label={user?.ckcPlayerId || 'CKC ID Protected'} tone="gold" />
          <StatusPill label={`Status: ${user?.playerIdStatus || 'verified'}`} />
          <StatusPill label={`Role: ${user?.role || 'player'}`} />
        </View>
        <Text style={[styles.aadhaar, { color: palette.textSubtle }]}>
          Protected club records (CKC Player ID, verification badge, ratings &amp; official results) are locked against self-editing.
        </Text>
        {user?.aadhaarMasked ? (
          <Text style={[styles.aadhaar, { color: palette.textSubtle }]}>
            Verified ID on record: {user.aadhaarMasked}
          </Text>
        ) : null}
        {staffCapable ? (
          <SpringButton
            title="Switch to Staff & Operations Workspace"
            variant="burgundy"
            onPress={() => {
              switchWorkspace('staff');
              router.replace('/(staff)');
            }}
          />
        ) : null}
      </GlassCard>

      {/* Shortcuts */}
      <GlassCard style={styles.card}>
        <Pressable
          onPress={() => router.push('/player/academy')}
          style={styles.menuRow}
        >
          <View style={styles.menuLeft}>
            <Ionicons name="school-outline" size={20} color={palette.gold} />
            <Text style={[styles.menuTitle, { color: palette.text }]}>
              CKC Academy, Puzzles & Lichess
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
        </Pressable>
        <Pressable
          onPress={() => router.push('/support/contact')}
          style={styles.menuRow}
        >
          <View style={styles.menuLeft}>
            <Ionicons name="help-buoy-outline" size={20} color={palette.gold} />
            <Text style={[styles.menuTitle, { color: palette.text }]}>
              Contact Chess Knight Club Support
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
        </Pressable>
        <Pressable onPress={() => router.push('/verify')} style={styles.menuRow}>
          <View style={styles.menuLeft}>
            <Ionicons name="shield-checkmark-outline" size={20} color={palette.gold} />
            <Text style={[styles.menuTitle, { color: palette.text }]}>
              Public ID & Certificate Verifier
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
        </Pressable>
      </GlassCard>

      {/* Theme, Language & Biometric Preferences */}
      <GlassCard goldBorder style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Appearance &amp; Security
        </Text>
        <View style={styles.segRow}>
          {(['dark', 'light', 'system'] as ThemeModePreference[]).map((mode) => {
            const active = preference === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => setPreference(mode)}
                style={[
                  styles.segBtn,
                  {
                    backgroundColor: active ? palette.goldSoft : palette.surface,
                    borderColor: active ? palette.borderGold : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segText,
                    { color: active ? palette.goldBright : palette.textMuted },
                  ]}
                >
                  {mode.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.segRow}>
          {(['en', 'hi'] as const).map((lang) => {
            const active = language === lang;
            return (
              <Pressable
                key={lang}
                onPress={() => setLanguage(lang)}
                style={[
                  styles.segBtn,
                  {
                    backgroundColor: active ? palette.goldSoft : palette.surface,
                    borderColor: active ? palette.borderGold : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segText,
                    { color: active ? palette.goldBright : palette.textMuted },
                  ]}
                >
                  {lang === 'en' ? 'ENGLISH' : 'हिन्दी'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchLabelWrap}>
            <Text style={[styles.switchLabel, { color: palette.text }]}>
              Biometric App Lock
            </Text>
            <Text style={[styles.switchSub, { color: palette.textMuted }]}>
              Require Fingerprint / Face ID when resuming app
            </Text>
          </View>
          <Switch
            value={biometricEnabled}
            onValueChange={async (val) => {
              const ok = await setBiometricEnabled(val);
              if (!ok && val) {
                Alert.alert(
                  'Biometrics Unavailable',
                  'Ensure Face ID or Fingerprint is enrolled on this device.',
                );
              }
            }}
            trackColor={{ false: palette.surfaceHighlight, true: palette.gold }}
            thumbColor="#FFFFFF"
          />
        </View>
      </GlassCard>

      {/* Edit Contact Info */}
      <GlassCard goldBorder={hasUnsavedProfileEdits} style={styles.card}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Edit Profile &amp; Contact Details
          </Text>
          {hasUnsavedProfileEdits ? (
            <StatusPill label="Unsaved Changes" tone="warning" />
          ) : null}
        </View>
        <FormField
          label="Phone / WhatsApp"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhoneDraft}
        />
        <FormField label="Guardian / Father Name" value={fatherName} onChangeText={setFatherDraft} />
        <FormField label="District" value={district} onChangeText={setDistrictDraft} />
        <FormField label="State" value={stateName} onChangeText={setStateDraft} />
        <FormField label="Address" multiline value={address} onChangeText={setAddressDraft} />
        <FormField
          label="Lichess Handle (Optional)"
          autoCapitalize="none"
          value={lichessUsername}
          onChangeText={setLichessDraft}
        />
        <View style={styles.switchRow}>
          <View style={styles.switchLabelWrap}>
            <Text style={[styles.switchLabel, { color: palette.text }]}>
              Show in Public CKC Rankings Directory
            </Text>
            <Text style={[styles.switchSub, { color: palette.textMuted }]}>
              Display CKC ID &amp; city without exposing phone or email
            </Text>
          </View>
          <Switch
            value={showOnWebsite}
            onValueChange={setShowOnWebDraft}
            trackColor={{ false: palette.surfaceHighlight, true: palette.gold }}
          />
        </View>
        <SpringButton
          title={hasUnsavedProfileEdits ? 'Save Unsaved Profile Changes' : 'Save Profile'}
          loading={savingProfile}
          onPress={handleSaveProfile}
        />
      </GlassCard>

      {/* Verified Email Change */}
      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Update Email Address (OTP Verified)
        </Text>
        <FormField
          label="New Email Address"
          keyboardType="email-address"
          autoCapitalize="none"
          value={newEmailInput}
          onChangeText={setNewEmailInput}
        />
        {emailOtpSent ? (
          <>
            <FormField
              label="6-Digit Verification OTP"
              keyboardType="number-pad"
              value={emailOtpInput}
              onChangeText={setEmailOtpInput}
            />
            <SpringButton
              title="Confirm & Update Email"
              loading={savingEmail}
              onPress={handleVerifyEmailOtp}
            />
          </>
        ) : (
          <SpringButton
            title="Send Email Verification OTP"
            variant="outline"
            loading={savingEmail}
            onPress={handleSendEmailOtp}
          />
        )}
      </GlassCard>

      {/* Change Password */}
      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Change Password</Text>
        <FormField
          label="Current Password"
          isPassword
          value={currentPassword}
          onChangeText={setCurrentPassword}
        />
        <FormField
          label="New Password"
          isPassword
          value={newPassword}
          onChangeText={setNewPassword}
        />
        <FormField
          label="Confirm New Password"
          isPassword
          value={confirmPassword}
          onChangeText={setConfirmPassword}
        />
        <SpringButton
          title="Update Password"
          variant="outline"
          loading={savingPwd}
          onPress={handleChangePassword}
        />
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Privacy &amp; Device Permissions
        </Text>
        <Pressable
          onPress={() => router.push('/permissions' as never)}
          style={styles.menuRow}
        >
          <View style={styles.menuLeft}>
            <Ionicons name="shield-checkmark-outline" size={20} color={palette.goldBright} />
            <Text style={[styles.menuTitle, { color: palette.text }]}>
              Manage Notifications, Camera &amp; Mic
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
        </Pressable>
        <Pressable
          onPress={() => router.push('/notifications')}
          style={styles.menuRow}
        >
          <View style={styles.menuLeft}>
            <Ionicons name="notifications-outline" size={20} color={palette.goldBright} />
            <Text style={[styles.menuTitle, { color: palette.text }]}>
              Notification History &amp; Preferences
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
        </Pressable>
      </GlassCard>

      <AboutApplicationCard />

      <SpringButton
        title="Sign Out Securely"
        variant="ghost"
        onPress={async () => {
          await signOut();
          router.replace('/auth/welcome');
        }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  bannerText: { fontSize: 13, fontWeight: '700' },
  card: { gap: 12 },
  name: { fontSize: 20, fontWeight: '800' },
  email: { fontSize: 13.5 },
  pillRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  aadhaar: { fontSize: 12 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuTitle: { fontSize: 14.5, fontWeight: '700' },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  segRow: { flexDirection: 'row', gap: 8 },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  segText: { fontSize: 11.5, fontWeight: '800' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 4,
  },
  switchLabelWrap: { flex: 1 },
  switchLabel: { fontSize: 14.5, fontWeight: '700' },
  switchSub: { fontSize: 12, marginTop: 2 },
});
