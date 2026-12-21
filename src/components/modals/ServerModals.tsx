import React, { useState } from 'react';
import {
  Check,
  Copy,
  Hash,
  LogOut,
  Megaphone,
  Plus,
  Shield,
  Trash2,
  UserMinus,
  Volume2,
} from 'lucide-react';
import type {
  ChannelType,
  MemberRole,
  ServerData,
  ServerMember,
  ServerRole,
} from '../../types';
import { SERVER_ICON_COLORS } from '../../utils/avatars';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';

interface CreateOrJoinServerModalProps {
  open: boolean;
  initialMode?: 'create' | 'join';
  onClose: () => void;
  onCreate: (opts: {
    name: string;
    description: string;
    iconPreset: string;
    iconColor: string;
    isPublic: boolean;
  }) => Promise<void>;
  onJoinByCode: (code: string) => Promise<void>;
}

export const CreateOrJoinServerModal: React.FC<CreateOrJoinServerModalProps> = ({
  open,
  initialMode = 'create',
  onClose,
  onCreate,
  onJoinByCode,
}) => {
  const [mode, setMode] = useState<'create' | 'join'>(initialMode);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [iconColor, setIconColor] = useState(SERVER_ICON_COLORS[0].id);
  const [iconPreset, setIconPreset] = useState('xeli');
  const [isPublic, setIsPublic] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');
    }
  }, [open, initialMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'create') {
        if (name.trim().length < 2) {
          throw new Error('Server name must be at least 2 characters.');
        }
        await onCreate({ name, description, iconPreset, iconColor, isPublic });
        setName('');
        setDescription('');
      } else {
        await onJoinByCode(inviteCode);
        setInviteCode('');
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Create Your Server' : 'Join a Server'}
      subtitle={
        mode === 'create'
          ? 'Launch a new community with channels, roles, and voice rooms.'
          : 'Enter a server invite code to join instantly.'
      }
    >
      <div className="grid grid-cols-2 p-1 bg-[#05080D] rounded-xl border border-white/[0.06] mb-5">
        <button
          type="button"
          onClick={() => {
            setMode('create');
            setError('');
          }}
          className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            mode === 'create' ? 'bg-[#111A27] text-white' : 'text-[#9BA8BC] hover:text-white'
          }`}
        >
          Create Server
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('join');
            setError('');
          }}
          className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            mode === 'join' ? 'bg-[#111A27] text-white' : 'text-[#9BA8BC] hover:text-white'
          }`}
        >
          Join by Invite Code
        </button>
      </div>

      {error && (
        <div className="mb-4 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'create' ? (
          <>
            <div>
              <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Server Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Xeli Community"
                maxLength={50}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is your community about?"
                maxLength={240}
                rows={2}
                className="w-full px-3.5 py-2 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Icon Style</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIconPreset('xeli')}
                    className={`flex-1 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                      iconPreset === 'xeli'
                        ? 'border-[#00D4FF] bg-[#0A84FF]/20 text-white'
                        : 'border-white/10 bg-[#05080D] text-[#9BA8BC]'
                    }`}
                  >
                    X Emblem
                  </button>
                  <button
                    type="button"
                    onClick={() => setIconPreset('initials')}
                    className={`flex-1 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                      iconPreset === 'initials'
                        ? 'border-[#00D4FF] bg-[#0A84FF]/20 text-white'
                        : 'border-white/10 bg-[#05080D] text-[#9BA8BC]'
                    }`}
                  >
                    Initials
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Accent Color</label>
                <div className="flex items-center gap-1.5 pt-1">
                  {SERVER_ICON_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setIconColor(c.id)}
                      title={c.label}
                      className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                        iconColor === c.id ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.id }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#05080D] border border-white/10 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-white">Public Server</p>
                <p className="text-[11px] text-[#9BA8BC]">Allow members to find it in Discover.</p>
              </div>
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="w-4 h-4 accent-[#0A84FF]"
              />
            </label>
          </>
        ) : (
          <div>
            <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Invite Code</label>
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="e.g. XELI2026"
              maxLength={16}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm font-mono-tabular tracking-widest text-white uppercase"
            />
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[#9BA8BC] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#006FE6] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Working...' : mode === 'create' ? 'Create Server' : 'Join Server'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

interface CreateChannelModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (opts: { name: string; topic: string; type: ChannelType }) => Promise<void>;
}

export const CreateChannelModal: React.FC<CreateChannelModalProps> = ({
  open,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [type, setType] = useState<ChannelType>('text');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Channel name is required.');
      return;
    }
    setBusy(true);
    try {
      await onCreate({ name, topic, type });
      setName('');
      setTopic('');
      setType('text');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create channel.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create Channel" maxWidthClass="max-w-md">
      {error && (
        <div className="mb-3 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'text', label: 'Text', icon: Hash },
              { id: 'voice', label: 'Voice', icon: Volume2 },
              { id: 'announcement', label: 'News', icon: Megaphone },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setType(id)}
              className={`flex flex-col items-center gap-1.5 py-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                type === id
                  ? 'border-[#00D4FF] bg-[#0A84FF]/20 text-white'
                  : 'border-white/10 bg-[#05080D] text-[#9BA8BC] hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 text-[#00D4FF]" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Channel Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={type === 'voice' ? 'squad-vc' : 'new-channel'}
            maxLength={40}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Topic (optional)</label>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Describe what belongs here"
            maxLength={160}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[#9BA8BC] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#006FE6] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Creating...' : 'Create Channel'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

interface ServerSettingsModalProps {
  open: boolean;
  server: ServerData | null;
  members: ServerMember[];
  roles: ServerRole[];
  currentUserRole: MemberRole;
  onClose: () => void;
  onCreateRole: (role: Omit<ServerRole, 'id' | 'createdAt'>) => Promise<void>;
  onDeleteRole: (roleId: string) => Promise<void>;
  onUpdateMemberRole: (uid: string, role: MemberRole, title: string, color: string) => Promise<void>;
  onKickMember: (uid: string) => Promise<void>;
  onLeaveServer: () => Promise<void>;
}

export const ServerSettingsModal: React.FC<ServerSettingsModalProps> = ({
  open,
  server,
  members,
  roles,
  currentUserRole,
  onClose,
  onCreateRole,
  onDeleteRole,
  onUpdateMemberRole,
  onKickMember,
  onLeaveServer,
}) => {
  const [tab, setTab] = useState<'overview' | 'roles' | 'members'>('overview');
  const [copied, setCopied] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleColor, setNewRoleColor] = useState('#00D4FF');
  const [canManageChannels, setCanManageChannels] = useState(false);
  const [canDeleteMessages, setCanDeleteMessages] = useState(false);
  const [canShareScreen, setCanShareScreen] = useState(true);

  if (!server) return null;
  const isAdmin = currentUserRole === 'owner' || currentUserRole === 'admin';

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(server.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={server.name}
      subtitle="Server overview, invite code, roles, and member management."
      maxWidthClass="max-w-2xl"
    >
      <div className="flex items-center gap-1 p-1 bg-[#05080D] rounded-xl border border-white/[0.06] mb-5">
        {(['overview', 'roles', 'members'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`flex-1 py-2 text-xs font-semibold rounded-lg capitalize cursor-pointer ${
              tab === t ? 'bg-[#111A27] text-white' : 'text-[#9BA8BC] hover:text-white'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-[#05080D] border border-white/10">
            <p className="text-xs text-[#9BA8BC] mb-2">Invite Code (share with friends to join)</p>
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono-tabular text-lg font-bold tracking-widest text-[#00D4FF]">
                {server.inviteCode}
              </span>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A84FF] hover:bg-[#006FE6] text-white text-xs font-semibold cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#05080D] border border-white/10 text-xs text-[#CBD5E1] space-y-1">
            <p>
              <strong className="text-white">Visibility:</strong>{' '}
              {server.isPublic ? 'Public (Discoverable)' : 'Private (Invite Only)'}
            </p>
            <p>
              <strong className="text-white">Members:</strong>{' '}
              <span className="font-mono-tabular">{members.length}</span>
            </p>
            <p>
              <strong className="text-white">Description:</strong>{' '}
              {server.description || 'No description provided.'}
            </p>
          </div>

          {currentUserRole !== 'owner' && (
            <button
              type="button"
              onClick={async () => {
                await onLeaveServer();
                onClose();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Leave Server
            </button>
          )}
        </div>
      )}

      {tab === 'roles' && (
        <div className="space-y-4">
          <div className="space-y-2">
            {roles.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#05080D] border border-white/[0.08]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Shield className="w-4 h-4 shrink-0" style={{ color: r.color }} />
                  <span className="text-sm font-semibold text-white truncate">{r.name}</span>
                  <span className="text-[11px] text-[#64748B]">
                    {[
                      r.canManageChannels && 'Channels',
                      r.canManageMembers && 'Members',
                      r.canDeleteMessages && 'Moderate',
                      r.canShareScreen && 'Screen Share',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                {isAdmin && r.name !== 'Founder' && (
                  <button
                    type="button"
                    onClick={() => onDeleteRole(r.id)}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    title="Delete role"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {isAdmin && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newRoleName.trim()) return;
                await onCreateRole({
                  name: newRoleName.trim(),
                  color: newRoleColor,
                  position: roles.length,
                  canManageChannels,
                  canManageMembers: false,
                  canManageRoles: false,
                  canSendMessages: true,
                  canDeleteMessages,
                  canJoinVoice: true,
                  canShareScreen,
                });
                setNewRoleName('');
              }}
              className="p-4 rounded-xl bg-[#05080D] border border-white/10 space-y-3"
            >
              <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-[#00D4FF]" /> Create Custom Role
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="Role name (e.g. Creator)"
                  maxLength={32}
                  className="flex-1 px-3 py-2 rounded-lg bg-[#0C121C] border border-white/10 text-xs text-white focus:border-[#00D4FF]/50 focus:outline-none"
                />
                <input
                  type="color"
                  value={newRoleColor}
                  onChange={(e) => setNewRoleColor(e.target.value)}
                  aria-label="Role color"
                  className="w-9 h-9 rounded-lg bg-transparent border border-white/10 cursor-pointer"
                />
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-[#CBD5E1]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canManageChannels}
                    onChange={(e) => setCanManageChannels(e.target.checked)}
                    className="accent-[#0A84FF]"
                  />
                  Manage Channels
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canDeleteMessages}
                    onChange={(e) => setCanDeleteMessages(e.target.checked)}
                    className="accent-[#0A84FF]"
                  />
                  Delete Messages
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canShareScreen}
                    onChange={(e) => setCanShareScreen(e.target.checked)}
                    className="accent-[#0A84FF]"
                  />
                  Screen Share
                </label>
              </div>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#0A84FF] hover:bg-[#006FE6] text-white text-xs font-semibold cursor-pointer"
              >
                Add Role
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'members' && (
        <div className="space-y-2 max-h-80 overflow-y-auto xeli-scroll">
          {members.map((m) => (
            <div
              key={m.uid}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#05080D] border border-white/[0.06]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar name={m.displayName} preset={m.avatarPreset} photoURL={m.photoURL} size="sm" isPremium={m.isPremium} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {m.displayName}{' '}
                    <span className="text-xs text-[#64748B] font-mono-tabular">#{m.tag}</span>
                  </p>
                  <p className="text-[11px] capitalize text-[#00D4FF]">{m.role}</p>
                </div>
              </div>
              {isAdmin && m.role !== 'owner' && (
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={m.role}
                    onChange={(e) => {
                      const nextRole = e.target.value as MemberRole;
                      const color =
                        nextRole === 'admin'
                          ? '#00D4FF'
                          : nextRole === 'moderator'
                            ? '#38BDF8'
                            : '#9BA8BC';
                      onUpdateMemberRole(m.uid, nextRole, nextRole, color);
                    }}
                    className="px-2 py-1 rounded-lg bg-[#111A27] border border-white/10 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    <option value="member">Member</option>
                    <option value="moderator">Moderator</option>
                    <option value="admin">Admin</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => onKickMember(m.uid)}
                    title="Remove member"
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
};
