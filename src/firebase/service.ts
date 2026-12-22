import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
  onSnapshot,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from './config';
import { handleFirestoreError, OperationType } from './errors';
import type {
  AdminServerSummary,
  AdminUserRecord,
  BannedUserRecord,
  Channel,
  ChannelType,
  DirectMessageThread,
  Friendship,
  MemberRole,
  Message,
  NotificationItem,
  NotificationType,
  PresenceStatus,
  ServerData,
  ServerMember,
  ServerMembershipIndex,
  ServerRole,
  UserPrivate,
  UserProfile,
  VoiceSignal,
} from '../types';
import {
  generateInviteCode,
  generateUserTag,
  makeDeterministicId,
  slugifyChannelName,
} from '../utils/avatars';

// ---------- User Profile & Private Settings ----------

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string,
  photoURL = ''
): Promise<{ profile: UserProfile; privateData: UserPrivate }> {
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'usersPrivate', uid);

  try {
    const [snap, privSnap] = await Promise.all([getDoc(userRef), getDoc(privateRef)]);

    let profile: UserProfile;
    if (!snap.exists()) {
      const cleanName = (displayName || email.split('@')[0] || 'XeliUser').trim().slice(0, 40);
      const tag = generateUserTag();
      profile = {
        uid,
        displayName: cleanName,
        tag,
        handle: `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) || 'user'}#${tag}`,
        avatarPreset: 'xeli-blue',
        photoURL: (photoURL || '').slice(0, 600),
        bio: 'New member on XELI TALK. Connect. Chat. Create.',
        status: 'online',
        customStatus: '',
        isPremium: false,
        isDiscoverable: true,
      };
      await setDoc(userRef, {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      profile = snap.data() as UserProfile;
    }

    let privateData: UserPrivate;
    if (!privSnap.exists()) {
      privateData = {
        uid,
        email: (email || '').slice(0, 160),
        compactMode: false,
        notificationsEnabled: true,
        soundEnabled: true,
        showOnlineStatus: true,
      };
      await setDoc(privateRef, {
        ...privateData,
        updatedAt: serverTimestamp(),
      });
    } else {
      privateData = privSnap.data() as UserPrivate;
    }

    return { profile, privateData };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'avatarPreset' | 'photoURL' | 'bio' | 'status' | 'customStatus' | 'isDiscoverable'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) clean.displayName = updates.displayName.trim().slice(0, 40);
    if (updates.avatarPreset !== undefined) clean.avatarPreset = updates.avatarPreset.slice(0, 40);
    if (updates.photoURL !== undefined) clean.photoURL = updates.photoURL.slice(0, 600);
    if (updates.bio !== undefined) clean.bio = updates.bio.slice(0, 200);
    if (updates.status !== undefined) clean.status = updates.status;
    if (updates.customStatus !== undefined) clean.customStatus = updates.customStatus.slice(0, 80);
    if (updates.isDiscoverable !== undefined) clean.isDiscoverable = updates.isDiscoverable;
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserPrivateSettings(
  uid: string,
  updates: Partial<Pick<UserPrivate, 'compactMode' | 'notificationsEnabled' | 'soundEnabled' | 'showOnlineStatus'>>
): Promise<void> {
  const path = `usersPrivate/${uid}`;
  try {
    await updateDoc(doc(db, 'usersPrivate', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function searchDiscoverableUsers(searchTerm: string): Promise<UserProfile[]> {
  try {
    const q = query(
      collection(db, 'users'),
      where('isDiscoverable', '==', true),
      limit(40)
    );
    const snap = await getDocs(q);
    const all = snap.docs.map((d) => d.data() as UserProfile);
    const qLower = searchTerm.trim().toLowerCase();
    if (!qLower) return all;
    return all.filter(
      (u) =>
        u.displayName.toLowerCase().includes(qLower) ||
        u.handle.toLowerCase().includes(qLower) ||
        u.tag.includes(qLower)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => onData(snap.exists() ? (snap.data() as UserProfile) : null),
    (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
  );
}

// ---------- Servers & Memberships ----------

export function subscribeUserServers(
  uid: string,
  onData: (items: ServerMembershipIndex[]) => void
): Unsubscribe {
  const path = `serverMemberships/${uid}/servers`;
  const q = query(collection(db, 'serverMemberships', uid, 'servers'), orderBy('joinedAt', 'asc'), limit(50));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as ServerMembershipIndex)),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function fetchPublicServers(): Promise<ServerData[]> {
  try {
    const q = query(collection(db, 'servers'), where('isPublic', '==', true), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServerData, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'servers');
  }
}

export async function createServerWithDefaults(
  profile: UserProfile,
  options: {
    name: string;
    description: string;
    iconPreset: string;
    iconColor: string;
    isPublic: boolean;
  }
): Promise<{ serverId: string; defaultChannelId: string }> {
  const serverRef = doc(collection(db, 'servers'));
  const serverId = serverRef.id;
  const inviteCode = generateInviteCode(8);
  const cleanName = options.name.trim().slice(0, 50);
  const cleanDesc = options.description.trim().slice(0, 240);

  const generalRef = doc(collection(db, 'servers', serverId, 'channels'));
  const gamingRef = doc(collection(db, 'servers', serverId, 'channels'));
  const techRef = doc(collection(db, 'servers', serverId, 'channels'));
  const announcementsRef = doc(collection(db, 'servers', serverId, 'channels'));
  const voiceGeneralRef = doc(collection(db, 'servers', serverId, 'channels'));
  const voiceSquadRef = doc(collection(db, 'servers', serverId, 'channels'));

  const ownerRoleRef = doc(collection(db, 'servers', serverId, 'roles'));
  const modRoleRef = doc(collection(db, 'servers', serverId, 'roles'));
  const memberRoleRef = doc(collection(db, 'servers', serverId, 'roles'));

  const batch = writeBatch(db);

  batch.set(serverRef, {
    name: cleanName,
    description: cleanDesc,
    iconPreset: options.iconPreset.slice(0, 40),
    iconColor: options.iconColor.slice(0, 20),
    inviteCode,
    ownerId: profile.uid,
    isPublic: options.isPublic,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'serverInvites', inviteCode), {
    inviteCode,
    serverId,
    serverName: cleanName,
    iconPreset: options.iconPreset.slice(0, 40),
    iconColor: options.iconColor.slice(0, 20),
    ownerId: profile.uid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'servers', serverId, 'members', profile.uid), {
    uid: profile.uid,
    displayName: profile.displayName,
    tag: profile.tag,
    avatarPreset: profile.avatarPreset,
    photoURL: profile.photoURL || '',
    role: 'owner' as MemberRole,
    customRoleTitle: 'Founder',
    roleColor: '#F5C451',
    isPremium: profile.isPremium,
    status: profile.status,
    customStatus: profile.customStatus || '',
    nickname: '',
    joinedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'serverMemberships', profile.uid, 'servers', serverId), {
    serverId,
    serverName: cleanName,
    iconPreset: options.iconPreset.slice(0, 40),
    iconColor: options.iconColor.slice(0, 20),
    role: 'owner' as MemberRole,
    joinedAt: serverTimestamp(),
  });

  // Default channels
  batch.set(generalRef, {
    name: 'general',
    topic: `Welcome to ${cleanName}! Chat with the community.`,
    type: 'text' as ChannelType,
    category: 'Text Channels',
    position: 0,
    createdBy: profile.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(gamingRef, {
    name: 'gaming',
    topic: 'Squad up, clips, and live sessions.',
    type: 'text' as ChannelType,
    category: 'Text Channels',
    position: 1,
    createdBy: profile.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(techRef, {
    name: 'tech-talk',
    topic: 'Builds, code, setups, and creative tools.',
    type: 'text' as ChannelType,
    category: 'Text Channels',
    position: 2,
    createdBy: profile.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(announcementsRef, {
    name: 'announcements',
    topic: 'Official updates and community news.',
    type: 'announcement' as ChannelType,
    category: 'Text Channels',
    position: 3,
    createdBy: profile.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(voiceGeneralRef, {
    name: 'general-voice',
    topic: 'Drop in for live voice & video chat.',
    type: 'voice' as ChannelType,
    category: 'Voice Channels',
    position: 4,
    createdBy: profile.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(voiceSquadRef, {
    name: 'creator-lounge',
    topic: 'Screen share and co-create together.',
    type: 'voice' as ChannelType,
    category: 'Voice Channels',
    position: 5,
    createdBy: profile.uid,
    createdAt: serverTimestamp(),
  });

  // Default roles (NO purple!)
  batch.set(ownerRoleRef, {
    name: 'Founder',
    color: '#F5C451',
    position: 0,
    canManageChannels: true,
    canManageMembers: true,
    canManageRoles: true,
    canSendMessages: true,
    canDeleteMessages: true,
    canJoinVoice: true,
    canShareScreen: true,
    createdAt: serverTimestamp(),
  });
  batch.set(modRoleRef, {
    name: 'Moderator',
    color: '#00D4FF',
    position: 1,
    canManageChannels: true,
    canManageMembers: true,
    canManageRoles: false,
    canSendMessages: true,
    canDeleteMessages: true,
    canJoinVoice: true,
    canShareScreen: true,
    createdAt: serverTimestamp(),
  });
  batch.set(memberRoleRef, {
    name: 'Member',
    color: '#9BA8BC',
    position: 2,
    canManageChannels: false,
    canManageMembers: false,
    canManageRoles: false,
    canSendMessages: true,
    canDeleteMessages: false,
    canJoinVoice: true,
    canShareScreen: true,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { serverId, defaultChannelId: generalRef.id };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `servers/${serverId}`);
  }
}

export async function joinServerByInviteCode(
  profile: UserProfile,
  rawCode: string
): Promise<string> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 6 || code.length > 16) {
    throw new Error('Invite codes must be 6–16 alphanumeric characters.');
  }
  const inviteSnap = await getDoc(doc(db, 'serverInvites', code));
  if (!inviteSnap.exists()) {
    throw new Error('No server found with that invite code.');
  }
  const invite = inviteSnap.data() as {
    serverId: string;
    serverName: string;
    iconPreset: string;
    iconColor: string;
  };
  await joinServerDirect(profile, {
    id: invite.serverId,
    name: invite.serverName,
    iconPreset: invite.iconPreset,
    iconColor: invite.iconColor,
  });
  return invite.serverId;
}

export async function joinServerDirect(
  profile: UserProfile,
  server: Pick<ServerData, 'id' | 'name' | 'iconPreset' | 'iconColor'>
): Promise<void> {
  const memberRef = doc(db, 'servers', server.id, 'members', profile.uid);
  const existing = await getDoc(memberRef);
  if (existing.exists()) return;

  const batch = writeBatch(db);
  batch.set(memberRef, {
    uid: profile.uid,
    displayName: profile.displayName,
    tag: profile.tag,
    avatarPreset: profile.avatarPreset,
    photoURL: profile.photoURL || '',
    role: 'member' as MemberRole,
    customRoleTitle: 'Member',
    roleColor: '#9BA8BC',
    isPremium: profile.isPremium,
    status: profile.status,
    customStatus: profile.customStatus || '',
    nickname: '',
    joinedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'serverMemberships', profile.uid, 'servers', server.id), {
    serverId: server.id,
    serverName: server.name,
    iconPreset: server.iconPreset,
    iconColor: server.iconColor,
    role: 'member' as MemberRole,
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `servers/${server.id}/members/${profile.uid}`);
  }
}

export async function leaveServer(uid: string, serverId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'servers', serverId, 'members', uid));
  batch.delete(doc(db, 'serverMemberships', uid, 'servers', serverId));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `servers/${serverId}/members/${uid}`);
  }
}

export function subscribeServer(
  serverId: string,
  onData: (server: ServerData | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'servers', serverId),
    (snap) => onData(snap.exists() ? { id: snap.id, ...(snap.data() as Omit<ServerData, 'id'>) } : null),
    (err) => handleFirestoreError(err, OperationType.GET, `servers/${serverId}`)
  );
}

export function subscribeServerChannels(
  serverId: string,
  onData: (channels: Channel[]) => void
): Unsubscribe {
  const path = `servers/${serverId}/channels`;
  const q = query(collection(db, 'servers', serverId, 'channels'), orderBy('position', 'asc'), limit(100));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Channel, 'id'>) }))),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeServerMembers(
  serverId: string,
  onData: (members: ServerMember[]) => void
): Unsubscribe {
  const path = `servers/${serverId}/members`;
  const q = query(collection(db, 'servers', serverId, 'members'), limit(100));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as ServerMember)),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeServerRoles(
  serverId: string,
  onData: (roles: ServerRole[]) => void
): Unsubscribe {
  const path = `servers/${serverId}/roles`;
  const q = query(collection(db, 'servers', serverId, 'roles'), orderBy('position', 'asc'), limit(30));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServerRole, 'id'>) }))),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function createChannel(
  serverId: string,
  creatorUid: string,
  input: { name: string; topic: string; type: ChannelType; category: string; position: number }
): Promise<string> {
  const slug = slugifyChannelName(input.name);
  if (!slug) throw new Error('Channel name must contain letters or numbers.');
  const path = `servers/${serverId}/channels`;
  try {
    const res = await addDoc(collection(db, 'servers', serverId, 'channels'), {
      name: slug,
      topic: input.topic.trim().slice(0, 160),
      type: input.type,
      category: input.category.trim().slice(0, 40) || (input.type === 'voice' ? 'Voice Channels' : 'Text Channels'),
      position: input.position,
      createdBy: creatorUid,
      createdAt: serverTimestamp(),
    });
    return res.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteChannel(serverId: string, channelId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'servers', serverId, 'channels', channelId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `servers/${serverId}/channels/${channelId}`);
  }
}

export async function updateMemberRole(
  serverId: string,
  memberUid: string,
  role: MemberRole,
  customRoleTitle: string,
  roleColor: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'servers', serverId, 'members', memberUid), {
      role,
      customRoleTitle: customRoleTitle.slice(0, 32),
      roleColor: roleColor.slice(0, 20),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `servers/${serverId}/members/${memberUid}`);
  }
}

