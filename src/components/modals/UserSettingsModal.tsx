import React, { useState } from 'react';
import { LogOut, Save } from 'lucide-react';
import type { PresenceStatus, UserPrivate, UserProfile } from '../../types';
import { AVATAR_PRESETS } from '../../utils/avatars';
import { Avatar } from '../common/Avatar';
import { Modal } from '../common/Modal';

interface UserSettingsModalProps {
  open: boolean;
  profile: UserProfile;
  privateData: UserPrivate | null;
  onClose: () => void;
  onSaveProfile: (updates: Partial<UserProfile>) => Promise<void>;
  onSavePrivate: (updates: Partial<UserPrivate>) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const UserSettingsModal: React.FC<UserSettingsModalProps> = ({
  open,
  profile,
  privateData,
  onClose,
  onSaveProfile,
  onSavePrivate,
  onSignOut,
}) => {
  const [tab, setTab] = useState<'profile' | 'preferences'>('profile');
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [customStatus, setCustomStatus] = useState(profile.customStatus);
  const [status, setStatus] = useState<PresenceStatus>(profile.status);
  const [avatarPreset, setAvatarPreset] = useState(profile.avatarPreset);
  const [isDiscoverable, setIsDiscoverable] = useState(profile.isDiscoverable);
  const [compactMode, setCompactMode] = useState(privateData?.compactMode ?? false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    privateData?.notificationsEnabled ?? true
  );
  const [soundEnabled, setSoundEnabled] = useState(privateData?.soundEnabled ?? true);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (open) {
      setDisplayName(profile.displayName);
      setBio(profile.bio);
      setCustomStatus(profile.customStatus);
      setStatus(profile.status);
      setAvatarPreset(profile.avatarPreset);
      setIsDiscoverable(profile.isDiscoverable);
      setCompactMode(privateData?.compactMode ?? false);
      setNotificationsEnabled(privateData?.notificationsEnabled ?? true);
      setSoundEnabled(privateData?.soundEnabled ?? true);
    }
  }, [open, profile, privateData]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim() || profile.displayName,
        bio,
        customStatus,
        status,
        avatarPreset,
        isDiscoverable,
      });
      await onSavePrivate({
        compactMode,
        notificationsEnabled,
        soundEnabled,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="User Settings"
      subtitle={`Signed in as ${privateData?.email || profile.handle}`}
      maxWidthClass="max-w-xl"
    >
      <div className="grid grid-cols-2 p-1 bg-[#05080D] rounded-xl border border-white/[0.06] mb-5">
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            tab === 'profile' ? 'bg-[#111A27] text-white' : 'text-[#9BA8BC] hover:text-white'
          }`}
        >
          My Profile
        </button>
        <button
          type="button"
          onClick={() => setTab('preferences')}
          className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            tab === 'preferences' ? 'bg-[#111A27] text-white' : 'text-[#9BA8BC] hover:text-white'
          }`}
        >
          Preferences
        </button>
      </div>

      {tab === 'profile' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-4 p-4 rounded-xl bg-[#05080D] border border-white/[0.08]">
            <Avatar
              name={displayName || profile.displayName}
              preset={avatarPreset}
              photoURL={profile.photoURL}
              size="lg"
              status={status}
              showStatus
              isPremium={profile.isPremium}
            />
            <div className="min-w-0">
              <p className="font-display font-bold text-white truncate">
                {displayName || profile.displayName}
              </p>
              <p className="text-xs text-[#00D4FF] font-mono-tabular">{profile.handle}</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Avatar Style</label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {AVATAR_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setAvatarPreset(p.id)}
                  title={p.label}
                  className={`flex flex-col items-center p-2 rounded-xl border transition-colors cursor-pointer ${
                    avatarPreset === p.id
                      ? 'border-[#00D4FF] bg-[#0A84FF]/15'
                      : 'border-white/10 bg-[#05080D] hover:border-white/25'
                  }`}
                >
                  <Avatar name={displayName || 'X'} preset={p.id} size="sm" />
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Display Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={40}
                className="w-full px-3 py-2 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Presence Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PresenceStatus)}
                className="w-full px-3 py-2 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white cursor-pointer"
              >
                <option value="online">Online</option>
                <option value="idle">Idle</option>
                <option value="dnd">Do Not Disturb</option>
                <option value="offline">Appear Offline</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Custom Status</label>
            <input
              type="text"
              value={customStatus}
              onChange={(e) => setCustomStatus(e.target.value)}
              placeholder="e.g. Building on XELI TALK"
              maxLength={80}
              className="w-full px-3 py-2 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9BA8BC] mb-1.5">Bio</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={2}
              maxLength={200}
              className="w-full px-3 py-2 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white resize-none"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {[
            {
              label: 'Compact Chat Mode',
              desc: 'Show tighter spacing between messages.',
              value: compactMode,
              set: setCompactMode,
            },
            {
              label: 'Desktop Notifications',
              desc: 'Alert on mentions, DMs, and friend requests.',
              value: notificationsEnabled,
              set: setNotificationsEnabled,
            },
            {
              label: 'Interface Sounds',
              desc: 'Play subtle cues for voice actions.',
              value: soundEnabled,
              set: setSoundEnabled,
            },
            {
              label: 'Discoverable Profile',
              desc: 'Allow others to find you in Add Friend search.',
              value: isDiscoverable,
              set: setIsDiscoverable,
            },
          ].map((item) => (
            <label
              key={item.label}
              className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#05080D] border border-white/[0.08] cursor-pointer"
            >
              <div>
                <p className="text-sm font-semibold text-white">{item.label}</p>
                <p className="text-xs text-[#9BA8BC]">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={item.value}
                onChange={(e) => item.set(e.target.checked)}
                className="w-4 h-4 accent-[#0A84FF]"
              />
            </label>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-5 mt-5 border-t border-white/[0.08]">
        <button
          type="button"
          onClick={async () => {
            await onSignOut();
            onClose();
          }}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[#9BA8BC] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#006FE6] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
