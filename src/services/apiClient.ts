import type { PlayerPortalPayload } from '@/utils/playerPortal';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

import type {
  AcademyCourse,
  AdminOverviewResponse,
  AnnouncementItem,
  ApiHealthResponse,
  AppReleasePublicInfo,
  AuditLogEntry,
  AuthResponse,
  AuthUser,
  BlogArticle,
  CheckInResponse,
  DowntimeState,
  IncidentRecord,
  ManagedTournament,
  PairingFormat,
  PairingRecord,
  PairingResultCode,
  PaymentGateway,
  RankingEntry,
  RoundRecord,
  SiteCmsConfig,
  StandingRecord,
  TeamMember,
  TournamentDraftPayload,
  TournamentLiveResponse,
  TournamentRegistration,
  TournamentResultRecord,
} from '@/types/api';

const TOKEN_STORAGE_KEY = 'ckc.auth_jwt.v1';

const DEFAULT_API_BASE_URL = 'https://api.chessknightclub.in';

export function resolveApiBaseUrl(): string {
  const fromEnv =
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_API_BASE_URL : undefined;
  const fromExtra = Constants.expoConfig?.extra?.apiBaseUrl as string | undefined;
  const raw = (fromEnv || fromExtra || DEFAULT_API_BASE_URL).trim();
  return raw.replace(/\/+$/, '');
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let inMemoryToken: string | null = null;
const unauthorizedListeners = new Set<() => void>();

export function onUnauthorizedResponse(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export async function getStoredAuthToken(): Promise<string | null> {
  if (inMemoryToken) return inMemoryToken;
  try {
    const token = await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
    inMemoryToken = token || null;
    return inMemoryToken;
  } catch {
    return null;
  }
}

export async function setStoredAuthToken(token: string | null): Promise<void> {
  inMemoryToken = token;
  try {
    if (token) {
      await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
    }
  } catch {
    // SecureStore unavailable only inside Node test runner; memory state still tracks token.
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  timeoutMs?: number;
  retryOnNetworkError?: boolean;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

const IN_FLIGHT_PUBLIC_GET = new Map<string, Promise<unknown>>();

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const baseUrl = resolveApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;
  const method = options.method ?? 'GET';
  const requireAuth = options.auth ?? false;
  const timeoutMs = options.timeoutMs ?? 15000;

  if (method === 'GET' && !requireAuth) {
    const existing = IN_FLIGHT_PUBLIC_GET.get(url);
    if (existing) {
      return existing as Promise<T>;
    }
    const flight = executeApiRequest<T>(url, options, method, requireAuth, timeoutMs).finally(
      () => {
        IN_FLIGHT_PUBLIC_GET.delete(url);
      },
    );
    IN_FLIGHT_PUBLIC_GET.set(url, flight);
    return flight;
  }

  return executeApiRequest<T>(url, options, method, requireAuth, timeoutMs);
}

async function executeApiRequest<T>(
  url: string,
  options: RequestOptions,
  method: NonNullable<RequestOptions['method']>,
  requireAuth: boolean,
  timeoutMs: number,
): Promise<T> {

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (requireAuth) {
    const token = await getStoredAuthToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const init: RequestInit = {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  };

  let response: Response | null = null;
  let lastErr: unknown = null;
  const maxAttempts = options.retryOnNetworkError ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const candidate = await fetchWithTimeout(url, init, timeoutMs);
      if (
        attempt < maxAttempts &&
        (candidate.status === 502 || candidate.status === 503 || candidate.status === 504)
      ) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        continue;
      }
      response = candidate;
      break;
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        continue;
      }
    }
  }

  if (!response) {
    if (lastErr instanceof Error && lastErr.name === 'AbortError') {
      throw new ApiError('Request timed out. Please check your connection and retry.', 408, 'TIMEOUT');
    }
    throw new ApiError(
      'Unable to reach Chess Knight Club servers right now. Check your internet connection and retry.',
      0,
      'NETWORK_ERROR',
    );
  }

  const rawText = await response.text();
  let parsed: Record<string, unknown> | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const message =
      (parsed && typeof parsed.error === 'string' && parsed.error) ||
      (parsed && typeof parsed.message === 'string' && parsed.message) ||
      `Request failed (${response.status})`;
    const code = parsed && typeof parsed.code === 'string' ? parsed.code : undefined;

    if (response.status === 401 && requireAuth) {
      await setStoredAuthToken(null);
      for (const listener of unauthorizedListeners) {
        listener();
      }
    }

    throw new ApiError(message, response.status, code, parsed ?? rawText);
  }

  return (parsed ?? {}) as T;
}

