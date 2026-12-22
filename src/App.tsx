import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Bell,
  ChevronDown,
  Compass,
  Crown,
  Hash,
  Headphones,
  HeadphoneOff,
  Home,
  Loader2,
  Megaphone,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  Pin,
  Plus,
  Search,
  Settings,
  Shield,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { auth, testFirestoreConnection } from './firebase/config';
import { parseFriendlyFirebaseError } from './firebase/errors';
import {
  acceptFriendRequest,
  createChannel,
  createServerRole,
  createServerWithDefaults,
  deleteChannel,
  deleteMessage,
  deleteNotification,
  deleteServerRole,
  editMessage,
  ensureDMThread,
  ensureUserProfile,
  joinServerByInviteCode,
  joinServerDirect,
  kickMember,
  leaveServer,
  markNotificationRead,
  removeFriendship,
  sendChannelMessage,
  sendDMMessage,
  sendFriendRequest,
  subscribeChannelMessages,
  subscribeDMMessages,
  subscribeDMThreads,
  subscribeFriendships,
  subscribeMyBanStatus,
  subscribeNotifications,
  subscribeServer,
  subscribeServerChannels,
  subscribeServerMembers,
  subscribeServerRoles,
  subscribeUserProfile,
  subscribeUserServers,
  syncMemberPresence,
  toggleMessagePin,
  toggleMessageReaction,
  updateMemberRole,
  updateUserPrivateSettings,
  updateUserProfile,
  uploadChatAttachment,
} from './firebase/service';
import {
  OWNER_ADMIN_EMAIL,
  type ActiveNavSection,
  type BannedUserRecord,
  type Channel,
  type ChannelType,
  type DirectMessageThread,
  type Friendship,
  type MemberRole,
  type Message,
  type NotificationItem,
  type ServerData,
  type ServerMember,
  type ServerMembershipIndex,
  type ServerRole,
  type UserPrivate,
  type UserProfile,
} from './types';
import { AuthScreen } from './components/auth/AuthScreen';
import { MessagePane } from './components/chat/MessagePane';
import { Avatar } from './components/common/Avatar';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { PWAInstallButton } from './components/common/PWAInstallButton';
import { ServerIcon } from './components/common/ServerIcon';
import { XeliLogo } from './components/common/XeliLogo';
import { MemberPanel } from './components/layout/MemberPanel';
import { NotificationsDrawer } from './components/layout/NotificationsDrawer';
import { MemberProfileModal } from './components/modals/MemberProfileModal';
import {
  CreateChannelModal,
  CreateOrJoinServerModal,
  ServerSettingsModal,
} from './components/modals/ServerModals';
import { UserSettingsModal } from './components/modals/UserSettingsModal';
import { AdminDashboardView } from './components/views/AdminDashboardView';
import { DiscoverServersView } from './components/views/DiscoverServersView';
import { FriendsView } from './components/views/FriendsView';
import { XeliPlusView } from './components/views/XeliPlusView';
import { VoiceRoomView } from './components/voice/VoiceRoomView';
import { useWebRTCVoice } from './hooks/useWebRTCVoice';

