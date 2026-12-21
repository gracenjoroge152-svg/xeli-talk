import React from 'react';
import { getInitials } from '../../utils/avatars';
import { XeliLogo } from './XeliLogo';

interface ServerIconProps {
  name: string;
  preset?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-8 h-8 text-xs rounded-lg',
  md: 'w-11 h-11 text-sm rounded-2xl',
  lg: 'w-14 h-14 text-lg rounded-2xl',
};

export const ServerIcon: React.FC<ServerIconProps> = ({
  name,
  preset = 'initials',
  color = '#0A84FF',
  size = 'md',
  active = false,
  className = '',
}) => {
  return (
    <div
      className={`${SIZE_CLASSES[size]} flex items-center justify-center font-display font-bold text-white shrink-0 select-none transition-all duration-150 ${className}`}
      style={{
        background:
          preset === 'xeli'
            ? 'linear-gradient(145deg, #051326 0%, #0A2545 100%)'
            : `linear-gradient(145deg, #0B121E 0%, ${color}40 100%)`,
        boxShadow: active
          ? `0 0 0 2px ${color}, 0 0 18px ${color}55`
          : `inset 0 0 0 1px rgba(255,255,255,0.1)`,
      }}
    >
      {preset === 'xeli' ? (
        <XeliLogo size={size === 'sm' ? 20 : size === 'lg' ? 34 : 26} />
      ) : (
        <span style={{ color: color === '#CBD5E1' ? '#F8FAFC' : '#FFFFFF' }}>
          {getInitials(name)}
        </span>
      )}
    </div>
  );
};
