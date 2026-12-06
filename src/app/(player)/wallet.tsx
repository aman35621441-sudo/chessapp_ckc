import { Ionicons } from '@expo/vector-icons';
import * as Brightness from 'expo-brightness';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { GlassCard } from '@/components/GlassCard';
import { OfflineBanner } from '@/components/OfflineBanner';
import { QrMatrixView } from '@/components/QrMatrixView';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { usePlayerPortal } from '@/hooks/usePortalData';
import { ckcApi } from '@/services/apiClient';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import {
  exportAcademyCertificatePdf,
  exportTournamentCertificatePdf,
} from '@/utils/certificatePrint';
import { formatDateShort, formatInr } from '@/utils/format';
import { buildEntryPassQrValue, buildMembershipQrValue } from '@/utils/qr';

const CKC_LOGO = require('../../../assets/branding/ckc-logo.jpg');

export default function PlayerWalletScreen() {
  const { palette } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { data: portal, refetch, isRefetching } = usePlayerPortal();

  const [brightBoost, setBrightBoost] = useState(false);
  const [prevBrightness, setPrevBrightness] = useState<number | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);

  const reducedMotion = useReducedMotion();
  const rotateX = useSharedValue(0);
  const rotateY = useSharedValue(0);

  const panGesture = Gesture.Pan()
    .onUpdate((e) => {
      if (reducedMotion) return;
      rotateY.value = Math.max(-12, Math.min(12, e.translationX / 12));
      rotateX.value = Math.max(-10, Math.min(10, -e.translationY / 12));
    })
    .onEnd(() => {
      rotateX.value = withSpring(0, { damping: 14, stiffness: 180 });
      rotateY.value = withSpring(0, { damping: 14, stiffness: 180 });
    });

  const cardTiltStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: `${rotateX.value}deg` },
      { rotateY: `${rotateY.value}deg` },
    ],
  }));

  useEffect(() => {
    return () => {
      if (prevBrightness !== null) {
        Brightness.setBrightnessAsync(prevBrightness).catch(() => undefined);
      }
    };
  }, [prevBrightness]);

  const toggleScanBrightness = async () => {
    try {
      if (!brightBoost) {
        const current = await Brightness.getBrightnessAsync();
        setPrevBrightness(current);
        await Brightness.setBrightnessAsync(0.95);
        setBrightBoost(true);
      } else {
        if (prevBrightness !== null) {
          await Brightness.setBrightnessAsync(prevBrightness);
        }
        setBrightBoost(false);
      }
    } catch {
      // Simulator or restricted device brightness permission.
    }
  };

  const profile = portal?.profile ?? user;
  const ckcId = profile?.ckcPlayerId || 'CKC-PENDING';
  const registrations = portal?.registrations ?? [];
  const results = portal?.results ?? [];
  const academyCerts = portal?.academyCertificates ?? [];

  return (
    <ScreenShell
      title="Digital Wallet"
      subtitle="Membership Card, Entry Passes & Certificates"
      refreshing={isRefetching}
      onRefresh={() => refetch()}
      bottomPadding={104}
    >
      <OfflineBanner onRetry={() => refetch()} />

      {/* Interactive 3D Metallic Membership Card */}
      <GestureDetector gesture={panGesture}>
        <Animated.View style={cardTiltStyle}>
          <LinearGradient
            colors={['#1D1811', '#0B0B0D', '#2D161A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.memberCard, { borderColor: palette.borderGold }]}
          >
            <View style={styles.memberHeader}>
              <View style={styles.memberBrand}>
                <Image source={CKC_LOGO} style={styles.cardLogo} resizeMode="contain" />
                <View>
                  <Text style={styles.cardBrandName}>CHESS KNIGHT CLUB</Text>
                  <Text style={styles.cardTag}>OFFICIAL PLAYER PASS</Text>
                </View>
              </View>
              <StatusPill label={profile?.playerIdStatus || 'Active'} tone="gold" />
            </View>

            <View style={styles.memberBody}>
              <View style={styles.memberMeta}>
                <Text style={styles.metaLabel}>COMPETITOR NAME</Text>
                <Text style={styles.metaValue} numberOfLines={2}>
                  {profile?.fullName || 'CKC Player'}
                </Text>
                <Text style={[styles.metaLabel, { marginTop: 8 }]}>CKC PLAYER ID</Text>
                <Text style={styles.ckcIdText}>{ckcId}</Text>
                {profile?.district ? (
                  <Text style={styles.districtMeta}>
                    {profile.district}
                    {profile.state ? `, ${profile.state}` : ''}
                  </Text>
                ) : null}
              </View>
              <QrMatrixView value={buildMembershipQrValue(ckcId)} size={112} />
            </View>

            <View style={styles.cardFooter}>
              <Text style={styles.footerText}>THINK. COMPETE. CONQUER.</Text>
              <Pressable onPress={toggleScanBrightness} style={styles.brightBtn}>
                <Ionicons
                  name={brightBoost ? 'sunny' : 'sunny-outline'}
                  size={15}
                  color="#DFBE7D"
                />
                <Text style={styles.brightText}>
                  {brightBoost ? 'Normal Screen' : 'Brighten Scan'}
                </Text>
              </Pressable>
            </View>
          </LinearGradient>
        </Animated.View>
      </GestureDetector>

      {/* Event Passes */}
      <Text style={[styles.sectionHeader, { color: palette.text }]}>
        Event Passes ({registrations.length})
      </Text>

      {registrations.length === 0 ? (
        <GlassCard>
          <Text style={[styles.empty, { color: palette.textMuted }]}>
            No tournament event passes yet.
          </Text>
        </GlassCard>
      ) : (
        registrations.map((reg) => (
          <GlassCard key={reg.id} goldBorder style={styles.passCard}>
            <View style={styles.passTop}>
              <View style={styles.passInfo}>
                <Text style={[styles.passTitle, { color: palette.text }]}>
                  {reg.tournamentTitle || reg.tournamentId}
                </Text>
                <Text style={[styles.passMeta, { color: palette.textMuted }]}>
                  Category: {reg.categoryName || reg.categoryId}
                </Text>
                <View style={styles.pillsRow}>
                  <StatusPill label={reg.registrationStatus} />
                  <StatusPill label={`Pay: ${reg.paymentStatus}`} />
                  {reg.attendanceStatus ? (
                    <StatusPill label={`Desk: ${reg.attendanceStatus}`} />
                  ) : null}
                </View>
                <Text style={[styles.receiptLine, { color: palette.textSubtle }]}>
                  Ref: {reg.id} • Fee: {formatInr(reg.finalFeeInr ?? reg.feeInr ?? 0)}
                </Text>
                {(reg.paymentStatus === 'pending_payment' || reg.paymentStatus === 'payment_failed') &&
                (reg.finalFeeInr ?? reg.feeInr ?? 0) > 0 ? (
                  <SpringButton
                    title={reg.paymentStatus === 'payment_failed' ? 'Retry Payment' : 'Pay Now'}
                    onPress={async () => {
                      try {
                        const ord = await ckcApi.retryRazorpayOrder({
                          registrationId: reg.id,
                          email: user?.email,
                        });
                        if (ord.alreadyPaid) {
                          refetch();
                          return;
                        }
                        const url = `https://www.chessknightclub.in/?razorpay_order=${encodeURIComponent(ord.order_id)}&reg=${encodeURIComponent(reg.id)}`;
                        await Linking.openURL(url);
                      } catch {
                        // Error toast handled gracefully
                      }
                    }}
                  />
                ) : null}
              </View>
              <QrMatrixView value={buildEntryPassQrValue(reg)} size={108} />
            </View>
          </GlassCard>
        ))
      )}

      {/* My Certificates */}
      <Text style={[styles.sectionHeader, { color: palette.text }]}>
        My Certificates ({results.length + academyCerts.length})
      </Text>

      {results.length === 0 && academyCerts.length === 0 ? (
        <GlassCard>
          <Text style={[styles.empty, { color: palette.textMuted }]}>
            No certificates issued yet.
          </Text>
        </GlassCard>
      ) : (
        <>
          {results.map((res) => (
            <GlassCard key={res.id} goldBorder style={styles.certCard}>
              <View style={styles.certHeader}>
                <StatusPill label={res.positionLabel || `Rank #${res.rank}`} tone="gold" />
                <Text style={[styles.certDate, { color: palette.textSubtle }]}>
                  {formatDateShort(res.tournamentDate ?? res.createdAtIso)}
                </Text>
              </View>
              <Text style={[styles.certTitle, { color: palette.text }]}>
                {res.tournamentTitle || 'CKC Championship Certificate'}
              </Text>
              <Text style={[styles.certCode, { color: palette.textMuted }]}>
                ID: {res.certificateCode || res.id}
              </Text>
              <SpringButton
                title="Export A4 Certificate PDF"
                variant="outline"
                loading={exportingId === res.id}
                onPress={async () => {
                  setExportingId(res.id);
                  try {
                    await exportTournamentCertificatePdf(res, ckcId);
                  } finally {
                    setExportingId(null);
                  }
                }}
              />
            </GlassCard>
          ))}

          {academyCerts.map((cert) => (
            <GlassCard key={cert.id} goldBorder style={styles.certCard}>
              <View style={styles.certHeader}>
                <StatusPill label={cert.revoked ? 'Revoked' : 'Academy Verified'} />
                <Text style={[styles.certDate, { color: palette.textSubtle }]}>
                  {formatDateShort(cert.issuedAtIso)}
                </Text>
              </View>
              <Text style={[styles.certTitle, { color: palette.text }]}>
                {cert.courseTitle || 'CKC Academy Certificate'}
              </Text>
              <Text style={[styles.certCode, { color: palette.textMuted }]}>
                ID: {cert.code}
              </Text>
              <SpringButton
                title="Export A4 Certificate PDF"
                variant="outline"
                loading={exportingId === cert.id}
                onPress={async () => {
                  setExportingId(cert.id);
                  try {
                    await exportAcademyCertificatePdf(
                      cert,
                      profile?.fullName || 'Player',
                      ckcId,
                    );
                  } finally {
                    setExportingId(null);
                  }
                }}
              />
            </GlassCard>
          ))}
        </>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  memberCard: {
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 18,
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.4,
    shadowRadius: 24,
    elevation: 8,
  },
  memberHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  memberBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cardLogo: {
    width: 38,
    height: 38,
    borderRadius: 10,
  },
  cardBrandName: {
    color: '#F5EFE3',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 1,
  },
  cardTag: {
    color: '#C8A45D',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  memberBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  memberMeta: {
    flex: 1,
  },
  metaLabel: {
    color: '#A1A1AA',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  metaValue: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  ckcIdText: {
    color: '#DFBE7D',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginTop: 2,
  },
  districtMeta: {
    color: '#D4D4D8',
    fontSize: 11.5,
    marginTop: 6,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(200,164,93,0.25)',
    paddingTop: 10,
  },
  footerText: {
    color: '#C8A45D',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  brightBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(200,164,93,0.16)',
  },
  brightText: {
    color: '#DFBE7D',
    fontSize: 11,
    fontWeight: '700',
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 6,
  },
  empty: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 10,
  },
  passCard: {
    gap: 10,
  },
  passTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    alignItems: 'center',
  },
  passInfo: {
    flex: 1,
    gap: 6,
  },
  passTitle: {
    fontSize: 15.5,
    fontWeight: '800',
  },
  passMeta: {
    fontSize: 12.5,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  receiptLine: {
    fontSize: 11,
  },
  certCard: {
    gap: 10,
  },
  certHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  certDate: {
    fontSize: 11.5,
  },
  certTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  certCode: {
    fontSize: 12.5,
  },
});
