import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Download,
  Globe,
  Hash,
  Lock,
  Mail,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShieldCheck,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { parseFriendlyFirebaseError } from '../../firebase/errors';
import {
  banUserAdmin,
  deleteServerAdmin,
  fetchAdminDashboardData,
  kickMemberAdmin,
  setUserPremiumAdmin,
  unbanUserAdmin,
} from '../../firebase/service';
import type {
  AdminServerSummary,
  AdminUserRecord,
  BannedUserRecord,
  PresenceStatus,
} from '../../types';
import { Avatar } from '../common/Avatar';
import { ServerIcon } from '../common/ServerIcon';
import { XeliLogo } from '../common/XeliLogo';

interface AdminDashboardViewProps {
  isAuthorized: boolean;
  adminEmail: string;
  adminUid: string;
  onBack: () => void;
}

type AdminTab = 'users' | 'banned' | 'servers';
type UserFilter = 'all' | 'gmail' | 'online' | 'offline' | 'banned' | 'premium';
type ServerFilter = 'all' | 'public' | 'private';

const STATUS_META: Record<PresenceStatus, { label: string; dot: string; text: string; bg: string }> = {
  online: { label: 'Online', dot: 'bg-emerald-400', text: 'text-emerald-300', bg: 'bg-emerald-500/12 border-emerald-500/30' },
  idle: { label: 'Idle', dot: 'bg-amber-400', text: 'text-amber-300', bg: 'bg-amber-500/12 border-amber-500/30' },
  dnd: { label: 'Do Not Disturb', dot: 'bg-rose-400', text: 'text-rose-300', bg: 'bg-rose-500/12 border-rose-500/30' },
  offline: { label: 'Offline', dot: 'bg-slate-500', text: 'text-slate-300', bg: 'bg-slate-500/12 border-slate-500/25' },
};

const ROLE_BADGE: Record<string, string> = {
  owner: 'bg-[#F5C451]/15 text-[#F5C451] border-[#F5C451]/35',
  admin: 'bg-[#00D4FF]/15 text-[#00D4FF] border-[#00D4FF]/35',
  moderator: 'bg-[#0A84FF]/15 text-[#7DD3FC] border-[#0A84FF]/35',
  member: 'bg-white/[0.06] text-[#CBD5E1] border-white/10',
};

function isGmail(email: string): boolean {
  const lower = (email || '').trim().toLowerCase();
  return lower.endsWith('@gmail.com') || lower.endsWith('@googlemail.com');
}