export async function kickMember(serverId: string, memberUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'servers', serverId, 'members', memberUid));
  batch.delete(doc(db, 'serverMemberships', memberUid, 'servers', serverId));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `servers/${serverId}/members/${memberUid}`);
  }
}

export async function syncMemberPresence(
  serverId: string,
  uid: string,
  updates: { status?: PresenceStatus; customStatus?: string; displayName?: string; avatarPreset?: string }
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {};
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.customStatus !== undefined) payload.customStatus = updates.customStatus.slice(0, 80);
    if (updates.displayName !== undefined) payload.displayName = updates.displayName.slice(0, 40);
    if (updates.avatarPreset !== undefined) payload.avatarPreset = updates.avatarPreset.slice(0, 40);
    await updateDoc(doc(db, 'servers', serverId, 'members', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `servers/${serverId}/members/${uid}`);
  }
}

export async function createServerRole(
  serverId: string,
  role: Omit<ServerRole, 'id' | 'createdAt'>
): Promise<string> {
  try {
    const res = await addDoc(collection(db, 'servers', serverId, 'roles'), {
      ...role,
      name: role.name.trim().slice(0, 32),
      createdAt: serverTimestamp(),
    });
    return res.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `servers/${serverId}/roles`);
  }
}

export async function deleteServerRole(serverId: string, roleId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'servers', serverId, 'roles', roleId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `servers/${serverId}/roles/${roleId}`);
  }
}

