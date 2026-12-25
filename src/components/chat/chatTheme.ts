export const CKC_CHAT = {
  ivory: '#F5EFE3',
  gold: '#C8A45D',
  goldSoft: 'rgba(200, 164, 93, 0.16)',
  black: '#171717',
  burgundy: '#722F37',
  burgundyDark: '#5A232A',
  burgundySoft: 'rgba(114, 47, 55, 0.14)',
  white: '#FFFFFF',
  surfaceLight: '#FAF7F0',
  surfaceDark: '#1E1D1B',
  bgDark: '#121110',
  borderLight: 'rgba(23, 23, 23, 0.10)',
  borderDark: 'rgba(200, 164, 93, 0.22)',
  mutedLight: '#6B655B',
  mutedDark: '#A8A095',
  blueTick: '#38BDF8',
  danger: '#DC2626',
  success: '#16A34A',
} as const;

export function getChatTheme(isDark: boolean) {
  return isDark
    ? {
        bg: CKC_CHAT.bgDark,
        surface: CKC_CHAT.surfaceDark,
        surfaceAlt: '#262421',
        text: CKC_CHAT.ivory,
        muted: CKC_CHAT.mutedDark,
        border: CKC_CHAT.borderDark,
        bubbleMe: CKC_CHAT.burgundy,
        bubbleOther: '#23211E',
      }
    : {
        bg: CKC_CHAT.ivory,
        surface: CKC_CHAT.white,
        surfaceAlt: '#EFE8D8',
        text: CKC_CHAT.black,
        muted: CKC_CHAT.mutedLight,
        border: CKC_CHAT.borderLight,
        bubbleMe: CKC_CHAT.burgundy,
        bubbleOther: CKC_CHAT.white,
      };
}

export function formatChatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function formatChatDateLabel(iso: string): string {
  try {
    const d = new Date(iso);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return 'Today';
    const yest = new Date(Date.now() - 86400000);
    if (d.toDateString() === yest.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

export function formatChatLastSeen(iso: string | null): string {
  if (!iso) return 'Offline';
  const diffMin = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  if (diffMin < 1) return 'Last seen just now';
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Last seen ${diffHr}h ago`;
  return `Last seen ${formatChatDateLabel(iso)}`;
}
