import React from 'react';
import { Crown, MessageSquare, Shield, UserPlus } from 'lucide-react';
import type { ServerMember } from '../../types';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';

interface MemberProfileModalProps {
  member: ServerMember | null;
  currentUid: string;
  onClose: () => void;
  onStartDM: (member: ServerMember) => void;
  onAddFriend: (member: ServerMember) => void;
}

export const MemberProfileModal: React.FC<MemberProfileModalProps> = ({
  member,
  currentUid,
  onClose,
  onStartDM,
  onAddFriend,
}) => {
  if (!member) return null;
  const isMe = member.uid === currentUid;
  const isOwner = member.role === 'owner';

  return (
    <Modal open={Boolean(member)} onClose={onClose} title="Member Profile" maxWidthClass="max-w-sm">
      <div className="flex flex-col items-center text-center space-y-3">
        <Avatar
          name={member.displayName}
          preset={member.avatarPreset}
          photoURL={member.photoURL}
          size="xl"
          status={member.status}
          showStatus
          isPremium={member.isPremium || isOwner}
        />

        <div>
          <h3 className="font-display text-xl font-bold text-white flex items-center justify-center gap-1.5">
            <span>{member.nickname || member.displayName}</span>
            {isOwner && <Crown className="w-4 h-4 text-[#F5C451]" />}
            {!isOwner && (member.role === 'admin' || member.role === 'moderator') && (
              <Shield className="w-4 h-4 text-[#00D4FF]" />
            )}
          </h3>
          <p className="text-xs text-[#64748B] font-mono-tabular">
            {member.displayName}#{member.tag}
          </p>
        </div>

        <div className="text-xs text-[#00D4FF] capitalize font-medium">
          {member.customRoleTitle || member.role}
        </div>

        {member.customStatus && (
          <p className="text-xs text-[#CBD5E1] px-3 py-2 rounded-lg bg-[#05080D] border border-white/10 w-full">
            {member.customStatus}
          </p>
        )}

        {!isMe && (
          <div className="grid grid-cols-2 gap-2.5 w-full pt-2">
            <button
              type="button"
              onClick={() => {
                onStartDM(member);
                onClose();
              }}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#006FE6] text-white text-xs font-semibold cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              Message
            </button>
            <button
              type="button"
              onClick={() => {
                onAddFriend(member);
                onClose();
              }}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#111A27] hover:bg-[#162233] border border-white/15 text-white text-xs font-semibold cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-[#00D4FF]" />
              Add Friend
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
};