// ---------- Messages (Channel & DM) ----------

export function subscribeChannelMessages(
  serverId: string,
  channelId: string,
  onData: (messages: Message[]) => void
): Unsubscribe {
  const path = `servers/${serverId}/channels/${channelId}/messages`;
  const q = query(
    collection(db, 'servers', serverId, 'channels', channelId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Message, 'id'>) }))),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function sendChannelMessage(
  serverId: string,
  channelId: string,
  profile: UserProfile,
  senderRole: string,
  content: string,
  options?: {
    attachmentUrl?: string;
    attachmentName?: string;
    attachmentType?: string;
    attachmentSize?: number;
    replyToId?: string;
    replyToPreview?: string;
  }
): Promise<string> {
  const path = `servers/${serverId}/channels/${channelId}/messages`;
  try {
    const res = await addDoc(collection(db, 'servers', serverId, 'channels', channelId, 'messages'), {
      senderId: profile.uid,
      senderName: profile.displayName,
      senderTag: profile.tag,
      senderAvatar: profile.avatarPreset,
      senderPhotoURL: profile.photoURL || '',
      senderRole: senderRole.slice(0, 20),
      senderIsPremium: profile.isPremium,
      content: content.trim().slice(0, 2000),
      attachmentUrl: (options?.attachmentUrl || '').slice(0, 1000),
      attachmentName: (options?.attachmentName || '').slice(0, 120),
      attachmentType: (options?.attachmentType || '').slice(0, 80),
      attachmentSize: options?.attachmentSize || 0,
      isPinned: false,
      replyToId: (options?.replyToId || '').slice(0, 128),
      replyToPreview: (options?.replyToPreview || '').slice(0, 140),
      reactions: {},
      edited: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function editMessage(
  messagePath: string,
  newContent: string
): Promise<void> {
  try {
    await updateDoc(doc(db, messagePath), {
      content: newContent.trim().slice(0, 2000),
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, messagePath);
  }
}

export async function toggleMessagePin(
  messagePath: string,
  isPinned: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, messagePath), {
      isPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, messagePath);
  }
}

export async function toggleMessageReaction(
  messagePath: string,
  currentReactions: Record<string, string[]>,
  emoji: string,
  uid: string
): Promise<void> {
  const next: Record<string, string[]> = { ...currentReactions };
  const existingList = Array.isArray(next[emoji]) ? [...next[emoji]] : [];
  const idx = existingList.indexOf(uid);
  if (idx >= 0) {
    existingList.splice(idx, 1);
    if (existingList.length === 0) {
      delete next[emoji];
    } else {
      next[emoji] = existingList;
    }
  } else {
    if (Object.keys(next).length >= 16 && !next[emoji]) return;
    if (existingList.length >= 50) return;
    existingList.push(uid);
    next[emoji] = existingList;
  }
  try {
    await updateDoc(doc(db, messagePath), {
      reactions: next,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, messagePath);
  }
}

export async function deleteMessage(messagePath: string): Promise<void> {
  try {
    await deleteDoc(doc(db, messagePath));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, messagePath);
  }
}

export async function uploadChatAttachment(
  scopePath: string,
  file: File
): Promise<{ url: string; name: string; type: string; size: number }> {
  const maxBytes = 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('File must be smaller than 10 MB.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const storageRef = ref(storage, `xeli-attachments/${scopePath}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  return {
    url,
    name: file.name.slice(0, 120),
    type: file.type.slice(0, 80) || 'application/octet-stream',
    size: file.size,
  };
}

// ---------- Direct Messages ----------

export function subscribeDMThreads(
  uid: string,
  onData: (threads: DirectMessageThread[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'directMessages'),
    where('participantIds', 'array-contains', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const threads = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<DirectMessageThread, 'id'>) }))
        .sort((a, b) => (b.lastMessageAt?.toMillis?.() ?? 0) - (a.lastMessageAt?.toMillis?.() ?? 0));
      onData(threads);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'directMessages')
  );
}

