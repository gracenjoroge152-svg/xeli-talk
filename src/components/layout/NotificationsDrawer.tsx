import React from 'react';
import { Bell, Check, Trash2, X } from 'lucide-react';
import type { NotificationItem } from '../../types';
import { formatTimeAgo } from '../../utils/avatars';

interface NotificationsDrawerProps {
  open: boolean;
  items: NotificationItem[];
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenNotification: (item: NotificationItem) => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  items,
  onClose,
  onMarkRead,
  onDelete,
  onOpenNotification,
}) => {
  if (!open) return null;

  return (
    <div className="fixed right-4 top-16 z-50 w-80 sm:w-96 max-h-[75vh] flex flex-col bg-[#0C121C] border border-white/15 rounded-2xl shadow-2xl shadow-black/75 overflow-hidden animate-xeli-pop">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/[0.08]">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#00D4FF]" />
          <h3 className="font-display text-sm font-bold text-white">Notifications</h3>
          <span className="text-xs text-[#64748B] font-mono-tabular">({items.length})</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-[#9BA8BC] hover:text-white hover:bg-white/10 cursor-pointer"
          aria-label="Close notifications"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto xeli-scroll divide-y divide-white/[0.06]">
        {items.length === 0 ? (
          <div className="py-12 px-6 text-center text-xs text-[#9BA8BC]">
            You&apos;re all caught up. No notifications yet.
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className={`px-4 py-3 flex items-start gap-3 transition-colors hover:bg-[#111A27] ${
                !item.read ? 'bg-[#0A84FF]/[0.07]' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onOpenNotification(item);
                  onClose();
                }}
                className="flex-1 text-left min-w-0 cursor-pointer"
              >
                <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                <p className="text-xs text-[#9BA8BC] mt-0.5 line-clamp-2">{item.body}</p>
                <p className="text-[11px] text-[#64748B] mt-1 font-mono-tabular">
                  {formatTimeAgo(item.createdAt?.toDate?.() ?? null)}
                </p>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                {!item.read && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(item.id)}
                    title="Mark as read"
                    className="p-1 rounded-md text-[#00D4FF] hover:bg-white/10 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  title="Dismiss notification"
                  className="p-1 rounded-md text-[#64748B] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
