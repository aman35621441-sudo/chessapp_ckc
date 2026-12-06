import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { usePublicTournaments } from '@/hooks/usePortalData';
import { ApiError, ckcApi } from '@/services/apiClient';
import {
  clearSafeLocalDraft,
  loadSafeLocalDraft,
  saveSafeLocalDraft,
} from '@/services/offlineCache';
import { useAppActivityStore } from '@/state/appActivityStore';
import { useAppControlStore } from '@/state/appControlStore';
import { useAuthStore } from '@/state/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import type {
  PaymentGateway,
  TournamentDraftPayload,
  TournamentRegistration,
} from '@/types/api';
import { formatInr, sanitizeDraftFields } from '@/utils/format';
import { tournamentRegistrationSchema } from '@/validation/schemas';

const GATEWAYS: { id: PaymentGateway; label: string }[] = [
  { id: 'razorpay', label: 'Razorpay (UPI / Card / NetBanking)' },
];

export default function TournamentRegistrationScreen() {
  const { id: rawId } = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const { palette } = useTheme();
  const control = useAppControlStore((s) => s.control);
  const availableGateways: { id: PaymentGateway; label: string }[] = GATEWAYS;
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { data: tournaments = [] } = usePublicTournaments();

  const tournament = tournaments.find((t) => t.id === id || t.slug === id);
  const resolvedTournamentId = tournament?.id ?? id ?? '';
  const ownerId = user?.id ?? 'guest';

  const [step, setStep] = useState<1 | 2>(1);
  const [categoryId, setCategoryId] = useState<string>('');
  const [playerName, setPlayerName] = useState<string>(user?.fullName ?? '');
  const [email, setEmail] = useState<string>(user?.email ?? '');
  const [phone, setPhone] = useState<string>(user?.phone ?? '');
  const [city, setCity] = useState<string>(user?.district ?? user?.city ?? '');
  const [ckcPlayerIdInput, setCkcPlayerIdInput] = useState<string>(
    user?.ckcPlayerId ?? '',
  );
  const [couponCode, setCouponCode] = useState<string>('');
  const [discountInfo, setDiscountInfo] = useState<{
    discountInr: number;
    finalFeeInr: number;
  } | null>(null);
  const [gateway, setGateway] = useState<PaymentGateway>('razorpay');
  const [razorpayOrderId, setRazorpayOrderId] = useState<string | null>(null);
  const [payingRazorpay, setPayingRazorpay] = useState(false);
  const [joinWaitlist, setJoinWaitlist] = useState(false);

  const [savedDraftOffer, setSavedDraftOffer] =
    useState<Partial<TournamentDraftPayload> | null>(null);
  const [hasEditedSinceMount, setHasEditedSinceMount] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [createdRegistration, setCreatedRegistration] =
    useState<TournamentRegistration | null>(null);

  const firstCat = tournament?.categories?.[0];
  const effectiveCategoryId =
    categoryId || (firstCat?.categoryKey ?? firstCat?.id ?? '');

  // Check owner-scoped draft from local safe storage and server
  useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      const local = await loadSafeLocalDraft(ownerId, id);
      let serverDraft: TournamentDraftPayload | null = null;
      if (user) {
        try {
          const res = await ckcApi.getTournamentDraft(id);
          serverDraft = res.draft;
        } catch {
          // Offline or unconfigured.
        }
      }
      const chosen = serverDraft ?? local;
      if (active && chosen && (chosen.playerName || chosen.categoryId || chosen.city)) {
        setSavedDraftOffer(sanitizeDraftFields(chosen));
      }
    })();
    return () => {
      active = false;
    };
  }, [id, ownerId, user]);

  const latestDraftRef = useRef<TournamentDraftPayload>({});
  useEffect(() => {
    latestDraftRef.current = sanitizeDraftFields({
      categoryId: effectiveCategoryId,
      playerName,
      email,
      phone,
      city,
      preferredPaymentGateway: gateway,
      couponCode,
      ckcPlayerIdInput,
      joinWaitlist,
      step,
    });
  }, [
    effectiveCategoryId,
    playerName,
    email,
    phone,
    city,
    gateway,
    couponCode,
    ckcPlayerIdInput,
    joinWaitlist,
    step,
  ]);

  const flushDraft = useCallback(async () => {
    if (!id || !hasEditedSinceMount || createdRegistration) return;
    const payload = sanitizeDraftFields(latestDraftRef.current);
    await saveSafeLocalDraft(ownerId, id, payload);
    if (user) {
      await ckcApi.saveTournamentDraft(id, payload).catch(() => undefined);
    }
  }, [id, ownerId, user, hasEditedSinceMount, createdRegistration]);

  // Flush pending safe draft when app goes to background (e.g. switching to WhatsApp/UPI)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'background' || state === 'inactive') {
        flushDraft();
      }
    });
    return () => sub.remove();
  }, [flushDraft]);

  // Debounced autosave while typing
  useEffect(() => {
    if (!hasEditedSinceMount || createdRegistration) return;
    const timer = setTimeout(() => {
      flushDraft();
    }, 900);
    return () => clearTimeout(timer);
  }, [
    effectiveCategoryId,
    playerName,
    email,
    phone,
    city,
    gateway,
    couponCode,
    ckcPlayerIdInput,
    joinWaitlist,
    step,
    flushDraft,
    hasEditedSinceMount,
    createdRegistration,
  ]);

  const handleResumeDraft = () => {
    if (!savedDraftOffer) return;
    if (savedDraftOffer.categoryId) setCategoryId(savedDraftOffer.categoryId);
    if (savedDraftOffer.playerName) setPlayerName(savedDraftOffer.playerName);
    if (savedDraftOffer.email) setEmail(savedDraftOffer.email);
    if (savedDraftOffer.phone) setPhone(savedDraftOffer.phone);
    if (savedDraftOffer.city) setCity(savedDraftOffer.city);
    if (savedDraftOffer.preferredPaymentGateway) {
      setGateway(savedDraftOffer.preferredPaymentGateway);
    }
    if (savedDraftOffer.couponCode) setCouponCode(savedDraftOffer.couponCode);
    if (savedDraftOffer.ckcPlayerIdInput) {
      setCkcPlayerIdInput(savedDraftOffer.ckcPlayerIdInput);
    }
    if (typeof savedDraftOffer.joinWaitlist === 'boolean') {
      setJoinWaitlist(savedDraftOffer.joinWaitlist);
    }
    if (savedDraftOffer.step === 2) setStep(2);
    setHasEditedSinceMount(true);
    setSavedDraftOffer(null);
  };

  const handleDiscardDraft = async () => {
    setSavedDraftOffer(null);
    if (!id) return;
    await clearSafeLocalDraft(ownerId, id);
    if (user) {
      await ckcApi.deleteTournamentDraft(id).catch(() => undefined);
    }
  };

  const selectedCategory = tournament?.categories.find(
    (c) => (c.categoryKey ?? c.id) === effectiveCategoryId || c.id === effectiveCategoryId,
  );
  const baseFee = selectedCategory?.entryFeeInr ?? tournament?.entryFeeInr ?? 0;
  const finalFee = discountInfo?.finalFeeInr ?? baseFee;

  const handleApplyCoupon = async () => {
    if (!id || !effectiveCategoryId || !couponCode.trim()) return;
    setErrorText(null);
    try {
      const res = await ckcApi.validateTournamentCoupon({
        tournamentId: id,
        categoryId: effectiveCategoryId,
        couponCode: couponCode.trim(),
      });
      if (!res.valid) {
        setErrorText(res.error || 'Invalid or expired coupon code.');
        setDiscountInfo(null);
        return;
      }
      setDiscountInfo({
        discountInr: res.discountInr,
        finalFeeInr: res.finalFeeInr,
      });
    } catch (err) {
      setErrorText(err instanceof ApiError ? err.message : 'Unable to verify coupon.');
    }
  };

  const handleSubmitRegistration = async () => {
    if (!id) return;
    setErrorText(null);
    const parsed = tournamentRegistrationSchema.safeParse({
      tournamentId: resolvedTournamentId,
      categoryId: effectiveCategoryId,
      playerName,
      email,
      phone,
      city,
      preferredPaymentGateway: gateway,
      couponCode: couponCode.trim() || undefined,
      ckcPlayerIdInput: ckcPlayerIdInput.trim() || undefined,
      joinWaitlist,
    });
    if (!parsed.success) {
      setErrorText(parsed.error.issues[0]?.message ?? 'Review your registration form.');
      return;
    }

    setSubmitting(true);
    useAppActivityStore.getState().beginOperation('tournament_registration');
    try {
      const res = await ckcApi.createRegistration(parsed.data);
      // Clear saved draft ONLY after confirmed backend registration creation
      await clearSafeLocalDraft(ownerId, id);
      if (user) {
        await ckcApi.deleteTournamentDraft(id).catch(() => undefined);
      }
      setCreatedRegistration(res.registration);
      queryClient.invalidateQueries({ queryKey: ['player-portal'] });
      queryClient.invalidateQueries({ queryKey: ['public-tournaments'] });
    } catch (err) {
      // Preserve draft automatically on submission failure
      setErrorText(
        err instanceof ApiError
          ? err.message
          : 'Registration submission failed. Your draft is safely preserved.',
      );
    } finally {
      useAppActivityStore.getState().endOperation('tournament_registration');
      setSubmitting(false);
    }
  };

  if (control.readOnlyMode || !control.allowTournamentRegistration) {
    return (
      <ScreenShell showBack title="Tournament Registration">
        <GlassCard goldBorder style={styles.card}>
          <StatusPill label="Registration Paused" tone="warning" />
          <Text style={[styles.title, { color: palette.text }]}>
            {tournament?.title ?? 'Tournament Entry'}
          </Text>
          <Text style={[styles.meta, { color: palette.textMuted }]}>
            {control.readOnlyMode
              ? control.readOnlyMessage
              : 'Mobile tournament registrations are temporarily paused by Chess Knight Club administration.'}
          </Text>
        </GlassCard>
      </ScreenShell>
    );
  }

  if (createdRegistration) {
    return (
      <ScreenShell showBack title="Registration Created">
        <GlassCard goldBorder style={styles.card}>
          <StatusPill label={createdRegistration.registrationStatus} tone="success" />
          <Text style={[styles.title, { color: palette.text }]}>
            {tournament?.title ?? 'Tournament Entry'}
          </Text>
          <Text style={[styles.meta, { color: palette.textMuted }]}>
            Registration ID: {createdRegistration.id}
            {'\n'}Category: {selectedCategory?.name ?? createdRegistration.categoryId}
            {'\n'}Payment Status: {createdRegistration.paymentStatus.toUpperCase()}
            {razorpayOrderId || createdRegistration.orderId
              ? `\nOrder ID: ${razorpayOrderId || createdRegistration.orderId}`
              : ''}
            {'\n'}Fee: {formatInr(createdRegistration.finalFeeInr ?? finalFee)}
          </Text>
          {(createdRegistration.finalFeeInr ?? finalFee) > 0 &&
          createdRegistration.paymentStatus !== 'paid_verified' ? (
            <SpringButton
              title={
                payingRazorpay
                  ? 'Creating Razorpay Order...'
                  : `Pay ${formatInr(createdRegistration.finalFeeInr ?? finalFee)} with Razorpay`
              }
              loading={payingRazorpay}
              onPress={async () => {
                setErrorText(null);
                setPayingRazorpay(true);
                try {
                  const amtInr = createdRegistration.finalFeeInr ?? finalFee;
                  const order = await ckcApi.createRazorpayOrder({
                    amount: Math.max(100, Math.round(amtInr * 100)),
                    currency: 'INR',
                    receipt: createdRegistration.id,
                  });
                  setRazorpayOrderId(order.order_id);
                  const checkoutUrl = `https://www.chessknightclub.in/?razorpay_order=${encodeURIComponent(order.order_id)}&reg=${encodeURIComponent(createdRegistration.id)}`;
                  await Linking.openURL(checkoutUrl);
                } catch (err) {
                  setErrorText(
                    err instanceof ApiError
                      ? err.message
                      : 'Unable to initiate Razorpay payment.',
                  );
                } finally {
                  setPayingRazorpay(false);
                }
              }}
            />
          ) : null}
          <SpringButton
            title="Open Entry Pass Wallet"
            variant="outline"
            onPress={() => router.replace('/(player)/wallet')}
          />
        </GlassCard>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell
      showBack
      title="Tournament Registration"
      subtitle={tournament?.title ?? 'Official CKC Entry'}
    >
      {savedDraftOffer ? (
        <GlassCard goldBorder style={styles.card}>
          <StatusPill label="Saved Registration Draft" tone="warning" />
          <Text style={[styles.meta, { color: palette.text }]}>
            Resume your saved entries without auto-submitting or restarting payment.
          </Text>
          <View style={styles.draftBtns}>
            <View style={styles.flex}>
              <SpringButton title="Resume Registration" onPress={handleResumeDraft} />
            </View>
            <View style={styles.flex}>
              <SpringButton
                title="Discard Draft"
                variant="outline"
                onPress={handleDiscardDraft}
              />
            </View>
          </View>
        </GlassCard>
      ) : null}

      {errorText ? (
        <GlassCard style={{ backgroundColor: palette.dangerSoft, borderColor: palette.danger }}>
          <Text style={[styles.errText, { color: palette.danger }]}>{errorText}</Text>
        </GlassCard>
      ) : null}

      {step === 1 ? (
        <GlassCard goldBorder style={styles.card}>
          <Text style={[styles.secTitle, { color: palette.text }]}>
            1. Select Category &amp; Competitor Details
          </Text>

          <View style={styles.catList}>
            {(tournament?.categories ?? []).map((cat) => {
              const catKey = cat.categoryKey ?? cat.id;
              const selected = effectiveCategoryId === catKey;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => {
                    setCategoryId(catKey);
                    setHasEditedSinceMount(true);
                    setDiscountInfo(null);
                  }}
                  style={[
                    styles.catItem,
                    {
                      backgroundColor: selected ? palette.goldSoft : palette.surface,
                      borderColor: selected ? palette.borderGold : palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.catName, { color: palette.text }]}>{cat.name}</Text>
                  <Text style={[styles.catFee, { color: palette.goldBright }]}>
                    {formatInr(cat.entryFeeInr)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <FormField
            label="Player Full Name *"
            value={playerName}
            onChangeText={(v) => {
              setPlayerName(v);
              setHasEditedSinceMount(true);
            }}
          />
          <FormField
            label="Email *"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              setHasEditedSinceMount(true);
            }}
          />
          <FormField
            label="Mobile / WhatsApp *"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={(v) => {
              setPhone(v);
              setHasEditedSinceMount(true);
            }}
          />
          <FormField
            label="City / District *"
            value={city}
            onChangeText={(v) => {
              setCity(v);
              setHasEditedSinceMount(true);
            }}
          />
          <FormField
            label="CKC Player ID (Optional)"
            value={ckcPlayerIdInput}
            onChangeText={(v) => {
              setCkcPlayerIdInput(v);
              setHasEditedSinceMount(true);
            }}
          />

          <SpringButton title="Continue to Review & Fee" onPress={() => setStep(2)} />
        </GlassCard>
      ) : (
        <GlassCard goldBorder style={styles.card}>
          <Text style={[styles.secTitle, { color: palette.text }]}>
            2. Review Fee, Coupon &amp; Submit
          </Text>

          {control.allowCoupons ? (
            <View style={styles.couponRow}>
              <View style={styles.flex}>
                <FormField
                  label="Coupon Code (Optional)"
                  autoCapitalize="characters"
                  value={couponCode}
                  onChangeText={(v) => {
                    setCouponCode(v);
                    setHasEditedSinceMount(true);
                  }}
                />
              </View>
              <SpringButton title="Apply" variant="outline" onPress={handleApplyCoupon} />
            </View>
          ) : null}

          <View style={[styles.feeSummary, { borderColor: palette.borderGold }]}>
            <Text style={[styles.meta, { color: palette.textMuted }]}>
              Category Fee: {formatInr(baseFee)}
              {discountInfo ? `\nDiscount: -${formatInr(discountInfo.discountInr)}` : ''}
            </Text>
            <Text style={[styles.totalFee, { color: palette.goldBright }]}>
              Payable Total: {formatInr(finalFee)}
            </Text>
          </View>

          <Text style={[styles.secSub, { color: palette.textMuted }]}>
            Payment Method / Gateway Preference
          </Text>
          <View style={styles.gwRow}>
            {availableGateways.map((gw) => {
              const active = gateway === gw.id;
              return (
                <Pressable
                  key={gw.id}
                  onPress={() => {
                    setGateway(gw.id);
                    setHasEditedSinceMount(true);
                  }}
                  style={[
                    styles.gwBtn,
                    {
                      backgroundColor: active ? palette.goldSoft : palette.surface,
                      borderColor: active ? palette.borderGold : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.gwText,
                      { color: active ? palette.goldBright : palette.textMuted },
                    ]}
                  >
                    {gw.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.waitRow}>
            <Text style={[styles.meta, { color: palette.text, flex: 1 }]}>
              Join waitlist automatically if category reaches max capacity
            </Text>
            <Switch
              value={joinWaitlist}
              onValueChange={(v) => {
                setJoinWaitlist(v);
                setHasEditedSinceMount(true);
              }}
              trackColor={{ false: palette.surfaceHighlight, true: palette.gold }}
            />
          </View>

          <View style={styles.draftBtns}>
            <View style={styles.flex}>
              <SpringButton title="Back" variant="outline" onPress={() => setStep(1)} />
            </View>
            <View style={styles.flex}>
              <SpringButton
                title="Confirm Entry"
                loading={submitting}
                onPress={handleSubmitRegistration}
              />
            </View>
          </View>
        </GlassCard>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  title: { fontSize: 19, fontWeight: '800' },
  meta: { fontSize: 13.5, lineHeight: 20 },
  errText: { fontSize: 13, fontWeight: '700' },
  draftBtns: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  secTitle: { fontSize: 16.5, fontWeight: '800' },
  secSub: { fontSize: 12.5, fontWeight: '700' },
  catList: { gap: 8 },
  catItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  catName: { fontSize: 14.5, fontWeight: '700' },
  catFee: { fontSize: 14.5, fontWeight: '900' },
  couponRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  feeSummary: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  totalFee: { fontSize: 18, fontWeight: '900' },
  gwRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gwBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  gwText: { fontSize: 12.5, fontWeight: '800' },
  waitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