function XeliTalkShell() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateData, setPrivateData] = useState<UserPrivate | null>(null);
  const [myBan, setMyBan] = useState<BannedUserRecord | null>(null);
  const [bootError, setBootError] = useState('');

  // Navigation state
  const [navSection, setNavSection] = useState<ActiveNavSection>(() =>
    window.location.hash === '#admin' ? 'admin' : 'home'
  );
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [selectedDmId, setSelectedDmId] = useState<string | null>(null);

  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === '#admin') {
        setSelectedServerId(null);
        setSelectedDmId(null);
        setNavSection('admin');
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Realtime collections
  const [joinedServers, setJoinedServers] = useState<ServerMembershipIndex[]>([]);
  const [activeServer, setActiveServer] = useState<ServerData | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [members, setMembers] = useState<ServerMember[]>([]);
  const [roles, setRoles] = useState<ServerRole[]>([]);
  const [channelMessages, setChannelMessages] = useState<Message[]>([]);
  const [dmThreads, setDmThreads] = useState<DirectMessageThread[]>([]);
  const [dmMessages, setDmMessages] = useState<Message[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // UI controls & modals
  const [searchQuery, setSearchQuery] = useState('');
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);
  const [showMemberPanel, setShowMemberPanel] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showServerModal, setShowServerModal] = useState(false);
  const [serverModalMode, setServerModalMode] = useState<'create' | 'join'>('create');
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [showServerSettings, setShowServerSettings] = useState(false);
  const [showUserSettings, setShowUserSettings] = useState(false);
  const [inspectMember, setInspectMember] = useState<ServerMember | null>(null);
  const [toast, setToast] = useState<{ text: string; kind: 'info' | 'error' } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [textCollapsed, setTextCollapsed] = useState(false);
  const [voiceCollapsed, setVoiceCollapsed] = useState(false);

  const voice = useWebRTCVoice(profile);

  const showToast = (text: string, kind: 'info' | 'error' = 'info') => {
    setToast({ text, kind });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  };

  // Boot check & auth subscription
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setBootError('');
      if (!user) {
        setProfile(null);
        setPrivateData(null);
        setJoinedServers([]);
        setSelectedServerId(null);
        setSelectedChannelId(null);
        setSelectedDmId(null);
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        // Still allow viewing the shell with a verification banner
        setProfile({
          uid: user.uid,
          displayName: user.displayName || user.email?.split('@')[0] || 'XeliUser',
          tag: '0000',
          handle: `${(user.displayName || 'user').toLowerCase()}#0000`,
          avatarPreset: 'xeli-blue',
          photoURL: user.photoURL || '',
          bio: '',
          status: 'online',
          customStatus: '',
          isPremium: false,
          isDiscoverable: false,
        });
        setAuthReady(true);
        return;
      }

      try {
        const res = await ensureUserProfile(
          user.uid,
          user.displayName || '',
          user.email || '',
          user.photoURL || ''
        );
        setProfile(res.profile);
        setPrivateData(res.privateData);
      } catch (err) {
        setBootError(parseFriendlyFirebaseError(err));
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const uid = firebaseUser?.uid;
  const isVerified = Boolean(firebaseUser?.emailVerified);

  // User-scoped live subscriptions
  useEffect(() => {
    if (!uid) {
      setMyBan(null);
      return;
    }
    const unsubBan = subscribeMyBanStatus(uid, setMyBan);
    return () => unsubBan();
  }, [uid]);

  useEffect(() => {
    if (!uid || !isVerified || myBan) return;
    const unsubProfile = subscribeUserProfile(uid, (p) => {
      if (p) setProfile(p);
    });
    const unsubServers = subscribeUserServers(uid, (list) => {
      setJoinedServers(list);
    });
    const unsubDMs = subscribeDMThreads(uid, setDmThreads);
    const unsubFriends = subscribeFriendships(uid, setFriendships);
    const unsubNotifs = subscribeNotifications(uid, setNotifications);
    return () => {
      unsubProfile();
      unsubServers();
      unsubDMs();
      unsubFriends();
      unsubNotifs();
    };
  }, [uid, isVerified, myBan]);

  // Active server live subscriptions
  useEffect(() => {
    if (!uid || !isVerified || !selectedServerId) {
      setActiveServer(null);
      setChannels([]);
      setMembers([]);
      setRoles([]);
      return;
    }
    const unsubSrv = subscribeServer(selectedServerId, setActiveServer);
    const unsubCh = subscribeServerChannels(selectedServerId, (list) => {
      setChannels(list);
      setSelectedChannelId((curr) =>
        curr && list.some((c) => c.id === curr) ? curr : list[0]?.id ?? null
      );
    });
    const unsubMem = subscribeServerMembers(selectedServerId, setMembers);
    const unsubRoles = subscribeServerRoles(selectedServerId, setRoles);
    return () => {
      unsubSrv();
      unsubCh();
      unsubMem();
      unsubRoles();
    };
  }, [uid, isVerified, selectedServerId]);

  // Active channel messages
  useEffect(() => {
    if (!uid || !isVerified || !selectedServerId || !selectedChannelId) {
      setChannelMessages([]);
      return;
    }
    const ch = channels.find((c) => c.id === selectedChannelId);
    if (!ch || ch.type === 'voice') {
      setChannelMessages([]);
      return;
    }
    return subscribeChannelMessages(selectedServerId, selectedChannelId, setChannelMessages);
  }, [uid, isVerified, selectedServerId, selectedChannelId, channels]);

  // Active DM messages
  useEffect(() => {
    if (!uid || !isVerified || !selectedDmId) {
      setDmMessages([]);
      return;
    }
    return subscribeDMMessages(selectedDmId, setDmMessages);
  }, [uid, isVerified, selectedDmId]);

  const currentMember = useMemo(
    () => members.find((m) => m.uid === uid) ?? null,
    [members, uid]
  );
  const currentUserRole: MemberRole = currentMember?.role ?? 'member';
  const isServerAdmin = currentUserRole === 'owner' || currentUserRole === 'admin';
  const canModerate = isServerAdmin || currentUserRole === 'moderator';

  const activeChannel = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) ?? null,
    [channels, selectedChannelId]
  );
  const activeDM = useMemo(
    () => dmThreads.find((d) => d.id === selectedDmId) ?? null,
    [dmThreads, selectedDmId]
  );

  const textChannels = useMemo(
    () => channels.filter((c) => c.type === 'text' || c.type === 'announcement'),
    [channels]
  );
  const voiceChannels = useMemo(() => channels.filter((c) => c.type === 'voice'), [channels]);

  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const pendingFriendCount = friendships.filter(
    (f) => f.status === 'pending' && f.recipientId === uid
  ).length;

  const getDMPeer = (thread: DirectMessageThread) => {
    const peerId = thread.participantIds.find((p) => p !== uid) || uid || '';
    const info = thread.participantProfiles?.[peerId];
    return {
      uid: peerId,
      displayName: info?.displayName || 'XELI User',
      tag: info?.tag || '0000',
      avatarPreset: info?.avatarPreset || 'xeli-blue',
      photoURL: info?.photoURL || '',
      status: info?.status || 'online',
    };
  };

  // Handlers
  const handleSelectHome = () => {
    setNavSection('home');
    setSelectedServerId(null);
    setShowPinnedOnly(false);
    setSearchQuery('');
    setMobileSidebarOpen(false);
  };

  const handleSelectServer = (srvId: string) => {
    setSelectedServerId(srvId);
    setSelectedDmId(null);
    setShowPinnedOnly(false);
    setSearchQuery('');
    setMobileSidebarOpen(false);
  };

  const handleCreateServer = async (opts: {
    name: string;
    description: string;
    iconPreset: string;
    iconColor: string;
    isPublic: boolean;
  }) => {
    if (!profile) return;
    const { serverId, defaultChannelId } = await createServerWithDefaults(profile, opts);
    setSelectedServerId(serverId);
    setSelectedChannelId(defaultChannelId);
    setSelectedDmId(null);
    showToast(`Created server "${opts.name}"`);
  };

  const handleJoinByCode = async (code: string) => {
    if (!profile) return;
    const srvId = await joinServerByInviteCode(profile, code);
    setSelectedServerId(srvId);
    setSelectedDmId(null);
    showToast('Joined server!');
  };

  const handleStartDM = async (peer: {
    uid: string;
    displayName: string;
    tag: string;
    avatarPreset: string;
    photoURL: string;
    status: 'online' | 'idle' | 'dnd' | 'offline';
  }) => {
    if (!profile || peer.uid === profile.uid) return;
    const dmId = await ensureDMThread(profile, peer);
    setSelectedServerId(null);
    setNavSection('home');
    setSelectedDmId(dmId);
    setMobileSidebarOpen(false);
  };

  const handleSendChannelMessage = async (
    content: string,
    opts?: { replyToId?: string; replyToPreview?: string; attachmentFile?: File }
  ) => {
    if (!profile || !selectedServerId || !selectedChannelId) return;
    let attachmentMeta:
      | { url: string; name: string; type: string; size: number }
      | undefined;
    if (opts?.attachmentFile) {
      setUploading(true);
      try {
        attachmentMeta = await uploadChatAttachment(
          `servers/${selectedServerId}/${selectedChannelId}`,
          opts.attachmentFile
        );
      } catch (err) {
        setUploading(false);
        throw new Error(
          err instanceof Error
            ? `File upload failed: ${err.message} (Ensure Firebase Storage is enabled.)`
            : 'File upload failed.'
        );
      } finally {
        setUploading(false);
      }
    }
    await sendChannelMessage(selectedServerId, selectedChannelId, profile, currentUserRole, content, {
      attachmentUrl: attachmentMeta?.url,
      attachmentName: attachmentMeta?.name,
      attachmentType: attachmentMeta?.type,
      attachmentSize: attachmentMeta?.size,
      replyToId: opts?.replyToId,
      replyToPreview: opts?.replyToPreview,
    });
  };

  const handleSendDMMessage = async (
    content: string,
    opts?: { attachmentFile?: File }
  ) => {
    if (!profile || !selectedDmId || !activeDM) return;
    let attachmentMeta:
      | { url: string; name: string; type: string; size: number }
      | undefined;
    if (opts?.attachmentFile) {
      setUploading(true);
      try {
        attachmentMeta = await uploadChatAttachment(`dms/${selectedDmId}`, opts.attachmentFile);
      } catch (err) {
        setUploading(false);
        throw new Error(
          err instanceof Error ? `File upload failed: ${err.message}` : 'File upload failed.'
        );
      } finally {
        setUploading(false);
      }
    }
    const peer = getDMPeer(activeDM);
    await sendDMMessage(selectedDmId, profile, content, peer.uid, {
      attachmentUrl: attachmentMeta?.url,
      attachmentName: attachmentMeta?.name,
      attachmentType: attachmentMeta?.type,
      attachmentSize: attachmentMeta?.size,
    });
  };

  const handleSaveProfile = async (updates: Partial<UserProfile>) => {
    if (!profile) return;
    await updateUserProfile(profile.uid, updates);
    await Promise.all(
      joinedServers.map((s) =>
        syncMemberPresence(s.serverId, profile.uid, {
          displayName: updates.displayName,
          status: updates.status,
          customStatus: updates.customStatus,
          avatarPreset: updates.avatarPreset,
        }).catch(() => {})
      )
    );
    showToast('Profile saved.');
  };

  const handleSavePrivate = async (updates: Partial<UserPrivate>) => {
    if (!profile) return;
    await updateUserPrivateSettings(profile.uid, updates);
    setPrivateData((prev) => (prev ? { ...prev, ...updates } : prev));
  };

  if (!authReady) {
    return (
      <div className="h-screen w-screen bg-[#05080D] flex flex-col items-center justify-center gap-4">
        <XeliLogo size={64} />
        <p className="font-display text-lg font-bold tracking-tight text-white">
          <span className="text-[#00D4FF]">Xeli</span> Talk
        </p>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return <AuthScreen />;
  }

  const isSiteAdmin =
    Boolean(firebaseUser.emailVerified) &&
    firebaseUser.email?.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();

  if (myBan && !isSiteAdmin) {
    return (
      <div className="h-screen w-screen bg-[#05080D] text-[#F5F8FC] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-[#090E16] border border-rose-500/35 p-8 text-center shadow-2xl space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center">
            <Ban className="w-8 h-8 text-rose-400" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-white">Account Suspended</h1>
          <p className="text-sm text-[#9BA8BC]">
            Your XELI TALK account has been banned by the administrator.
          </p>
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200 text-left">
            <span className="font-bold uppercase tracking-wider text-[10px] text-rose-300 block mb-1">
              Reason
            </span>
            {myBan.reason || 'Violated community guidelines'}
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (navSection === 'admin' && !selectedServerId && isSiteAdmin) {
    return (
      <AdminDashboardView
        isAuthorized={true}
        adminEmail={firebaseUser.email || OWNER_ADMIN_EMAIL}
        adminUid={firebaseUser.uid}
        onBack={() => {
          if (window.location.hash === '#admin') {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
          setNavSection('home');
        }}
      />
    );
  }

  const isInServerView = Boolean(selectedServerId && activeServer);
  const isInVoiceChannel = isInServerView && activeChannel?.type === 'voice';

  return (
    <div className="h-screen w-screen flex flex-col bg-[#05080D] text-[#F5F8FC] overflow-hidden">
      {/* Top Window Brand Bar matching reference aesthetic */}
      <header className="h-11 px-3 sm:px-4 bg-[#05080D] border-b border-white/[0.07] flex items-center justify-between gap-4 shrink-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen((v) => !v)}
            className="md:hidden p-1.5 rounded-lg text-[#9BA8BC] hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Toggle navigation"
          >
            <Menu className="w-4 h-4" />
          </button>
          <XeliLogo size={26} />
          <span className="font-display text-base font-extrabold tracking-tight whitespace-nowrap shrink-0">
            <span className="text-[#00D4FF]">Xeli</span>{' '}
            <span className="text-white">Talk</span>
          </span>
        </div>

        <span className="hidden sm:block text-xs text-[#64748B] tracking-wide whitespace-nowrap">
          Connect. Chat. Create.
        </span>

        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setShowUserSettings(true)}
            className="text-xs font-medium text-[#9BA8BC] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            {profile.displayName}
          </button>
        </div>
      </header>

      {/* Email verification gate notice if needed */}
      {!isVerified && (
        <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/30 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Verify your email address ({firebaseUser.email}) to create servers, send messages, and sync data.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await sendEmailVerification(firebaseUser);
                  showToast('Verification email sent!');
                } catch (err) {
                  showToast(parseFriendlyFirebaseError(err), 'error');
                }
              }}
              className="px-2.5 py-1 rounded-md bg-amber-500/25 hover:bg-amber-500/35 text-amber-100 font-semibold cursor-pointer"
            >
              Resend Email
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
            >
              I&apos;ve Verified
            </button>
          </div>
        </div>
      )}

      {bootError && (
        <div className="px-4 py-2 bg-rose-500/15 border-b border-rose-500/30 text-xs text-rose-200 shrink-0">
          {bootError}
        </div>
      )}

      {/* Main 4-pane Desktop Workspace */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Mobile backdrop */}
        {mobileSidebarOpen && (
          <div
            className="fixed inset-0 bg-black/65 z-30 md:hidden"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}

        {/* Rail + Channel Sidebar Wrapper */}
        <div
          className={`fixed md:static inset-y-11 md:inset-y-0 left-0 z-40 flex h-[calc(100%-2.75rem)] md:h-full transition-transform duration-200 ${
            mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
          }`}
        >
          {/* 1. Far-Left Icon Rail */}
          <nav
            aria-label="Primary navigation"
            className="w-[72px] bg-[#05080D] border-r border-white/[0.07] flex flex-col items-center py-3 gap-2 overflow-y-auto xeli-scroll shrink-0"
          >
            {[
              { id: 'home' as const, label: 'Home', icon: Home, badge: 0 },
              { id: 'friends' as const, label: 'Friends', icon: Users, badge: pendingFriendCount },
              { id: 'premium' as const, label: 'Plus', icon: Crown, badge: 0 },
              { id: 'discover' as const, label: 'Servers', icon: Compass, badge: 0 },
            ].map(({ id, label, icon: Icon, badge }) => {
              const active = !selectedServerId && navSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSelectedServerId(null);
                    setSelectedDmId(null);
                    setNavSection(id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`relative w-14 py-2 rounded-2xl flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-gradient-to-b from-[#0A84FF] to-[#00A3FF] text-white shadow-lg shadow-[#0A84FF]/35'
                      : 'text-[#9BA8BC] hover:text-white hover:bg-[#111A27]'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 ${
                      id === 'premium' && !active ? 'text-[#F5C451]' : ''
                    }`}
                  />
                  <span>{label}</span>
                  {badge > 0 && (
                    <span className="absolute top-1 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}

            {isSiteAdmin && (
              <button
                type="button"
                onClick={() => {
                  setSelectedServerId(null);
                  setSelectedDmId(null);
                  setNavSection('admin');
                  setMobileSidebarOpen(false);
                  window.location.hash = 'admin';
                }}
                title="Owner Console — View registered users & server stats"
                className="relative w-14 py-2 rounded-2xl flex flex-col items-center justify-center gap-1 text-[10px] font-semibold bg-[#F5C451]/10 hover:bg-[#F5C451]/20 border border-[#F5C451]/35 text-[#F5C451] transition-all cursor-pointer"
              >
                <Shield className="w-5 h-5" />
                <span>Admin</span>
              </button>
            )}

            <div className="w-8 h-px bg-white/10 my-1" />

            {/* Joined Servers */}
            {joinedServers.map((srv) => (
              <button
                key={srv.serverId}
                type="button"
                onClick={() => handleSelectServer(srv.serverId)}
                title={srv.serverName}
                className="relative group cursor-pointer"
              >
                <ServerIcon
                  name={srv.serverName}
                  preset={srv.iconPreset}
                  color={srv.iconColor}
                  active={selectedServerId === srv.serverId}
                />
              </button>
            ))}

            {/* Create / Join Server Button */}
            <button
              type="button"
              onClick={() => {
                setServerModalMode('create');
                setShowServerModal(true);
              }}
              title="Create or join a server"
              className="w-11 h-11 rounded-2xl bg-[#0C121C] hover:bg-[#0A84FF]/20 border border-dashed border-[#00D4FF]/35 text-[#00D4FF] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>
          </nav>

          {/* 2. Secondary Navigation / Channel Sidebar */}
          <aside className="w-60 bg-[#090E16] border-r border-white/[0.08] flex flex-col shrink-0 h-full">
            {isInServerView && activeServer ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowServerSettings(true)}
                  className="h-14 px-4 flex items-center justify-between gap-2 border-b border-white/[0.07] hover:bg-[#111A27] transition-colors shrink-0 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ServerIcon
                      name={activeServer.name}
                      preset={activeServer.iconPreset}
                      color={activeServer.iconColor}
                      size="sm"
                    />
                    <span className="font-display font-bold text-sm text-white truncate">
                      {activeServer.name}
                    </span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-[#9BA8BC] shrink-0" />
                </button>

                <div className="flex-1 overflow-y-auto xeli-scroll p-3 space-y-5">
                  {/* Text Channels */}
                  <div>
                    <div className="flex items-center justify-between px-1.5 mb-1.5">
                      <button
                        type="button"
                        onClick={() => setTextCollapsed((v) => !v)}
                        className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] hover:text-[#CBD5E1] cursor-pointer"
                      >
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            textCollapsed ? '-rotate-90' : ''
                          }`}
                        />
                        <span>Text Channels</span>
                      </button>
                      {isServerAdmin && (
                        <button
                          type="button"
                          onClick={() => setShowCreateChannel(true)}
                          title="Create channel"
                          className="p-0.5 rounded text-[#64748B] hover:text-[#00D4FF] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {!textCollapsed && (
                      <div className="space-y-0.5">
                        {textChannels.map((ch) => {
                          const active = selectedChannelId === ch.id;
                          const Icon = ch.type === 'announcement' ? Megaphone : Hash;
                          return (
                            <div
                              key={ch.id}
                              className={`group flex items-center justify-between rounded-xl transition-colors ${
                                active
                                  ? 'bg-[#0A84FF]/25 border border-[#00D4FF]/35 text-white'
                                  : 'text-[#9BA8BC] hover:bg-[#111A27] hover:text-white border border-transparent'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedChannelId(ch.id);
                                  setShowPinnedOnly(false);
                                  setMobileSidebarOpen(false);
                                }}
                                className="flex-1 flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium min-w-0 cursor-pointer"
                              >
                                <Icon
                                  className={`w-4 h-4 shrink-0 ${
                                    active ? 'text-[#00D4FF]' : 'text-[#64748B]'
                                  }`}
                                />
                                <span className="truncate">{ch.name}</span>
                              </button>
                              {isServerAdmin && textChannels.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => deleteChannel(activeServer.id, ch.id)}
                                  title="Delete channel"
                                  className="hidden group-hover:flex p-1.5 mr-1 rounded text-[#64748B] hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Voice Channels */}
                  <div>
                    <div className="flex items-center justify-between px-1.5 mb-1.5">
                      <button
                        type="button"
                        onClick={() => setVoiceCollapsed((v) => !v)}
                        className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] hover:text-[#CBD5E1] cursor-pointer"
                      >
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            voiceCollapsed ? '-rotate-90' : ''
                          }`}
                        />
                        <span>Voice Channels</span>
                      </button>
                      {isServerAdmin && (
                        <button
                          type="button"
                          onClick={() => setShowCreateChannel(true)}
                          title="Create voice channel"
                          className="p-0.5 rounded text-[#64748B] hover:text-[#00D4FF] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {!voiceCollapsed && (
                      <div className="space-y-0.5">
                        {voiceChannels.map((ch) => {
                          const isJoinedHere = voice.activeChannelId === ch.id;
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => {
                                setSelectedChannelId(ch.id);
                                voice.joinVoice(activeServer.id, ch.id, ch.name, false);
                                setMobileSidebarOpen(false);
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                                isJoinedHere
                                  ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-300'
                                  : 'text-[#9BA8BC] hover:bg-[#111A27] hover:text-white border border-transparent'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Volume2
                                  className={`w-4 h-4 shrink-0 ${
                                    isJoinedHere ? 'text-emerald-400' : 'text-[#64748B]'
                                  }`}
                                />
                                <span className="truncate">{ch.name}</span>
                              </div>
                              {isJoinedHere && (
                                <span className="text-[10px] font-mono-tabular text-emerald-300 shrink-0">
                                  LIVE
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="h-14 px-4 flex items-center border-b border-white/[0.07] shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setNavSection('discover');
                      setSelectedServerId(null);
                    }}
                    className="w-full py-1.5 px-3 rounded-lg bg-[#05080D] border border-white/[0.08] text-xs text-[#9BA8BC] hover:text-white text-left transition-colors cursor-pointer"
                  >
                    Find or start a conversation
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto xeli-scroll p-3 space-y-5">
                  <div className="space-y-1">
                    {[
                      { id: 'friends' as const, label: 'Friends', icon: Users, badge: pendingFriendCount },
                      { id: 'premium' as const, label: 'Xeli Plus', icon: Crown, badge: 0, gold: true },
                      { id: 'discover' as const, label: 'Discover Servers', icon: Compass, badge: 0 },
                    ].map(({ id, label, icon: Icon, badge, gold }) => {
                      const active = navSection === id && !selectedDmId;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setNavSection(id);
                            setSelectedDmId(null);
                            setMobileSidebarOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#111A27] text-white'
                              : 'text-[#9BA8BC] hover:bg-[#111A27] hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                gold ? 'text-[#F5C451]' : active ? 'text-[#00D4FF]' : 'text-[#64748B]'
                              }`}
                            />
                            <span className="truncate">{label}</span>
                          </div>
                          {badge > 0 && (
                            <span className="text-[11px] font-mono-tabular font-bold text-[#00D4FF]">
                              {badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Direct Messages */}
                  <div>
                    <div className="flex items-center justify-between px-2 mb-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Direct Messages
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setNavSection('friends');
                          setSelectedDmId(null);
                        }}
                        title="Start a new DM"
                        className="text-[#64748B] hover:text-[#00D4FF] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {dmThreads.length === 0 ? (
                      <p className="px-2 text-xs text-[#64748B]">No direct messages yet.</p>
                    ) : (
                      <div className="space-y-0.5">
                        {dmThreads.map((t) => {
                          const peer = getDMPeer(t);
                          const active = selectedDmId === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setSelectedDmId(t.id);
                                setNavSection('home');
                                setMobileSidebarOpen(false);
                              }}
                              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#0A84FF]/20 text-white border border-[#00D4FF]/30'
                                  : 'text-[#9BA8BC] hover:bg-[#111A27] hover:text-white border border-transparent'
                              }`}
                            >
                              <Avatar
                                name={peer.displayName}
                                preset={peer.avatarPreset}
                                photoURL={peer.photoURL}
                                size="xs"
                                status={peer.status}
                                showStatus
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold truncate">{peer.displayName}</p>
                                <p className="text-[10px] text-[#64748B] truncate">
                                  {t.lastMessageText || 'Say hello!'}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Quick Servers section */}
                  <div>
                    <div className="flex items-center justify-between px-2 mb-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Servers
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setServerModalMode('create');
                          setShowServerModal(true);
                        }}
                        title="Create server"
                        className="text-[#64748B] hover:text-[#00D4FF] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {joinedServers.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setServerModalMode('create');
                          setShowServerModal(true);
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-[#0A84FF]/15 hover:bg-[#0A84FF]/25 border border-[#00D4FF]/25 text-xs font-semibold text-[#38BDF8] text-center cursor-pointer"
                      >
                        + Create First Server
                      </button>
                    ) : (
                      <div className="space-y-1">
                        {joinedServers.map((srv) => (
                          <button
                            key={srv.serverId}
                            type="button"
                            onClick={() => handleSelectServer(srv.serverId)}
                            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[#111A27] text-[#CBD5E1] hover:text-white transition-colors cursor-pointer"
                          >
                            <ServerIcon
                              name={srv.serverName}
                              preset={srv.iconPreset}
                              color={srv.iconColor}
                              size="sm"
                            />
                            <span className="text-xs font-semibold truncate">{srv.serverName}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Active Voice Connection Pill */}
            {voice.activeChannelId && (
              <div className="px-3 py-2 bg-[#06121C] border-t border-emerald-500/25 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (voice.activeServerId) {
                      setSelectedServerId(voice.activeServerId);
                      setSelectedChannelId(voice.activeChannelId);
                    }
                  }}
                  className="text-left min-w-0 cursor-pointer"
                >
                  <p className="text-[11px] font-semibold text-emerald-400">Voice Connected</p>
                  <p className="text-[11px] text-[#9BA8BC] truncate">{voice.activeChannelName}</p>
                </button>
                <button
                  type="button"
                  onClick={voice.leaveVoice}
                  className="px-2 py-1 rounded-md bg-rose-500/20 text-rose-300 text-[10px] font-semibold hover:bg-rose-500/30 cursor-pointer"
                >
                  Disconnect
                </button>
              </div>
            )}

            {/* Live Microphone Status & Error Strip */}
            {(voice.micStatus !== 'off' || voice.micError) && (
              <div
                className={`px-3 py-2 border-t flex flex-col gap-1.5 shrink-0 ${
                  voice.micStatus === 'error' || voice.micError
                    ? 'bg-rose-950/50 border-rose-500/30'
                    : voice.micStatus === 'live'
                      ? 'bg-emerald-950/35 border-emerald-500/25'
                      : 'bg-[#08101A] border-white/[0.08]'
                }`}
                role="status"
                aria-live="polite"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {voice.micStatus === 'connecting' ? (
                      <Loader2 className="w-3.5 h-3.5 text-[#00D4FF] animate-spin shrink-0" />
                    ) : voice.micStatus === 'error' || voice.micError ? (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    ) : voice.micStatus === 'live' ? (
                      <Mic className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <MicOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    )}
                    <span
                      className={`text-[11px] font-semibold truncate ${
                        voice.micStatus === 'error' || voice.micError
                          ? 'text-rose-300'
                          : voice.micStatus === 'live'
                            ? 'text-emerald-300'
                            : voice.micStatus === 'connecting'
                              ? 'text-[#00D4FF]'
                              : 'text-[#CBD5E1]'
                      }`}
                    >
                      {voice.micStatus === 'connecting'
                        ? 'Connecting mic...'
                        : voice.micStatus === 'live'
                          ? voice.micLevel > 0.06
                            ? 'Speaking'
                            : 'Mic Live'
                          : voice.micStatus === 'muted'
                            ? 'Mic Muted'
                            : 'Mic Error'}
                    </span>
                  </div>

                  {voice.micStatus === 'live' && (
                    <div
                      className="w-16 h-1.5 rounded-full bg-white/10 overflow-hidden shrink-0"
                      aria-label="Live microphone level"
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0A84FF] via-[#00D4FF] to-emerald-400 transition-all duration-75"
                        style={{ width: `${Math.max(8, Math.round(voice.micLevel * 100))}%` }}
                      />
                    </div>
                  )}

                  {(voice.micStatus === 'error' || voice.micError) && (
                    <button
                      type="button"
                      onClick={voice.clearMediaError}
                      aria-label="Dismiss microphone error"
                      className="p-0.5 rounded text-rose-300 hover:bg-white/10 cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {voice.micError && (
                  <p className="text-[11px] leading-snug text-rose-200/90 break-words">
                    {voice.micError}
                  </p>
                )}
              </div>
            )}

            {/* Bottom User Profile & Audio Controls */}
            <div className="h-[60px] px-2.5 bg-[#060A11] border-t border-white/[0.08] flex items-center justify-between gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowUserSettings(true)}
                className="flex items-center gap-2 min-w-0 flex-1 p-1 rounded-lg hover:bg-white/5 transition-colors text-left cursor-pointer"
              >
                <Avatar
                  name={profile.displayName}
                  preset={profile.avatarPreset}
                  photoURL={profile.photoURL}
                  size="sm"
                  status={profile.status}
                  showStatus
                  isPremium={profile.isPremium}
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{profile.displayName}</p>
                  <p className="text-[10px] text-[#64748B] font-mono-tabular">#{profile.tag}</p>
                </div>
              </button>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={voice.toggleMute}
                  disabled={voice.micStatus === 'connecting'}
                  aria-pressed={voice.micStatus === 'live'}
                  aria-label={
                    voice.micStatus === 'live'
                      ? 'Mute microphone'
                      : voice.micStatus === 'connecting'
                        ? 'Connecting microphone'
                        : 'Enable and unmute microphone'
                  }
                  title={
                    voice.micStatus === 'live'
                      ? 'Mic Live — Click to mute'
                      : voice.micStatus === 'muted'
                        ? 'Mic Muted — Click to unmute'
                        : voice.micStatus === 'connecting'
                          ? 'Connecting microphone...'
                          : voice.micStatus === 'error'
                            ? 'Mic Error — Click to retry'
                            : 'Click to turn on microphone'
                  }
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-70 ${
                    voice.micStatus === 'live'
                      ? 'text-emerald-300 bg-emerald-500/20 ring-1 ring-emerald-400/40'
                      : voice.micStatus === 'muted' || voice.micStatus === 'error'
                        ? 'text-rose-400 bg-rose-500/15'
                        : 'text-[#9BA8BC] hover:text-white hover:bg-white/10'
                  }`}
                >
                  {voice.micStatus === 'connecting' ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#00D4FF]" />
                  ) : voice.micStatus === 'live' ? (
                    <Mic className="w-4 h-4" />
                  ) : voice.micStatus === 'muted' || voice.micStatus === 'error' ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={voice.toggleDeafen}
                  title={voice.deafened ? 'Undeafen' : 'Deafen'}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    voice.deafened
                      ? 'text-rose-400 bg-rose-500/15'
                      : 'text-[#9BA8BC] hover:text-white hover:bg-white/10'
                  }`}
                >
                  {voice.deafened ? (
                    <HeadphoneOff className="w-4 h-4" />
                  ) : (
                    <Headphones className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowUserSettings(true)}
                  title="User Settings"
                  className="p-1.5 rounded-lg text-[#9BA8BC] hover:text-[#00D4FF] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>
            </div>
          </aside>
        </div>

        {/* 3. Main Content Stage */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0C121C]">
          {/* Channel / DM Top Bar (shown when in server chat, voice, or DM) */}
          {(isInServerView || activeDM) && (
            <div className="h-14 px-4 sm:px-6 border-b border-white/[0.08] bg-[#090E16]/80 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {isInServerView && activeChannel ? (
                  <>
                    {activeChannel.type === 'voice' ? (
                      <Volume2 className="w-5 h-5 text-[#00D4FF] shrink-0" />
                    ) : activeChannel.type === 'announcement' ? (
                      <Megaphone className="w-5 h-5 text-[#F5C451] shrink-0" />
                    ) : (
                      <Hash className="w-5 h-5 text-[#9BA8BC] shrink-0" />
                    )}
                    <h1 className="font-display text-base font-bold text-white truncate">
                      {activeChannel.name}
                    </h1>
                    {activeChannel.topic && (
                      <>
                        <span className="hidden lg:inline text-white/15">|</span>
                        <span className="hidden lg:inline text-xs text-[#9BA8BC] truncate max-w-sm">
                          {activeChannel.topic}
                        </span>
                      </>
                    )}
                  </>
                ) : activeDM ? (
                  <>
                    <MessageSquare className="w-5 h-5 text-[#00D4FF] shrink-0" />
                    <h1 className="font-display text-base font-bold text-white truncate">
                      {getDMPeer(activeDM).displayName}
                    </h1>
                  </>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowNotifications((v) => !v)}
                  title="Notifications"
                  className="relative p-2 rounded-lg text-[#9BA8BC] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#00D4FF]" />
                  )}
                </button>

                {isInServerView && !isInVoiceChannel && (
                  <button
                    type="button"
                    onClick={() => setShowPinnedOnly((v) => !v)}
                    title="Pinned messages"
                    className={`p-2 rounded-lg transition-colors cursor-pointer ${
                      showPinnedOnly
                        ? 'text-[#00D4FF] bg-[#0A84FF]/20'
                        : 'text-[#9BA8BC] hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Pin className="w-4 h-4" />
                  </button>
                )}

                {isInServerView && (
                  <button
                    type="button"
                    onClick={() => setShowMemberPanel((v) => !v)}
                    title="Toggle members list"
                    className={`p-2 rounded-lg transition-colors cursor-pointer ${
                      showMemberPanel
                        ? 'text-[#00D4FF] bg-white/5'
                        : 'text-[#9BA8BC] hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                  </button>
                )}

                {!isInVoiceChannel && (
                  <div className="hidden sm:flex relative items-center">
                    <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search..."
                      className="w-36 lg:w-48 pl-8 pr-3 py-1.5 rounded-lg bg-[#05080D] border border-white/10 text-xs text-white placeholder:text-[#64748B] focus:border-[#00D4FF]/50 focus:outline-none"
                    />
                  </div>
                )}

                {isInServerView && (
                  <button
                    type="button"
                    onClick={() => setShowServerSettings(true)}
                    title="Server settings"
                    className="p-2 rounded-lg text-[#9BA8BC] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* View Switcher */}
          {isInServerView && isInVoiceChannel && activeChannel && activeServer ? (
            <VoiceRoomView
              channelName={activeChannel.name}
              currentUid={profile.uid}
              isConnectedHere={voice.activeChannelId === activeChannel.id}
              participants={voice.participants}
              localStream={voice.localStream}
              screenStream={voice.screenStream}
              micMuted={voice.micMuted}
              micStatus={voice.micStatus}
              micLevel={voice.micLevel}
              micError={voice.micError}
              deafened={voice.deafened}
              videoOn={voice.videoOn}
              screenSharing={voice.screenSharing}
              mediaError={voice.mediaError}
              connectedAt={voice.connectedAt}
              joiningVoice={voice.joiningVoice}
              onJoin={(withVideo) =>
                voice.joinVoice(activeServer.id, activeChannel.id, activeChannel.name, withVideo)
              }
              onLeave={voice.leaveVoice}
              onToggleMute={voice.toggleMute}
              onToggleDeafen={voice.toggleDeafen}
              onToggleVideo={voice.toggleVideo}
              onToggleScreenShare={voice.toggleScreenShare}
              onClearError={voice.clearMediaError}
            />
          ) : isInServerView && activeChannel && activeServer ? (
            <MessagePane
              messages={channelMessages}
              currentUser={profile}
              canModerate={canModerate}
              placeholder={`Message #${activeChannel.name}...`}
              welcomeChannelName={activeChannel.name}
              welcomeChannelTopic={activeChannel.topic}
              compactMode={privateData?.compactMode}
              searchQuery={searchQuery}
              showPinnedOnly={showPinnedOnly}
              uploadingAttachment={uploading}
              onSendMessage={handleSendChannelMessage}
              onEditMessage={(m, text) =>
                editMessage(
                  `servers/${activeServer.id}/channels/${activeChannel.id}/messages/${m.id}`,
                  text
                )
              }
              onDeleteMessage={(m) =>
                deleteMessage(
                  `servers/${activeServer.id}/channels/${activeChannel.id}/messages/${m.id}`
                )
              }
              onToggleReaction={(m, emoji) =>
                toggleMessageReaction(
                  `servers/${activeServer.id}/channels/${activeChannel.id}/messages/${m.id}`,
                  m.reactions || {},
                  emoji,
                  profile.uid
                )
              }
              onTogglePin={(m) =>
                toggleMessagePin(
                  `servers/${activeServer.id}/channels/${activeChannel.id}/messages/${m.id}`,
                  !m.isPinned
                )
              }
              onSelectUser={(targetUid) => {
                const found = members.find((m) => m.uid === targetUid);
                if (found) setInspectMember(found);
              }}
            />
          ) : activeDM ? (
            <MessagePane
              messages={dmMessages}
              currentUser={profile}
              canModerate={false}
              placeholder={`Message ${getDMPeer(activeDM).displayName}...`}
              dmPeerName={getDMPeer(activeDM).displayName}
              compactMode={privateData?.compactMode}
              searchQuery={searchQuery}
              uploadingAttachment={uploading}
              onSendMessage={(content, opts) =>
                handleSendDMMessage(content, { attachmentFile: opts?.attachmentFile })
              }
              onEditMessage={(m, text) =>
                editMessage(`directMessages/${activeDM.id}/messages/${m.id}`, text)
              }
              onDeleteMessage={(m) =>
                deleteMessage(`directMessages/${activeDM.id}/messages/${m.id}`)
              }
              onToggleReaction={(m, emoji) =>
                toggleMessageReaction(
                  `directMessages/${activeDM.id}/messages/${m.id}`,
                  m.reactions || {},
                  emoji,
                  profile.uid
                )
              }
            />
          ) : navSection === 'friends' ? (
            <FriendsView
              currentUser={profile}
              friendships={friendships}
              onSendFriendRequest={(target) => sendFriendRequest(profile, target)}
              onAcceptRequest={(f) => acceptFriendRequest(f, profile)}
              onRemoveFriendship={removeFriendship}
              onStartDM={handleStartDM}
            />
          ) : navSection === 'premium' ? (
            <XeliPlusView isPremium={profile.isPremium} />
          ) : (
            <DiscoverServersView
              joinedServers={joinedServers}
              onJoinPublicServer={async (srv) => {
                await joinServerDirect(profile, srv);
                setSelectedServerId(srv.id);
                showToast(`Joined ${srv.name}!`);
              }}
              onOpenCreateServer={() => {
                setServerModalMode('create');
                setShowServerModal(true);
              }}
              onOpenJoinByCode={() => {
                setServerModalMode('join');
                setShowServerModal(true);
              }}
              onSelectServer={handleSelectServer}
            />
          )}
        </main>

        {/* 4. Right Online Member Panel */}
        {isInServerView && showMemberPanel && (
          <div className="hidden lg:block h-full shrink-0">
            <MemberPanel members={members} onSelectMember={setInspectMember} />
          </div>
        )}
      </div>

      {/* Floating Notifications Drawer */}
      <NotificationsDrawer
        open={showNotifications}
        items={notifications}
        onClose={() => setShowNotifications(false)}
        onMarkRead={(id) => markNotificationRead(profile.uid, id)}
        onDelete={(id) => deleteNotification(profile.uid, id)}
        onOpenNotification={(item) => {
          markNotificationRead(profile.uid, item.id);
          if (item.linkDmId) {
            setSelectedServerId(null);
            setSelectedDmId(item.linkDmId);
            setNavSection('home');
          } else if (item.type === 'friend_request' || item.type === 'friend_accept') {
            setSelectedServerId(null);
            setSelectedDmId(null);
            setNavSection('friends');
          } else if (item.linkServerId) {
            setSelectedServerId(item.linkServerId);
            if (item.linkChannelId) setSelectedChannelId(item.linkChannelId);
          }
        }}
      />

      {/* Modals */}
      <CreateOrJoinServerModal
        open={showServerModal}
        initialMode={serverModalMode}
        onClose={() => setShowServerModal(false)}
        onCreate={handleCreateServer}
        onJoinByCode={handleJoinByCode}
      />

      <CreateChannelModal
        open={showCreateChannel}
        onClose={() => setShowCreateChannel(false)}
        onCreate={async (opts: { name: string; topic: string; type: ChannelType }) => {
          if (!activeServer) return;
          const id = await createChannel(activeServer.id, profile.uid, {
            ...opts,
            category: opts.type === 'voice' ? 'Voice Channels' : 'Text Channels',
            position: channels.length,
          });
          setSelectedChannelId(id);
          showToast(`Created #${opts.name}`);
        }}
      />

      <ServerSettingsModal
        open={showServerSettings}
        server={activeServer}
        members={members}
        roles={roles}
        currentUserRole={currentUserRole}
        onClose={() => setShowServerSettings(false)}
        onCreateRole={async (role) => {
          if (!activeServer) return;
          await createServerRole(activeServer.id, role);
          showToast(`Role "${role.name}" created.`);
        }}
        onDeleteRole={async (roleId) => {
          if (!activeServer) return;
          await deleteServerRole(activeServer.id, roleId);
        }}
        onUpdateMemberRole={async (memberUid, role, title, color) => {
          if (!activeServer) return;
          await updateMemberRole(activeServer.id, memberUid, role, title, color);
          showToast('Member role updated.');
        }}
        onKickMember={async (memberUid) => {
          if (!activeServer) return;
          await kickMember(activeServer.id, memberUid);
          showToast('Member removed from server.');
        }}
        onLeaveServer={async () => {
          if (!activeServer) return;
          await leaveServer(profile.uid, activeServer.id);
          handleSelectHome();
          showToast(`Left ${activeServer.name}.`);
        }}
      />

      <UserSettingsModal
        open={showUserSettings}
        profile={profile}
        privateData={privateData}
        onClose={() => setShowUserSettings(false)}
        onSaveProfile={handleSaveProfile}
        onSavePrivate={handleSavePrivate}
        onSignOut={async () => {
          await voice.leaveVoice();
          await signOut(auth);
        }}
      />

      <MemberProfileModal
        member={inspectMember}
        currentUid={profile.uid}
        onClose={() => setInspectMember(null)}
        onStartDM={(member) =>
          handleStartDM({
            uid: member.uid,
            displayName: member.displayName,
            tag: member.tag,
            avatarPreset: member.avatarPreset,
            photoURL: member.photoURL,
            status: member.status,
          })
        }
        onAddFriend={async (member) => {
          try {
            await sendFriendRequest(profile, {
              uid: member.uid,
              displayName: member.displayName,
              tag: member.tag,
              handle: `${member.displayName}#${member.tag}`,
              avatarPreset: member.avatarPreset,
              photoURL: member.photoURL,
              bio: '',
              status: member.status,
              customStatus: member.customStatus,
              isPremium: member.isPremium,
              isDiscoverable: true,
            });
            showToast(`Friend request sent to ${member.displayName}!`);
          } catch (err) {
            showToast(parseFriendlyFirebaseError(err), 'error');
          }
        }}
      />

      {/* Toast feedback */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[60] px-4 py-2.5 rounded-xl border text-xs font-semibold shadow-2xl flex items-center gap-2.5 animate-xeli-in ${
            toast.kind === 'error'
              ? 'bg-rose-950/95 border-rose-500/40 text-rose-200'
              : 'bg-[#0E1726]/95 border-[#00D4FF]/40 text-white'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <XeliTalkShell />
    </ErrorBoundary>
  );
}
