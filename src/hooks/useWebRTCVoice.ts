import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteVoiceSignal,
  sendVoiceSignal,
  subscribeVoiceSignals,
} from '../firebase/service';
import type { UserProfile, VoiceSignal } from '../types';

export type MicStatus = 'off' | 'connecting' | 'live' | 'muted' | 'error';

export interface VoiceParticipant {
  uid: string;
  name: string;
  avatarPreset: string;
  micMuted: boolean;
  deafened: boolean;
  videoOn: boolean;
  screenSharing: boolean;
  stream?: MediaStream | null;
}

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
  ],
};

function isPermissionDeniedError(err: unknown): boolean {
  const name = err instanceof Error ? err.name : '';
  return name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError';
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function isMediaSupported(): { ok: boolean; reason: string } {
  if (typeof window === 'undefined') {
    return { ok: false, reason: 'Voice channels require a browser.' };
  }
  if (!window.isSecureContext) {
    return {
      ok: false,
      reason: 'Voice requires a secure HTTPS connection. Open XELI TALK via https://.',
    };
  }
  if (typeof RTCPeerConnection === 'undefined') {
    return {
      ok: false,
      reason: 'This browser does not support voice calls. Open XELI TALK in Chrome or Safari.',
    };
  }
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return {
      ok: false,
      reason: 'Microphone access is unavailable in this browser. Open XELI TALK in Chrome or Safari.',
    };
  }
  return { ok: true, reason: '' };
}

function formatMediaError(err: unknown, context: 'mic' | 'camera' | 'screen' = 'mic'): string {
  const support = isMediaSupported();
  if (!support.ok && context !== 'screen') {
    return support.reason;
  }

  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return context === 'camera'
      ? 'Camera permission was denied. Allow camera access in your browser site settings.'
      : context === 'screen'
        ? 'Screen sharing was cancelled or denied.'
        : 'Microphone permission denied. Tap the lock icon in your browser bar, allow Microphone, and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return context === 'camera'
      ? 'No camera device was found.'
      : 'No microphone device found. Connect a microphone or headset and try again.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return context === 'camera'
      ? 'Camera is already in use by another app.'
      : 'Microphone is busy or in use by another app. Close other call apps and try again.';
  }
  if (name === 'OverconstrainedError') {
    return context === 'camera'
      ? 'Camera settings are not supported on this device.'
      : 'Microphone settings are not supported by your device.';
  }
  if (name === 'SecurityError') {
    return 'Microphone access blocked by browser security policy. Open XELI TALK in Chrome or Safari over HTTPS.';
  }
  if (name === 'AbortError') {
    return 'Microphone request was interrupted. Tap the mic button to try again.';
  }
  return msg
    ? `Unable to access ${context}: ${msg}`
    : `Unable to access ${context}. Please check device permissions.`;
}

async function requestMediaStreamWithFallback(withVideo: boolean): Promise<{
  stream: MediaStream;
  videoFallbackUsed: boolean;
  videoError?: unknown;
}> {
  const preferred: MediaStreamConstraints = {
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video: withVideo ? { facingMode: 'user' } : false,
  };

  try {
    const stream = await navigator.mediaDevices.getUserMedia(preferred);
    return { stream, videoFallbackUsed: false };
  } catch (firstErr) {
    if (!withVideo && isPermissionDeniedError(firstErr)) {
      throw firstErr;
    }

    try {
      const simpleStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: withVideo ? true : false,
      });
      return { stream: simpleStream, videoFallbackUsed: false };
    } catch (secondErr) {
      if (withVideo) {
        const audioOnlyStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        return { stream: audioOnlyStream, videoFallbackUsed: true, videoError: secondErr };
      }
      throw secondErr;
    }
  }
}

function getTransceiverByKind(
  pc: RTCPeerConnection,
  kind: 'audio' | 'video'
): RTCRtpTransceiver | undefined {
  return pc.getTransceivers().find((t) => {
    const senderKind = t.sender.track?.kind;
    const receiverKind = t.receiver.track?.kind;
    return senderKind === kind || receiverKind === kind;
  });
}

