import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Headphones,
  HeadphoneOff,
  Loader2,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react';
import { useActiveSpeakers } from '../../hooks/useActiveSpeakers';
import type { MicStatus, VoiceParticipant } from '../../hooks/useWebRTCVoice';
import { Avatar } from '../common/Avatar';

interface VoiceRoomViewProps {
  channelName: string;
  currentUid: string;
  isConnectedHere: boolean;
  joiningVoice?: boolean;
  participants: VoiceParticipant[];
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  micMuted: boolean;
  micStatus: MicStatus;
  micLevel: number;
  micError: string;
  deafened: boolean;
  videoOn: boolean;
  screenSharing: boolean;
  mediaError: string;
  connectedAt: number | null;
  onJoin: (withVideo?: boolean) => void;
  onLeave: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare: () => void;
  onClearError?: () => void;
}

const StreamVideo: React.FC<{
  stream: MediaStream;
  muted?: boolean;
  label: string;
  playTrigger?: number;
}> = ({ stream, muted = true, label, playTrigger = 0 }) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const attachAndPlay = () => {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    };
    attachAndPlay();
    const videoTracks = stream.getVideoTracks();
    videoTracks.forEach((t) => {
      t.addEventListener('unmute', attachAndPlay);
    });
    stream.addEventListener('addtrack', attachAndPlay);
    return () => {
      videoTracks.forEach((t) => {
        t.removeEventListener('unmute', attachAndPlay);
      });
      stream.removeEventListener('addtrack', attachAndPlay);
    };
  }, [stream, muted, playTrigger]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      aria-label={label}
      className="w-full h-full object-cover rounded-[14px]"
    />
  );
};

const RemoteAudio: React.FC<{
  stream: MediaStream;
  muted?: boolean;
  playTrigger?: number;
  onPlaybackBlocked?: () => void;
}> = ({ stream, muted = false, playTrigger = 0, onPlaybackBlocked }) => {
  const ref = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (muted) return;
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        if (onPlaybackBlocked) onPlaybackBlocked();
      });
    }
  }, [stream, muted, playTrigger, onPlaybackBlocked]);
  return <audio ref={ref} autoPlay playsInline muted={muted} className="hidden" />;
};