export async function ensureDMThread(
  me: UserProfile,
  other: Pick<UserProfile, 'uid' | 'displayName' | 'tag' | 'avatarPreset' | 'photoURL' | 'status'>
): Promise<string> {
  const dmId = makeDeterministicId(me.uid, other.uid);
  const dmRef = doc(db, 'directMessages', dmId);
  const existing = await getDoc(dmRef);
  if (existing.exists()) return dmId;

  const participantIds = [me.uid, other.uid].sort();
  try {
    await setDoc(dmRef, {
      participantIds,
      participantProfiles: {
        [me.uid]: {
          displayName: me.displayName,
          tag: me.tag,
          avatarPreset: me.avatarPreset,
          photoURL: me.photoURL || '',
          status: me.status,
        },
        [other.uid]: {
          displayName: other.displayName,
          tag: other.tag,
          avatarPreset: other.avatarPreset,
          photoURL: other.photoURL || '',
          status: other.status,
        },
      },
      lastMessageText: '',
      lastSenderId: '',
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    return dmId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `directMessages/${dmId}`);
  }
}

export function subscribeDMMessages(
  dmId: string,
  onData: (messages: Message[]) => void
): Unsubscribe {
  const path = `directMessages/${dmId}/messages`;
  const q = query(collection(db, 'directMessages', dmId, 'messages'), orderBy('createdAt', 'asc'), limit(150));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Message, 'id'>) }))),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function sendDMMessage(
  dmId: string,
  profile: UserProfile,
  content: string,
  recipientUid?: string,
  options?: {
    attachmentUrl?: string;
    attachmentName?: string;
    attachmentType?: string;
    attachmentSize?: number;
  }
): Promise<string> {
  const path = `directMessages/${dmId}/messages`;
  try {
    const res = await addDoc(collection(db, 'directMessages', dmId, 'messages'), {
      senderId: profile.uid,
      senderName: profile.displayName,
      senderTag: profile.tag,
      senderAvatar: profile.avatarPreset,
      senderPhotoURL: profile.photoURL || '',
      senderRole: 'member',
      senderIsPremium: profile.isPremium,
      content: content.trim().slice(0, 2000),
      attachmentUrl: (options?.attachmentUrl || '').slice(0, 1000),
      attachmentName: (options?.attachmentName || '').slice(0, 120),
      attachmentType: (options?.attachmentType || '').slice(0, 80),
      attachmentSize: options?.attachmentSize || 0,
      isPinned: false,
      replyToId: '',
      replyToPreview: '',
      reactions: {},
      edited: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'directMessages', dmId), {
      lastMessageText: (content.trim() || options?.attachmentName || 'Sent an attachment').slice(0, 200),
      lastSenderId: profile.uid,
      lastMessageAt: serverTimestamp(),
    });
    if (recipientUid && recipientUid !== profile.uid) {
      await pushNotification(recipientUid, {
        type: 'dm',
        title: `New DM from ${profile.displayName}`,
        body: (content.trim() || 'Sent an attachment').slice(0, 160),
        senderId: profile.uid,
        linkDmId: dmId,
      });
    }
    return res.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---------- Friendships ----------

export function subscribeFriendships(
  uid: string,
  onData: (items: Friendship[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'friendships'),
    where('participantIds', 'array-contains', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Friendship, 'id'>) }))),
    (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
  );
}

