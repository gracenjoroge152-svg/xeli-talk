import React, { useState } from 'react';
import {
  Check,
  MessageSquare,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { searchDiscoverableUsers } from '../../firebase/service';
import type { Friendship, UserProfile } from '../../types';
import { Avatar } from '../common/Avatar';

interface FriendsViewProps {
  currentUser: UserProfile;
  friendships: Friendship[];
  onSendFriendRequest: (target: UserProfile) => Promise<void>;
  onAcceptRequest: (friendship: Friendship) => Promise<void>;
  onRemoveFriendship: (friendshipId: string) => Promise<void>;
  onStartDM: (peer: {
    uid: string;
    displayName: string;
    tag: string;
    avatarPreset: string;
    photoURL: string;
    status: 'online' | 'idle' | 'dnd' | 'offline';
  }) => Promise<void>;
}

type FriendsTab = 'all' | 'pending' | 'add';

export const FriendsView: React.FC<FriendsViewProps> = ({
  currentUser,
  friendships,
  onSendFriendRequest,
  onAcceptRequest,
  onRemoveFriendship,
  onStartDM,
}) => {
  const [tab, setTab] = useState<FriendsTab>('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const accepted = friendships.filter((f) => f.status === 'accepted');
  const pendingIncoming = friendships.filter(
    (f) => f.status === 'pending' && f.recipientId === currentUser.uid
  );
  const pendingOutgoing = friendships.filter(
    (f) => f.status === 'pending' && f.requesterId === currentUser.uid
  );

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    setFeedback('');
    setSearching(true);
    try {
      const results = await searchDiscoverableUsers(searchInput);
      setSearchResults(results.filter((u) => u.uid !== currentUser.uid));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const getOther = (f: Friendship) => {
    if (f.requesterId === currentUser.uid) {
      return {
        uid: f.recipientId,
        displayName: f.recipientName,
        tag: f.recipientTag,
        avatarPreset: f.recipientAvatar,
      };
    }
    return {
      uid: f.requesterId,
      displayName: f.requesterName,
      tag: f.requesterTag,
      avatarPreset: f.requesterAvatar,
    };
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0C121C] min-h-0">
      {/* Header tabs */}
      <div className="h-14 px-6 border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0 overflow-x-auto xeli-scroll">
        <div className="flex items-center gap-3 shrink-0">
          <Users className="w-5 h-5 text-[#00D4FF]" />
          <h2 className="font-display text-base font-bold text-white whitespace-nowrap">Friends</h2>
          <div className="h-5 w-px bg-white/10" />
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === 'all'
                ? 'bg-[#162233] text-white'
                : 'text-[#9BA8BC] hover:text-white hover:bg-white/5'
            }`}
          >
            All ({accepted.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('pending')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === 'pending'
                ? 'bg-[#162233] text-white'
                : 'text-[#9BA8BC] hover:text-white hover:bg-white/5'
            }`}
          >
            Pending ({pendingIncoming.length + pendingOutgoing.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('add');
              handleSearch();
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === 'add'
                ? 'bg-[#0A84FF] text-white'
                : 'bg-[#0A84FF]/20 text-[#38BDF8] hover:bg-[#0A84FF]/30'
            }`}
          >
            Add Friend
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto xeli-scroll p-6">
        {feedback && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
            {feedback}
          </div>
        )}
        {error && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}

        {tab === 'all' && (
          <div className="max-w-3xl space-y-2">
            {accepted.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <UserCheck className="w-10 h-10 text-[#64748B] mx-auto" />
                <h3 className="font-display text-lg font-semibold text-white">No friends yet</h3>
                <p className="text-sm text-[#9BA8BC]">
                  Find people by name or tag to start chatting in direct messages.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTab('add');
                    handleSearch();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#006FE6] text-white text-sm font-semibold cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Add a Friend
                </button>
              </div>
            ) : (
              accepted.map((f) => {
                const other = getOther(f);
                return (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#111A27] border border-white/[0.06] hover:border-[#00D4FF]/25 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={other.displayName} preset={other.avatarPreset} size="md" status="online" showStatus />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {other.displayName}{' '}
                          <span className="text-xs text-[#64748B] font-mono-tabular">#{other.tag}</span>
                        </p>
                        <p className="text-xs text-[#9BA8BC]">Friend</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onStartDM({
                            uid: other.uid,
                            displayName: other.displayName,
                            tag: other.tag,
                            avatarPreset: other.avatarPreset,
                            photoURL: '',
                            status: 'online',
                          })
                        }
                        className="p-2 rounded-lg bg-[#0A84FF]/15 text-[#38BDF8] hover:bg-[#0A84FF] hover:text-white transition-colors cursor-pointer"
                        title="Send Direct Message"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveFriendship(f.id)}
                        className="p-2 rounded-lg bg-white/5 text-[#9BA8BC] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Remove friend"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'pending' && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-3 font-mono-tabular">
                Incoming Requests — {pendingIncoming.length}
              </h3>
              {pendingIncoming.length === 0 ? (
                <p className="text-sm text-[#9BA8BC]">No incoming requests.</p>
              ) : (
                <div className="space-y-2">
                  {pendingIncoming.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#111A27] border border-white/[0.08]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={f.requesterName} preset={f.requesterAvatar} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {f.requesterName}{' '}
                            <span className="text-xs text-[#64748B] font-mono-tabular">
                              #{f.requesterTag}
                            </span>
                          </p>
                          <p className="text-xs text-[#00D4FF]">Incoming friend request</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await onAcceptRequest(f);
                            setFeedback(`You are now friends with ${f.requesterName}!`);
                          }}
                          className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500 hover:text-white transition-colors cursor-pointer"
                          title="Accept request"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveFriendship(f.id)}
                          className="p-2 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
                          title="Decline request"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-3 font-mono-tabular">
                Sent Requests — {pendingOutgoing.length}
              </h3>
              {pendingOutgoing.length === 0 ? (
                <p className="text-sm text-[#9BA8BC]">No outgoing requests.</p>
              ) : (
                <div className="space-y-2">
                  {pendingOutgoing.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#111A27] border border-white/[0.06]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={f.recipientName} preset={f.recipientAvatar} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {f.recipientName}{' '}
                            <span className="text-xs text-[#64748B] font-mono-tabular">
                              #{f.recipientTag}
                            </span>
                          </p>
                          <p className="text-xs text-[#9BA8BC]">Pending response</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveFriendship(f.id)}
                        className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-rose-500/15 text-xs text-[#9BA8BC] hover:text-rose-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'add' && (
          <div className="max-w-3xl space-y-5">
            <div>
              <h3 className="font-display text-lg font-bold text-white">Find People on XELI TALK</h3>
              <p className="text-xs text-[#9BA8BC] mt-1">
                Search by display name or 4-digit tag (your tag is{' '}
                <span className="font-mono-tabular text-[#00D4FF]">{currentUser.handle}</span>).
              </p>
            </div>

            <form onSubmit={handleSearch} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search username or #tag..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#05080D] border border-white/10 focus:border-[#00D4FF]/60 focus:outline-none text-sm text-white placeholder:text-[#64748B]"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="px-5 py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#006FE6] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {searching ? 'Searching...' : 'Search'}
              </button>
            </form>

            <div className="space-y-2">
              {searchResults.length === 0 ? (
                <p className="text-sm text-[#9BA8BC] py-4">
                  {searching
                    ? 'Looking up discoverable users...'
                    : 'No other discoverable members found yet. Share XELI TALK with a friend to connect!'}
                </p>
              ) : (
                searchResults.map((user) => {
                  const alreadyConnected = friendships.some((f) =>
                    f.participantIds.includes(user.uid)
                  );
                  return (
                    <div
                      key={user.uid}
                      className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#111A27] border border-white/[0.08]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          name={user.displayName}
                          preset={user.avatarPreset}
                          photoURL={user.photoURL}
                          size="md"
                          status={user.status}
                          showStatus
                          isPremium={user.isPremium}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {user.displayName}{' '}
                            <span className="text-xs text-[#64748B] font-mono-tabular">
                              #{user.tag}
                            </span>
                          </p>
                          <p className="text-xs text-[#9BA8BC] truncate">
                            {user.customStatus || user.bio}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onStartDM(user)}
                          className="p-2 rounded-lg bg-white/5 hover:bg-[#0A84FF]/25 text-[#CBD5E1] hover:text-[#38BDF8] transition-colors cursor-pointer"
                          title="Direct Message"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={alreadyConnected}
                          onClick={async () => {
                            setError('');
                            setFeedback('');
                            try {
                              await onSendFriendRequest(user);
                              setFeedback(`Friend request sent to ${user.displayName}!`);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Failed to send request.');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A84FF] hover:bg-[#006FE6] text-white text-xs font-semibold disabled:opacity-45 transition-colors cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          {alreadyConnected ? 'Connected' : 'Add Friend'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