export const ckcApi = {
  // ---- Public & Club Status ----
  getHealth: () => apiRequest<ApiHealthResponse>('/api/health'),
  getSiteConfig: () => apiRequest<{ config: SiteCmsConfig }>('/api/site-config'),
  getDowntime: () => apiRequest<{ downtime: DowntimeState | null }>('/api/downtime'),
  getAppControl: () =>
    apiRequest<{ control: import('@/types/api').AppControlConfig }>('/api/app/control'),
  getTournaments: () => apiRequest<{ tournaments: ManagedTournament[] }>('/api/tournaments'),
  getTournamentResults: (tournamentId: string) =>
    apiRequest<{ results: TournamentResultRecord[] }>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/results`,
    ),
  getTournamentLive: (tournamentId: string, categoryKey?: string) => {
    const query = categoryKey ? `?categoryKey=${encodeURIComponent(categoryKey)}` : '';
    return apiRequest<TournamentLiveResponse>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/live${query}`,
    );
  },
  getRankings: (page = 1, limit = 25) =>
    apiRequest<{ rankings: RankingEntry[]; page: number; limit: number; total: number }>(
      `/api/rankings?page=${page}&limit=${limit}`,
    ),
  getAnnouncements: () => apiRequest<{ announcements: AnnouncementItem[] }>('/api/announcements'),
  getBlogArticles: () => apiRequest<{ articles: BlogArticle[] }>('/api/blog'),
  getBlogArticle: (slug: string) =>
    apiRequest<{ article: BlogArticle }>(`/api/blog/${encodeURIComponent(slug)}`),
  getTeam: () => apiRequest<{ members: TeamMember[] }>('/api/team'),
  verifyPlayerId: (ckcId: string) =>
    apiRequest<{
      ckcPlayerId: string;
      formatValid: boolean;
      registered: boolean;
      playerName?: string | null;
    }>(`/api/players/verify/${encodeURIComponent(ckcId.trim())}`),
  verifyTournamentCertificate: (code: string) =>
    apiRequest<{ valid: boolean; certificate?: Record<string, unknown> | null }>(
      `/api/tournaments/certificates/verify/${encodeURIComponent(code.trim())}`,
    ),
  verifyAcademyCertificate: (code: string) =>
    apiRequest<{ valid: boolean; revoked?: boolean; certificate?: Record<string, unknown> | null }>(
      `/api/academy/certificates/verify/${encodeURIComponent(code.trim())}`,
    ),
  validateTournamentCoupon: (payload: {
    tournamentId: string;
    categoryId: string;
    couponCode: string;
  }) =>
    apiRequest<{ valid: boolean; discountInr: number; finalFeeInr: number; error?: string }>(
      '/api/tournaments/coupons/validate',
      { method: 'POST', body: payload },
    ),
  submitInquiry: (payload: {
    name: string;
    email: string;
    phone?: string;
    organization?: string;
    inquiryType: string;
    referenceEmail?: string;
    message: string;
  }) =>
    apiRequest<{ ok?: boolean; id?: string; mailStatus?: string }>('/api/inquiries', {
      method: 'POST',
      body: payload,
    }),

  // ---- Lichess Tools ----
  getDailyLichessPuzzle: () => apiRequest<Record<string, unknown>>('/api/lichess/puzzle/daily'),
  getLichessUser: (username: string) =>
    apiRequest<Record<string, unknown>>(
      `/api/lichess/user/${encodeURIComponent(username.trim())}`,
    ),

  // ---- Authentication ----
  login: async (identifier: string, password: string): Promise<AuthResponse> => {
    const res = await apiRequest<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: { identifier: identifier.trim(), password },
      retryOnNetworkError: true,
    });
    if (res.token) {
      await setStoredAuthToken(res.token);
    }
    return res;
  },
  getMe: () => apiRequest<AuthResponse>('/api/auth/me', { auth: true }),
  logout: async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', auth: true });
    } catch {
      // Clear local session regardless of server/network response.
    }
    await setStoredAuthToken(null);
  },
  sendRegistrationOtp: (email: string) =>
    apiRequest<{ ok: boolean; resendCooldownSeconds?: number; mailStatus?: string }>(
      '/api/auth/register/send-otp',
      { method: 'POST', body: { email: email.trim().toLowerCase() }, retryOnNetworkError: true },
    ),
  verifyRegistrationOtp: (email: string, otp: string) =>
    apiRequest<{ verified: boolean; verificationToken: string }>(
      '/api/auth/register/verify-otp',
      {
        method: 'POST',
        body: { email: email.trim().toLowerCase(), otp: otp.trim() },
        retryOnNetworkError: true,
      },
    ),
  getMobileOtpConfig: () =>
    apiRequest<{
      provider: string;
      widgetId: string;
      tokenAuth: string;
      otpLength: number;
      resendIntervalSeconds: number;
      maxResends: number;
      expiryMinutes: number;
      captchaEnabled: boolean;
    }>('/api/auth/mobile/config', { method: 'GET', retryOnNetworkError: true }),
  verifyMobileRegisterMsg91: (phone: string, accessToken: string, email?: string) =>
    apiRequest<{
      verified: boolean;
      phoneE164: string;
      provider: string;
      mobileVerificationToken: string;
      verifiedAt: string;
    }>('/api/auth/register/mobile/verify-msg91', {
      method: 'POST',
      body: {
        phone: phone.trim(),
        accessToken: accessToken.trim(),
        email: email?.trim().toLowerCase(),
      },
      retryOnNetworkError: false,
    }),
  verifyPlayerMobileMsg91: (phone: string, accessToken: string) =>
    apiRequest<{
      verified: boolean;
      phoneE164: string;
      provider: string;
      verifiedAt: string;
    }>('/api/player/mobile/verify-msg91', {
      method: 'POST',
      body: { phone: phone.trim(), accessToken: accessToken.trim() },
      retryOnNetworkError: false,
    }),
  savePendingRegistration: (payload: {
    email: string;
    phone?: string;
    emailVerificationToken?: string;
    mobileVerificationToken?: string;
    draftPayload?: Record<string, unknown>;
  }) =>
    apiRequest<{
      ok: boolean;
      id: string;
      email: string;
      phoneE164: string | null;
      emailVerified: boolean;
      phoneVerified: boolean;
    }>('/api/auth/register/pending', {
      method: 'POST',
      body: payload,
      retryOnNetworkError: false,
    }),
  getPendingRegistration: (email: string) =>
    apiRequest<{
      pending: {
        id: string;
        email: string;
        phoneE164: string | null;
        emailVerified: boolean;
        phoneVerified: boolean;
        draftPayload: Record<string, unknown>;
        emailVerificationToken?: string;
        mobileVerificationToken?: string;
      } | null;
    }>(`/api/auth/register/pending?email=${encodeURIComponent(email.trim().toLowerCase())}`, {
      method: 'GET',
      retryOnNetworkError: true,
    }),
  sendMobileRegisterOtp: (phone: string, email?: string) =>
    apiRequest<{
      ok: boolean;
      phoneE164: string;
      expiresInSeconds: number;
      resendCooldownSeconds?: number;
    }>('/api/auth/register/mobile/send-otp', {
      method: 'POST',
      body: { phone: phone.trim(), email: email?.trim().toLowerCase() },
      retryOnNetworkError: false,
    }),
  verifyMobileRegisterOtp: (phone: string, otp: string, email?: string) =>
    apiRequest<{
      verified: boolean;
      phoneE164: string;
      mobileVerificationToken: string;
    }>('/api/auth/register/mobile/verify-otp', {
      method: 'POST',
      body: { phone: phone.trim(), otp: otp.trim(), email: email?.trim().toLowerCase() },
      retryOnNetworkError: true,
    }),
  registerPlayer: async (payload: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    emailVerificationToken: string;
    mobileVerificationToken: string;
    smsPromotionalOptIn?: boolean;
    fatherName?: string;
    motherName?: string;
    dateOfBirth?: string;
    aadhaarNumber?: string;
    district?: string;
    state?: string;
    address?: string;
    phone?: string;
    playerPhotoDataUrl?: string;
    aadhaarPhotoDataUrl?: string;
  }): Promise<AuthResponse> => {
    const res = await apiRequest<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: payload,
      timeoutMs: 45000,
      retryOnNetworkError: true,
    });
    if (res.token) {
      await setStoredAuthToken(res.token);
    }
    return res;
  },
  sendForgotPasswordOtp: (email: string) =>
    apiRequest<{ ok: boolean }>('/api/auth/forgot-password/send-otp', {
      method: 'POST',
      body: { email: email.trim().toLowerCase() },
    }),
  verifyForgotPasswordOtp: (email: string, otp: string) =>
    apiRequest<{ verified?: boolean; resetToken: string }>(
      '/api/auth/forgot-password/verify-otp',
      { method: 'POST', body: { email: email.trim().toLowerCase(), otp: otp.trim() } },
    ),
  resetPassword: (email: string, resetToken: string, newPassword: string) =>
    apiRequest<{ ok: boolean }>('/api/auth/forgot-password/reset', {
      method: 'POST',
      body: { email: email.trim().toLowerCase(), resetToken, newPassword },
    }),

  // ---- Authenticated Player Portal & Registration ----
  getPlayerPortal: () => apiRequest<PlayerPortalPayload>('/api/player/portal', { auth: true }),
  updateProfile: (payload: {
    phone: string;
    district: string;
    state: string;
    address: string;
    lichessUsername?: string;
    showOnWebsite?: boolean;
    fatherName?: string;
    motherName?: string;
    photoDataUrl?: string;
  }) =>
    apiRequest<{ profile: AuthUser }>('/api/player/profile', {
      method: 'PATCH',
      body: payload,
      auth: true,
    }),
  sendEmailChangeOtp: (newEmail: string) =>
    apiRequest<{ ok: boolean }>('/api/player/email/send-otp', {
      method: 'POST',
      body: { newEmail: newEmail.trim().toLowerCase() },
      auth: true,
    }),
  verifyEmailChangeOtp: (newEmail: string, otp: string) =>
    apiRequest<{ ok: boolean; profile: AuthUser }>('/api/player/email/verify-otp', {
      method: 'POST',
      body: { newEmail: newEmail.trim().toLowerCase(), otp: otp.trim() },
      auth: true,
    }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<{ ok: boolean }>('/api/player/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
      auth: true,
    }),
  linkLichessUsername: (lichessUsername: string) =>
    apiRequest<{ ok?: boolean; lichessUsername?: string }>('/api/player/lichess', {
      method: 'POST',
      body: { lichessUsername: lichessUsername.trim() },
      auth: true,
    }),
  getTournamentDraft: (tournamentId: string) =>
    apiRequest<{ draft: TournamentDraftPayload | null }>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/draft`,
      { auth: true },
    ),
  saveTournamentDraft: (tournamentId: string, draft: TournamentDraftPayload) =>
    apiRequest<{ ok: boolean; draft: TournamentDraftPayload }>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/draft`,
      { method: 'PUT', body: draft, auth: true },
    ),
  deleteTournamentDraft: (tournamentId: string) =>
    apiRequest<{ ok: boolean }>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/draft`,
      { method: 'DELETE', auth: true },
    ),
  createRegistration: (payload: {
    tournamentId: string;
    categoryId: string;
    playerName: string;
    email: string;
    phone: string;
    city: string;
    preferredPaymentGateway: PaymentGateway;
    couponCode?: string;
    ckcPlayerIdInput?: string;
    joinWaitlist?: boolean;
  }) =>
    apiRequest<{ registration: TournamentRegistration }>('/api/registrations', {
      method: 'POST',
      body: payload,
      auth: true,
    }),
  verifyPayment: (payload: {
    registrationId: string;
    orderId: string;
    paymentId: string;
    signature: string;
  }) =>
    apiRequest<{ ok: boolean; registration?: TournamentRegistration }>('/api/payments/verify', {
      method: 'POST',
      body: payload,
      auth: true,
    }),
  enrollAcademyCourse: (payload: {
    courseId: string;
    studentName: string;
    email: string;
    phone?: string;
    couponCode?: string;
  }) =>
    apiRequest<{ ok: boolean; enrollment?: Record<string, unknown> }>('/api/academy/enroll', {
      method: 'POST',
      body: payload,
      auth: true,
    }),
  attemptAcademyPuzzle: (puzzleId: string, moveUci: string) =>
    apiRequest<{ solved: boolean; score?: number }>(
      `/api/player/academy/puzzles/${encodeURIComponent(puzzleId)}/attempt`,
      { method: 'POST', body: { moveUci }, auth: true },
    ),

  // ---- App Release & Hybrid Updates ----
  getLatestAppRelease: (params: {
    platform: 'android' | 'ios';
    channel: string;
    version: string;
    buildCode: number;
    runtimeVersion: string;
  }) => {
    const query = new URLSearchParams({
      platform: params.platform,
      channel: params.channel,
      version: params.version,
      buildCode: String(params.buildCode),
      runtimeVersion: params.runtimeVersion,
    }).toString();
    return apiRequest<{ release: AppReleasePublicInfo | null }>(
      `/api/app/releases/latest?${query}`,
    );
  },
  reportAppUpdateEvent: (payload: {
    releaseId?: string;
    platform: 'android' | 'ios';
    distributionChannel: string;
    installedVersion: string;
    installedVersionCode: number;
    runtimeVersion?: string;
    otaUpdateId?: string | null;
    eventType:
      | 'check'
      | 'prompt_shown'
      | 'download_started'
      | 'install_launched'
      | 'ota_applied'
      | 'dismissed'
      | 'error';
    detail?: string;
  }) =>
    apiRequest<{ ok?: boolean }>('/api/app/releases/telemetry', {
      method: 'POST',
      body: payload,
      timeoutMs: 8000,
    }),

  // ---- Staff & Admin Operations ----
  getAdminOverview: () =>
    apiRequest<AdminOverviewResponse>('/api/admin/overview', { auth: true }),
  getAdminPlayers: (query?: string, notRegisteredInTournamentId?: string) => {
    const sp = new URLSearchParams();
    if (query?.trim()) sp.set('q', query.trim());
    if (notRegisteredInTournamentId?.trim()) {
      sp.set('notRegisteredInTournamentId', notRegisteredInTournamentId.trim());
    }
    const qs = sp.toString();
    return apiRequest<{
      players: (AuthUser & { registeredTournamentIds?: string[]; isMinor?: boolean })[];
    }>(`/api/admin/players${qs ? `?${qs}` : ''}`, { auth: true });
  },
  updateAdminPlayer: (
    playerId: string,
    payload: {
      fullName?: string;
      phone?: string;
      district?: string;
      state?: string;
      address?: string;
      lichessUsername?: string;
      showOnWebsite?: boolean;
      playerIdStatus?: string;
      isActive?: boolean;
      adminNotes?: string;
    },
  ) =>
    apiRequest<{ player: AuthUser }>(
      `/api/admin/players/${encodeURIComponent(playerId)}`,
      { method: 'PATCH', body: payload, auth: true },
    ),
  logPlayerOutreach: (payload: {
    playerId: string;
    channel: 'call' | 'whatsapp';
    tournamentId?: string;
    note?: string;
  }) =>
    apiRequest<{ ok: boolean }>('/api/admin/players/contact-log', {
      method: 'POST',
      body: payload,
      auth: true,
    }),
  getAdminTournaments: () =>
    apiRequest<{ tournaments: ManagedTournament[] }>('/api/admin/tournaments', { auth: true }),
  getAdminRegistrations: (tournamentId?: string) => {
    const suffix = tournamentId ? `?tournamentId=${encodeURIComponent(tournamentId)}` : '';
    return apiRequest<{ registrations: TournamentRegistration[] }>(
      `/api/admin/registrations${suffix}`,
      { auth: true },
    );
  },
  updateAdminRegistration: (
    registrationId: string,
    patch: {
      paymentStatus?: string;
      registrationStatus?: string;
      attendanceStatus?: string;
      adminNotes?: string;
    },
  ) =>
    apiRequest<{ ok?: boolean; registration?: TournamentRegistration }>(
      `/api/admin/registrations/${encodeURIComponent(registrationId)}`,
      { method: 'PATCH', body: patch, auth: true },
    ),
  recordOfflinePayment: (
    registrationId: string,
    payload: {
      amountInr: number;
      paymentMethod: 'cash' | 'upi' | 'bank_transfer' | 'offline';
      transactionReference?: string;
      paymentDate?: string;
      verificationStatus: 'paid_verified' | 'under_verification' | 'pending_payment';
      receiptNote?: string;
      autoApproveRegistration?: boolean;
      allowUpdate?: boolean;
    },
  ) =>
    apiRequest<{ ok: boolean; registration?: TournamentRegistration }>(
      `/api/admin/registrations/${encodeURIComponent(registrationId)}/offline-payment`,
      { method: 'POST', body: payload, auth: true },
    ),
  checkInRegistration: (query: string, tournamentId?: string) =>
    apiRequest<CheckInResponse>('/api/admin/registrations/checkin', {
      method: 'POST',
      body: {
        query: query.trim(),
        ...(tournamentId ? { tournamentId } : {}),
      },
      auth: true,
    }),
  getAdminTournamentRounds: (tournamentId: string, categoryKey: string) =>
    apiRequest<{
      rounds: RoundRecord[];
      pairings: PairingRecord[];
      standings: StandingRecord[];
    }>(
      `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/rounds?categoryKey=${encodeURIComponent(categoryKey)}`,
      { auth: true },
    ),
  generateAdminRound: (
    tournamentId: string,
    payload: {
      categoryKey: string;
      format: PairingFormat;
      excludeRegistrationIds?: string[];
    },
  ) =>
    apiRequest<{ round: RoundRecord; pairings: PairingRecord[] }>(
      `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/rounds/generate`,
      { method: 'POST', body: payload, auth: true },
    ),
  updateAdminPairingResult: (
    pairingId: string,
    payload: { result: PairingResultCode; pgnText?: string; notes?: string },
  ) =>
    apiRequest<{ pairing: PairingRecord }>(
      `/api/admin/pairings/${encodeURIComponent(pairingId)}`,
      { method: 'PATCH', body: payload, auth: true },
    ),
  publishAdminRound: (roundId: string, isPublished: boolean, notifyPlayers: boolean) =>
    apiRequest<{ round: RoundRecord }>(
      `/api/admin/rounds/${encodeURIComponent(roundId)}/publish`,
      { method: 'POST', body: { isPublished, notifyPlayers }, auth: true },
    ),
  syncTournamentStandings: (tournamentId: string, categoryKey?: string) =>
    apiRequest<{ ok: boolean }>(
      `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/standings/sync-results`,
      { method: 'POST', body: categoryKey ? { categoryKey } : {}, auth: true },
    ),
  getTournamentIncidents: (tournamentId: string) =>
    apiRequest<{ incidents: IncidentRecord[] }>(
      `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/incidents`,
      { auth: true },
    ),
  createTournamentIncident: (
    tournamentId: string,
    payload: {
      categoryKey?: string;
      roundNumber?: number;
      boardNumber?: number;
      playerName?: string;
      severity: 'low' | 'medium' | 'high';
      summary: string;
    },
  ) =>
    apiRequest<{ incident: IncidentRecord }>(
      `/api/admin/tournaments/${encodeURIComponent(tournamentId)}/incidents`,
      { method: 'POST', body: payload, auth: true },
    ),
  getAdminFinance: () => apiRequest<Record<string, unknown>>('/api/admin/finance', { auth: true }),
  getAdminResults: () =>
    apiRequest<{ results: TournamentResultRecord[] }>('/api/admin/results', { auth: true }),
  getAdminAnnouncements: () =>
    apiRequest<{ announcements: AnnouncementItem[] }>('/api/admin/announcements', { auth: true }),
  createAdminAnnouncement: (payload: {
    title: string;
    message: string;
    category?: string;
    priority?: string;
  }) =>
    apiRequest<{ announcement: AnnouncementItem }>('/api/admin/announcements', {
      method: 'POST',
      body: payload,
      auth: true,
    }),
  getAdminInquiries: () =>
    apiRequest<{ inquiries: Record<string, unknown>[] }>('/api/admin/inquiries', {
      auth: true,
    }),
  getAdminAuditLogs: () =>
    apiRequest<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs', { auth: true }),
  getAdminAcademy: () =>
    apiRequest<{ courses?: AcademyCourse[]; [key: string]: unknown }>('/api/admin/academy', {
      auth: true,
    }),

  // ---- App Push Tokens & Custom Notification Inbox ----
  registerPushToken: (payload: {
    pushToken: string;
    platform: 'android' | 'ios' | 'web';
    deviceName?: string | null;
    appVersion?: string | null;
  }) =>
    apiRequest<{ ok: boolean }>('/api/app/push/register', {
      method: 'POST',
      body: payload,
      auth: true,
    }),
  unregisterPushToken: (payload: { pushToken?: string; allDevices?: boolean }) =>
    apiRequest<{ ok: boolean }>('/api/app/push/unregister', {
      method: 'POST',
      body: payload,
      auth: true,
    }),
  getAppNotifications: () =>
    apiRequest<{
      notifications: {
        id: string;
        campaignId?: string | null;
        title: string;
        message: string;
        imageUrl?: string | null;
        category: string;
        destinationScreen?: string | null;
        deepLink?: string | null;
        isRead: boolean;
        createdAtIso: string;
      }[];
      unreadCount: number;
      registeredDeviceCount: number;
      preferences: {
        tournaments: boolean;
        pairings: boolean;
        payments: boolean;
        certificates: boolean;
        staffAnnouncements: boolean;
        general: boolean;
      };
    }>('/api/app/notifications', { auth: true }),
  markAppNotificationRead: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/app/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      auth: true,
    }),
  markAllAppNotificationsRead: () =>
    apiRequest<{ ok: boolean }>('/api/app/notifications/read-all', {
      method: 'POST',
      auth: true,
    }),
  saveNotificationPreferences: (prefs: {
    tournaments?: boolean;
    pairings?: boolean;
    payments?: boolean;
    certificates?: boolean;
    staffAnnouncements?: boolean;
    general?: boolean;
  }) =>
    apiRequest<{ ok: boolean; preferences: Record<string, boolean> }>(
      '/api/app/notifications/preferences',
      { method: 'PUT', body: prefs, auth: true },
    ),

  // ---- Staff Table QR Seating Verification & Player Live Seating ----
  getPlayerSeating: () =>
    apiRequest<{ seatingCards: import('@/types/api').LiveSeatingCard[] }>('/api/player/seating', {
      auth: true,
    }),
  resolveTableQr: (qrCode: string, tournamentId?: string, roundId?: string) =>
    apiRequest<{
      scanKind: 'table_qr' | 'player_pass';
      table?: {
        id: string;
        tournamentId: string;
        tableNumber: number;
        tableCode: string;
        displayLabel: string;
        hallZone: string;
        status: string;
        qrPayload: string;
      };
      assignment?: {
        id: string;
        roundId: string;
        roundNumber: number;
        pairingId: string;
        tableId: string;
        tableCode: string;
        whitePresent: boolean;
        blackPresent: boolean;
        matchStatus: string;
      } | null;
      round?: Record<string, unknown> | null;
      pairing?: Record<string, unknown> | null;
      registration?: Record<string, unknown>;
      seatingCard?: import('@/types/api').LiveSeatingCard | null;
    }>('/api/staff/table-qr/resolve', {
      method: 'POST',
      body: { qrCode, tournamentId, roundId },
      auth: true,
    }),
  verifyTableSeating: (payload: {
    tableId: string;
    pairingId: string;
    roundId: string;
    side: 'white' | 'black' | 'both' | 'issue';
    scannedPlayerCode?: string;
    issueReason?: string;
    notes?: string;
  }) =>
    apiRequest<{
      ok: boolean;
      whitePresent: boolean;
      blackPresent: boolean;
      matchStatus: string;
    }>('/api/staff/table-qr/verify-seating', {
      method: 'POST',
      body: payload,
      auth: true,
    }),
  submitTableResult: (payload: {
    tableId: string;
    pairingId: string;
    roundId: string;
    result: PairingResultCode;
    reason?: string;
    notes?: string;
  }) =>
    apiRequest<{ ok: boolean; pairing: Record<string, unknown> }>(
      '/api/staff/table-qr/submit-result',
      { method: 'POST', body: payload, auth: true },
    ),

  // ---- CKC Team Connect (Staff-Only Private Chat & Calls) ----
  getConnectWorkspace: (searchQuery?: string) => {
    const qs = searchQuery?.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : '';
    return apiRequest<{
      channelName: string;
      messages: {
        id: string;
        senderUserId: string;
        senderName: string;
        senderRole: string;
        senderDesignation?: string | null;
        messageType: 'text' | 'image' | 'document' | 'voice_note' | 'system' | 'call_event';
        bodyText: string;
        replyPreview?: { id: string; senderName: string; snippet: string } | null;
        attachments: {
          id: string;
          kind: 'image' | 'document' | 'voice_note';
          fileName: string;
          mimeType: string;
          sizeBytes: number;
          durationSec?: number | null;
          mediaPath: string;
        }[];
        reactions: Record<string, string[]>;
        mentions: string[];
        isPinned: boolean;
        isEdited: boolean;
        isDeleted: boolean;
        createdAt: string;
      }[];
      pinnedMessages: { id: string; senderName: string; bodyText: string }[];
      sharedMedia: {
        id: string;
        kind: string;
        fileName: string;
        mediaPath: string;
        senderName: string;
        createdAt: string;
      }[];
      staffDirectory: {
        id: string;
        fullName: string;
        email: string;
        role: string;
        designation?: string | null;
        department?: string | null;
      }[];
      unreadCount: number;
      isMuted: boolean;
      typingUsers: string[];
      activeCall: {
        id: string;
        roomName: string;
        callType: 'audio' | 'video';
        provider: string;
        startedByName: string;
        participants: { userId: string; name: string; role: string }[];
        startedAt: string;
      } | null;
      callHistory: {
        id: string;
        callType: 'audio' | 'video';
        status: string;
        startedByName: string;
        startedAt: string;
        endedAt?: string | null;
      }[];
      callingConfig: { provider: string; livekitConfigured: boolean };
    }>(`/api/staff/connect/workspace${qs}`, { auth: true });
  },
  sendConnectMessage: (payload: {
    bodyText?: string;
    messageType?: 'text' | 'image' | 'document' | 'voice_note';
    replyToId?: string;
    mentions?: string[];
    attachment?: {
      kind: 'image' | 'document' | 'voice_note';
      fileName: string;
      mimeType: string;
      dataBase64: string;
      durationSec?: number;
    };
  }) =>
    apiRequest<{ ok: boolean }>('/api/staff/connect/messages', {
      method: 'POST',
      body: payload,
      auth: true,
    }),
  patchConnectMessage: (
    messageId: string,
    payload: {
      bodyText?: string;
      reactionEmoji?: string;
      isPinned?: boolean;
      isDeleted?: boolean;
    },
  ) =>
    apiRequest<{ ok: boolean }>(`/api/staff/connect/messages/${encodeURIComponent(messageId)}`, {
      method: 'PATCH',
      body: payload,
      auth: true,
    }),
  markConnectRead: (payload: { lastReadMessageId?: string; isMuted?: boolean }) =>
    apiRequest<{ ok: boolean }>('/api/staff/connect/read', {
      method: 'POST',
      body: payload,
      auth: true,
    }),
  pingConnectTyping: () =>
    apiRequest<{ ok: boolean }>('/api/staff/connect/typing', {
      method: 'POST',
      body: {},
      auth: true,
    }),
  createRazorpayOrder: (payload: { amount: number; currency?: string; receipt?: string }) =>
    apiRequest<{ order_id: string; amount: number; currency: string; key_id: string }>(
      '/api/create-order',
      { method: 'POST', body: payload },
    ),
  verifyRazorpayPayment: (payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    registrationId?: string;
  }) =>
    apiRequest<{ ok: boolean; verified: boolean; order_id: string; payment_id: string }>(
      '/api/verify-payment',
      { method: 'POST', body: payload },
    ),
  retryRazorpayOrder: (payload: { registrationId: string; email?: string }) =>
    apiRequest<{
      alreadyPaid?: boolean;
      reconciled?: boolean;
      order_id: string;
      amount?: number;
      currency?: string;
      key_id?: string;
    }>('/api/payments/retry-order', { method: 'POST', body: payload, auth: true }),
  startConnectCall: (callType: 'audio' | 'video') =>
    apiRequest<{ ok: boolean; call: { id: string }; joinUrl: string; livekitToken?: string | null }>(
      '/api/staff/connect/calls/start',
      { method: 'POST', body: { callType }, auth: true },
    ),
  joinConnectCall: (callId: string) =>
    apiRequest<{ ok: boolean; joinUrl: string; livekitToken?: string | null }>(
      `/api/staff/connect/calls/${encodeURIComponent(callId)}/join`,
      { method: 'POST', body: {}, auth: true },
    ),
  endConnectCall: (callId: string) =>
    apiRequest<{ ok: boolean }>(
      `/api/staff/connect/calls/${encodeURIComponent(callId)}/end`,
      { method: 'POST', body: {}, auth: true },
    ),

  // ---- CKC Connect v2 (4-Tab Messaging, Groups, Directory, CKC Records, WebRTC Signaling) ----
  getConnectV2Bootstrap: () =>
    apiRequest<{
      me: {
        id: string;
        email: string;
        fullName: string;
        role: string;
        designation: string | null;
        department: string | null;
        panelPermissions: string[];
      };
      directory: {
        id: string;
        fullName: string;
        email: string;
        role: string;
        staffId: string;
        department: string;
        designation: string;
        avatarUrl: string | null;
        isOnline: boolean;
        lastSeenAt: string | null;
      }[];
      conversations: {
        id: string;
        type: 'dm' | 'group' | 'announcement';
        title: string;
        description: string | null;
        department: string | null;
        avatarUrl: string | null;
        peerUserId: string | null;
        adminOnlyPost: boolean;
        isOfficial: boolean;
        memberRole: string;
        memberCount: number;
        members: { userId: string; role: string; fullName: string; avatarUrl: string | null }[];
        unreadCount: number;
        isPinned: boolean;
        isArchived: boolean;
        isMuted: boolean;
        draftText: string;
        lastMessage: {
          id: string;
          senderName: string;
          messageType: string;
          bodyText: string;
          createdAt: string;
        } | null;
        lastMessageAt: string;
      }[];
      callHistory: {
        id: string;
        call_id: string;
        peer_user_id: string | null;
        peer_name: string;
        conversation_id: string | null;
        direction: 'incoming' | 'outgoing';
        call_type: 'audio' | 'video';
        is_group: boolean;
        status: string;
        duration_sec: number;
        created_at: string;
      }[];
      activeCalls: {
        id: string;
        conversation_id: string | null;
        caller_user_id: string;
        caller_name: string;
        call_type: 'audio' | 'video';
        is_group: boolean;
        status: string;
        ice_servers_json: { urls: string | string[] }[];
        participants_json: { userId: string; name: string; role: string; status: string }[];
        started_at: string;
        timeout_at: string | null;
      }[];
      preferences: {
        showOnlineStatus: boolean;
        showLastSeen: boolean;
        showReadReceipts: boolean;
        voiceRingtone: string;
        videoRingtone: string;
        messageSound: string;
        groupSound: string;
        vibrate: boolean;
        silentMode: boolean;
      };
    }>('/api/staff/connect/v2/bootstrap', { auth: true }),

  openConnectDm: (peerUserId: string) =>
    apiRequest<{ conversation: { id: string; type: string }; created: boolean }>(
      '/api/staff/connect/v2/dm',
      { method: 'POST', body: { peerUserId }, auth: true },
    ),

  createConnectGroup: (payload: {
    title: string;
    description?: string;
    department?: string;
    memberIds: string[];
    adminOnlyPost?: boolean;
  }) =>
    apiRequest<{ conversation: { id: string; title: string } }>(
      '/api/staff/connect/v2/groups',
      { method: 'POST', body: payload, auth: true },
    ),

  updateConnectGroup: (
    conversationId: string,
    payload: {
      title?: string;
      description?: string;
      adminOnlyPost?: boolean;
      addMemberIds?: string[];
      removeMemberIds?: string[];
      leaveGroup?: boolean;
    },
  ) =>
    apiRequest<{ ok: boolean; left?: boolean }>(
      `/api/staff/connect/v2/groups/${encodeURIComponent(conversationId)}`,
      { method: 'PATCH', body: payload, auth: true },
    ),

  getConnectV2Messages: (conversationId: string, before?: string, limit = 40) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (before) params.set('before', before);
    return apiRequest<{
      messages: {
        id: string;
        conversationId: string;
        senderUserId: string;
        senderName: string;
        senderRole: string;
        messageType: string;
        bodyText: string;
        replyToId: string | null;
        forwardedFromId: string | null;
        attachments: {
          id: string;
          kind: 'image' | 'video' | 'document' | 'voice_note';
          fileName: string;
          mimeType: string;
          sizeBytes: number;
          durationSec?: number | null;
          mediaPath: string;
        }[];
        recordRef: {
          recordType: string;
          recordId: string;
          title: string;
          subtitle: string;
          targetRoute: string;
        } | null;
        reactions: Record<string, string[]>;
        mentions: string[];
        isPinned: boolean;
        isEdited: boolean;
        isDeleted: boolean;
        isStarred: boolean;
        deliveryStatus: 'sent' | 'delivered' | 'read';
        createdAt: string;
        updatedAt: string;
      }[];
    }>(`/api/staff/connect/v2/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`, {
      auth: true,
    });
  },

  sendConnectV2Message: (
    conversationId: string,
    payload: {
      clientMsgId: string;
      messageType?: string;
      bodyText?: string;
      replyToId?: string | null;
      forwardedFromId?: string | null;
      mentions?: string[];
      recordRef?: Record<string, unknown> | null;
      attachments?: {
        kind: 'image' | 'video' | 'document' | 'voice_note';
        fileName: string;
        mimeType: string;
        dataBase64: string;
        durationSec?: number;
      }[];
    },
  ) =>
    apiRequest<{ message: Record<string, unknown>; deduplicated?: boolean }>(
      `/api/staff/connect/v2/conversations/${encodeURIComponent(conversationId)}/messages`,
      { method: 'POST', body: payload, auth: true },
    ),

  markConnectV2Read: (conversationId: string) =>
    apiRequest<{ ok: boolean }>(
      `/api/staff/connect/v2/conversations/${encodeURIComponent(conversationId)}/read`,
      { method: 'POST', body: {}, auth: true },
    ),

  patchConnectV2Message: (
    messageId: string,
    payload: {
      action: 'edit' | 'react' | 'pin' | 'star' | 'delete_for_me' | 'delete_for_everyone';
      bodyText?: string;
      emoji?: string;
    },
  ) =>
    apiRequest<{ ok: boolean; isStarred?: boolean; isPinned?: boolean }>(
      `/api/staff/connect/v2/messages/${encodeURIComponent(messageId)}`,
      { method: 'PATCH', body: payload, auth: true },
    ),

  updateConnectV2ConversationPrefs: (
    conversationId: string,
    payload: { isPinned?: boolean; isArchived?: boolean; isMuted?: boolean; draftText?: string },
  ) =>
    apiRequest<{ ok: boolean }>(
      `/api/staff/connect/v2/conversations/${encodeURIComponent(conversationId)}/preferences`,
      { method: 'PATCH', body: payload, auth: true },
    ),

  searchConnectV2Records: (q?: string) =>
    apiRequest<{
      records: {
        recordType: string;
        recordId: string;
        title: string;
        subtitle: string;
        targetRoute: string;
      }[];
    }>(`/api/staff/connect/v2/records/search${q ? `?q=${encodeURIComponent(q)}` : ''}`, { auth: true }),

  initiateConnectV2Call: (payload: {
    conversationId?: string;
    calleeUserIds: string[];
    callType: 'audio' | 'video';
    isGroup?: boolean;
  }) =>
    apiRequest<{ call: Record<string, unknown>; iceServers: { urls: string | string[] }[] }>(
      '/api/staff/connect/v2/calls/initiate',
      { method: 'POST', body: payload, auth: true },
    ),

  signalConnectV2Call: (
    callId: string,
    payload: {
      signalType: 'offer' | 'answer' | 'ice' | 'ringing_ack' | 'state';
      toUserId?: string;
      status?: string;
      payload?: Record<string, unknown>;
    },
  ) =>
    apiRequest<{ ok: boolean }>(
      `/api/staff/connect/v2/calls/${encodeURIComponent(callId)}/signal`,
      { method: 'POST', body: payload, auth: true },
    ),

  pollConnectV2CallSignals: (callId: string, sinceId = 0) =>
    apiRequest<{ call: Record<string, unknown> | null; signals: Record<string, unknown>[] }>(
      `/api/staff/connect/v2/calls/${encodeURIComponent(callId)}/signals?sinceId=${sinceId}`,
      { auth: true },
    ),

  deleteConnectV2CallHistory: (historyId: string) =>
    apiRequest<{ ok: boolean }>(
      `/api/staff/connect/v2/calls/history/${encodeURIComponent(historyId)}`,
      { method: 'DELETE', auth: true },
    ),

  updateConnectV2Preferences: (payload: {
    showOnlineStatus?: boolean;
    showLastSeen?: boolean;
    showReadReceipts?: boolean;
    voiceRingtone?: string;
    videoRingtone?: string;
    messageSound?: string;
    groupSound?: string;
    vibrate?: boolean;
    silentMode?: boolean;
  }) =>
    apiRequest<{ ok: boolean }>(
      '/api/staff/connect/v2/preferences',
      { method: 'PATCH', body: payload, auth: true },
    ),
};