export async function sendFriendRequest(
  me: UserProfile,
  target: UserProfile
): Promise<void> {
  if (me.uid === target.uid) throw new Error('You cannot add yourself as a friend.');
  const id = makeDeterministicId(me.uid, target.uid);
  const refDoc = doc(db, 'friendships', id);
  const existing = await getDoc(refDoc);
  if (existing.exists()) {
    throw new Error('A friend request or connection already exists with this user.');
  }
  try {
    await setDoc(refDoc, {
      participantIds: [me.uid, target.uid].sort(),
      requesterId: me.uid,
      recipientId: target.uid,
      requesterName: me.displayName,
      requesterTag: me.tag,
      requesterAvatar: me.avatarPreset,
      recipientName: target.displayName,
      recipientTag: target.tag,
      recipientAvatar: target.avatarPreset,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await pushNotification(target.uid, {
      type: 'friend_request',
      title: 'Friend Request',
      body: `${me.displayName}#${me.tag} sent you a friend request.`,
      senderId: me.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `friendships/${id}`);
  }
}

export async function acceptFriendRequest(friendship: Friendship, me: UserProfile): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendships', friendship.id), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    await pushNotification(friendship.requesterId, {
      type: 'friend_accept',
      title: 'Friend Request Accepted',
      body: `${me.displayName}#${me.tag} accepted your friend request.`,
      senderId: me.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friendships/${friendship.id}`);
  }
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendships/${friendshipId}`);
  }
}