export const VoiceRoomView: React.FC<VoiceRoomViewProps> = ({
  channelName,
  currentUid,
  isConnectedHere,
  joiningVoice = false,
  participants,
  localStream,
  screenStream,
  micMuted,
  micStatus,
  micLevel,
  micError,
  deafened,
  videoOn,
  screenSharing,
  mediaError,
  connectedAt,
  onJoin,
  onLeave,
  onToggleMute,
  onToggleDeafen,
  onToggleVideo,
  onToggleScreenShare,
  onClearError,
}) => {
  const [elapsed, setElapsed] = useState('00:00');
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [playTrigger, setPlayTrigger] = useState(0);
  const speakingMap = useActiveSpeakers(participants, currentUid, localStream, micMuted);

  useEffect(() => {
    if (!connectedAt || !isConnectedHere) {
      setElapsed('00:00');
      setAudioBlocked(false);
      return;
    }
    const tick = () => {
      const totalSec = Math.max(0, Math.floor((Date.now() - connectedAt) / 1000));
      const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const s = String(totalSec % 60).padStart(2, '0');
      setElapsed(`${m}:${s}`);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [connectedAt, isConnectedHere]);

  const handleEnableAudio = () => {
    setAudioBlocked(false);
    setPlayTrigger((n) => n + 1);
  };

  const bannerMessage = micError || mediaError;

  if (!isConnectedHere) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#060B14] px-6 py-10 text-center overflow-y-auto xeli-scroll">
        <div className="w-20 h-20 rounded-3xl bg-[#0A84FF]/15 border border-[#00D4FF]/30 flex items-center justify-center mb-5 shrink-0">
          {joiningVoice ? (
            <Loader2 className="w-10 h-10 text-[#00D4FF] animate-spin" />
          ) : (
            <Volume2 className="w-10 h-10 text-[#00D4FF]" />
          )}
        </div>
        <h2 className="font-display text-2xl font-bold text-white">{channelName}</h2>
        <p className="text-sm text-[#9BA8BC] max-w-md mt-2">
          {joiningVoice
            ? 'Allow microphone access if your phone asks so you can join the call.'
            : 'Join this live WebRTC voice & video channel to talk, turn on your camera, or share your screen with server members.'}
        </p>

        {bannerMessage && (
          <div className="mt-5 w-full max-w-md px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-start justify-between gap-3 text-left">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{bannerMessage}</span>
            </div>
            {onClearError && (
              <button
                type="button"
                onClick={onClearError}
                className="p-1 rounded hover:bg-white/10 text-rose-300 cursor-pointer shrink-0"
                aria-label="Dismiss voice error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-3 mt-6 w-full max-w-xs sm:max-w-none relative z-10">
          <button
            type="button"
            disabled={joiningVoice}
            onClick={() => onJoin(false)}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-gradient-to-r from-[#0A84FF] to-[#00B8FF] hover:from-[#0073E6] hover:to-[#00A3E6] disabled:opacity-70 text-white text-sm font-semibold transition-all shadow-lg shadow-[#0A84FF]/25 cursor-pointer touch-manipulation"
          >
            {joiningVoice ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
            {joiningVoice ? 'Joining...' : 'Join Voice'}
          </button>
          <button
            type="button"
            disabled={joiningVoice}
            onClick={() => onJoin(true)}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-[#111A27] hover:bg-[#162233] disabled:opacity-70 border border-white/15 text-white text-sm font-semibold transition-colors cursor-pointer touch-manipulation"
          >
            {joiningVoice ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#00D4FF]" />
            ) : (
              <Video className="w-4 h-4 text-[#00D4FF]" />
            )}
            Join with Video
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-[#060B14] min-h-0">
      <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-white/[0.07] gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-display font-semibold text-white truncate">{channelName}</span>
          <span className="text-xs text-[#9BA8BC]">·</span>
          <span className="text-xs font-mono-tabular text-[#00D4FF]">{elapsed}</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`font-medium ${
                micStatus === 'live'
                  ? 'text-emerald-400'
                  : micStatus === 'connecting'
                    ? 'text-[#00D4FF]'
                    : micStatus === 'error'
                      ? 'text-rose-400'
                      : 'text-[#9BA8BC]'
              }`}
            >
              {micStatus === 'live'
                ? 'Mic Live'
                : micStatus === 'connecting'
                  ? 'Connecting mic...'
                  : micStatus === 'error'
                    ? 'Mic Error'
                    : 'Mic Muted'}
            </span>
            {micStatus === 'live' && (
              <div className="w-10 sm:w-12 h-1.5 rounded-full bg-white/10 overflow-hidden" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0A84FF] to-emerald-400 transition-all duration-75"
                  style={{ width: `${Math.max(8, Math.round(micLevel * 100))}%` }}
                />
              </div>
            )}
          </div>
          <span className="hidden sm:inline text-xs text-[#9BA8BC]">
            {participants.length} connected
          </span>
        </div>
      </div>

      {audioBlocked && !deafened && (
        <div className="mx-4 sm:mx-6 mt-4">
          <button
            type="button"
            onClick={handleEnableAudio}
            className="w-full px-4 py-3 rounded-xl bg-[#0A84FF]/15 hover:bg-[#0A84FF]/25 border border-[#00D4FF]/40 text-sm font-semibold text-[#00D4FF] flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation"
          >
            <Volume2 className="w-4 h-4" />
            Tap to enable sound
          </button>
        </div>
      )}

      {bannerMessage && (
        <div className="mx-4 sm:mx-6 mt-4 px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{bannerMessage}</span>
          </div>
          {onClearError && (
            <button
              type="button"
              onClick={onClearError}
              className="p-1 rounded hover:bg-white/10 text-rose-300 cursor-pointer shrink-0"
              aria-label="Dismiss microphone error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Video & Participant Grid */}
      <div className="flex-1 p-4 sm:p-6 overflow-y-auto xeli-scroll grid grid-cols-1 md:grid-cols-2 gap-4 content-center">
        {screenSharing && screenStream && (
          <div className="relative md:col-span-2 aspect-video max-h-[52vh] bg-[#090E16] border border-[#00D4FF]/40 rounded-2xl overflow-hidden">
            <StreamVideo stream={screenStream} muted label="Your screen share" />
            <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/75 text-xs font-medium text-[#00D4FF]">
              You are sharing your screen
            </div>
          </div>
        )}

        {participants.map((p) => {
          const isMe = p.uid === currentUid;
          const activeVideo = isMe && videoOn && localStream ? localStream : p.stream;
          const isMuted = isMe ? micMuted || p.micMuted : p.micMuted;
          const isSpeaking = !isMuted && Boolean(speakingMap[p.uid]);
          const hasLiveVideoTrack = Boolean(
            activeVideo && activeVideo.getVideoTracks().some((t) => t.readyState === 'live')
          );
          const showVideo = Boolean(
            activeVideo &&
              hasLiveVideoTrack &&
              (isMe ? videoOn : p.videoOn || p.screenSharing)
          );

          return (
            <div
              key={p.uid}
              data-speaking={isSpeaking ? 'true' : 'false'}
              className={`relative aspect-video bg-[#0B121D] rounded-2xl overflow-hidden flex flex-col items-center justify-center p-4 xeli-speaker-tile ${
                isSpeaking ? 'xeli-speaker-tile--active' : ''
              }`}
            >
              {/* Always play remote audio via a dedicated element so mobile <video> can stay muted and autoplay cleanly */}
              {!isMe && p.stream && (
                <RemoteAudio
                  stream={p.stream}
                  muted={deafened}
                  playTrigger={playTrigger}
                  onPlaybackBlocked={() => setAudioBlocked(true)}
                />
              )}

              {showVideo && activeVideo ? (
                <StreamVideo
                  stream={activeVideo}
                  muted
                  label={`${p.name}'s video`}
                  playTrigger={playTrigger}
                />
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div
                    className={`rounded-full p-1 transition-shadow duration-200 ${
                      isSpeaking
                        ? 'ring-2 ring-emerald-400 shadow-[0_0_18px_rgba(34,197,94,0.45)]'
                        : 'ring-0'
                    }`}
                  >
                    <Avatar name={p.name} preset={p.avatarPreset} size="xl" />
                  </div>
                  <p className="font-display font-semibold text-white">{p.name}</p>
                </div>
              )}

              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                <span
                  className={`px-2.5 py-1 rounded-lg bg-black/75 text-xs font-medium truncate transition-colors duration-150 ${
                    isSpeaking ? 'text-emerald-300 ring-1 ring-emerald-500/40' : 'text-white'
                  }`}
                >
                  {p.name} {isMe ? '(You)' : ''}
                </span>
                <div
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/75 transition-colors duration-150 ${
                    isSpeaking ? 'ring-1 ring-emerald-500/40' : ''
                  }`}
                >
                  {isMuted ? (
                    <MicOff className="w-3.5 h-3.5 text-rose-400" />
                  ) : (
                    <Mic
                      className={`w-3.5 h-3.5 transition-colors ${
                        isSpeaking ? 'text-emerald-400' : 'text-[#9BA8BC]'
                      }`}
                    />
                  )}
                  {p.screenSharing && <MonitorUp className="w-3.5 h-3.5 text-[#00D4FF]" />}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom call toolbar */}
      <div className="px-4 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-white/[0.08] bg-[#090E16] flex items-center justify-center gap-2.5 sm:gap-3 flex-wrap shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          disabled={micStatus === 'connecting'}
          aria-pressed={micStatus === 'live'}
          aria-label={micStatus === 'live' ? 'Mute microphone' : 'Unmute microphone'}
          title={micStatus === 'live' ? 'Mute microphone' : 'Unmute microphone'}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-70 touch-manipulation ${
            micStatus === 'live'
              ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
              : micMuted || micStatus === 'error'
                ? 'bg-rose-500/20 border border-rose-500/40 text-rose-400'
                : 'bg-[#111A27] border border-white/10 text-white hover:bg-[#162233]'
          }`}
        >
          {micStatus === 'connecting' ? (
            <Loader2 className="w-5 h-5 animate-spin text-[#00D4FF]" />
          ) : micStatus === 'live' ? (
            <Mic className="w-5 h-5" />
          ) : (
            <MicOff className="w-5 h-5" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleDeafen}
          title={deafened ? 'Undeafen audio' : 'Deafen audio'}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
            deafened
              ? 'bg-rose-500/20 border border-rose-500/40 text-rose-400'
              : 'bg-[#111A27] border border-white/10 text-white hover:bg-[#162233]'
          }`}
        >
          {deafened ? <HeadphoneOff className="w-5 h-5" /> : <Headphones className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={onToggleVideo}
          title={videoOn ? 'Turn off camera' : 'Turn on camera'}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
            videoOn
              ? 'bg-[#0A84FF] text-white'
              : 'bg-[#111A27] border border-white/10 text-white hover:bg-[#162233]'
          }`}
        >
          {videoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={onToggleScreenShare}
          title={screenSharing ? 'Stop sharing screen' : 'Share screen'}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors cursor-pointer touch-manipulation ${
            screenSharing
              ? 'bg-[#00D4FF] text-[#05080D]'
              : 'bg-[#111A27] border border-white/10 text-white hover:bg-[#162233]'
          }`}
        >
          <MonitorUp className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onLeave}
          title="Disconnect"
          className="px-5 h-12 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer touch-manipulation"
        >
          <PhoneOff className="w-4 h-4" />
          Leave
        </button>
      </div>
    </div>
  );
};
