import { CameraView, useCameraPermissions } from 'expo-camera';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { ApiError, ckcApi } from '@/services/apiClient';
import { useTheme } from '@/theme/ThemeProvider';
import { parseCheckInScanPayload } from '@/utils/qr';

type VerifyTab = 'player' | 'tournament_cert' | 'academy_cert';

export default function PublicVerifyDeskScreen() {
  const { palette } = useTheme();
  const [tab, setTab] = useState<VerifyTab>('player');
  const [inputCode, setInputCode] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();

  const [loading, setLoading] = useState(false);
  const [resultCard, setResultCard] = useState<{
    valid: boolean;
    title: string;
    details: string;
  } | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const runVerify = async (codeOverride?: string, forcedTab?: VerifyTab) => {
    const code = (codeOverride ?? inputCode).trim();
    const targetTab = forcedTab ?? tab;
    if (!code) return;

    setLoading(true);
    setErrorText(null);
    setResultCard(null);

    try {
      if (targetTab === 'player') {
        const res = await ckcApi.verifyPlayerId(code);
        setResultCard({
          valid: res.formatValid && res.registered,
          title: res.registered ? res.playerName || 'Verified CKC Player' : 'Player ID Not Found',
          details: `CKC Player ID: ${res.ckcPlayerId}\nFormat Valid: ${res.formatValid ? 'Yes' : 'No'}\nOfficial Registry: ${res.registered ? 'Registered Member' : 'Not Enrolled'}`,
        });
      } else if (targetTab === 'tournament_cert') {
        const res = await ckcApi.verifyTournamentCertificate(code);
        setResultCard({
          valid: res.valid,
          title: res.valid ? 'Authentic Tournament Certificate' : 'Certificate Invalid / Not Found',
          details: res.certificate
            ? `Code: ${code}\nHolder: ${String(res.certificate.playerName ?? 'Verified Competitor')}`
            : `Certificate code "${code}" is not registered.`,
        });
      } else {
        const res = await ckcApi.verifyAcademyCertificate(code);
        setResultCard({
          valid: res.valid && !res.revoked,
          title: res.revoked
            ? 'Revoked Academy Certificate'
            : res.valid
              ? 'Authentic CKC Academy Certificate'
              : 'Certificate Not Found',
          details: `Certificate Code: ${code}\nStatus: ${res.revoked ? 'REVOKED' : res.valid ? 'VERIFIED' : 'NOT FOUND'}`,
        });
      }
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : 'Verification check failed.');
    } finally {
      setLoading(false);
    }
  };

  const openScanner = async () => {
    if (!permission?.granted) {
      const next = await requestPermission();
      if (!next.granted) {
        setErrorText('Camera permission is required to scan QR codes.');
        return;
      }
    }
    setScannerOpen(true);
  };

  return (
    <ScreenShell
      showBack
      title="Verification Desk"
      subtitle="Authenticate CKC IDs & Official Certificates"
    >
      <View style={styles.tabRow}>
        {(
          [
            { id: 'player', label: 'CKC Player ID' },
            { id: 'tournament_cert', label: 'Tournament Cert' },
            { id: 'academy_cert', label: 'Academy Cert' },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => {
                setTab(item.id);
                setResultCard(null);
              }}
              style={[
                styles.tabBtn,
                {
                  backgroundColor: active ? palette.goldSoft : palette.surface,
                  borderColor: active ? palette.borderGold : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: active ? palette.goldBright : palette.textMuted },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {scannerOpen ? (
        <GlassCard goldBorder style={styles.scannerBox}>
          <View style={styles.cameraClip}>
            <CameraView
              style={styles.camera}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => {
                setScannerOpen(false);
                const parsed = parseCheckInScanPayload(data);
                setInputCode(parsed.query);
                const nextTab = parsed.kind === 'certificate' ? 'tournament_cert' : 'player';
                setTab(nextTab);
                runVerify(parsed.query, nextTab);
              }}
            />
          </View>
          <SpringButton
            title="Close Camera Scanner"
            variant="outline"
            onPress={() => setScannerOpen(false)}
          />
        </GlassCard>
      ) : null}

      <GlassCard goldBorder style={styles.card}>
        <FormField
          label={
            tab === 'player'
              ? 'Enter CKC Player ID'
              : 'Enter Certificate Verification Code'
          }
          autoCapitalize="characters"
          placeholder={tab === 'player' ? 'CKC-2026-00101' : 'CKC-CERT-XXXX'}
          value={inputCode}
          onChangeText={setInputCode}
        />

        <View style={styles.btnsRow}>
          <View style={styles.flex}>
            <SpringButton
              title="Verify Record"
              loading={loading}
              onPress={() => runVerify()}
            />
          </View>
          <View style={styles.flex}>
            <SpringButton
              title="Scan QR Code"
              variant="outline"
              onPress={openScanner}
            />
          </View>
        </View>
      </GlassCard>

      {errorText ? (
        <GlassCard style={{ backgroundColor: palette.dangerSoft, borderColor: palette.danger }}>
          <Text style={[styles.msg, { color: palette.danger }]}>{errorText}</Text>
        </GlassCard>
      ) : null}

      {resultCard ? (
        <GlassCard
          goldBorder={resultCard.valid}
          style={{
            borderColor: resultCard.valid ? palette.success : palette.danger,
          }}
        >
          <StatusPill
            label={resultCard.valid ? 'Authentic Verified Record' : 'Invalid / Unverified'}
            tone={resultCard.valid ? 'success' : 'danger'}
          />
          <Text style={[styles.resTitle, { color: palette.text }]}>
            {resultCard.title}
          </Text>
          <Text style={[styles.resDetails, { color: palette.textMuted }]}>
            {resultCard.details}
          </Text>
        </GlassCard>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  tabText: { fontSize: 11.5, fontWeight: '800' },
  scannerBox: { gap: 12 },
  cameraClip: { height: 240, borderRadius: 16, overflow: 'hidden' },
  camera: { flex: 1 },
  card: { gap: 12 },
  btnsRow: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  msg: { fontSize: 13, fontWeight: '700' },
  resTitle: { fontSize: 18, fontWeight: '800', marginTop: 8 },
  resDetails: { fontSize: 13.5, lineHeight: 20, marginTop: 4 },
});
