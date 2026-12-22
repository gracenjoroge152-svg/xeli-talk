import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-1.5 rounded-lg bg-[#0A84FF]/15 hover:bg-[#0A84FF]/25 border border-[#00D4FF]/35 text-[#E0F7FF] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
        }`}
        title="Install XELI TALK app"
      >
        <Download className={compact ? 'w-3.5 h-3.5 text-[#00D4FF]' : 'w-4 h-4 text-[#00D4FF]'} />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded-lg bg-[#0A84FF]/15 hover:bg-[#0A84FF]/25 border border-[#00D4FF]/35 text-[#E0F7FF] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          <Share className={compact ? 'w-3.5 h-3.5 text-[#00D4FF]' : 'w-4 h-4 text-[#00D4FF]'} />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#0D131F] border border-white/10 p-5 shadow-2xl text-[#F5F8FC]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-bold text-white">Install XELI TALK</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-lg text-[#9BA8BC] hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#CBD5E1] leading-relaxed">
                1. Tap the <strong className="text-[#00D4FF]">Share</strong> button in Safari.
                <br />
                2. Scroll down and tap <strong className="text-[#00D4FF]">Add to Home Screen</strong>.
                <br />
                3. Tap <strong className="text-white">Add</strong> to launch XELI TALK full-screen like an app.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-[#0A84FF] hover:bg-[#0073E6] py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
