import React from 'react';
import { Crown, Shield, X } from 'lucide-react';
import type { ServerMember } from '../../types';
import { Avatar } from '../common/Avatar';

interface MemberPanelProps {
  members: ServerMember[];
  onSelectMember: (member: ServerMember) => void;
  onCloseMobile?: () => void;
}

export const MemberPanel: React.FC<MemberPanelProps> = ({
  members,
  onSelectMember,
  onCloseMobile,
}) => {
  const online = members.filter((m) => m.status !== 'offline');
  const offline = members.filter((m) => m.status === 'offline');

  const renderMemberRow = (member: ServerMember, dimmed = false) => {
    const isOwner = member.role === 'owner';
    const isMod = member.role === 'admin' || member.role === 'moderator';
    const nameColor =
      isOwner || member.isPremium
        ? '#F5C451'
        : isMod
          ? '#00D4FF'
          : member.roleColor || '#E2E8F0';

    return (
      <button
        key={member.uid}
        type="button"
        onClick={() => onSelectMember(member)}
        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[#162233] transition-colors text-left cursor-pointer ${
          dimmed ? 'opacity-50 hover:opacity-85' : ''
        }`}
      >
        <Avatar
          name={member.nickname || member.displayName}
          preset={member.avatarPreset}
          photoURL={member.photoURL}
          size="sm"
          status={member.status}
          showStatus
          isPremium={member.isPremium || isOwner}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className="text-sm font-semibold truncate"
              style={{ color: dimmed ? '#9BA8BC' : nameColor }}
            >
              {member.nickname || member.displayName}
            </span>
            {isOwner && <Crown className="w-3.5 h-3.5 text-[#F5C451] shrink-0" />}
            {!isOwner && isMod && <Shield className="w-3.5 h-3.5 text-[#00D4FF] shrink-0" />}
          </div>
          <p className="text-[11px] text-[#64748B] truncate capitalize">
            {member.customStatus || (member.status === 'dnd' ? 'Do Not Disturb' : member.status)}
          </p>
        </div>
      </button>
    );
  };

  return (
    <aside className="w-60 bg-[#090E16] border-l border-white/[0.08] flex flex-col shrink-0 h-full">
      <div className="h-14 px-4 flex items-center justify-between border-b border-white/[0.06] shrink-0">
        <span className="text-xs font-semibold tracking-wider text-[#9BA8BC] uppercase">
          Members
        </span>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1 rounded-md text-[#9BA8BC] hover:text-white cursor-pointer"
            aria-label="Close member list"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto xeli-scroll p-3 space-y-5">
        <div>
          <div className="px-2 mb-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase font-mono-tabular">
            Online — {online.length}
          </div>
          <div className="space-y-0.5">{online.map((m) => renderMemberRow(m))}</div>
        </div>

        {offline.length > 0 && (
          <div>
            <div className="px-2 mb-1.5 text-[11px] font-semibold tracking-wider text-[#64748B] uppercase font-mono-tabular">
              Offline — {offline.length}
            </div>
            <div className="space-y-0.5">{offline.map((m) => renderMemberRow(m, true))}</div>
          </div>
        )}
      </div>
    </aside>
  );
};
