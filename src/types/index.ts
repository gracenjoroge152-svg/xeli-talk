import type { Timestamp } from 'firebase/firestore';

export type PresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';
export type MemberRole = 'owner' | 'admin' | 'moderator' | 'member';
export type ChannelType = 'text' | 'voice' | 'announcement';
export type FriendshipStatus = 'pending' | 'accepted' | 'blocked';
export type NotificationType =
  | 'mention'
  | 'friend_request'
  | 'friend_accept'
  | 'dm'
  | 'server_invite'
  | 'system';

export type ActiveNavSection = 'home' | 'friends' | 'discover' | 'premium' | 'admin';

export const OWNER_ADMIN_EMAIL = 'gracenjoroge152@gmail.com';

export interface UserProfile {
  uid: string;
  displayName: string;
  tag: string;
  handle: string;
  avatarPreset: string;
  photoURL: string;
  bio: string;
  status: PresenceStatus;
  customStatus: string;
  isPremium: boolean;
  isDiscoverable: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserPrivate {
  uid: string;
  email: string;
  compactMode: boolean;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  showOnlineStatus: boolean;
  updatedAt?: Timestamp | null;
}

export interface ServerData {
  id: string;
  name: string;
  description: string;
  iconPreset: string;
  iconColor: string;
  inviteCode: string;
  ownerId: string;
  isPublic: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ServerMembershipIndex {
  serverId: string;
  serverName: string;
  iconPreset: string;
  iconColor: string;
  role: MemberRole;
  joinedAt?: Timestamp | null;
}

export interface ServerMember {
  uid: string;
  displayName: string;
  tag: string;
  avatarPreset: string;
  photoURL: string;
  role: MemberRole;
  customRoleTitle: string;
  roleColor: string;
  isPremium: boolean;
  status: PresenceStatus;
  customStatus: string;
  nickname: string;
  joinedAt?: Timestamp | null;
}

export interface ServerRole {
  id: string;
  name: string;
  color: string;
  position: number;
  canManageChannels: boolean;
  canManageMembers: boolean;
  canManageRoles: boolean;
  canSendMessages: boolean;
  canDeleteMessages: boolean;
  canJoinVoice: boolean;
  canShareScreen: boolean;
  createdAt?: Timestamp | null;
}

export interface Channel {
  id: string;
  name: string;
  topic: string;
  type: ChannelType;
  category: string;
  position: number;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface Message {
  id: string;
  senderId: string;
  senderName: string;
  senderTag: string;
  senderAvatar: string;
  senderPhotoURL: string;
  senderRole: string;
  senderIsPremium: boolean;
  content: string;
  attachmentUrl: string;
  attachmentName: string;
  attachmentType: string;
  attachmentSize: number;
  isPinned: boolean;
  replyToId: string;
  replyToPreview: string;
  reactions: Record<string, string[]>;
  edited: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface VoiceSignal {
  id: string;
  channelId: string;
  fromUid: string;
  fromName: string;
  fromAvatar: string;
  toUid: string;
  type: 'join' | 'leave' | 'offer' | 'answer' | 'candidate' | 'state';
  payload: string;
  micMuted: boolean;
  deafened: boolean;
  videoOn: boolean;
  screenSharing: boolean;
  createdAt?: Timestamp | null;
}

export interface DirectMessageThread {
  id: string;
  participantIds: string[];
  participantProfiles: Record<
    string,
    {
      displayName: string;
      tag: string;
      avatarPreset: string;
      photoURL: string;
      status: PresenceStatus;
    }
  >;
  lastMessageText: string;
  lastSenderId: string;
  lastMessageAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface Friendship {
  id: string;
  participantIds: string[];
  requesterId: string;
  recipientId: string;
  requesterName: string;
  requesterTag: string;
  requesterAvatar: string;
  recipientName: string;
  recipientTag: string;
  recipientAvatar: string;
  status: FriendshipStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  senderId: string;
  linkServerId: string;
  linkChannelId: string;
  linkDmId: string;
  createdAt?: Timestamp | null;
}

export interface BannedUserRecord {
  uid: string;
  email: string;
  displayName: string;
  reason: string;
  bannedBy: string;
  bannedAt?: Timestamp | null;
}

export interface AdminUserRecord extends UserProfile {
  email: string;
  compactMode?: boolean;
  notificationsEnabled?: boolean;
  soundEnabled?: boolean;
  showOnlineStatus?: boolean;
  isBanned?: boolean;
  banReason?: string;
  bannedAt?: Timestamp | null;
}

export interface AdminServerSummary extends ServerData {
  memberCount: number;
  channelCount: number;
  members: ServerMember[];
  ownerName: string;
}

