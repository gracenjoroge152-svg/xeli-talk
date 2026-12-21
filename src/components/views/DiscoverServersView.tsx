import React, { useEffect, useState } from 'react';
import { Compass, KeyRound, Plus, Users } from 'lucide-react';
import { fetchPublicServers } from '../../firebase/service';
import type { ServerData, ServerMembershipIndex } from '../../types';
import { ServerIcon } from '../common/ServerIcon';

interface DiscoverServersViewProps {
  joinedServers: ServerMembershipIndex[];
  onJoinPublicServer: (server: ServerData) => Promise<void>;
  onOpenCreateServer: () => void;
  onOpenJoinByCode: () => void;
  onSelectServer: (serverId: string) => void;
}

export const DiscoverServersView: React.FC<DiscoverServersViewProps> = ({
  joinedServers,
  onJoinPublicServer,
  onOpenCreateServer,
  onOpenJoinByCode,
  onSelectServer,
}) => {
  const [servers, setServers] = useState<ServerData[]>([]);
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchPublicServers()
      .then((list) => {
        if (active) setServers(list);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load communities.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const joinedSet = new Set(joinedServers.map((s) => s.serverId));

  return (
    <div className="flex-1 overflow-y-auto xeli-scroll bg-[#0C121C] p-6 sm:p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Hero Card */}
        <div className="relative overflow-hidden rounded-3xl border border-[#00D4FF]/20 bg-gradient-to-br from-[#061124] via-[#09162B] to-[#05080D] p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#00D4FF]">
              <Compass className="w-4 h-4" />
              <span>Discover Communities</span>
            </div>
            <h1 className="font-display text-3xl font-extrabold text-white tracking-tight">
              Find your next XELI TALK server
            </h1>
            <p className="text-sm text-[#9BA8BC]">
              Join a public community, enter an invite code for a private group, or launch your own server with text, announcement, and voice channels.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenJoinByCode}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#111A27] hover:bg-[#162233] border border-white/15 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[#00D4FF]" />
              Join with Code
            </button>
            <button
              type="button"
              onClick={onOpenCreateServer}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0A84FF] to-[#00B8FF] hover:from-[#0073E6] hover:to-[#00A3E6] text-white text-sm font-semibold transition-all shadow-lg shadow-[#0A84FF]/25 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Server
            </button>
          </div>
        </div>

        {error && (
          <div className="px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div>
          <h2 className="font-display text-lg font-bold text-white mb-4">Public Servers</h2>
          {loading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-44 rounded-2xl bg-[#111A27] border border-white/[0.06] animate-pulse"
                />
              ))}
            </div>
          ) : servers.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[#111A27] border border-white/[0.06] text-center space-y-3">
              <Users className="w-8 h-8 text-[#64748B] mx-auto" />
              <p className="text-sm font-semibold text-white">No public servers listed yet</p>
              <p className="text-xs text-[#9BA8BC]">
                Be the first to launch a public community on XELI TALK.
              </p>
              <button
                type="button"
                onClick={onOpenCreateServer}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#006FE6] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create First Server
              </button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {servers.map((srv) => {
                const isJoined = joinedSet.has(srv.id);
                return (
                  <div
                    key={srv.id}
                    className="flex flex-col justify-between p-5 rounded-2xl bg-[#111A27] border border-white/[0.08] hover:border-[#00D4FF]/35 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <ServerIcon name={srv.name} preset={srv.iconPreset} color={srv.iconColor} size="md" />
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-white truncate">{srv.name}</h3>
                          <span className="text-[11px] text-[#00D4FF]">Public Community</span>
                        </div>
                      </div>
                      <p className="text-xs text-[#9BA8BC] line-clamp-2 min-h-[32px]">
                        {srv.description || 'Join to chat, collaborate, and voice call.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={joiningId === srv.id}
                      onClick={async () => {
                        if (isJoined) {
                          onSelectServer(srv.id);
                          return;
                        }
                        setJoiningId(srv.id);
                        try {
                          await onJoinPublicServer(srv);
                        } finally {
                          setJoiningId(null);
                        }
                      }}
                      className={`mt-4 w-full py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        isJoined
                          ? 'bg-white/10 text-white hover:bg-white/15'
                          : 'bg-[#0A84FF] hover:bg-[#006FE6] text-white'
                      }`}
                    >
                      {isJoined ? 'Open Server' : joiningId === srv.id ? 'Joining...' : 'Join Server'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
