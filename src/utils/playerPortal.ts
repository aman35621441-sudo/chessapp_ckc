import type { PlayerPortalResponse, TournamentRegistration } from '../types/api';

type PortalRegistration = Pick<TournamentRegistration, 'id'> &
  Partial<TournamentRegistration> & {
    tournament_id?: string;
    tournament_title?: string | null;
    category_id?: string;
    category_name?: string | null;
    player_name?: string;
    ckc_player_id?: string | null;
    preferred_gateway?: string | null;
    order_id?: string | null;
    payment_id?: string | null;
    entry_fee_inr?: number | null;
    payment_status?: string | null;
    registration_status?: string | null;
    attendance_status?: string | null;
    is_waitlisted?: boolean;
    admin_notes?: string | null;
    created_at?: string;
    updated_at?: string | null;
  };

export type PlayerPortalPayload = Omit<PlayerPortalResponse, 'registrations'> & {
  registrations?: PortalRegistration[] | null;
};

export function normalizePlayerPortal(portal: PlayerPortalPayload): PlayerPortalResponse {
  return {
    ...portal,
    registrations: (portal.registrations ?? []).map((registration) => ({
      ...registration,
      tournamentId: registration.tournamentId ?? registration.tournament_id ?? '',
      tournamentTitle: registration.tournamentTitle ?? registration.tournament_title,
      categoryId: registration.categoryId ?? registration.category_id ?? '',
      categoryName: registration.categoryName ?? registration.category_name,
      playerName: registration.playerName ?? registration.player_name ?? '',
      email: registration.email ?? '',
      ckcPlayerId: registration.ckcPlayerId ?? registration.ckc_player_id,
      preferredPaymentGateway: registration.preferredPaymentGateway ?? registration.preferred_gateway,
      orderId: registration.orderId ?? registration.order_id,
      paymentId: registration.paymentId ?? registration.payment_id,
      feeInr: registration.feeInr ?? registration.entry_fee_inr,
      paymentStatus: registration.paymentStatus ?? registration.payment_status ?? 'unknown',
      registrationStatus: registration.registrationStatus ?? registration.registration_status ?? 'unknown',
      attendanceStatus: registration.attendanceStatus ?? registration.attendance_status,
      waitlisted: registration.waitlisted ?? registration.is_waitlisted,
      adminNotes: registration.adminNotes ?? registration.admin_notes,
      createdAtIso: registration.createdAtIso ?? registration.created_at ?? '',
      updatedAtIso: registration.updatedAtIso ?? registration.updated_at,
    })),
  };
}
