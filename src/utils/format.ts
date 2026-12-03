export function formatInr(amount?: number | null): string {
  const safe = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return 'TBA';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return 'TBA';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getCountdownParts(targetIso?: string | null): {
  isPast: boolean;
  days: number;
  hours: number;
  minutes: number;
  label: string;
} {
  if (!targetIso) {
    return { isPast: false, days: 0, hours: 0, minutes: 0, label: 'Schedule TBA' };
  }
  const target = new Date(targetIso).getTime();
  if (Number.isNaN(target)) {
    return { isPast: false, days: 0, hours: 0, minutes: 0, label: targetIso };
  }
  const diff = target - Date.now();
  if (diff <= 0) {
    return { isPast: true, days: 0, hours: 0, minutes: 0, label: 'Event Underway' };
  }
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  const label = days > 0 ? `${days}d ${hours}h ${minutes}m` : `${hours}h ${minutes}m`;
  return { isPast: false, days, hours, minutes, label };
}

export function getInitials(fullName?: string | null): string {
  if (!fullName) return 'CK';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CK';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function sanitizeDraftFields<T extends object>(
  payload: T,
): Partial<T> {
  const blockedKeys = new Set([
    'aadhaarNumber',
    'aadhaarPhotoDataUrl',
    'password',
    'newPassword',
    'currentPassword',
    'signature',
    'paymentId',
    'utr',
    'utrNumber',
    'transactionId',
    'token',
  ]);
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (blockedKeys.has(key)) continue;
    safe[key] = value;
  }
  return safe as Partial<T>;
}
