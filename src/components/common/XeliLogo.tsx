import React from 'react';

interface XeliLogoProps {
  size?: number;
  withOrbit?: boolean;
  className?: string;
}

export const XeliLogo: React.FC<XeliLogoProps> = ({
  size = 40,
  withOrbit = true,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="XELI TALK logo"
    >
      <defs>
        <linearGradient id={`${uid}-left`} x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00E5FF" />
          <stop offset="55%" stopColor="#0A84FF" />
          <stop offset="100%" stopColor="#0052CC" />
        </linearGradient>
        <linearGradient id={`${uid}-right`} x1="54" y1="8" x2="10" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E2F6FF" />
          <stop offset="35%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0066FF" />
        </linearGradient>
        <linearGradient id={`${uid}-orbit`} x1="6" y1="42" x2="58" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00D4FF" stopOpacity="0.1" />
          <stop offset="45%" stopColor="#00D4FF" />
          <stop offset="85%" stopColor="#7DD3FC" />
          <stop offset="100%" stopColor="#0A84FF" stopOpacity="0.2" />
        </linearGradient>
      </defs>

      {/* Main dynamic X geometry */}
      <path
        d="M12 10H25.5L35 27.5L26 42L12 10Z"
        fill={`url(#${uid}-left)`}
      />
      <path
        d="M27.5 34L36.5 22L52 54H38.5L27.5 34Z"
        fill={`url(#${uid}-left)`}
      />
      <path
        d="M52 10H39.5L12 54H24.5L52 10Z"
        fill={`url(#${uid}-right)`}
      />

      {/* Precision diagonal cyan orbit swoosh */}
      {withOrbit && (
        <>
          <path
            d="M7 42C14 33 34 22 57 18"
            stroke={`url(#${uid}-orbit)`}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="53.5" cy="18.6" r="2.2" fill="#E0F7FF" />
        </>
      )}
    </svg>
  );
};