function formatDate(ts?: { toDate?: () => Date } | null): string {
  if (!ts?.toDate) return '—';
  return ts.toDate().toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDateTime(ts?: { toDate?: () => Date } | null): string {
  if (!ts?.toDate) return '—';
  return ts.toDate().toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  isAuthorized,
  adminEmail,
  adminUid,
  onBack,
}) => {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [servers, setServers] = useState<AdminServerSummary[]>([]);
  const [bannedUsers, setBannedUsers] = useState<BannedUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [tab, setTab] = useState<AdminTab>('users');
  const [search, setSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [serverFilter, setServerFilter] = useState<ServerFilter>('all');
  const [expandedServerId, setExpandedServerId] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);
  const [banTarget, setBanTarget] = useState<AdminUserRecord | null>(null);
  const [banReason, setBanReason] = useState('');
  const [deleteServerTarget, setDeleteServerTarget] = useState<AdminServerSummary | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((curr) => (curr === msg ? '' : curr)), 3200);
  };

  const loadData = useCallback(async (isRefresh = false) => {
    if (!isAuthorized) {
      setLoading(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const res = await fetchAdminDashboardData();
      setUsers(res.users);
      setServers(res.servers);
      setBannedUsers(res.bannedUsers);
      setLastUpdated(res.fetchedAt);
      setSelectedUser((prev) =>
        prev ? res.users.find((u) => u.uid === prev.uid) ?? null : null
      );
    } catch (err) {
      setError(parseFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAuthorized]);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const copyText = (text: string, id: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
  };

  const handleConfirmBan = async () => {
    if (!banTarget) return;
    setBusyAction(`ban-${banTarget.uid}`);
    setError('');
    try {
      await banUserAdmin(
        adminEmail,
        banTarget,
        banReason.trim() || 'Violated community guidelines'
      );
      showNotice(`Banned ${banTarget.displayName} (${banTarget.email || banTarget.uid.slice(0, 8)}).`);
      setBanTarget(null);
      setBanReason('');
      await loadData(true);
    } catch (err) {
      setError(parseFriendlyFirebaseError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnban = async (uid: string, name: string) => {
    setBusyAction(`unban-${uid}`);
    setError('');
    try {
      await unbanUserAdmin(uid);
      showNotice(`Unbanned ${name}.`);
      await loadData(true);
    } catch (err) {
      setError(parseFriendlyFirebaseError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleTogglePremium = async (user: AdminUserRecord) => {
    setBusyAction(`plus-${user.uid}`);
    setError('');
    try {
      await setUserPremiumAdmin(user.uid, !user.isPremium);
      showNotice(
        !user.isPremium
          ? `Granted Xeli Plus badge to ${user.displayName}.`
          : `Removed Xeli Plus badge from ${user.displayName}.`
      );
      await loadData(true);
    } catch (err) {
      setError(parseFriendlyFirebaseError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleKickMember = async (serverId: string, serverName: string, memberUid: string, memberName: string) => {
    setBusyAction(`kick-${serverId}-${memberUid}`);
    setError('');
    try {
      await kickMemberAdmin(serverId, memberUid);
      showNotice(`Removed ${memberName} from ${serverName}.`);
      await loadData(true);
    } catch (err) {
      setError(parseFriendlyFirebaseError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmDeleteServer = async () => {
    if (!deleteServerTarget) return;
    setBusyAction(`delsrv-${deleteServerTarget.id}`);
    setError('');
    try {
      await deleteServerAdmin(deleteServerTarget.id);
      showNotice(`Deleted server "${deleteServerTarget.name}".`);
      setDeleteServerTarget(null);
      await loadData(true);
    } catch (err) {
      setError(parseFriendlyFirebaseError(err));
    } finally {
      setBusyAction(null);
    }
  };

  // Aggregate metrics
  const stats = useMemo(() => {
    const now = Date.now();
    const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
    const newLast7d = users.filter((u) => (u.createdAt?.toMillis?.() ?? 0) >= weekAgo).length;
    const online = users.filter((u) => u.status === 'online').length;
    const idle = users.filter((u) => u.status === 'idle').length;
    const dnd = users.filter((u) => u.status === 'dnd').length;
    const offline = users.filter((u) => u.status === 'offline').length;
    const active = online + idle + dnd;
    const premium = users.filter((u) => u.isPremium).length;
    const discoverable = users.filter((u) => u.isDiscoverable).length;
    const gmailCount = users.filter((u) => isGmail(u.email)).length;
    const emailKnownCount = users.filter((u) => Boolean(u.email)).length;
    const publicServers = servers.filter((s) => s.isPublic).length;
    const totalChannels = servers.reduce((sum, s) => sum + s.channelCount, 0);
    const totalMemberships = servers.reduce((sum, s) => sum + s.memberCount, 0);

    const days: { key: string; label: string; count: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now - i * 24 * 60 * 60 * 1000);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      days.push({ key, label, count: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.key, d]));
    users.forEach((u) => {
      const d = u.createdAt?.toDate?.();
      if (!d) return;
      const entry = dayMap.get(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
      if (entry) entry.count += 1;
    });
    const maxDaily = Math.max(1, ...days.map((d) => d.count));

    return {
      totalUsers: users.length,
      newLast7d,
      active,
      online,
      idle,
      dnd,
      offline,
      premium,
      discoverable,
      gmailCount,
      otherEmailCount: Math.max(0, emailKnownCount - gmailCount),
      bannedCount: bannedUsers.length,
      totalServers: servers.length,
      publicServers,
      totalChannels,
      totalMemberships,
      days,
      maxDaily,
    };
  }, [users, servers, bannedUsers]);

  const userServersMap = useMemo(() => {
    const map = new Map<string, { id: string; name: string; role: string }[]>();
    servers.forEach((s) => {
      s.members.forEach((m) => {
        const list = map.get(m.uid) || [];
        list.push({ id: s.id, name: s.name, role: m.role });
        map.set(m.uid, list);
      });
    });
    return map;
  }, [servers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'gmail' && !isGmail(u.email)) return false;
      if (userFilter === 'online' && u.status === 'offline') return false;
      if (userFilter === 'offline' && u.status !== 'offline') return false;
      if (userFilter === 'banned' && !u.isBanned) return false;
      if (userFilter === 'premium' && !u.isPremium) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.handle.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, search, userFilter]);

  const filteredBanned = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bannedUsers;
    return bannedUsers.filter(
      (b) =>
        b.displayName.toLowerCase().includes(q) ||
        b.email.toLowerCase().includes(q) ||
        b.reason.toLowerCase().includes(q) ||
        b.uid.toLowerCase().includes(q)
    );
  }, [bannedUsers, search]);

  const filteredServers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return servers.filter((s) => {
      if (serverFilter === 'public' && !s.isPublic) return false;
      if (serverFilter === 'private' && s.isPublic) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.inviteCode.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });
  }, [servers, search, serverFilter]);

  const handleExportCSV = () => {
    const headers = [
      'UID',
      'Display Name',
      'Handle',
      'Email',
      'Provider',
      'Status',
      'Banned',
      'Ban Reason',
      'Xeli Plus',
      'Discoverable',
      'Servers Joined',
      'Joined Date',
    ];
    const rows = filteredUsers.map((u) => [
      csvCell(u.uid),
      csvCell(u.displayName),
      csvCell(u.handle),
      csvCell(u.email),
      csvCell(u.email ? (isGmail(u.email) ? 'Gmail' : 'Other') : 'Unknown'),
      csvCell(u.status),
      csvCell(u.isBanned ? 'Yes' : 'No'),
      csvCell(u.banReason || ''),
      csvCell(u.isPremium ? 'Yes' : 'No'),
      csvCell(u.isDiscoverable ? 'Yes' : 'No'),
      csvCell((userServersMap.get(u.uid) || []).map((s) => s.name).join(' | ')),
      csvCell(u.createdAt?.toDate?.()?.toISOString?.() || ''),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xeli-talk-users-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!isAuthorized) {
    return null;
  }

  const jumpToTab = (nextTab: AdminTab, filter?: UserFilter) => {
    setTab(nextTab);
    setSearch('');
    if (nextTab === 'users' && filter) setUserFilter(filter);
    window.setTimeout(() => {
      document.getElementById('admin-directory')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  return (
    <div className="fixed inset-0 bg-[#05080D] text-[#F5F8FC] overflow-y-auto overflow-x-hidden xeli-scroll">
      {/* Subtle top electric ambient wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-80 opacity-40"
        style={{
          background:
            'radial-gradient(60% 100% at 15% 0%, rgba(10,132,255,0.22) 0%, transparent 70%), radial-gradient(50% 100% at 88% 0%, rgba(0,212,255,0.16) 0%, transparent 70%)',
        }}
      />

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 bg-[#05080D]/85 backdrop-blur-md border-b border-white/[0.08] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/[0.08] text-[#CBD5E1] hover:text-white transition-colors cursor-pointer shrink-0"
            title="Back to XELI TALK"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <XeliLogo size={32} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white truncate">
                Owner Console
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#F5C451]/15 text-[#F5C451] border border-[#F5C451]/30">
                <Crown className="w-3 h-3" />
                Private
              </span>
            </div>
            <p className="text-[11px] text-[#64748B] truncate">
              {lastUpdated
                ? `Updated ${lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                : 'Connecting to Firestore...'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={users.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0C121C] hover:bg-[#111A27] border border-white/10 text-xs font-semibold text-[#CBD5E1] hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#00D4FF]" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0A84FF] to-[#00A3FF] hover:from-[#0073E6] hover:to-[#0090E6] text-xs font-semibold text-white shadow-lg shadow-[#0A84FF]/25 transition-all disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-8 py-5 sm:py-7 pb-20 space-y-5">
        {/* Top quick-jump bar so Users / Ban / Servers are always 1 click away */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => jumpToTab('users', 'all')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'users'
                ? 'bg-[#0A84FF]/20 border-[#00D4FF]/45 text-white'
                : 'bg-[#090E16] border-white/[0.08] text-[#9BA8BC] hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-[#00D4FF]" />
            <span>Users ({users.length})</span>
          </button>
          <button
            type="button"
            onClick={() => jumpToTab('banned')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'banned'
                ? 'bg-rose-500/20 border-rose-500/45 text-rose-200'
                : 'bg-[#090E16] border-white/[0.08] text-[#9BA8BC] hover:text-white'
            }`}
          >
            <Ban className="w-3.5 h-3.5 text-rose-400" />
            <span>Banned ({bannedUsers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => jumpToTab('servers')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'servers'
                ? 'bg-[#0A84FF]/20 border-[#00D4FF]/45 text-white'
                : 'bg-[#090E16] border-white/[0.08] text-[#9BA8BC] hover:text-white'
            }`}
          >
            <Server className="w-3.5 h-3.5 text-[#00D4FF]" />
            <span>Servers ({servers.length})</span>
          </button>
        </div>

        {notice && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/35 text-xs font-semibold text-emerald-200 flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              {notice}
            </span>
            <button type="button" onClick={() => setNotice('')} className="cursor-pointer opacity-70 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => loadData(true)}
              className="text-xs font-semibold underline cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* 5 KPI Stat Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => jumpToTab('users', 'all')}
            className="text-left rounded-2xl bg-[#090E16]/95 border border-white/[0.08] p-4 sm:p-5 hover:border-[#00D4FF]/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA8BC]">
                Registered
              </span>
              <div className="w-8 h-8 rounded-xl bg-[#0A84FF]/15 border border-[#0A84FF]/30 flex items-center justify-center">
                <Users className="w-4 h-4 text-[#00D4FF]" />
              </div>
            </div>
            <div className="font-display text-3xl font-extrabold text-white font-mono-tabular">
              {loading ? '—' : stats.totalUsers}
            </div>
            <p className="text-[11px] text-[#64748B] mt-1.5">
              <span className="text-emerald-400 font-semibold">+{stats.newLast7d}</span> this week
            </p>
          </button>

          <button
            type="button"
            onClick={() => jumpToTab('users', 'gmail')}
            className="text-left rounded-2xl bg-[#090E16]/95 border border-white/[0.08] p-4 sm:p-5 hover:border-[#00D4FF]/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA8BC]">
                Gmail Sign-Ups
              </span>
              <div className="w-8 h-8 rounded-xl bg-[#00D4FF]/15 border border-[#00D4FF]/30 flex items-center justify-center">
                <Mail className="w-4 h-4 text-[#00D4FF]" />
              </div>
            </div>
            <div className="font-display text-3xl font-extrabold text-white font-mono-tabular">
              {loading ? '—' : stats.gmailCount}
            </div>
            <p className="text-[11px] text-[#64748B] mt-1.5">
              {stats.otherEmailCount} other email{stats.otherEmailCount === 1 ? '' : 's'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => jumpToTab('users', 'online')}
            className="text-left rounded-2xl bg-[#090E16]/95 border border-white/[0.08] p-4 sm:p-5 hover:border-emerald-500/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA8BC]">
                Active Now
              </span>
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                <Activity className="w-4 h-4 text-emerald-400" />
              </div>
            </div>
            <div className="font-display text-3xl font-extrabold text-white font-mono-tabular">
              {loading ? '—' : stats.active}
            </div>
            <p className="text-[11px] text-[#64748B] mt-1.5">
              {stats.online} on · {stats.idle} idle · {stats.dnd} dnd
            </p>
          </button>

          <button
            type="button"
            onClick={() => jumpToTab('servers')}
            className="text-left rounded-2xl bg-[#090E16]/95 border border-white/[0.08] p-4 sm:p-5 hover:border-[#0A84FF]/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA8BC]">
                Servers
              </span>
              <div className="w-8 h-8 rounded-xl bg-[#0A84FF]/15 border border-[#0A84FF]/30 flex items-center justify-center">
                <Server className="w-4 h-4 text-[#7DD3FC]" />
              </div>
            </div>
            <div className="font-display text-3xl font-extrabold text-white font-mono-tabular">
              {loading ? '—' : stats.totalServers}
            </div>
            <p className="text-[11px] text-[#64748B] mt-1.5">
              {stats.publicServers} public · {stats.totalChannels} ch.
            </p>
          </button>

          <button
            type="button"
            onClick={() => jumpToTab('banned')}
            className="text-left col-span-2 lg:col-span-1 rounded-2xl bg-[#090E16]/95 border border-white/[0.08] p-4 sm:p-5 hover:border-rose-500/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA8BC]">
                Banned
              </span>
              <div className="w-8 h-8 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center">
                <Ban className="w-4 h-4 text-rose-400" />
              </div>
            </div>
            <div className="font-display text-3xl font-extrabold text-white font-mono-tabular">
              {loading ? '—' : stats.bannedCount}
            </div>
            <p className="text-[11px] text-[#64748B] mt-1.5">
              <span className="text-[#F5C451] font-semibold">{stats.premium}</span> Xeli Plus users
            </p>
          </button>
        </section>

        {/* Chart + Breakdown */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-2xl bg-[#090E16]/95 border border-white/[0.08] p-5">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-display text-base font-bold text-white">New Sign-Ups</h2>
                <p className="text-xs text-[#64748B]">Daily account registrations over the last 14 days</p>
              </div>
              <span className="text-xs font-mono-tabular font-semibold text-[#00D4FF]">
                +{stats.days.reduce((s, d) => s + d.count, 0)} in 14d
              </span>
            </div>

            <div className="h-44 flex items-end gap-1.5 sm:gap-2 pt-4">
              {stats.days.map((day, idx) => {
                const heightPct = day.count === 0 ? 4 : Math.max(12, Math.round((day.count / stats.maxDaily) * 100));
                return (
                  <div key={day.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                    <div className="relative w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-lg transition-all duration-300 ${
                          day.count > 0
                            ? 'bg-gradient-to-t from-[#0A84FF] to-[#00D4FF] group-hover:brightness-125 shadow-[0_0_16px_rgba(0,212,255,0.22)]'
                            : 'bg-white/[0.06] group-hover:bg-white/[0.12]'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                      <span className="pointer-events-none opacity-0 group-hover:opacity-100 absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-md bg-[#0D131F] border border-white/15 text-[10px] font-semibold text-white shadow-lg transition-opacity z-10">
                        {day.label}: {day.count}
                      </span>
                    </div>
                    {(idx % 3 === 0 || idx === stats.days.length - 1) ? (
                      <span className="text-[10px] text-[#64748B] whitespace-nowrap">
                        {day.label.split(' ')[1] || day.label}
                      </span>
                    ) : (
                      <span className="text-[10px] text-transparent select-none">.</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-[#090E16]/95 border border-white/[0.08] p-5 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-white mb-1">User Breakdown</h2>
              <p className="text-xs text-[#64748B] mb-5">Presence & account overview</p>

              <div className="h-3 w-full rounded-full overflow-hidden bg-white/[0.06] flex mb-5">
                {stats.totalUsers > 0 && (
                  <>
                    <div className="bg-emerald-400 h-full" style={{ width: `${(stats.online / stats.totalUsers) * 100}%` }} />
                    <div className="bg-amber-400 h-full" style={{ width: `${(stats.idle / stats.totalUsers) * 100}%` }} />
                    <div className="bg-rose-400 h-full" style={{ width: `${(stats.dnd / stats.totalUsers) * 100}%` }} />
                    <div className="bg-slate-600 h-full" style={{ width: `${(stats.offline / stats.totalUsers) * 100}%` }} />
                  </>
                )}
              </div>

              <div className="space-y-3">
                {(['online', 'idle', 'dnd', 'offline'] as PresenceStatus[]).map((st) => {
                  const count = stats[st];
                  const pct = stats.totalUsers > 0 ? Math.round((count / stats.totalUsers) * 100) : 0;
                  return (
                    <div key={st} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5 text-[#CBD5E1]">
                        <span className={`w-2.5 h-2.5 rounded-full ${STATUS_META[st].dot}`} />
                        <span>{STATUS_META[st].label}</span>
                      </div>
                      <div className="font-mono-tabular">
                        <span className="text-white font-semibold">{count}</span>
                        <span className="text-[#64748B] ml-2">{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-white/[0.07] space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#9BA8BC]">Discoverable Profiles</span>
                <span className="font-mono-tabular font-semibold text-[#00D4FF]">
                  {stats.discoverable} / {stats.totalUsers}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#9BA8BC]">Total Server Seats</span>
                <span className="font-mono-tabular font-semibold text-white">
                  {stats.totalMemberships}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Directory & Moderation Section */}
        <section id="admin-directory" className="scroll-mt-20 rounded-2xl bg-[#090E16]/95 border border-white/[0.08] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/[0.07] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="inline-flex p-1 rounded-xl bg-[#05080D] border border-white/[0.07] self-start overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => {
                  setTab('users');
                  setSearch('');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'users' ? 'bg-[#111A27] text-white shadow-sm' : 'text-[#9BA8BC] hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-[#00D4FF]" />
                <span>Users ({users.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('banned');
                  setSearch('');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'banned' ? 'bg-rose-500/20 text-rose-200 shadow-sm' : 'text-[#9BA8BC] hover:text-white'
                }`}
              >
                <Ban className="w-3.5 h-3.5 text-rose-400" />
                <span>Banned ({bannedUsers.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('servers');
                  setSearch('');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'servers' ? 'bg-[#111A27] text-white shadow-sm' : 'text-[#9BA8BC] hover:text-white'
                }`}
              >
                <Server className="w-3.5 h-3.5 text-[#00D4FF]" />
                <span>Servers ({servers.length})</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    tab === 'servers'
                      ? 'Search server, code, owner...'
                      : 'Search name, Gmail, handle, UID...'
                  }
                  className="w-full sm:w-64 pl-9 pr-3 py-2 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-xs text-white placeholder:text-[#64748B]"
                />
              </div>

              {tab === 'users' && (
                <div className="flex items-center gap-1 overflow-x-auto">
                  {(['all', 'gmail', 'online', 'offline', 'banned', 'premium'] as UserFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setUserFilter(f)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold capitalize border transition-colors whitespace-nowrap cursor-pointer ${
                        userFilter === f
                          ? f === 'banned'
                            ? 'bg-rose-500/20 border-rose-500/40 text-rose-200'
                            : 'bg-[#0A84FF]/20 border-[#00D4FF]/40 text-white'
                          : 'bg-transparent border-white/[0.08] text-[#9BA8BC] hover:text-white'
                      }`}
                    >
                      {f === 'premium' ? 'Plus' : f === 'gmail' ? 'Gmail' : f}
                    </button>
                  ))}
                </div>
              )}

              {tab === 'servers' && (
                <div className="flex items-center gap-1">
                  {(['all', 'public', 'private'] as ServerFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setServerFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold capitalize border transition-colors whitespace-nowrap cursor-pointer ${
                        serverFilter === f
                          ? 'bg-[#0A84FF]/20 border-[#00D4FF]/40 text-white'
                          : 'bg-transparent border-white/[0.08] text-[#9BA8BC] hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-[#9BA8BC]">Loading live XELI TALK records...</div>
          ) : tab === 'users' ? (
            filteredUsers.length === 0 ? (
              <div className="p-12 text-center text-sm text-[#64748B]">No users match your search.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-[11px] font-semibold uppercase tracking-wider text-[#64748B] bg-[#060A11]">
                      <th className="py-3 px-5">User &amp; Gmail</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Servers</th>
                      <th className="py-3 px-4">Joined</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {filteredUsers.map((u) => {
                      const st = STATUS_META[u.status] || STATUS_META.offline;
                      const srvList = userServersMap.get(u.uid) || [];
                      const isSelf = u.uid === adminUid;
                      return (
                        <tr
                          key={u.uid}
                          onClick={() => setSelectedUser(u)}
                          className={`transition-colors cursor-pointer ${
                            u.isBanned ? 'bg-rose-950/20 hover:bg-rose-950/30' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3 min-w-[240px]">
                              <Avatar
                                name={u.displayName}
                                preset={u.avatarPreset}
                                photoURL={u.photoURL}
                                size="sm"
                                status={u.status}
                                showStatus
                                isPremium={u.isPremium}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-sm font-semibold text-white truncate">
                                    {u.displayName}
                                  </span>
                                  <span className="text-[11px] text-[#64748B] font-mono-tabular">
                                    #{u.tag}
                                  </span>
                                  {u.isPremium && <Crown className="w-3.5 h-3.5 text-[#F5C451] shrink-0" />}
                                  {isSelf && (
                                    <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#F5C451]/15 text-[#F5C451] border border-[#F5C451]/30">
                                      You
                                    </span>
                                  )}
                                  {u.isBanned && (
                                    <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                                      Banned
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <Mail className="w-3 h-3 text-[#00D4FF] shrink-0" />
                                  <span className="text-xs text-[#CBD5E1] truncate">
                                    {u.email || 'No email recorded'}
                                  </span>
                                  {isGmail(u.email) && (
                                    <span className="text-[9px] font-bold uppercase px-1.5 py-0.2 rounded bg-[#0A84FF]/15 text-[#7DD3FC] border border-[#0A84FF]/30 shrink-0">
                                      Gmail
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${st.bg} ${st.text}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                              {st.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono-tabular text-[#CBD5E1] whitespace-nowrap">
                            {srvList.length}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#9BA8BC] whitespace-nowrap">
                            {formatDate(u.createdAt)}
                          </td>
                          <td
                            className="py-3.5 px-5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              {u.email && (
                                <button
                                  type="button"
                                  onClick={() => copyText(u.email, `mail-${u.uid}`)}
                                  className="px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/[0.08] text-[10px] font-semibold text-[#9BA8BC] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                  title="Copy email"
                                >
                                  {copiedId === `mail-${u.uid}` ? (
                                    <Check className="w-3 h-3 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  <span>Email</span>
                                </button>
                              )}

                              {!isSelf && (
                                u.isBanned ? (
                                  <button
                                    type="button"
                                    disabled={busyAction === `unban-${u.uid}`}
                                    onClick={() => handleUnban(u.uid, u.displayName)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-semibold text-emerald-300 inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    <span>Unban</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBanTarget(u);
                                      setBanReason('');
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-[11px] font-semibold text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>Ban</span>
                                  </button>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : tab === 'banned' ? (
            filteredBanned.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <ShieldCheck className="w-8 h-8 text-emerald-400 mx-auto opacity-80" />
                <p className="text-sm font-semibold text-white">No banned accounts</p>
                <p className="text-xs text-[#64748B]">Anyone you ban from the Users tab will appear here.</p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {filteredBanned.map((b) => (
                  <div
                    key={b.uid}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                        <span className="text-sm font-bold text-white">{b.displayName}</span>
                        {b.email && (
                          <span className="text-xs text-[#00D4FF] font-mono-tabular">{b.email}</span>
                        )}
                      </div>
                      <p className="text-xs text-rose-200/90 mt-1">Reason: {b.reason}</p>
                      <p className="text-[11px] text-[#64748B] mt-1">
                        Banned {formatDateTime(b.bannedAt)} · UID: {b.uid}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction === `unban-${b.uid}`}
                      onClick={() => handleUnban(b.uid, b.displayName)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-semibold text-emerald-300 inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Unban Account</span>
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : filteredServers.length === 0 ? (
            <div className="p-12 text-center text-sm text-[#64748B]">No servers match your search.</div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {filteredServers.map((srv) => {
                const expanded = expandedServerId === srv.id;
                return (
                  <div key={srv.id} className="p-4 sm:p-5 hover:bg-white/[0.02] transition-colors">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <ServerIcon
                          name={srv.name}
                          preset={srv.iconPreset}
                          color={srv.iconColor}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                              {srv.name}
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                                srv.isPublic
                                  ? 'bg-[#00D4FF]/12 text-[#00D4FF] border-[#00D4FF]/30'
                                  : 'bg-white/[0.06] text-[#9BA8BC] border-white/10'
                              }`}
                            >
                              {srv.isPublic ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                              {srv.isPublic ? 'Public' : 'Private'}
                            </span>
                          </div>
                          <p className="text-xs text-[#9BA8BC] mt-1 line-clamp-1">
                            {srv.description || 'No description'}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] text-[#64748B]">
                            <span>
                              Owner: <strong className="text-[#CBD5E1]">{srv.ownerName}</strong>
                            </span>
                            <span>Created {formatDate(srv.createdAt)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="px-3 py-1.5 rounded-xl bg-[#05080D] border border-white/[0.08] text-xs font-mono-tabular text-white inline-flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#00D4FF]" />
                          <span>{srv.memberCount}</span>
                        </div>
                        <div className="px-3 py-1.5 rounded-xl bg-[#05080D] border border-white/[0.08] text-xs font-mono-tabular text-white inline-flex items-center gap-1.5">
                          <Hash className="w-3.5 h-3.5 text-[#0A84FF]" />
                          <span>{srv.channelCount}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(srv.inviteCode, `inv-${srv.id}`)}
                          className="px-3 py-1.5 rounded-xl bg-[#05080D] hover:bg-[#111A27] border border-white/10 text-xs font-mono-tabular text-[#00D4FF] inline-flex items-center gap-1.5 cursor-pointer"
                          title="Copy invite code"
                        >
                          {copiedId === `inv-${srv.id}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{srv.inviteCode}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedServerId(expanded ? null : srv.id)}
                          className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Members</span>
                          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteServerTarget(srv)}
                          className="p-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 cursor-pointer"
                          title="Delete server"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="mt-4 pt-4 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {srv.members.map((m) => (
                          <div
                            key={m.uid}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#05080D] border border-white/[0.07]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Avatar
                                name={m.displayName}
                                preset={m.avatarPreset}
                                photoURL={m.photoURL}
                                size="xs"
                                status={m.status}
                                showStatus
                                isPremium={m.isPremium}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-white truncate">{m.displayName}</div>
                                <div className="text-[10px] text-[#64748B] font-mono-tabular">#{m.tag}</div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold capitalize ${
                                  ROLE_BADGE[m.role] || ROLE_BADGE.member
                                }`}
                              >
                                {m.role}
                              </span>
                              {m.role !== 'owner' && (
                                <button
                                  type="button"
                                  disabled={busyAction === `kick-${srv.id}-${m.uid}`}
                                  onClick={() => handleKickMember(srv.id, srv.name, m.uid, m.displayName)}
                                  className="p-1 rounded-md bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 disabled:opacity-50 cursor-pointer"
                                  title={`Kick ${m.displayName} from ${srv.name}`}
                                >
                                  <UserMinus className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* User Detail Inspector Modal */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#090E16] border border-white/15 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 bg-gradient-to-r from-[#0A84FF]/15 via-[#090E16] to-[#00D4FF]/10 border-b border-white/[0.08] flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <Avatar
                  name={selectedUser.displayName}
                  preset={selectedUser.avatarPreset}
                  photoURL={selectedUser.photoURL}
                  size="lg"
                  status={selectedUser.status}
                  showStatus
                  isPremium={selectedUser.isPremium}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-lg font-bold text-white truncate">
                      {selectedUser.displayName}
                    </h3>
                    {selectedUser.isPremium && <Crown className="w-4 h-4 text-[#F5C451] shrink-0" />}
                    {selectedUser.isBanned && (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                        Banned
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono-tabular text-[#00D4FF]">{selectedUser.handle}</p>
                  <p className="text-xs text-[#CBD5E1] mt-1 break-all">{selectedUser.email || 'No email recorded'}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="p-1.5 rounded-lg text-[#9BA8BC] hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {selectedUser.isBanned && (
                <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-200">
                  <span className="font-bold block mb-0.5">Account Banned</span>
                  <span>Reason: {selectedUser.banReason || 'Violated community guidelines'}</span>
                  <span className="block text-[10px] text-rose-300/80 mt-1">
                    {formatDateTime(selectedUser.bannedAt)}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#05080D] border border-white/[0.07]">
                  <span className="text-[10px] uppercase tracking-wider text-[#64748B] block mb-1">Email Provider</span>
                  <span className="text-white font-semibold">
                    {selectedUser.email ? (isGmail(selectedUser.email) ? 'Gmail (Google)' : 'Other Email') : 'Unknown'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#05080D] border border-white/[0.07]">
                  <span className="text-[10px] uppercase tracking-wider text-[#64748B] block mb-1">Account UID</span>
                  <button
                    type="button"
                    onClick={() => copyText(selectedUser.uid, 'modal-uid')}
                    className="inline-flex items-center gap-1.5 text-[#00D4FF] font-mono-tabular hover:underline cursor-pointer"
                  >
                    <span>{selectedUser.uid.slice(0, 14)}...</span>
                    {copiedId === 'modal-uid' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <div className="p-3 rounded-xl bg-[#05080D] border border-white/[0.07]">
                  <span className="text-[10px] uppercase tracking-wider text-[#64748B] block mb-1">Joined</span>
                  <span className="text-white">{formatDateTime(selectedUser.createdAt)}</span>
                </div>
                <div className="p-3 rounded-xl bg-[#05080D] border border-white/[0.07]">
                  <span className="text-[10px] uppercase tracking-wider text-[#64748B] block mb-1">Last Updated</span>
                  <span className="text-white">{formatDateTime(selectedUser.updatedAt)}</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#05080D] border border-white/[0.07]">
                <span className="text-[10px] uppercase tracking-wider text-[#64748B] block mb-1">Bio</span>
                <p className="text-[#CBD5E1] leading-relaxed">{selectedUser.bio || 'No bio set.'}</p>
              </div>

              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#64748B] block mb-2">
                  Joined Servers ({(userServersMap.get(selectedUser.uid) || []).length})
                </span>
                {(userServersMap.get(selectedUser.uid) || []).length === 0 ? (
                  <p className="text-[#64748B]">Not a member of any server yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(userServersMap.get(selectedUser.uid) || []).map((s) => (
                      <div
                        key={s.id}
                        className="px-2.5 py-1.5 rounded-lg bg-[#05080D] border border-white/[0.08] inline-flex items-center gap-2"
                      >
                        <span className="text-white font-semibold">{s.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] capitalize ${
                            ROLE_BADGE[s.role] || ROLE_BADGE.member
                          }`}
                        >
                          {s.role}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Owner Power Actions */}
              <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  disabled={busyAction === `plus-${selectedUser.uid}`}
                  onClick={() => handleTogglePremium(selectedUser)}
                  className="px-3.5 py-2 rounded-xl bg-[#F5C451]/15 hover:bg-[#F5C451]/25 border border-[#F5C451]/35 text-[#F5C451] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>{selectedUser.isPremium ? 'Remove Xeli Plus' : 'Grant Xeli Plus'}</span>
                </button>

                {selectedUser.uid !== adminUid && (
                  selectedUser.isBanned ? (
                    <button
                      type="button"
                      disabled={busyAction === `unban-${selectedUser.uid}`}
                      onClick={() => handleUnban(selectedUser.uid, selectedUser.displayName)}
                      className="px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>Unban Account</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setBanTarget(selectedUser);
                        setBanReason('');
                      }}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Ban className="w-4 h-4" />
                      <span>Ban Account</span>
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ban Confirmation Modal */}
      {banTarget && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setBanTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#090E16] border border-rose-500/35 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <Ban className="w-5 h-5 text-rose-400" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-white">
                  Ban {banTarget.displayName}?
                </h3>
                <p className="text-xs text-[#9BA8BC] mt-0.5 break-all">
                  {banTarget.email || banTarget.uid}
                </p>
              </div>
            </div>

            <p className="text-xs text-[#CBD5E1] leading-relaxed">
              They will be immediately locked out of XELI TALK and blocked by Firebase rules from sending messages, DMs, friend requests, or creating servers until you unban them.
            </p>

            <div>
              <label className="block text-[11px] font-semibold text-[#9BA8BC] mb-1.5">
                Reason (shown to the user)
              </label>
              <textarea
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                rows={3}
                maxLength={280}
                placeholder="e.g. Spamming or violating community rules"
                className="w-full px-3 py-2 rounded-xl bg-[#05080D] border border-white/10 focus:border-rose-400/60 focus:outline-none text-xs text-white placeholder:text-[#64748B] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 text-xs font-semibold text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === `ban-${banTarget.uid}`}
                onClick={handleConfirmBan}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>{busyAction === `ban-${banTarget.uid}` ? 'Banning...' : 'Confirm Ban'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Server Confirmation Modal */}
      {deleteServerTarget && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDeleteServerTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#090E16] border border-rose-500/35 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Delete &ldquo;{deleteServerTarget.name}&rdquo;?
                </h3>
                <p className="text-xs text-[#9BA8BC]">
                  {deleteServerTarget.memberCount} members · {deleteServerTarget.channelCount} channels
                </p>
              </div>
            </div>
            <p className="text-xs text-[#CBD5E1]">
              This permanently removes the server record from XELI TALK.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteServerTarget(null)}
                className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 text-xs font-semibold text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === `delsrv-${deleteServerTarget.id}`}
                onClick={handleConfirmDeleteServer}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Server</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
