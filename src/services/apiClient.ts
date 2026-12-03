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
  PlayerPortalResponse,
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

const DEFAULT_API_BASE_URL = 'https://www.chessknightclub.in';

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
  registerPlayer: async (payload: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    emailVerificationToken: string;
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
  getPlayerPortal: () => apiRequest<PlayerPortalResponse>('/api/player/portal', { auth: true }),
  updateProfile: (payload: {
    phone: string;
    district: string;
    state: string;
    address: string;
  }) =>
    apiRequest<{ profile: AuthUser }>('/api/player/profile', {
      method: 'PATCH',
      body: payload,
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
  getAdminPlayers: (query?: string) => {
    const suffix = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    return apiRequest<{ players: AuthUser[] }>(`/api/admin/players${suffix}`, { auth: true });
  },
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
    apiRequest<{ registration: TournamentRegistration }>(
      `/api/admin/registrations/${encodeURIComponent(registrationId)}`,
      { method: 'PATCH', body: patch, auth: true },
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
};
