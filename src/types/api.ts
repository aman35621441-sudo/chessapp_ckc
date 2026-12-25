export type PanelPermission =
  | 'players'
  | 'tournaments'
  | 'registrations'
  | 'finance'
  | 'inquiries'
  | 'academy'
  | 'announcements'
  | 'marketing'
  | 'cms'
  | 'certificates'
  | 'reports'
  | 'settings'
  | 'audit_logs'
  | 'team';

export type PaymentGateway = 'offline' | 'razorpay' | 'cashfree' | 'phonepe' | 'payu';

export type PairingResultCode =
  | 'pending'
  | '1-0'
  | '0-1'
  | '0.5-0.5'
  | '1-0F'
  | '0-1F'
  | 'bye';

export type PairingFormat = 'swiss' | 'round_robin' | 'knockout';

export interface AuthUser {
  id: string;
  username: string | null;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  fatherName?: string | null;
  motherName?: string | null;
  dateOfBirth?: string | null;
  aadhaarMasked?: string | null;
  district?: string | null;
  state?: string | null;
  address?: string | null;
  photoUploaded?: boolean;
  photoUrl?: string | null;
  showOnWebsite?: boolean;
  lichessUsername?: string | null;
  aadhaarUploaded?: boolean;
  agreedToClubTerms?: boolean;
  email: string;
  phone?: string | null;
  mobileE164?: string | null;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  phoneVerified?: boolean;
  phoneVerifiedAt?: string | null;
  smsOptOut?: boolean;
  smsPromotionalOptIn?: boolean;
  city?: string | null;
  role: string;
  panelPermissions: PanelPermission[];
  designation?: string | null;
  department?: string | null;
  isActive: boolean;
  ckcPlayerId?: string | null;
  playerIdStatus?: string | null;
  createdAtIso?: string | null;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface ApiHealthResponse {
  ok: boolean;
  service?: string;
  database?: string;
  supabaseConfigured?: boolean;
  smtpConfigured?: boolean;
  timestamp?: string;
}

export interface AppUpdateManifest {
  latestVersion: string;
  latestBuildCode?: number;
  minSupportedVersion?: string;
  minSupportedBuildCode?: number;
  forceUpdate?: boolean;
  apkDownloadUrl?: string;
  playStoreUrl?: string;
  releaseNotes?: string | string[];
  publishedAtIso?: string;
}

export interface AppReleasePublicInfo {
  id: string;
  platform: 'android' | 'ios';
  distributionChannel: 'production' | 'preview' | 'development';
  appVersion: string;
  nativeVersionCode: number;
  runtimeVersion: string;
  otaUpdateId?: string | null;
  updateType: 'ota' | 'apk' | 'play_store' | 'hybrid';
  releaseNotes: string;
  apkDownloadUrl?: string | null;
  playStoreUrl?: string | null;
  apkChecksumSha256?: string | null;
  downloadSizeBytes?: number | null;
  minSupportedVersion: string;
  minSupportedVersionCode: number;
  isMandatory: boolean;
  maintenanceMode: boolean;
  maintenanceMessage?: string | null;
  publicationStatus: 'draft' | 'preview' | 'published' | 'withdrawn' | 'rolled_back';
  rolloutPercentage: number;
  publishedAtIso?: string | null;
}

export interface SiteCmsConfig {
  clubName?: string;
  tagline?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  contactEmail?: string;
  contactPhone?: string;
  instagramHandle?: string;
  announcementBanner?: string;
  mobileApp?: AppUpdateManifest;
  [key: string]: unknown;
}

export interface DowntimeState {
  active?: boolean;
  isActive?: boolean;
  message?: string | null;
  estimatedEndIso?: string | null;
}

export interface TournamentCategory {
  id: string;
  key?: string;
  categoryKey?: string;
  name: string;
  entryFeeInr: number;
  maxPlayers?: number | null;
  maxSeats?: number | null;
  registeredCount?: number | null;
  ageLimit?: string | null;
  eligibilityNote?: string | null;
  ratingLimit?: string | null;
  description?: string | null;
  prizePool?: string | null;
  categoryPrizePoolInr?: number | null;
  firstPrizeInr?: number | null;
  secondPrizeInr?: number | null;
  thirdPrizeInr?: number | null;
  dayLabel?: string | null;
  eventDate?: string | null;
  meritRecognition?: string | null;
}

export interface ManagedTournament {
  id: string;
  slug?: string | null;
  title: string;
  seasonLabel?: string | null;
  subtitle?: string | null;
  description?: string | null;
  venue: string;
  city?: string | null;
  state?: string | null;
  startDate?: string | null;
  startDateIso?: string | null;
  startDateLabel?: string | null;
  endDate?: string | null;
  registrationDeadline?: string | null;
  format?: string | null;
  formatSummary?: string | null;
  timeControl?: string | null;
  totalRounds?: number | null;
  rounds?: string | null;
  prizePoolInr?: number | null;
  prizeSummaryNote?: string | null;
  rulesText?: string | null;
  status: string;
  isPublished?: boolean;
  isArchived?: boolean;
  posterUrl?: string | null;
  entryFeeInr?: number | null;
  maxPlayers?: number | null;
  registeredCount?: number | null;
  categories: TournamentCategory[];
  rules?: string[] | string | null;
  organizerNote?: string | null;
  level?: string | null;
}

export interface TournamentRegistration {
  id: string;
  tournamentId: string;
  tournamentTitle?: string | null;
  categoryId: string;
  categoryKey?: string | null;
  categoryName?: string | null;
  playerName: string;
  email: string;
  phone?: string | null;
  mobileE164?: string | null;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  phoneVerified?: boolean;
  phoneVerifiedAt?: string | null;
  smsOptOut?: boolean;
  smsPromotionalOptIn?: boolean;
  city?: string | null;
  ckcPlayerId?: string | null;
  orderId?: string | null;
  paymentId?: string | null;
  preferredPaymentGateway?: PaymentGateway | string | null;
  feeInr?: number | null;
  discountInr?: number | null;
  finalFeeInr?: number | null;
  couponCode?: string | null;
  paymentStatus: string;
  registrationStatus: string;
  attendanceStatus?: string | null;
  waitlisted?: boolean;
  waitlistPosition?: number | null;
  adminNotes?: string | null;
  createdAtIso: string;
  updatedAtIso?: string | null;
}

export interface TournamentDraftPayload {
  categoryId?: string;
  playerName?: string;
  email?: string;
  phone?: string;
  city?: string;
  preferredPaymentGateway?: PaymentGateway;
  couponCode?: string;
  ckcPlayerIdInput?: string;
  joinWaitlist?: boolean;
  step?: number;
  updatedAtIso?: string;
}

export interface RoundRecord {
  id: string;
  tournamentId: string;
  categoryKey: string;
  roundNumber: number;
  format: PairingFormat | string;
  isPublished: boolean;
  createdAtIso?: string;
  publishedAtIso?: string | null;
}

export interface PairingRecord {
  id: string;
  roundId: string;
  tournamentId: string;
  categoryKey: string;
  boardNumber: number;
  whiteRegistrationId: string;
  blackRegistrationId?: string | null;
  whitePlayerName: string;
  blackPlayerName?: string | null;
  whiteCkcId?: string | null;
  blackCkcId?: string | null;
  whiteScore?: number | null;
  blackScore?: number | null;
  tableId?: string | null;
  tableCode?: string | null;
  tableZone?: string | null;
  result: PairingResultCode;
  pgnText?: string | null;
  notes?: string | null;
}

export interface StandingRecord {
  rank: number;
  registrationId?: string | null;
  ckcPlayerId?: string | null;
  playerName: string;
  points: number;
  buchholz?: number | null;
  wins?: number | null;
  draws?: number | null;
  losses?: number | null;
  played?: number | null;
}

export interface TournamentLiveResponse {
  rounds: RoundRecord[];
  pairings: PairingRecord[];
  standings: StandingRecord[];
}

export interface TournamentResultRecord {
  id: string;
  tournamentId: string;
  tournamentTitle?: string | null;
  categoryKey?: string | null;
  categoryName?: string | null;
  rank: number;
  positionLabel?: string | null;
  playerName: string;
  ckcPlayerId?: string | null;
  points?: number | null;
  prize?: string | null;
  certificateCode?: string | null;
  certificateType?: string | null;
  tournamentDate?: string | null;
  level?: string | null;
  isPublished?: boolean;
  createdAtIso?: string;
}

export interface RankingEntry {
  rank: number;
  ckcPlayerId: string;
  fullName: string;
  district?: string | null;
  state?: string | null;
  fideRating?: number | null;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  summary?: string | null;
  category?: string | null;
  priority?: string | null;
  isPinned?: boolean;
  createdAtIso: string;
}

export interface BlogArticle {
  id: string;
  slug: string;
  title: string;
  excerpt?: string | null;
  content: string;
  coverImageUrl?: string | null;
  authorName?: string | null;
  category?: string | null;
  publishedAtIso?: string | null;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  designation?: string | null;
  department?: string | null;
  bio?: string | null;
  photoUrl?: string | null;
}

export interface AcademyCourse {
  id: string;
  title: string;
  level?: string | null;
  description?: string | null;
  feeInr?: number | null;
  durationWeeks?: number | null;
  coachName?: string | null;
  scheduleText?: string | null;
}

export interface AcademyCertificate {
  id: string;
  code: string;
  courseTitle?: string | null;
  playerName?: string | null;
  ckcPlayerId?: string | null;
  issuedAtIso?: string | null;
  revoked?: boolean;
}

export interface AcademyPuzzle {
  id: string;
  title?: string | null;
  fen?: string | null;
  difficulty?: string | null;
  points?: number | null;
  hint?: string | null;
}

export interface PortalStats {
  totalTournaments?: number;
  confirmedRegistrations?: number;
  podiumFinishes?: number;
  certificatesEarned?: number;
  academyScore?: number;
  activeRating?: number | null;
}

export interface PlayerInquiry {
  id: string;
  name: string;
  email: string;
  inquiryType?: string | null;
  message: string;
  status: string;
  replyText?: string | null;
  createdAtIso: string;
}

export interface LiveSeatingCard {
  pairingId: string;
  roundId: string;
  tournamentId: string;
  tournamentTitle: string;
  venue: string;
  categoryKey: string;
  roundNumber: number;
  roundStatus: string;
  boardNumber: number;
  tableId?: string | null;
  tableCode?: string | null;
  tableLabel?: string | null;
  hallZone?: string | null;
  color: 'White' | 'Black' | string;
  opponentName: string;
  opponentCkcId?: string | null;
  whitePresent: boolean;
  blackPresent: boolean;
  matchStatus: string;
  result: string;
}

export interface PlayerPortalResponse {
  profile: AuthUser;
  stats: PortalStats;
  registrations: TournamentRegistration[];
  results: TournamentResultRecord[];
  livePairings: PairingRecord[];
  liveSeatingCards?: LiveSeatingCard[];
  tournaments: ManagedTournament[];
  announcements: AnnouncementItem[];
  academyWaitlist: unknown[];
  academyEnrollments: Record<string, unknown>[];
  academyCatalogue: AcademyCourse[];
  academyPuzzles: AcademyPuzzle[];
  academyPuzzleScore: number;
  academySolvedPuzzleIds: string[];
  academyLibrary: Record<string, unknown>[];
  academyQuizzes: Record<string, unknown>[];
  academyQuizAttempts: Record<string, unknown>[];
  academyCertificates: AcademyCertificate[];
  academyLeaderboard: Record<string, unknown>[];
  academyBadges: Record<string, unknown>[];
  academySkills: Record<string, unknown>[];
  inquiries: PlayerInquiry[];
}

export interface AdminOverviewResponse {
  metrics: {
    totalPlayers?: number;
    totalRegistrations?: number;
    paidRegistrations?: number;
    checkedInCount?: number;
    pendingInquiries?: number;
    totalRevenueInr?: number;
    activeTournaments?: number;
    [key: string]: number | undefined;
  };
  recentRegistrations: TournamentRegistration[];
  recentTransactions: Record<string, unknown>[];
  recentInquiries: PlayerInquiry[];
}

export interface CheckInResponse {
  ok: boolean;
  alreadyCheckedIn?: boolean;
  registration: TournamentRegistration;
  message?: string;
}

export interface IncidentRecord {
  id: string;
  tournamentId: string;
  categoryKey?: string | null;
  roundNumber?: number | null;
  boardNumber?: number | null;
  playerName?: string | null;
  severity: 'low' | 'medium' | 'high' | string;
  summary: string;
  resolutionNotes?: string | null;
  status: 'open' | 'resolved' | string;
  createdAtIso: string;
}

export interface AuditLogEntry {
  id: string;
  actorName?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  details?: string | null;
  createdAtIso: string;
}

export interface AppControlConfig {
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  tagline: string;
  announcementBannerEnabled: boolean;
  announcementBannerText: string;
  announcementBannerTone: 'gold' | 'info' | 'warning';
  allowGuestMode: boolean;
  allowNewRegistrations: boolean;
  allowTournamentRegistration: boolean;
  enableAcademy: boolean;
  enableLivePairings: boolean;
  enableDigitalWallet: boolean;
  enableLichessTools: boolean;
  enableStaffWorkspace: boolean;
  enableQrCheckInScanner: boolean;
  enableBlogAndArticles: boolean;
  allowCoupons: boolean;
  requireBiometricForStaff: boolean;
  readOnlyMode: boolean;
  readOnlyMessage: string;
  defaultThemeMode: 'system' | 'dark' | 'light';
  allowPaymentGateways: {
    razorpay: boolean;
    cashfree: boolean;
    phonepe: boolean;
    payu: boolean;
  };
  supportEmail: string;
  supportPhone: string;
  whatsappInviteUrl: string;
  instagramHandle: string;
  officialWebsiteUrl: string;
  updatedAt: string | null;
  updatedBy: string | null;
}
