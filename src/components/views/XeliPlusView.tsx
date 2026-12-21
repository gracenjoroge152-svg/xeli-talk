import React from 'react';
import { Check, Crown, Shield, Sparkles, UploadCloud, Video } from 'lucide-react';
import { XeliLogo } from '../common/XeliLogo';

interface XeliPlusViewProps {
  isPremium: boolean;
}

export const XeliPlusView: React.FC<XeliPlusViewProps> = ({ isPremium }) => {
  const perks = [
    {
      icon: Crown,
      title: 'Gold Profile Badge & Frame',
      desc: 'Stand out across every server with the metallic gold Founder crown and avatar ring.',
    },
    {
      icon: Video,
      title: 'HD Video & Screen Sharing',
      desc: 'Crisp high-bitrate peer-to-peer WebRTC streams for watch parties and co-working.',
    },
    {
      icon: UploadCloud,
      title: 'Expanded File Uploads',
      desc: 'Share high-resolution images, design files, and documents seamlessly.',
    },
    {
      icon: Shield,
      title: 'Custom Role Styling',
      desc: 'Create unlimited electric blue, cyan, gold, and silver role themes for your servers.',
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto xeli-scroll bg-[#0C121C] p-6 sm:p-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="relative overflow-hidden rounded-3xl border border-[#F5C451]/30 bg-gradient-to-br from-[#1A1405] via-[#0B121E] to-[#05080D] p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5C451]">
              <Crown className="w-4 h-4" />
              <span>XELI PLUS</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              Elevate your <span className="text-[#F5C451]">XELI TALK</span> presence
            </h1>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              {isPremium
                ? 'Your account currently holds Xeli Plus gold status. Enjoy your premium badge and full creator toolkit.'
                : 'Unlock gold badge identity, enhanced media sharing, and creator perks across every server you join. Billing is not connected in this preview build.'}
            </p>
          </div>
          <div className="shrink-0">
            <XeliLogo size={72} />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {perks.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="p-5 rounded-2xl bg-[#111A27] border border-white/[0.08] space-y-2.5"
            >
              <div className="w-10 h-10 rounded-xl bg-[#F5C451]/15 border border-[#F5C451]/30 flex items-center justify-center">
                <Icon className="w-5 h-5 text-[#F5C451]" />
              </div>
              <h3 className="font-display font-bold text-white">{title}</h3>
              <p className="text-xs text-[#9BA8BC] leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        <div className="p-6 rounded-2xl bg-[#090E16] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-[#00D4FF]" />
            <div>
              <p className="text-sm font-semibold text-white">All core features are free</p>
              <p className="text-xs text-[#9BA8BC]">
                Unlimited servers, channels, DMs, roles, friends, and WebRTC voice/video calls.
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 shrink-0">
            <Check className="w-4 h-4" />
            <span>Included for everyone</span>
          </div>
        </div>
      </div>
    </div>
  );
};
