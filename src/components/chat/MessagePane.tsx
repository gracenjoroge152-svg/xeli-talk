import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Download,
  FileText,
  Paperclip,
  Pencil,
  Pin,
  Reply,
  SendHorizontal,
  Smile,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import type { Message, UserProfile } from '../../types';
import { formatFileSize, formatTimeAgo } from '../../utils/avatars';
import { Avatar } from '../common/Avatar';
import { EmojiPicker } from '../common/EmojiPicker';
import { WelcomeBanner } from '../common/WelcomeBanner';

interface MessagePaneProps {
  messages: Message[];
  currentUser: UserProfile;
  canModerate: boolean;
  placeholder: string;
  welcomeChannelName?: string;
  welcomeChannelTopic?: string;
  dmPeerName?: string;
  compactMode?: boolean;
  searchQuery?: string;
  showPinnedOnly?: boolean;
  uploadingAttachment?: boolean;
  onSendMessage: (
    content: string,
    opts?: {
      replyToId?: string;
      replyToPreview?: string;
      attachmentFile?: File;
    }
  ) => Promise<void>;
  onEditMessage: (message: Message, newContent: string) => Promise<void>;
  onDeleteMessage: (message: Message) => Promise<void>;
  onToggleReaction: (message: Message, emoji: string) => Promise<void>;
  onTogglePin?: (message: Message) => Promise<void>;
  onSelectUser?: (uid: string) => void;
}

