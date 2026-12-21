import React from 'react';
import { Rocket } from 'lucide-react';
import { XeliLogo } from './XeliLogo';

interface WelcomeBannerProps {
  title?: string;
  subtitle?: string;
  channelName?: string;
  channelTopic?: string;
}

export const WelcomeBanner: React.FC<WelcomeBannerProps> = ({
  title = 'Xeli Talk!',
  subtitle = 'Connect. Chat. Create.',
  channelName,
  channelTopic,
}) => {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#00D4FF]/15 bg-[#060B14] mb-6 select-none">
      {/* Flowing electric blue & cyan wave artwork */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        viewBox="0 0 900 280"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="bannerCenterGlow" cx="50%" cy="38%" r="48%">
            <stop offset="0%" stopColor="#0A84FF" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#0052CC" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#060B14" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="bannerWaveA" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0052CC" stopOpacity="0.05" />
            <stop offset="35%" stopColor="#0A84FF" stopOpacity="0.45" />
            <stop offset="65%" stopColor="#00D4FF" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#0A84FF" stopOpacity="0.05" />
          </linearGradient>
          <linearGradient id="bannerWaveB" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00D4FF" stopOpacity="0.05" />
            <stop offset="45%" stopColor="#0284C7" stopOpacity="0.42" />
            <stop offset="85%" stopColor="#38BDF8" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#060B14" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="900" height="280" fill="url(#bannerCenterGlow)" />
        <path
          d="M-40 215 C 140 70, 290 250, 480 125 C 660 10, 770 190, 960 95 L 960 280 L -40 280 Z"
          fill="url(#bannerWaveB)"
          opacity="0.32"
        />
        <path
          d="M-40 160 C 160 270, 320 55, 510 155 C 690 250, 810 60, 960 140"
          fill="none"
          stroke="url(#bannerWaveA)"
          strokeWidth="2.5"
        />
        <path
          d="M-40 210 C 140 110, 330 275, 520 185 C 710 95, 810 210, 960 175"
          fill="none"
          stroke="url(#bannerWaveA)"
          strokeWidth="1.6"
          opacity="0.7"
        />
      </svg>

      <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 pt-9 pb-7">
        <div className="mb-3 drop-shadow-[0_0_24px_rgba(0,212,255,0.45)]">
          <XeliLogo size={76} />
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
          Welcome to <span className="text-[#00D4FF]">{title}</span>
        </h2>
        <p className="text-sm sm:text-base text-[#CBD5E1] mt-1.5 font-medium">
          {subtitle}
        </p>

        {channelName && (
          <div className="mt-6 w-full max-w-xl flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-[#0C121C]/85 border border-white/10 backdrop-blur-sm text-left">
            <div className="w-8 h-8 rounded-lg bg-[#0A84FF]/15 border border-[#00D4FF]/25 flex items-center justify-center shrink-0">
              <Rocket className="w-4 h-4 text-[#00D4FF]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                This is your server&apos;s <span className="text-[#00D4FF]">#{channelName}</span> channel.
              </p>
              <p className="text-xs text-[#9BA8BC] truncate">
                {channelTopic || 'Be respectful, have fun, and enjoy your stay!'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