// ---------- Notifications ----------

export function subscribeNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void
): Unsubscribe {
  const path = `notifications/${uid}/items`;
  const q = query(
    collection(db, 'notifications', uid, 'items'),
    orderBy('createdAt', 'desc'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))),
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function pushNotification(
  targetUid: string,
  payload: {
    type: NotificationType;
    title: string;
    body: string;
    senderId: string;
    linkServerId?: string;
    linkChannelId?: string;
    linkDmId?: string;
  }
): Promise<void> {
  try {
    await addDoc(collection(db, 'notifications', targetUid, 'items'), {
      type: payload.type,
      title: payload.title.slice(0, 80),
      body: payload.body.slice(0, 200),
      read: false,
      senderId: payload.senderId.slice(0, 128),
      linkServerId: (payload.linkServerId || '').slice(0, 128),
      linkChannelId: (payload.linkChannelId || '').slice(0, 128),
      linkDmId: (payload.linkDmId || '').slice(0, 128),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-fatal warning for cross-user notifications
    console.warn('Notification write skipped:', err);
  }
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', uid, 'items', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${uid}/items/${notificationId}`);
  }
}

export async function deleteNotification(uid: string, notificationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', uid, 'items', notificationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `notifications/${uid}/items/${notificationId}`);
  }
}

// ---------- WebRTC Voice & Video Signaling ----------