export const MessagePane: React.FC<MessagePaneProps> = ({
  messages,
  currentUser,
  canModerate,
  placeholder,
  welcomeChannelName,
  welcomeChannelTopic,
  dmPeerName,
  compactMode = false,
  searchQuery = '',
  showPinnedOnly = false,
  uploadingAttachment = false,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onToggleReaction,
  onTogglePin,
  onSelectUser,
}) => {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [showComposerEmoji, setShowComposerEmoji] = useState(false);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [composerError, setComposerError] = useState('');

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const filteredMessages = messages.filter((m) => {
    if (showPinnedOnly && !m.isPinned) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      m.content.toLowerCase().includes(q) ||
      m.senderName.toLowerCase().includes(q) ||
      m.attachmentName.toLowerCase().includes(q)
    );
  });

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setComposerError('');
    const text = draft.trim();
    if (!text && !pendingFile) return;
    setSending(true);
    try {
      await onSendMessage(text, {
        replyToId: replyTarget?.id || '',
        replyToPreview: replyTarget
          ? `${replyTarget.senderName}: ${(replyTarget.content || replyTarget.attachmentName).slice(0, 90)}`
          : '',
        attachmentFile: pendingFile || undefined,
      });
      setDraft('');
      setPendingFile(null);
      setReplyTarget(null);
      setShowComposerEmoji(false);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const renderMessageText = (text: string) => {
    if (!text) return null;
    const parts = text.split(/(@[a-zA-Z0-9_]+)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('@') && part.length > 1) {
        return (
          <span
            key={idx}
            className="px-1.5 py-0.5 mx-0.5 rounded-md bg-[#0A84FF]/25 text-[#38BDF8] font-medium"
          >
            {part}
          </span>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const isImageAttachment = (type: string, url: string) =>
    type.startsWith('image/') || /\.(png|jpe?g|gif|webp)(\?|$)/i.test(url);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#0C121C]">
      {/* Scrollable message stream */}
      <div className="flex-1 overflow-y-auto xeli-scroll px-4 sm:px-6 py-4">
        {welcomeChannelName && !showPinnedOnly && !searchQuery.trim() && (
          <WelcomeBanner
            title="Xeli Talk!"
            subtitle="Connect. Chat. Create."
            channelName={welcomeChannelName}
            channelTopic={welcomeChannelTopic}
          />
        )}

        {dmPeerName && !searchQuery.trim() && (
          <div className="mb-6 pb-5 border-b border-white/[0.08]">
            <h3 className="font-display text-2xl font-bold text-white">{dmPeerName}</h3>
            <p className="text-sm text-[#9BA8BC] mt-1">
              This is the beginning of your private direct message history with {dmPeerName}.
            </p>
          </div>
        )}

        {showPinnedOnly && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#111A27] border border-[#00D4FF]/20 text-xs text-[#CBD5E1] flex items-center gap-2">
            <Pin className="w-3.5 h-3.5 text-[#00D4FF]" />
            <span>Showing pinned messages only ({filteredMessages.length})</span>
          </div>
        )}

        {filteredMessages.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-[#CBD5E1]">
              {searchQuery.trim()
                ? 'No messages match your search.'
                : showPinnedOnly
                  ? 'No pinned messages yet.'
                  : 'No messages here yet. Start the conversation below!'}
            </p>
          </div>
        ) : (
          <div className={compactMode ? 'space-y-1.5' : 'space-y-3'}>
            {filteredMessages.map((msg) => {
              const isOwn = msg.senderId === currentUser.uid;
              const nameColor =
                msg.senderIsPremium || msg.senderRole === 'owner'
                  ? 'text-[#F5C451]'
                  : msg.senderRole === 'admin' || msg.senderRole === 'moderator'
                    ? 'text-[#00D4FF]'
                    : 'text-[#38BDF8]';
              const createdDate = msg.createdAt?.toDate ? msg.createdAt.toDate() : null;
              const reactionEntries = Object.entries(msg.reactions || {}).filter(
                ([, uids]) => Array.isArray(uids) && uids.length > 0
              );

              return (
                <div
                  key={msg.id}
                  className={`group relative rounded-xl px-3 transition-colors hover:bg-[#111A27]/80 ${
                    compactMode ? 'py-1.5' : 'py-2.5'
                  } ${msg.isPinned ? 'bg-[#0A84FF]/[0.06] ring-1 ring-[#00D4FF]/20' : ''}`}
                >
                  {/* Hover Action Bar */}
                  <div className="hidden group-hover:flex items-center gap-0.5 absolute right-2 -top-3 z-20 bg-[#0E1522] border border-white/15 rounded-lg p-1 shadow-xl">
                    <button
                      type="button"
                      onClick={() =>
                        setReactionPickerMsgId(reactionPickerMsgId === msg.id ? null : msg.id)
                      }
                      title="Add reaction"
                      className="p-1.5 rounded-md text-[#9BA8BC] hover:text-[#00D4FF] hover:bg-white/5 cursor-pointer"
                    >
                      <SmilePlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(msg)}
                      title="Reply"
                      className="p-1.5 rounded-md text-[#9BA8BC] hover:text-white hover:bg-white/5 cursor-pointer"
                    >
                      <Reply className="w-3.5 h-3.5" />
                    </button>
                    {onTogglePin && canModerate && (
                      <button
                        type="button"
                        onClick={() => onTogglePin(msg)}
                        title={msg.isPinned ? 'Unpin message' : 'Pin message'}
                        className={`p-1.5 rounded-md hover:bg-white/5 cursor-pointer ${
                          msg.isPinned ? 'text-[#00D4FF]' : 'text-[#9BA8BC] hover:text-white'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isOwn && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMsgId(msg.id);
                          setEditingText(msg.content);
                        }}
                        title="Edit message"
                        className="p-1.5 rounded-md text-[#9BA8BC] hover:text-white hover:bg-white/5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(isOwn || canModerate) && (
                      <button
                        type="button"
                        onClick={() => onDeleteMessage(msg)}
                        title="Delete message"
                        className="p-1.5 rounded-md text-[#9BA8BC] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Per-message reaction picker popover */}
                  {reactionPickerMsgId === msg.id && (
                    <div className="absolute right-2 top-6 z-30">
                      <EmojiPicker
                        compact
                        onSelect={(em) => onToggleReaction(msg, em)}
                        onClose={() => setReactionPickerMsgId(null)}
                      />
                    </div>
                  )}

                  {msg.replyToPreview && (
                    <div className="flex items-center gap-2 ml-12 mb-1 text-xs text-[#9BA8BC]">
                      <Reply className="w-3 h-3 text-[#00D4FF] rotate-180 shrink-0" />
                      <span className="truncate">{msg.replyToPreview}</span>
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectUser?.(msg.senderId)}
                      className="cursor-pointer shrink-0 mt-0.5"
                    >
                      <Avatar
                        name={msg.senderName}
                        preset={msg.senderAvatar}
                        photoURL={msg.senderPhotoURL}
                        size={compactMode ? 'sm' : 'md'}
                        isPremium={msg.senderIsPremium}
                      />
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onSelectUser?.(msg.senderId)}
                          className={`text-sm font-semibold hover:underline cursor-pointer ${nameColor}`}
                        >
                          {msg.senderName}
                        </button>
                        {(msg.senderIsPremium || msg.senderRole === 'owner') && (
                          <Crown className="w-3.5 h-3.5 text-[#F5C451] shrink-0" aria-label="Founder or Premium" />
                        )}
                        <span className="text-[11px] text-[#64748B] font-mono-tabular">
                          {formatTimeAgo(createdDate)}
                        </span>
                        {msg.edited && (
                          <span className="text-[10px] text-[#64748B]">(edited)</span>
                        )}
                        {msg.isPinned && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-[#00D4FF]">
                            <Pin className="w-3 h-3" /> Pinned
                          </span>
                        )}
                      </div>

                      {editingMsgId === msg.id ? (
                        <div className="mt-1.5 flex items-center gap-2">
                          <input
                            type="text"
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            onKeyDown={async (e) => {
                              if (e.key === 'Enter') {
                                await onEditMessage(msg, editingText);
                                setEditingMsgId(null);
                              } else if (e.key === 'Escape') {
                                setEditingMsgId(null);
                              }
                            }}
                            autoFocus
                            className="flex-1 px-3 py-1.5 rounded-lg bg-[#05080D] border border-[#00D4FF]/40 text-sm text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              await onEditMessage(msg, editingText);
                              setEditingMsgId(null);
                            }}
                            className="p-1.5 rounded-lg bg-[#0A84FF] text-white hover:bg-[#006FE6] cursor-pointer"
                            aria-label="Save edit"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="p-1.5 rounded-lg bg-white/10 text-[#CBD5E1] hover:bg-white/20 cursor-pointer"
                            aria-label="Cancel edit"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        msg.content && (
                          <p className="text-[14px] leading-relaxed text-[#E2E8F0] mt-0.5 break-words whitespace-pre-wrap">
                            {renderMessageText(msg.content)}
                          </p>
                        )
                      )}

                      {/* Attachment rendering */}
                      {msg.attachmentUrl && (
                        <div className="mt-2">
                          {isImageAttachment(msg.attachmentType, msg.attachmentUrl) ? (
                            <a
                              href={msg.attachmentUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-block rounded-xl overflow-hidden border border-white/10 max-w-sm bg-[#05080D]"
                            >
                              <img
                                src={msg.attachmentUrl}
                                alt={msg.attachmentName || 'Shared image'}
                                referrerPolicy="no-referrer"
                                className="max-h-72 object-contain"
                              />
                            </a>
                          ) : (
                            <a
                              href={msg.attachmentUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[#090E16] border border-white/10 hover:border-[#00D4FF]/40 transition-colors max-w-sm"
                            >
                              <FileText className="w-5 h-5 text-[#00D4FF] shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-white truncate">
                                  {msg.attachmentName || 'Attachment'}
                                </p>
                                <p className="text-[11px] text-[#64748B] font-mono-tabular">
                                  {formatFileSize(msg.attachmentSize)}
                                </p>
                              </div>
                              <Download className="w-4 h-4 text-[#9BA8BC] shrink-0" />
                            </a>
                          )}
                        </div>
                      )}

                      {/* Reaction Pills (Interactive Buttons) */}
                      {reactionEntries.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {reactionEntries.map(([emoji, uids]) => {
                            const reacted = uids.includes(currentUser.uid);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => onToggleReaction(msg, emoji)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer border ${
                                  reacted
                                    ? 'bg-[#0A84FF]/25 border-[#00D4FF]/50 text-white'
                                    : 'bg-[#111A27] border-white/10 text-[#CBD5E1] hover:border-white/25'
                                }`}
                              >
                                <span>{emoji}</span>
                                <span className="font-mono-tabular text-[11px]">{uids.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="px-4 sm:px-6 pb-4 pt-2 shrink-0 bg-[#0C121C]">
        {composerError && (
          <div className="mb-2 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-2">
            <span>{composerError}</span>
            <button type="button" onClick={() => setComposerError('')} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {replyTarget && (
          <div className="mb-2 px-3 py-1.5 rounded-lg bg-[#111A27] border border-white/10 text-xs text-[#CBD5E1] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Reply className="w-3.5 h-3.5 text-[#00D4FF] shrink-0" />
              <span className="truncate">
                Replying to <strong className="text-white">{replyTarget.senderName}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              className="text-[#9BA8BC] hover:text-white cursor-pointer"
              aria-label="Cancel reply"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {pendingFile && (
          <div className="mb-2 px-3 py-2 rounded-lg bg-[#111A27] border border-[#00D4FF]/25 text-xs text-[#CBD5E1] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Paperclip className="w-3.5 h-3.5 text-[#00D4FF] shrink-0" />
              <span className="truncate text-white">{pendingFile.name}</span>
              <span className="text-[#64748B] font-mono-tabular">
                {formatFileSize(pendingFile.size)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPendingFile(null)}
              className="text-[#9BA8BC] hover:text-white cursor-pointer"
              aria-label="Remove file"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="relative flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept="image/*,.pdf,.txt,.zip,.doc,.docx"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setPendingFile(f);
              e.target.value = '';
            }}
          />

          <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#111A27] border border-white/10 focus-within:border-[#00D4FF]/50 transition-colors">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach image or file"
              className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-[#0A84FF]/25 text-[#CBD5E1] hover:text-[#00D4FF] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={placeholder}
              maxLength={2000}
              className="flex-1 bg-transparent text-sm text-white placeholder:text-[#64748B] focus:outline-none min-w-0"
            />

            <button
              type="button"
              onClick={() => setShowComposerEmoji((v) => !v)}
              title="Open emoji picker"
              className="p-1.5 rounded-lg text-[#9BA8BC] hover:text-[#00D4FF] hover:bg-white/5 transition-colors shrink-0 cursor-pointer"
            >
              <Smile className="w-5 h-5" />
            </button>
          </div>

          <button
            type="submit"
            disabled={sending || uploadingAttachment || (!draft.trim() && !pendingFile)}
            title="Send message"
            className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0A84FF] to-[#00B8FF] hover:from-[#0073E6] hover:to-[#00A3E6] text-white flex items-center justify-center shadow-lg shadow-[#0A84FF]/25 disabled:opacity-40 transition-all shrink-0 cursor-pointer"
          >
            <SendHorizontal className="w-5 h-5" />
          </button>

          {showComposerEmoji && (
            <div className="absolute right-12 bottom-14 z-40">
              <EmojiPicker
                onSelect={(em) => setDraft((prev) => prev + em)}
                onClose={() => setShowComposerEmoji(false)}
              />
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
