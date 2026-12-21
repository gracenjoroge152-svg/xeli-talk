export interface AvatarPresetMeta {
  id: string;
  label: string;
  bgFrom: string;
  bgTo: string;
  accent: string;
  ring: string;
}

export const AVATAR_PRESETS: AvatarPresetMeta[] = [
  { id: 'xeli-blue', label: 'Xeli Electric', bgFrom: '#051933', bgTo: '#0A84FF', accent: '#00D4FF', ring: '#00D4FF' },
  { id: 'cyber-cyan', label: 'Arctic Cyan', bgFrom: '#06202B', bgTo: '#0891B2', accent: '#67E8F9', ring: '#22D3EE' },
  { id: 'gold-crown', label: 'Founder Gold', bgFrom: '#211805', bgTo: '#B48216', accent: '#F5C451', ring: '#F5C451' },
  { id: 'silver-slate', label: 'Carbon Silver', bgFrom: '#111827', bgTo: '#334155', accent: '#E2E8F0', ring: '#94A3B8' },
  { id: 'emerald-pulse', label: 'Signal Teal', bgFrom: '#04221F', bgTo: '#0D9488', accent: '#5EEAD4', ring: '#2DD4BF' },
  { id: 'cobalt-night', label: 'Cobalt Core', bgFrom: '#071124', bgTo: '#1D4ED8', accent: '#60A5FA', ring: '#3B82F6' },
];

export const SERVER_ICON_COLORS = [
  { id: '#0A84FF', label: 'Electric Blue' },
  { id: '#00D4FF', label: 'Neon Cyan' },
  { id: '#F5C451', label: 'Gold' },
  { id: '#10B981', label: 'Signal Teal' },
  { id: '#38BDF8', label: 'Sky Blue' },
  { id: '#CBD5E1', label: 'Silver' },
];

export function getAvatarMeta(presetId?: string): AvatarPresetMeta {
  return AVATAR_PRESETS.find((p) => p.id === presetId) ?? AVATAR_PRESETS[0];
}

export function getInitials(name: string): string {
  const clean = (name || 'X').trim();
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function makeDeterministicId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function slugifyChannelName(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

export function generateInviteCode(length = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  for (let i = 0; i < length; i++) {
    out += chars[arr[i] % chars.length];
  }
  return out;
}

export function generateUserTag(): string {
  const arr = new Uint16Array(1);
  crypto.getRandomValues(arr);
  const num = (arr[0] % 9000) + 1000;
  return String(num);
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTimeAgo(date?: Date | null): string {
  if (!date) return 'Just now';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `Today at ${timeStr}`;

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) return `Yesterday at ${timeStr}`;

  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${timeStr}`;
}
