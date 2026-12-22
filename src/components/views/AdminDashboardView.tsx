import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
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
  Users,
  X,
} from 'lucide-react';
import { parseFriendlyFirebaseError } from '../../firebase/errors';
import { fetchAdminDashboardData } from '../../firebase/service';
import type { AdminServerSummary, AdminUserRecord, PresenceStatus } from '../../types';
import { Avatar } from '../common/Avatar';
import { ServerIcon } from '../common/ServerIcon';
import { XeliLogo } from '../common/XeliLogo';

interface AdminDashboardViewProps {
  isAuthorized: boolean;
  onBack: () => void;
}

type AdminTab = 'users' | 'servers';
type UserFilter = 'all' | 'online' | 'offline' | 'premium';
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
  onBack,
}) => {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [servers, setServers] = useState<AdminServerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [tab, setTab] = useState<AdminTab>('users');
  const [search, setSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [serverFilter, setServerFilter] = useState<ServerFilter>('all');
  const [expandedServerId, setExpandedServerId] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
      setLastUpdated(res.fetchedAt);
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
    const publicServers = servers.filter((s) => s.isPublic).length;
    const totalChannels = servers.reduce((sum, s) => sum + s.channelCount, 0);
    const totalMemberships = servers.reduce((sum, s) => sum + s.memberCount, 0);

    // Build 14-day sign-up series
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
      totalServers: servers.length,
      publicServers,
      totalChannels,
      totalMemberships,
      days,
      maxDaily,
    };
  }, [users, servers]);

  // Map user UID -> list of servers they joined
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
      if (userFilter === 'online' && u.status === 'offline') return false;
      if (userFilter === 'offline' && u.status !== 'offline') return false;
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
    const headers = ['UID', 'Display Name', 'Handle', 'Email', 'Status', 'Xeli Plus', 'Discoverable', 'Joined Date'];
    const rows = filteredUsers.map((u) => [
      csvCell(u.uid),
      csvCell(u.displayName),
      csvCell(u.handle),
      csvCell(u.email),
      csvCell(u.status),
      csvCell(u.isPremium ? 'Yes' : 'No'),
      csvCell(u.isDiscoverable ? 'Yes' : 'No'),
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
    return (
      <div className="min-h-screen w-screen bg-[#05080D] text-[#F5F8FC] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#090E16] border border-white/10 p-8 text-center shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center mb-4">
            <Shield className="w-7 h-7 text-rose-400" />
          </div>
          <h1 className="font-display text-xl font-bold text-white mb-2">Owner Access Required</h1>
          <p className="text-sm text-[#9BA8BC] mb-6">
            This analytics dashboard is restricted strictly to the verified XELI TALK owner account.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#0073E6] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to XELI TALK</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-screen bg-[#05080D] text-[#F5F8FC] flex flex-col overflow-x-hidden">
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
                Live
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

      {/* Main Scrollable Content */}
      <main className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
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

        {/* 4 KPI Stat Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-[#090E16]/95 border border-white/[0.08] p-5 hover:border-[#00D4FF]/30 transition-colors">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#9BA8BC]">
                Registered Users
              </span>
              <div className="w-9 h-9 rounded-xl bg-[#0A84FF]/15 border border-[#0A84FF]/30 flex items-center justify-center">
                <Users className="w-4 h-4 text-[#00D4FF]" />
              </div>
            </div>
            <div className="font-display text-3xl font-extrabold text-white font-mono-tabular">
              {loading ? '—' : stats.totalUsers}
            </div>
            <p className="text-xs text-[#64748B] mt-1.5">
              <span className="text-emerald-400 font-semibold">+{stats.newLast7d}</span> joined in last 7 days
            </p>
          </div>

          <div className="rounded-2xl bg-[#090E16]/95 border border-white/[0.08] p-5 hover:border-emerald-500/30 transition-colors">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#9BA8BC]">
                Active Right Now
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                <Activity className="w-4 h-4 text-emerald-400" />
              </div>
            </div>
            <div className="font-display text-3xl font-extrabold text-white font-mono-tabular">
              {loading ? '—' : stats.active}
            </div>
            <p className="text-xs text-[#64748B] mt-1.5">
              {stats.online} online · {stats.idle} idle · {stats.dnd} dnd
            </p>
          </div>

          <div className="rounded-2xl bg-[#090E16]/95 border border-white/[0.08] p-5 hover:border-[#0A84FF]/30 transition-colors">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#9BA8BC]">
                Servers Created
              </span>
              <div className="w-9 h-9 rounded-xl bg-[#00D4FF]/15 border border-[#00D4FF]/30 flex items-center justify-center">
                <Server className="w-4 h-4 text-[#00D4FF]" />
              </div>
            </div>
            <div className="font-display text-3xl font-extrabold text-white font-mono-tabular">
              {loading ? '—' : stats.totalServers}
            </div>
            <p className="text-xs text-[#64748B] mt-1.5">
              {stats.publicServers} public · {stats.totalChannels} channels total
            </p>
          </div>

          <div className="rounded-2xl bg-[#090E16]/95 border border-white/[0.08] p-5 hover:border-[#F5C451]/35 transition-colors">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#9BA8BC]">
                Xeli Plus Members
              </span>
              <div className="w-9 h-9 rounded-xl bg-[#F5C451]/15 border border-[#F5C451]/30 flex items-center justify-center">
                <Crown className="w-4 h-4 text-[#F5C451]" />
              </div>
            </div>
            <div className="font-display text-3xl font-extrabold text-white font-mono-tabular">
              {loading ? '—' : stats.premium}
            </div>
            <p className="text-xs text-[#64748B] mt-1.5">
              {stats.totalMemberships} total server seats filled
            </p>
          </div>
        </section>

        {/* Analytics Chart + Presence Breakdown */}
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
              <p className="text-xs text-[#64748B] mb-5">Live presence & visibility across all accounts</p>

              {/* Stacked bar */}
              <div className="h-3 w-full rounded-full overflow-hidden bg-white/[0.06] flex mb-5">
                {stats.totalUsers > 0 && (
                  <>
                    <div
                      className="bg-emerald-400 h-full transition-all"
                      style={{ width: `${(stats.online / stats.totalUsers) * 100}%` }}
                      title={`Online: ${stats.online}`}
                    />
                    <div
                      className="bg-amber-400 h-full transition-all"
                      style={{ width: `${(stats.idle / stats.totalUsers) * 100}%` }}
                      title={`Idle: ${stats.idle}`}
                    />
                    <div
                      className="bg-rose-400 h-full transition-all"
                      style={{ width: `${(stats.dnd / stats.totalUsers) * 100}%` }}
                      title={`DND: ${stats.dnd}`}
                    />
                    <div
                      className="bg-slate-600 h-full transition-all"
                      style={{ width: `${(stats.offline / stats.totalUsers) * 100}%` }}
                      title={`Offline: ${stats.offline}`}
                    />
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

            <div className="pt-4 mt-4 border-t border-white/[0.07] flex items-center justify-between text-xs">
              <span className="text-[#9BA8BC]">Discoverable Profiles</span>
              <span className="font-mono-tabular font-semibold text-[#00D4FF]">
                {stats.discoverable} / {stats.totalUsers}
              </span>
            </div>
          </div>
        </section>

        {/* Directory Section */}
        <section className="rounded-2xl bg-[#090E16]/95 border border-white/[0.08] overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 sm:p-5 border-b border-white/[0.07] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="inline-flex p-1 rounded-xl bg-[#05080D] border border-white/[0.07] self-start">
              <button
                type="button"
                onClick={() => {
                  setTab('users');
                  setSearch('');
                }}
                className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                  tab === 'users'
                    ? 'bg-[#111A27] text-white shadow-sm'
                    : 'text-[#9BA8BC] hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-[#00D4FF]" />
                <span>Users ({users.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('servers');
                  setSearch('');
                }}
                className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                  tab === 'servers'
                    ? 'bg-[#111A27] text-white shadow-sm'
                    : 'text-[#9BA8BC] hover:text-white'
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
                  placeholder={tab === 'users' ? 'Search name, email, handle...' : 'Search server, code, owner...'}
                  className="w-full sm:w-64 pl-9 pr-3 py-2 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-xs text-white placeholder:text-[#64748B]"
                />
              </div>

              {tab === 'users' ? (
                <div className="flex items-center gap-1 overflow-x-auto">
                  {(['all', 'online', 'offline', 'premium'] as UserFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setUserFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold capitalize border transition-colors whitespace-nowrap cursor-pointer ${
                        userFilter === f
                          ? 'bg-[#0A84FF]/20 border-[#00D4FF]/40 text-white'
                          : 'bg-transparent border-white/[0.08] text-[#9BA8BC] hover:text-white'
                      }`}
                    >
                      {f === 'premium' ? 'Plus' : f}
                    </button>
                  ))}
                </div>
              ) : (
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
                      <th className="py-3 px-5">User</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Servers</th>
                      <th className="py-3 px-4">Joined</th>
                      <th className="py-3 px-5 text-right">UID</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {filteredUsers.map((u) => {
                      const st = STATUS_META[u.status] || STATUS_META.offline;
                      const srvList = userServersMap.get(u.uid) || [];
                      return (
                        <tr
                          key={u.uid}
                          onClick={() => setSelectedUser(u)}
                          className="hover:bg-white/[0.03] transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3 min-w-[200px]">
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
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-semibold text-white truncate">
                                    {u.displayName}
                                  </span>
                                  {u.isPremium && <Crown className="w-3.5 h-3.5 text-[#F5C451] shrink-0" />}
                                </div>
                                <div className="text-[11px] text-[#64748B] font-mono-tabular truncate">
                                  {u.handle}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#CBD5E1] whitespace-nowrap">
                            {u.email ? (
                              <span className="inline-flex items-center gap-1.5">
                                <Mail className="w-3.5 h-3.5 text-[#64748B]" />
                                {u.email}
                              </span>
                            ) : (
                              <span className="text-[#64748B]">—</span>
                            )}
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
                            <button
                              type="button"
                              onClick={() => copyText(u.uid, `uid-${u.uid}`)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/[0.08] text-[10px] font-mono-tabular text-[#9BA8BC] hover:text-white cursor-pointer"
                            >
                              {copiedId === `uid-${u.uid}` ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{u.uid.slice(0, 8)}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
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

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
                      </div>
                    </div>

                    {expanded && (
                      <div className="mt-4 pt-4 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {srv.members.map((m) => (
                          <div
                            key={m.uid}
                            className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#05080D] border border-white/[0.07]"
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
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold capitalize shrink-0 ${
                                ROLE_BADGE[m.role] || ROLE_BADGE.member
                              }`}
                            >
                              {m.role}
                            </span>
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
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-white truncate">
                      {selectedUser.displayName}
                    </h3>
                    {selectedUser.isPremium && <Crown className="w-4 h-4 text-[#F5C451] shrink-0" />}
                  </div>
                  <p className="text-xs font-mono-tabular text-[#00D4FF]">{selectedUser.handle}</p>
                  {selectedUser.customStatus && (
                    <p className="text-xs text-[#9BA8BC] mt-1 truncate">{selectedUser.customStatus}</p>
                  )}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#05080D] border border-white/[0.07]">
                  <span className="text-[10px] uppercase tracking-wider text-[#64748B] block mb-1">Email</span>
                  <span className="text-white font-medium break-all">{selectedUser.email || 'Not stored'}</span>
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