export function subscribeVoiceSignals(
  serverId: string,
  channelId: string,
  onData: (signals: VoiceSignal[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `servers/${serverId}/voiceSignals`;
  const q = query(
    collection(db, 'servers', serverId, 'voiceSignals'),
    where('channelId', '==', channelId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VoiceSignal, 'id'>) }))),
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    }
  );
}

export async function sendVoiceSignal(
  serverId: string,
  signal: Omit<VoiceSignal, 'id' | 'createdAt'>
): Promise<string> {
  try {
    const res = await addDoc(collection(db, 'servers', serverId, 'voiceSignals'), {
      ...signal,
      payload: (signal.payload || '').slice(0, 16000),
      createdAt: serverTimestamp(),
    });
    return res.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `servers/${serverId}/voiceSignals`);
  }
}

export async function deleteVoiceSignal(serverId: string, signalId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'servers', serverId, 'voiceSignals', signalId));
  } catch (err) {
    // Ignore stale cleanup failures
  }
}

// ---------- Owner Admin Dashboard ----------

export async function fetchAdminDashboardData(): Promise<{
  users: AdminUserRecord[];
  servers: AdminServerSummary[];
  bannedUsers: BannedUserRecord[];
  fetchedAt: Date;
}> {
  const [usersSnap, privateSnap, serversSnap, bannedSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(250))),
    getDocs(query(collection(db, 'usersPrivate'), limit(250))),
    getDocs(query(collection(db, 'servers'), limit(100))),
    getDocs(query(collection(db, 'bannedUsers'), limit(250))),
  ]);

  const privateByUid = new Map<string, UserPrivate>();
  privateSnap.docs.forEach((d) => {
    privateByUid.set(d.id, d.data() as UserPrivate);
  });

  const bannedByUid = new Map<string, BannedUserRecord>();
  const bannedUsers: BannedUserRecord[] = bannedSnap.docs
    .map((d) => d.data() as BannedUserRecord)
    .sort((a, b) => (b.bannedAt?.toMillis?.() ?? 0) - (a.bannedAt?.toMillis?.() ?? 0));
  bannedUsers.forEach((b) => bannedByUid.set(b.uid, b));

  const userNameByUid = new Map<string, string>();
  const users: AdminUserRecord[] = usersSnap.docs
    .map((d) => {
      const profile = d.data() as UserProfile;
      const priv = privateByUid.get(d.id);
      const ban = bannedByUid.get(d.id);
      userNameByUid.set(profile.uid, profile.displayName);
      return {
        ...profile,
        email: priv?.email || ban?.email || '',
        compactMode: priv?.compactMode,
        notificationsEnabled: priv?.notificationsEnabled,
        soundEnabled: priv?.soundEnabled,
        showOnlineStatus: priv?.showOnlineStatus,
        isBanned: Boolean(ban),
        banReason: ban?.reason || '',
        bannedAt: ban?.bannedAt ?? null,
      };
    })
    .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));

  const servers: AdminServerSummary[] = await Promise.all(
    serversSnap.docs.map(async (srvDoc) => {
      const srv = { id: srvDoc.id, ...(srvDoc.data() as Omit<ServerData, 'id'>) };
      const [membersSnap, channelsSnap] = await Promise.all([
        getDocs(query(collection(db, 'servers', srvDoc.id, 'members'), limit(100))),
        getDocs(query(collection(db, 'servers', srvDoc.id, 'channels'), limit(100))),
      ]);
      const members = membersSnap.docs
        .map((m) => m.data() as ServerMember)
        .sort((a, b) => {
          const rank = { owner: 0, admin: 1, moderator: 2, member: 3 };
          return (rank[a.role] ?? 4) - (rank[b.role] ?? 4);
        });
      return {
        ...srv,
        memberCount: members.length,
        channelCount: channelsSnap.size,
        members,
        ownerName: userNameByUid.get(srv.ownerId) || members.find((m) => m.role === 'owner')?.displayName || 'Unknown',
      };
    })
  );

  servers.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));

  return { users, servers, bannedUsers, fetchedAt: new Date() };
}

export function subscribeMyBanStatus(
  uid: string,
  onData: (ban: BannedUserRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'bannedUsers', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as BannedUserRecord) : null);
    },
    () => {
      onData(null);
    }
  );
}

export async function banUserAdmin(
  adminEmail: string,
  target: Pick<AdminUserRecord, 'uid' | 'email' | 'displayName'>,
  reason: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'bannedUsers', target.uid), {
      uid: target.uid,
      email: (target.email || '').slice(0, 160),
      displayName: (target.displayName || 'User').slice(0, 40),
      reason: (reason.trim() || 'Violated community guidelines').slice(0, 300),
      bannedBy: adminEmail,
      bannedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `bannedUsers/${target.uid}`);
  }
}

export async function unbanUserAdmin(targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'bannedUsers', targetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `bannedUsers/${targetUid}`);
  }
}

export async function setUserPremiumAdmin(targetUid: string, isPremium: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      isPremium,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function kickMemberAdmin(serverId: string, memberId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'servers', serverId, 'members', memberId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `servers/${serverId}/members/${memberId}`);
  }
}

export async function deleteServerAdmin(serverId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'servers', serverId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `servers/${serverId}`);
  }
}

