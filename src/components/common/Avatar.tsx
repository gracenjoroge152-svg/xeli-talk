import React from 'react';
import { Crown, Shield } from 'lucide-react';
import type { PresenceStatus } from '../../types';
import { getAvatarMeta, getInitials } from '../../utils/avatars';

interface AvatarProps {
  name: string;
  preset?: string;
  photoURL?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  status?: PresenceStatus;
  showStatus?: boolean;
  isPremium?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 'w-6 h-6 text-[10px]', dot: 'w-2.5 h-2.5 border-[1.5px]' },
  sm: { box: 'w-8 h-8 text-xs', dot: 'w-3 h-3 border-2' },
  md: { box: 'w-10 h-10 text-sm', dot: 'w-3.5 h-3.5 border-2' },
  lg: { box: 'w-14 h-14 text-lg', dot: 'w-4 h-4 border-2' },
  xl: { box: 'w-20 h-20 text-2xl', dot: 'w-5 h-5 border-[3px]' },
};

const STATUS_COLORS: Record<PresenceStatus, string> = {
  online: 'bg-emerald-500',
  idle: 'bg-amber-400',
  dnd: 'bg-rose-500',
  offline: 'bg-slate-500',
};

export const Avatar: React.FC<AvatarProps> = ({
  name,
  preset = 'xeli-blue',
  photoURL,
  size = 'md',
  status = 'online',
  showStatus = false,
  isPremium = false,
  className = '',
}) => {
  const [imgError, setImgError] = React.useState(false);
  const meta = getAvatarMeta(preset);
  const sizing = SIZE_MAP[size];

  const showImg = Boolean(photoURL && !imgError);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div
        className={`${sizing.box} rounded-full flex items-center justify-center font-display font-bold text-white overflow-hidden ring-1 ring-white/15 select-none`}
        style={{
          background: isPremium
            ? 'linear-gradient(135deg, #211805 0%, #B48216 65%, #F5C451 100%)'
            : `linear-gradient(135deg, ${meta.bgFrom} 0%, ${meta.bgTo} 100%)`,
          boxShadow: isPremium ? '0 0 0 1.5px rgba(245, 196, 81, 0.5)' : undefined,
        }}
      >
        {showImg ? (
          <img
            src={photoURL}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : preset === 'gold-crown' ? (
          <Crown className="w-1/2 h-1/2 text-[#F5C451]" />
        ) : preset === 'cyber-cyan' ? (
          <Shield className="w-1/2 h-1/2 text-[#67E8F9]" />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>

      {showStatus && (
        <span
          aria-label={`Status: ${status}`}
          className={`absolute -bottom-0.5 -right-0.5 rounded-full border-[#090E16] ${sizing.dot} ${STATUS_COLORS[status]}`}
        />
      )}
    </div>
  );
};
