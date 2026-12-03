import type { PlayerPortalResponse } from '@/types/api';

export interface CkcNotificationItem {
  id: string;
  title: string;
  body: string;
  category: 'pairing' | 'registration' | 'announcement' | 'result' | 'inquiry';
  createdAtIso: string;
  read: boolean;
}

export function buildNotificationFeedFromPortal(
  portal: PlayerPortalResponse | null | undefined,
  readIds: Set<string>,
): CkcNotificationItem[] {
  if (!portal) return [];
  const items: CkcNotificationItem[] = [];

  for (const pairing of portal.livePairings ?? []) {
    const id = `pairing:${pairing.id}`;
    items.push({
      id,
      title: `Board ${pairing.boardNumber} Pairing Live`,
      body: `${pairing.whitePlayerName} vs ${pairing.blackPlayerName ?? 'BYE'} (${pairing.result})`,
      category: 'pairing',
      createdAtIso: new Date().toISOString(),
      read: readIds.has(id),
    });
  }

  for (const reg of portal.registrations ?? []) {
    const id = `reg:${reg.id}:${reg.registrationStatus}:${reg.paymentStatus}`;
    items.push({
      id,
      title: reg.tournamentTitle ?? 'Tournament Registration Update',
      body: `${reg.categoryName ?? reg.categoryId} — Status: ${reg.registrationStatus.toUpperCase()} (${reg.paymentStatus.toUpperCase()})`,
      category: 'registration',
      createdAtIso: reg.updatedAtIso ?? reg.createdAtIso,
      read: readIds.has(id),
    });
  }

  for (const announcement of portal.announcements ?? []) {
    const id = `ann:${announcement.id}`;
    items.push({
      id,
      title: announcement.title,
      body: announcement.message,
      category: 'announcement',
      createdAtIso: announcement.createdAtIso,
      read: readIds.has(id),
    });
  }

  for (const res of portal.results ?? []) {
    const id = `result:${res.id}`;
    items.push({
      id,
      title: `Official Result — ${res.tournamentTitle ?? 'CKC Tournament'}`,
      body: `Placed #${res.rank} (${res.positionLabel ?? res.categoryName ?? 'Official Standing'})`,
      category: 'result',
      createdAtIso: res.createdAtIso ?? new Date().toISOString(),
      read: readIds.has(id),
    });
  }

  for (const inq of portal.inquiries ?? []) {
    if (!inq.replyText) continue;
    const id = `inq:${inq.id}:${inq.status}`;
    items.push({
      id,
      title: `Support Reply (${inq.inquiryType ?? 'Inquiry'})`,
      body: inq.replyText,
      category: 'inquiry',
      createdAtIso: inq.createdAtIso,
      read: readIds.has(id),
    });
  }

  return items.sort((a, b) => (a.createdAtIso < b.createdAtIso ? 1 : -1));
}