function signalTimestampMs(sig: VoiceSignal): number {
  const ts = sig.createdAt as { toMillis?: () => number; seconds?: number } | null | undefined;
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

export function useWebRTCVoice(profile: UserProfile | null) {
  const [activeServerId, setActiveServerId] = useState<string | null>(null);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [activeChannelName, setActiveChannelName] = useState<string>('');
  const [joiningVoice, setJoiningVoice] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [micStatus, setMicStatus] = useState<MicStatus>('off');
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState('');
  const [deafened, setDeafened] = useState(false);
  const [videoOn, setVideoOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [participants, setParticipants] = useState<VoiceParticipant[]>([]);
  const [mediaError, setMediaError] = useState('');
  const [connectedAt, setConnectedAt] = useState<number | null>(null);

  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const processedSignalsRef = useRef<Set<string>>(new Set());
  const lastStateTsByUidRef = useRef<Map<string, number>>(new Map());
  const joinSignalIdRef = useRef<string | null>(null);
  const stateSignalIdRef = useRef<string | null>(null);
  const sentSignalIdsRef = useRef<string[]>([]);
  const micBusyRef = useRef(false);
  const joiningRef = useRef(false);

  // Latest primitive mirrors for async handlers without stale closures
  const micMutedRef = useRef(false);
  const deafenedRef = useRef(false);
  const videoOnRef = useRef(false);
  const screenSharingRef = useRef(false);
  const activeServerIdRef = useRef<string | null>(null);
  const activeChannelIdRef = useRef<string | null>(null);
  const profileRef = useRef<UserProfile | null>(profile);

  useEffect(() => { micMutedRef.current = micMuted; }, [micMuted]);
  useEffect(() => { deafenedRef.current = deafened; }, [deafened]);
  useEffect(() => { videoOnRef.current = videoOn; }, [videoOn]);
  useEffect(() => { screenSharingRef.current = screenSharing; }, [screenSharing]);
  useEffect(() => { activeServerIdRef.current = activeServerId; }, [activeServerId]);
  useEffect(() => { activeChannelIdRef.current = activeChannelId; }, [activeChannelId]);
  useEffect(() => { profileRef.current = profile; }, [profile]);

  // Web Audio API level meter refs (also warmed synchronously on mobile taps)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastLevelTsRef = useRef(0);

  const safeSignalIdentity = (p: UserProfile) => ({
    fromUid: p.uid,
    fromName: (p.displayName || 'User').trim().slice(0, 40) || 'User',
    fromAvatar: (p.avatarPreset || 'cyber-blue').trim().slice(0, 40) || 'cyber-blue',
  });

  const trackAndSendSignal = useCallback(
    async (serverId: string, signal: Omit<VoiceSignal, 'id' | 'createdAt'>): Promise<string> => {
      const id = await sendVoiceSignal(serverId, signal);
      if (signal.type === 'offer' || signal.type === 'answer' || signal.type === 'candidate') {
        sentSignalIdsRef.current.push(id);
        if (sentSignalIdsRef.current.length > 60) {
          const oldest = sentSignalIdsRef.current.shift();
          if (oldest) deleteVoiceSignal(serverId, oldest).catch(() => {});
        }
      }
      return id;
    },
    []
  );

  const warmAudioContext = useCallback(() => {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return null;
    try {
      let ctx = audioCtxRef.current;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
        audioCtxRef.current = ctx;
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }, []);

  const stopLevelMeter = useCallback((closeContext = false) => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceRef.current) {
      try { sourceRef.current.disconnect(); } catch { /* ignore */ }
      sourceRef.current = null;
    }
    if (analyserRef.current) {
      try { analyserRef.current.disconnect(); } catch { /* ignore */ }
      analyserRef.current = null;
    }
    if (closeContext && audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      ctx.close().catch(() => {});
    }
    setMicLevel(0);
  }, []);

  const startLevelMeter = useCallback(
    (stream: MediaStream) => {
      stopLevelMeter(false);
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) return;

      const ctx = warmAudioContext();
      if (!ctx) return;

      try {
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.6;
        const source = ctx.createMediaStreamSource(new MediaStream([audioTracks[0]]));
        source.connect(analyser);

        analyserRef.current = analyser;
        sourceRef.current = source;

        const data = new Uint8Array(analyser.fftSize);
        const tick = (ts: number) => {
          if (!analyserRef.current) return;
          if (ts - lastLevelTsRef.current >= 60) {
            lastLevelTsRef.current = ts;
            try {
              analyserRef.current.getByteTimeDomainData(data);
              let sum = 0;
              for (let i = 0; i < data.length; i++) {
                const v = (data[i] - 128) / 128;
                sum += v * v;
              }
              const rms = Math.sqrt(sum / data.length);
              const normalized = Math.min(1, rms * 3.8);
              const nextLevel =
                audioTracks[0].enabled && audioTracks[0].readyState === 'live' ? normalized : 0;
              setMicLevel(nextLevel < 0.02 ? 0 : nextLevel);
            } catch {
              // ignore analyser errors on suspended mobile audio contexts
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        // Level meter is decorative telemetry; never break mic capture if AudioContext fails
      }
    },
    [stopLevelMeter, warmAudioContext]
  );

  const broadcastState = useCallback(
    (overrides?: {
      micMuted?: boolean;
      deafened?: boolean;
      videoOn?: boolean;
      screenSharing?: boolean;
    }) => {
      const p = profileRef.current;
      const sId = activeServerIdRef.current;
      const cId = activeChannelIdRef.current;
      if (!p || !sId || !cId) return;

      const prevStateId = stateSignalIdRef.current;
      stateSignalIdRef.current = null;
      if (prevStateId) {
        deleteVoiceSignal(sId, prevStateId).catch(() => {});
      }

      const id = safeSignalIdentity(p);
      sendVoiceSignal(sId, {
        channelId: cId,
        ...id,
        toUid: '',
        type: 'state',
        payload: '',
        micMuted: overrides?.micMuted ?? micMutedRef.current,
        deafened: overrides?.deafened ?? deafenedRef.current,
        videoOn: overrides?.videoOn ?? videoOnRef.current,
        screenSharing: overrides?.screenSharing ?? screenSharingRef.current,
      })
        .then((newId) => {
          if (activeChannelIdRef.current === cId) {
            stateSignalIdRef.current = newId;
          } else {
            deleteVoiceSignal(sId, newId).catch(() => {});
          }
        })
        .catch(() => {});
    },
    []
  );

  const syncOwnParticipant = useCallback((patch: Partial<VoiceParticipant>) => {
    const p = profileRef.current;
    if (!p) return;
    setParticipants((prev) =>
      prev.map((item) => (item.uid === p.uid ? { ...item, ...patch } : item))
    );
  }, []);

  const renegotiatePeer = useCallback(
    async (remoteUid: string, pc: RTCPeerConnection) => {
      const p = profileRef.current;
      const sId = activeServerIdRef.current;
      const cId = activeChannelIdRef.current;
      if (!p || !sId || !cId) return;
      if (pc.signalingState !== 'stable') return;
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        const id = safeSignalIdentity(p);
        await trackAndSendSignal(sId, {
          channelId: cId,
          ...id,
          toUid: remoteUid,
          type: 'offer',
          payload: JSON.stringify(offer),
          micMuted: micMutedRef.current,
          deafened: deafenedRef.current,
          videoOn: videoOnRef.current,
          screenSharing: screenSharingRef.current,
        });
      } catch {
        // ignore renegotiation race
      }
    },
    [trackAndSendSignal]
  );

  const attachAudioTrackToPeers = useCallback(
    (track: MediaStreamTrack, stream: MediaStream) => {
      peersRef.current.forEach((pc, remoteUid) => {
        const transceiver = getTransceiverByKind(pc, 'audio');
        if (transceiver) {
          if (transceiver.direction === 'recvonly' || transceiver.direction === 'inactive') {
            transceiver.direction = 'sendrecv';
            transceiver.sender.replaceTrack(track).catch(() => {});
            renegotiatePeer(remoteUid, pc);
          } else {
            transceiver.sender.replaceTrack(track).catch(() => {});
          }
          return;
        }
        try {
          pc.addTrack(track, stream);
          renegotiatePeer(remoteUid, pc);
        } catch {
          // Ignore if track already attached or pc closed
        }
      });
    },
    [renegotiatePeer]
  );

  const attachVideoTrackToPeers = useCallback(
    (track: MediaStreamTrack | null, stream: MediaStream | null) => {
      peersRef.current.forEach((pc, remoteUid) => {
        const transceiver = getTransceiverByKind(pc, 'video');
        if (transceiver) {
          transceiver.sender.replaceTrack(track).catch(() => {});
          if (track && (transceiver.direction === 'recvonly' || transceiver.direction === 'inactive')) {
            transceiver.direction = 'sendrecv';
            renegotiatePeer(remoteUid, pc);
          }
          return;
        }
        if (track && stream) {
          try {
            pc.addTrack(track, stream);
            renegotiatePeer(remoteUid, pc);
          } catch {
            // Ignore if pc closed
          }
        }
      });
    },
    [renegotiatePeer]
  );

  const acquireAudioTrack = useCallback(async (): Promise<MediaStreamTrack> => {
    const support = isMediaSupported();
    if (!support.ok) {
      throw new Error(support.reason);
    }

    const existingTrack = localStreamRef.current
      ?.getAudioTracks()
      .find((t) => t.readyState === 'live');
    if (existingTrack && localStreamRef.current) {
      existingTrack.enabled = true;
      startLevelMeter(localStreamRef.current);
      return existingTrack;
    }

    const { stream: audioStream } = await requestMediaStreamWithFallback(false);
    const newTrack = audioStream.getAudioTracks()[0];
    if (!newTrack) {
      throw new Error('No audio track returned by microphone.');
    }

    newTrack.enabled = true;
    newTrack.onended = () => {
      setMicActive(false);
      setMicMuted(true);
      micMutedRef.current = true;
      setMicStatus('error');
      setMicError('Microphone disconnected or stopped by the browser.');
      stopLevelMeter(false);
      syncOwnParticipant({ micMuted: true });
      broadcastState({ micMuted: true });
    };

    const existingVideoTracks = localStreamRef.current
      ? localStreamRef.current.getVideoTracks().filter((t) => t.readyState === 'live')
      : [];
    const combined = new MediaStream([newTrack, ...existingVideoTracks]);
    localStreamRef.current = combined;
    setLocalStream(combined);
    attachAudioTrackToPeers(newTrack, combined);
    startLevelMeter(combined);
    syncOwnParticipant({ stream: combined, micMuted: false });
    return newTrack;
  }, [attachAudioTrackToPeers, broadcastState, startLevelMeter, stopLevelMeter, syncOwnParticipant]);

  const cleanupMediaAndPeers = useCallback(async () => {
    stopLevelMeter(true);
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    pendingCandidatesRef.current.clear();
    lastStateTsByUidRef.current.clear();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
    }
    setLocalStream(null);
    setScreenStream(null);
    setMicActive(false);
    setMicMuted(false);
    micMutedRef.current = false;
    setMicStatus('off');
    setVideoOn(false);
    videoOnRef.current = false;
    setScreenSharing(false);
    screenSharingRef.current = false;
    setParticipants([]);
    setConnectedAt(null);
    processedSignalsRef.current.clear();
  }, [stopLevelMeter]);

  const leaveVoice = useCallback(async () => {
    const sId = activeServerIdRef.current;
    const cId = activeChannelIdRef.current;
    const jId = joinSignalIdRef.current;
    const stId = stateSignalIdRef.current;
    const sentIds = sentSignalIdsRef.current.splice(0, sentSignalIdsRef.current.length);
    const p = profileRef.current;

    joinSignalIdRef.current = null;
    stateSignalIdRef.current = null;

    if (sId && cId && p) {
      if (jId) deleteVoiceSignal(sId, jId).catch(() => {});
      if (stId) deleteVoiceSignal(sId, stId).catch(() => {});
      sentIds.forEach((sigId) => {
        deleteVoiceSignal(sId, sigId).catch(() => {});
      });
      try {
        const id = safeSignalIdentity(p);
        await sendVoiceSignal(sId, {
          channelId: cId,
          ...id,
          toUid: '',
          type: 'leave',
          payload: '',
          micMuted: true,
          deafened: false,
          videoOn: false,
          screenSharing: false,
        });
      } catch {
        // Ignore leave errors
      }
    }
    await cleanupMediaAndPeers();
    setActiveServerId(null);
    setActiveChannelId(null);
    setActiveChannelName('');
    setMediaError('');
    setMicError('');
  }, [cleanupMediaAndPeers]);

  const joinVoice = useCallback(
    async (serverId: string, channelId: string, channelName: string, withVideo = false) => {
      const p = profileRef.current;
      if (!p) {
        setMediaError('Please wait until your profile finishes loading, then try again.');
        return;
      }
      if (joiningRef.current) return;
      if (activeChannelIdRef.current === channelId && activeServerIdRef.current === serverId) {
        return;
      }

      warmAudioContext();

      joiningRef.current = true;
      setJoiningVoice(true);
      setMediaError('');
      setMicError('');
      setMicStatus('connecting');

      try {
        if (activeChannelIdRef.current) {
          await leaveVoice();
        }

        const support = isMediaSupported();
        if (!support.ok) {
          setMicError(support.reason);
          setMediaError(support.reason);
          setMicStatus('error');
          setMicMuted(true);
          micMutedRef.current = true;
          setMicActive(false);
          if (typeof RTCPeerConnection === 'undefined') {
            return;
          }
        }

        let stream: MediaStream | null = null;
        let hasAudio = false;
        let hasVideo = false;

        if (support.ok) {
          try {
            if (localStreamRef.current) {
              stopLevelMeter(false);
              localStreamRef.current.getTracks().forEach((t) => {
                t.onended = null;
                t.stop();
              });
              localStreamRef.current = null;
            }

            const result = await requestMediaStreamWithFallback(withVideo);
            stream = result.stream;

            const audioTrack = stream.getAudioTracks()[0];
            if (audioTrack) {
              hasAudio = true;
              audioTrack.enabled = !micMutedRef.current;
              audioTrack.onended = () => {
                setMicActive(false);
                setMicMuted(true);
                micMutedRef.current = true;
                setMicStatus('error');
                setMicError('Microphone disconnected or stopped by the browser.');
                stopLevelMeter(false);
                syncOwnParticipant({ micMuted: true });
                broadcastState({ micMuted: true });
              };
              if (!micMutedRef.current) {
                startLevelMeter(stream);
              }
            }

            hasVideo = withVideo && stream.getVideoTracks().length > 0;
            localStreamRef.current = stream;
            setLocalStream(stream);
            setVideoOn(hasVideo);
            videoOnRef.current = hasVideo;
            setMicActive(hasAudio && !micMutedRef.current);
            setMicStatus(hasAudio ? (micMutedRef.current ? 'muted' : 'live') : 'error');

            if (!hasAudio) {
              const msg = 'No audio track found on your microphone.';
              setMicError(msg);
              setMediaError(msg);
            } else if (result.videoFallbackUsed) {
              setMediaError(
                `${formatMediaError(result.videoError, 'camera')} Joined with voice only.`
              );
            }
          } catch (err) {
            const friendly = formatMediaError(err, withVideo ? 'camera' : 'mic');
            setMicError(formatMediaError(err, 'mic'));
            setMediaError(`${friendly} Joined in listen-only mode.`);
            setMicActive(false);
            setMicMuted(true);
            micMutedRef.current = true;
            setMicStatus('error');
          }
        }

        const initialMuted = !hasAudio || micMutedRef.current;
        micMutedRef.current = initialMuted;
        setActiveServerId(serverId);
        setActiveChannelId(channelId);
        setActiveChannelName(channelName);
        setConnectedAt(Date.now());
        setParticipants([
          {
            uid: p.uid,
            name: p.displayName,
            avatarPreset: p.avatarPreset,
            micMuted: initialMuted,
            deafened: deafenedRef.current,
            videoOn: hasVideo,
            screenSharing: false,
            stream,
          },
        ]);

        try {
          const id = safeSignalIdentity(p);
          const sigId = await sendVoiceSignal(serverId, {
            channelId,
            ...id,
            toUid: '',
            type: 'join',
            payload: '',
            micMuted: initialMuted,
            deafened: deafenedRef.current,
            videoOn: hasVideo,
            screenSharing: false,
          });
          joinSignalIdRef.current = sigId;
        } catch (err) {
          const msg =
            err instanceof Error && err.message
              ? err.message
              : 'Could not connect to voice signaling server. Check your internet connection.';
          setMediaError(`Connected locally, but signaling failed: ${msg}`);
        }
      } finally {
        joiningRef.current = false;
        setJoiningVoice(false);
      }
    },
    [
      leaveVoice,
      startLevelMeter,
      stopLevelMeter,
      syncOwnParticipant,
      broadcastState,
      warmAudioContext,
    ]
  );

  // Listen to WebRTC signaling messages for the active channel
  useEffect(() => {
    if (!activeServerId || !activeChannelId || !profile) return;
    if (typeof RTCPeerConnection === 'undefined') return;

    const flushCandidates = async (remoteUid: string, pc: RTCPeerConnection) => {
      const queued = pendingCandidatesRef.current.get(remoteUid);
      if (!queued || queued.length === 0) return;
      pendingCandidatesRef.current.delete(remoteUid);
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(candidate);
        } catch {
          // ignore stale candidate
        }
      }
    };

    const getOrCreatePeer = (remoteUid: string, remoteName: string, remoteAvatar: string) => {
      const existing = peersRef.current.get(remoteUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_CONFIG);

      // Always pre-negotiate BOTH audio and video sendrecv transceivers so turning camera ON/OFF
      // or unmuting from listen-only works instantly across phones without dropped m-lines!
      const audioTransceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
      const videoTransceiver = pc.addTransceiver('video', { direction: 'sendrecv' });

      const local = localStreamRef.current;
      const localAudio = local?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
      const localVideo = local?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
      const screenVideo =
        screenStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;

      if (localAudio) {
        audioTransceiver.sender.replaceTrack(localAudio).catch(() => {});
      }
      const preferredVideo = screenVideo || localVideo;
      if (preferredVideo) {
        videoTransceiver.sender.replaceTrack(preferredVideo).catch(() => {});
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          const id = safeSignalIdentity(profile);
          trackAndSendSignal(activeServerId, {
            channelId: activeChannelId,
            ...id,
            toUid: remoteUid,
            type: 'candidate',
            payload: JSON.stringify(event.candidate),
            micMuted: micMutedRef.current,
            deafened: deafenedRef.current,
            videoOn: videoOnRef.current,
            screenSharing: screenSharingRef.current,
          }).catch(() => {});
        }
      };

      pc.ontrack = (event) => {
        const incomingTrack = event.track;
        const incomingStream = event.streams?.[0] || new MediaStream([incomingTrack]);

        setParticipants((prev) => {
          const found = prev.find((item) => item.uid === remoteUid);
          if (found) {
            const merged = new MediaStream();
            if (found.stream) {
              found.stream.getTracks().forEach((t) => {
                if (t.readyState === 'live' && t.id !== incomingTrack.id) {
                  merged.addTrack(t);
                }
              });
            }
            incomingStream.getTracks().forEach((t) => {
              if (!merged.getTracks().some((existingTrack) => existingTrack.id === t.id)) {
                merged.addTrack(t);
              }
            });
            if (!merged.getTracks().some((existingTrack) => existingTrack.id === incomingTrack.id)) {
              merged.addTrack(incomingTrack);
            }
            // Keep videoOn strictly controlled by peer's signaling state so pre-negotiated
            // sendrecv video transceivers never show a black box for audio-only users!
            return prev.map((item) =>
              item.uid === remoteUid ? { ...item, stream: merged } : item
            );
          }
          return [
            ...prev,
            {
              uid: remoteUid,
              name: remoteName,
              avatarPreset: remoteAvatar,
              micMuted: false,
              deafened: false,
              videoOn: false,
              screenSharing: false,
              stream: incomingStream,
            },
          ];
        });
      };

      peersRef.current.set(remoteUid, pc);
      return pc;
    };

    const unsub = subscribeVoiceSignals(
      activeServerId,
      activeChannelId,
      (signals: VoiceSignal[]) => {
        signals.forEach(async (sig) => {
          if (sig.fromUid === profile.uid) return;
          if (processedSignalsRef.current.has(sig.id)) return;
          processedSignalsRef.current.add(sig.id);

          if (sig.type === 'join' || sig.type === 'state') {
            const ts = signalTimestampMs(sig);
            const prevTs = lastStateTsByUidRef.current.get(sig.fromUid) ?? -1;
            const shouldApplyState = sig.type === 'state' ? ts >= prevTs || ts === 0 : ts >= prevTs;
            if (ts > 0 && ts >= prevTs) {
              lastStateTsByUidRef.current.set(sig.fromUid, ts);
            }

            setParticipants((prev) => {
              const exists = prev.find((item) => item.uid === sig.fromUid);
              if (exists) {
                if (!shouldApplyState) return prev;
                return prev.map((item) =>
                  item.uid === sig.fromUid
                    ? {
                        ...item,
                        micMuted: sig.micMuted,
                        deafened: sig.deafened,
                        videoOn: sig.videoOn,
                        screenSharing: sig.screenSharing,
                      }
                    : item
                );
              }
              return [
                ...prev,
                {
                  uid: sig.fromUid,
                  name: sig.fromName,
                  avatarPreset: sig.fromAvatar,
                  micMuted: sig.micMuted,
                  deafened: sig.deafened,
                  videoOn: sig.videoOn,
                  screenSharing: sig.screenSharing,
                },
              ];
            });

            if (sig.type === 'join' && profile.uid > sig.fromUid) {
              try {
                const pc = getOrCreatePeer(sig.fromUid, sig.fromName, sig.fromAvatar);
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                const id = safeSignalIdentity(profile);
                await trackAndSendSignal(activeServerId, {
                  channelId: activeChannelId,
                  ...id,
                  toUid: sig.fromUid,
                  type: 'offer',
                  payload: JSON.stringify(offer),
                  micMuted: micMutedRef.current,
                  deafened: deafenedRef.current,
                  videoOn: videoOnRef.current,
                  screenSharing: screenSharingRef.current,
                });
              } catch {
                // ignore negotiation race
              }
            }
          } else if (sig.type === 'leave') {
            const pc = peersRef.current.get(sig.fromUid);
            if (pc) {
              pc.close();
              peersRef.current.delete(sig.fromUid);
            }
            pendingCandidatesRef.current.delete(sig.fromUid);
            lastStateTsByUidRef.current.delete(sig.fromUid);
            setParticipants((prev) => prev.filter((item) => item.uid !== sig.fromUid));
          } else if (sig.toUid === profile.uid && sig.type === 'offer') {
            try {
              const pc = getOrCreatePeer(sig.fromUid, sig.fromName, sig.fromAvatar);
              const offer = JSON.parse(sig.payload) as RTCSessionDescriptionInit;
              const isPolite = profile.uid < sig.fromUid;

              if (pc.signalingState !== 'stable') {
                if (!isPolite) return;
                await pc.setLocalDescription({ type: 'rollback' });
              }

              await pc.setRemoteDescription(offer);
              await flushCandidates(sig.fromUid, pc);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              const id = safeSignalIdentity(profile);
              await trackAndSendSignal(activeServerId, {
                channelId: activeChannelId,
                ...id,
                toUid: sig.fromUid,
                type: 'answer',
                payload: JSON.stringify(answer),
                micMuted: micMutedRef.current,
                deafened: deafenedRef.current,
                videoOn: videoOnRef.current,
                screenSharing: screenSharingRef.current,
              });
            } catch {
              // ignore offer error
            }
          } else if (sig.toUid === profile.uid && sig.type === 'answer') {
            try {
              const pc = peersRef.current.get(sig.fromUid);
              if (pc && pc.signalingState === 'have-local-offer') {
                const answer = JSON.parse(sig.payload) as RTCSessionDescriptionInit;
                await pc.setRemoteDescription(answer);
                await flushCandidates(sig.fromUid, pc);
              }
            } catch {
              // ignore answer error
            }
          } else if (sig.toUid === profile.uid && sig.type === 'candidate') {
            try {
              const candidate = JSON.parse(sig.payload) as RTCIceCandidateInit;
              const pc = peersRef.current.get(sig.fromUid);
              if (pc && pc.remoteDescription) {
                await pc.addIceCandidate(candidate);
              } else {
                const queue = pendingCandidatesRef.current.get(sig.fromUid) || [];
                queue.push(candidate);
                pendingCandidatesRef.current.set(sig.fromUid, queue);
              }
            } catch {
              // ignore ICE race
            }
          }
        });
      },
      (err) => {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Lost connection to voice signaling.';
        setMediaError(`Voice signaling error: ${msg}`);
      }
    );

    return () => unsub();
  }, [activeServerId, activeChannelId, profile, trackAndSendSignal]);

  const toggleMute = useCallback(async () => {
    if (micBusyRef.current) return;
    warmAudioContext();
    micBusyRef.current = true;
    try {
      const liveAudioTracks = localStreamRef.current
        ? localStreamRef.current.getAudioTracks().filter((t) => t.readyState === 'live')
        : [];
      const hasLiveAudio = liveAudioTracks.length > 0;
      const isCurrentlyLiveUnmuted =
        hasLiveAudio && !micMutedRef.current && liveAudioTracks.some((t) => t.enabled);

      if (isCurrentlyLiveUnmuted) {
        liveAudioTracks.forEach((t) => {
          t.enabled = false;
        });
        micMutedRef.current = true;
        setMicMuted(true);
        setMicActive(false);
        setMicStatus('muted');
        setMicError('');
        stopLevelMeter(false);
        syncOwnParticipant({ micMuted: true });
        broadcastState({ micMuted: true });
      } else {
        setMicError('');
        setMediaError('');
        setMicStatus('connecting');
        try {
          await acquireAudioTrack();
          micMutedRef.current = false;
          setMicMuted(false);
          setMicActive(true);
          setMicStatus('live');
          syncOwnParticipant({ micMuted: false });
          broadcastState({ micMuted: false });
        } catch (err) {
          const msg = formatMediaError(err, 'mic');
          micMutedRef.current = true;
          setMicError(msg);
          setMediaError(msg);
          setMicMuted(true);
          setMicActive(false);
          setMicStatus('error');
          syncOwnParticipant({ micMuted: true });
          broadcastState({ micMuted: true });
        }
      }
    } finally {
      micBusyRef.current = false;
    }
  }, [acquireAudioTrack, broadcastState, stopLevelMeter, syncOwnParticipant, warmAudioContext]);

  const toggleDeafen = useCallback(() => {
    const next = !deafenedRef.current;
    deafenedRef.current = next;
    setDeafened(next);
    syncOwnParticipant({ deafened: next });
    broadcastState({ deafened: next });
  }, [broadcastState, syncOwnParticipant]);

  const toggleVideo = useCallback(async () => {
    setMediaError('');
    if (!videoOnRef.current) {
      try {
        let camStream: MediaStream;
        try {
          camStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user' },
            audio: false,
          });
        } catch {
          camStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
        const videoTrack = camStream.getVideoTracks()[0];
        if (!videoTrack) throw new Error('No video track available.');

        const existingAudioTracks = localStreamRef.current
          ? localStreamRef.current.getAudioTracks().filter((t) => t.readyState === 'live')
          : [];
        const combined = new MediaStream([...existingAudioTracks, videoTrack]);
        localStreamRef.current = combined;
        videoOnRef.current = true;
        setLocalStream(combined);
        setVideoOn(true);
        syncOwnParticipant({ stream: combined, videoOn: true });
        broadcastState({ videoOn: true });
        attachVideoTrackToPeers(videoTrack, combined);
      } catch (err) {
        setMediaError(formatMediaError(err, 'camera'));
      }
    } else {
      if (localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((t) => t.stop());
        const remainingAudio = localStreamRef.current
          .getAudioTracks()
          .filter((t) => t.readyState === 'live');
        const nextStream = remainingAudio.length > 0 ? new MediaStream(remainingAudio) : null;
        localStreamRef.current = nextStream;
        setLocalStream(nextStream);
        syncOwnParticipant({ stream: nextStream, videoOn: false });
      }
      const screenVideo =
        screenStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
      attachVideoTrackToPeers(screenVideo, screenStreamRef.current);
      videoOnRef.current = false;
      setVideoOn(false);
      broadcastState({ videoOn: false });
    }
  }, [attachVideoTrackToPeers, broadcastState, syncOwnParticipant]);

  const toggleScreenShare = useCallback(async () => {
    setMediaError('');
    if (!screenSharingRef.current) {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getDisplayMedia !== 'function'
      ) {
        setMediaError('Screen sharing is not supported on this mobile browser.');
        return;
      }
      try {
        const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        screenStreamRef.current = display;
        screenSharingRef.current = true;
        setScreenStream(display);
        setScreenSharing(true);
        const track = display.getVideoTracks()[0];
        if (track) {
          attachVideoTrackToPeers(track, display);
          track.onended = () => {
            screenSharingRef.current = false;
            setScreenSharing(false);
            setScreenStream(null);
            screenStreamRef.current = null;
            const camTrack =
              localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
            attachVideoTrackToPeers(camTrack, localStreamRef.current);
            broadcastState({ screenSharing: false });
          };
        }
        broadcastState({ screenSharing: true });
      } catch (err) {
        setMediaError(formatMediaError(err, 'screen'));
      }
    } else {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      screenSharingRef.current = false;
      setScreenStream(null);
      setScreenSharing(false);
      const camTrack =
        localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
      attachVideoTrackToPeers(camTrack, localStreamRef.current);
      broadcastState({ screenSharing: false });
    }
  }, [attachVideoTrackToPeers, broadcastState]);

  const clearMediaError = useCallback(() => {
    setMediaError('');
    setMicError('');
    setMicStatus((prev) => {
      if (prev !== 'error') return prev;
      const hasLive = localStreamRef.current
        ?.getAudioTracks()
        .some((t) => t.readyState === 'live' && t.enabled);
      return hasLive ? 'live' : 'off';
    });
  }, []);

  useEffect(() => {
    return () => {
      cleanupMediaAndPeers();
    };
  }, [cleanupMediaAndPeers]);

  return {
    activeServerId,
    activeChannelId,
    activeChannelName,
    joiningVoice,
    micMuted,
    micActive,
    micStatus,
    micLevel,
    micError,
    deafened,
    videoOn,
    screenSharing,
    localStream,
    screenStream,
    participants,
    mediaError,
    connectedAt,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleDeafen,
    toggleVideo,
    toggleScreenShare,
    clearMediaError,
  };
}
