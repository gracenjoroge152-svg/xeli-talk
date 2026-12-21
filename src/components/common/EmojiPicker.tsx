import React, { useState } from 'react';
import { Search } from 'lucide-react';

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  onClose?: () => void;
  compact?: boolean;
}

const CATEGORIES: { label: string; emojis: string[] }[] = [
  {
    label: 'Popular',
    emojis: ['👍', '🔥', '🎉', '😂', '❤️', '🚀', '😎', '💯', '👏', '✨', '⚡', '👑', '🤝', '🙌', '👀', '💙'],
  },
  {
    label: 'Faces',
    emojis: ['😀', '😄', '😁', '🤣', '😊', '😍', '🤩', '😏', '🤔', '😮', '😴', '🤯', '🥳', '😇', '😅', '😭'],
  },
  {
    label: 'Gaming & Tech',
    emojis: ['🎮', '💻', '🎧', '🎤', '🖥️', '⌨️', '🕹️', '📡', '🔋', '🛠️', '⚙️', '📱', '🧠', '🎯', '🏆', '🥇'],
  },
  {
    label: 'Symbols',
    emojis: ['✅', '❌', '⚠️', '💎', '🌟', '⭐', '💫', '🌊', '❄️', '🛡️', '🔒', '📌', '💬', '📣', '🎵', '☕'],
  },
];

export const EmojiPicker: React.FC<EmojiPickerProps> = ({ onSelect, onClose, compact = false }) => {
  const [activeTab, setActiveTab] = useState(0);
  const [filter, setFilter] = useState('');

  const allEmojis = CATEGORIES.flatMap((c) => c.emojis);
  const visible = filter.trim() ? allEmojis : CATEGORIES[activeTab].emojis;

  return (
    <div
      className={`bg-[#0E1522] border border-white/15 rounded-xl shadow-2xl shadow-black/70 overflow-hidden animate-xeli-pop ${
        compact ? 'w-60' : 'w-72'
      }`}
    >
      {!compact && (
        <div className="p-2.5 border-b border-white/[0.08]">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Browse emojis..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#05080D] border border-white/10 text-xs text-white placeholder:text-[#64748B] focus:border-[#00D4FF]/50 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 mt-2 overflow-x-auto xeli-scroll">
            {CATEGORIES.map((cat, idx) => (
              <button
                key={cat.label}
                type="button"
                onClick={() => {
                  setActiveTab(idx);
                  setFilter('');
                }}
                className={`px-2 py-1 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === idx && !filter
                    ? 'bg-[#0A84FF]/25 text-[#00D4FF]'
                    : 'text-[#9BA8BC] hover:text-white hover:bg-white/5'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className={`grid ${compact ? 'grid-cols-6 gap-1 p-2' : 'grid-cols-8 gap-1 p-2.5 max-h-52 overflow-y-auto xeli-scroll'}`}>
        {visible.map((em) => (
          <button
            key={em}
            type="button"
            onClick={() => {
              onSelect(em);
              onClose?.();
            }}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#162233] text-lg transition-transform hover:scale-110 cursor-pointer"
          >
            {em}
          </button>
        ))}
      </div>
    </div>
  );
};
