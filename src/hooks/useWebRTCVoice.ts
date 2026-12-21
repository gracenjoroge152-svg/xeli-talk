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
  ],
};

function formatMediaError(err: unknown, context: 'mic' | 'camera' | 'screen' = 'mic'): string {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return 'Microphone API is unavailable in this browser or context (requires HTTPS).';
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return context === 'camera'
      ? 'Camera permission was denied. Check your browser site settings.'
      : context === 'screen'
        ? 'Screen sharing was cancelled or denied.'
        : 'Microphone permission denied. Allow microphone access in browser settings and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return context === 'camera'
      ? 'No camera device was found.'
      : 'No microphone device found. Connect a microphone and try again.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return context === 'camera'
      ? 'Camera is already in use by another app.'
      : 'Microphone is busy or in use by another app.';
  }
  if (name === 'OverconstrainedError') {
    return 'Selected microphone settings are not supported by your device.';
  }
  if (name === 'SecurityError') {
    return 'Microphone access blocked by browser security policy (requires HTTPS).';
  }
  if (name === 'AbortError') {
    return 'Microphone request was interrupted. Click the mic button to try again.';
  }
  return msg
    ? `Unable to access ${context}: ${msg}`
    : `Unable to access ${context}. Please check device permissions.`;
}

export function useWebRTCVoice(profile: UserProfile | null) {
  const [activeServerId, setActiveServerId] = useState<string | null>(null);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [activeChannelName, setActiveChannelName] = useState<string>('');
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
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const processedSignalsRef = useRef<Set<string>>(new Set());
  const joinSignalIdRef = useRef<string | null>(null);
  const micBusyRef = useRef(false);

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

  // Web Audio API level meter refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastLevelTsRef = useRef(0);

  const stopLevelMeter = useCallback(() => {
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
    if (audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      ctx.close().catch(() => {});
    }
    setMicLevel(0);
  }, []);

  const startLevelMeter = useCallback(
    (stream: MediaStream) => {
      stopLevelMeter();
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) return;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      try {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.6;
        const source = ctx.createMediaStreamSource(new MediaStream([audioTracks[0]]));
        source.connect(analyser);

        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        sourceRef.current = source;

        const data = new Uint8Array(analyser.fftSize);
        const tick = (ts: number) => {
          if (!analyserRef.current) return;
          if (ts - lastLevelTsRef.current >= 60) {
            lastLevelTsRef.current = ts;
            analyserRef.current.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            const normalized = Math.min(1, rms * 3.8);
            const nextLevel = audioTracks[0].enabled && audioTracks[0].readyState === 'live' ? normalized : 0;
            setMicLevel(nextLevel < 0.02 ? 0 : nextLevel);
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        // Level meter is decorative telemetry; never break mic capture if AudioContext fails
      }
    },
    [stopLevelMeter]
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

      sendVoiceSignal(sId, {
        channelId: cId,
        fromUid: p.uid,
        fromName: p.displayName,
        fromAvatar: p.avatarPreset,
        toUid: '',
        type: 'state',
        payload: '',
        micMuted: overrides?.micMuted ?? micMutedRef.current,
        deafened: overrides?.deafened ?? deafenedRef.current,
        videoOn: overrides?.videoOn ?? videoOnRef.current,
        screenSharing: overrides?.screenSharing ?? screenSharingRef.current,
      }).catch(() => {});
    },
    []
  );

  const syncOwnParticipant = useCallback(
    (patch: Partial<VoiceParticipant>) => {
      const p = profileRef.current;
      if (!p) return;
      setParticipants((prev) =>
        prev.map((item) => (item.uid === p.uid ? { ...item, ...patch } : item))
      );
    },
    []
  );

  const attachAudioTrackToPeers = useCallback((track: MediaStreamTrack, stream: MediaStream) => {
    peersRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'audio');
      if (sender) {
        sender.replaceTrack(track).catch(() => {});
      } else {
        try {
          pc.addTrack(track, stream);
        } catch {
          // Ignore if track already attached or pc closed
        }
      }
    });
  }, []);

  const acquireAudioTrack = useCallback(async (): Promise<MediaStreamTrack> => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      throw new Error('Microphone API is unavailable in this browser.');
    }

    const existingTrack = localStreamRef.current
      ?.getAudioTracks()
      .find((t) => t.readyState === 'live');
    if (existingTrack && localStreamRef.current) {
      existingTrack.enabled = true;
      startLevelMeter(localStreamRef.current);
      return existingTrack;
    }

    const audioStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    const newTrack = audioStream.getAudioTracks()[0];
    if (!newTrack) {
      throw new Error('No audio track returned by microphone.');
    }

    newTrack.enabled = true;
    newTrack.onended = () => {
      setMicActive(false);
      setMicMuted(true);
      setMicStatus('error');
      setMicError('Microphone disconnected or stopped by the browser.');
      stopLevelMeter();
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
    stopLevelMeter();
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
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
    setMicStatus('off');
    setVideoOn(false);
    setScreenSharing(false);
    setParticipants([]);
    setConnectedAt(null);
    processedSignalsRef.current.clear();
  }, [stopLevelMeter]);

  const leaveVoice = useCallback(async () => {
    const sId = activeServerIdRef.current;
    const cId = activeChannelIdRef.current;
    const jId = joinSignalIdRef.current;
    const p = profileRef.current;

    if (sId && cId && p) {
      if (jId) {
        await deleteVoiceSignal(sId, jId);
        joinSignalIdRef.current = null;
      }
      try {
        await sendVoiceSignal(sId, {
          channelId: cId,
          fromUid: p.uid,
          fromName: p.displayName,
          fromAvatar: p.avatarPreset,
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
      if (!p) return;
      if (activeChannelIdRef.current === channelId && activeServerIdRef.current === serverId) return;
      if (activeChannelIdRef.current) {
        await leaveVoice();
      }
      setMediaError('');
      setMicError('');
      setMicStatus('connecting');

      let stream: MediaStream | null = null;
      let hasAudio = false;
      try {
        if (
          typeof navigator === 'undefined' ||
          !navigator.mediaDevices ||
          typeof navigator.mediaDevices.getUserMedia !== 'function'
        ) {
          throw new Error('Microphone API is unavailable in this browser.');
        }
        if (localStreamRef.current) {
          stopLevelMeter();
          localStreamRef.current.getTracks().forEach((t) => {
            t.onended = null;
            t.stop();
          });
          localStreamRef.current = null;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: withVideo,
        });

        const audioTrack = stream.getAudioTracks()[0];
        if (audioTrack) {
          hasAudio = true;
          audioTrack.enabled = !micMutedRef.current;
          audioTrack.onended = () => {
            setMicActive(false);
            setMicMuted(true);
            setMicStatus('error');
            setMicError('Microphone disconnected or stopped by the browser.');
            stopLevelMeter();
            syncOwnParticipant({ micMuted: true });
            broadcastState({ micMuted: true });
          };
          if (!micMutedRef.current) {
            startLevelMeter(stream);
          }
        }
        localStreamRef.current = stream;
        setLocalStream(stream);
        setVideoOn(withVideo && stream.getVideoTracks().length > 0);
        setMicActive(hasAudio && !micMutedRef.current);
        setMicStatus(hasAudio ? (micMutedRef.current ? 'muted' : 'live') : 'error');
        if (!hasAudio) {
          const msg = 'No audio track found on your microphone.';
          setMicError(msg);
          setMediaError(msg);
        }
      } catch (err) {
        const msg = `${formatMediaError(err, withVideo ? 'camera' : 'mic')} Joined in listen-only mode.`;
        setMicError(formatMediaError(err, 'mic'));
        setMediaError(msg);
        setMicActive(false);
        setMicMuted(true);
        setMicStatus('error');
      }

      const initialMuted = !hasAudio || micMutedRef.current;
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
          videoOn: withVideo && Boolean(stream?.getVideoTracks().length),
          screenSharing: false,
          stream,
        },
      ]);

      try {
        const sigId = await sendVoiceSignal(serverId, {
          channelId,
          fromUid: p.uid,
          fromName: p.displayName,
          fromAvatar: p.avatarPreset,
          toUid: '',
          type: 'join',
          payload: '',
          micMuted: initialMuted,
          deafened: deafenedRef.current,
          videoOn: withVideo && Boolean(stream?.getVideoTracks().length),
          screenSharing: false,
        });
        joinSignalIdRef.current = sigId;
      } catch {
        // Handled silently if user lacks permission
      }
    },
    [leaveVoice, startLevelMeter, stopLevelMeter, syncOwnParticipant, broadcastState]
  );

  // Listen to WebRTC signaling messages for the active channel
  useEffect(() => {
    if (!activeServerId || !activeChannelId || !profile) return;

    const getOrCreatePeer = (remoteUid: string, remoteName: string, remoteAvatar: string) => {
      const existing = peersRef.current.get(remoteUid);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_CONFIG);
      const local = localStreamRef.current;
      if (local) {
        local.getTracks().forEach((track) => {
          pc.addTrack(track, local);
        });
      }
      const screen = screenStreamRef.current;
      if (screen) {
        screen.getVideoTracks().forEach((track) => {
          pc.addTrack(track, screen);
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendVoiceSignal(activeServerId, {
            channelId: activeChannelId,
            fromUid: profile.uid,
            fromName: profile.displayName,
            fromAvatar: profile.avatarPreset,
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
        const remoteStream = event.streams[0];
        if (!remoteStream) return;
        setParticipants((prev) => {
          const found = prev.find((p) => p.uid === remoteUid);
          if (found) {
            return prev.map((p) => (p.uid === remoteUid ? { ...p, stream: remoteStream } : p));
          }
          return [
            ...prev,
            {
              uid: remoteUid,
              name: remoteName,
              avatarPreset: remoteAvatar,
              micMuted: false,
              deafened: false,
              videoOn: remoteStream.getVideoTracks().length > 0,
              screenSharing: false,
              stream: remoteStream,
            },
          ];
        });
      };

      peersRef.current.set(remoteUid, pc);
      return pc;
    };

    const unsub = subscribeVoiceSignals(activeServerId, activeChannelId, (signals: VoiceSignal[]) => {
      signals.forEach(async (sig) => {
        if (sig.fromUid === profile.uid) return;
        if (processedSignalsRef.current.has(sig.id)) return;
        processedSignalsRef.current.add(sig.id);

        if (sig.type === 'join' || sig.type === 'state') {
          setParticipants((prev) => {
            const exists = prev.find((p) => p.uid === sig.fromUid);
            if (exists) {
              return prev.map((p) =>
                p.uid === sig.fromUid
                  ? {
                      ...p,
                      micMuted: sig.micMuted,
                      deafened: sig.deafened,
                      videoOn: sig.videoOn,
                      screenSharing: sig.screenSharing,
                    }
                  : p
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
              await sendVoiceSignal(activeServerId, {
                channelId: activeChannelId,
                fromUid: profile.uid,
                fromName: profile.displayName,
                fromAvatar: profile.avatarPreset,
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
          setParticipants((prev) => prev.filter((p) => p.uid !== sig.fromUid));
        } else if (sig.toUid === profile.uid && sig.type === 'offer') {
          try {
            const pc = getOrCreatePeer(sig.fromUid, sig.fromName, sig.fromAvatar);
            const offer = JSON.parse(sig.payload) as RTCSessionDescriptionInit;
            await pc.setRemoteDescription(offer);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendVoiceSignal(activeServerId, {
              channelId: activeChannelId,
              fromUid: profile.uid,
              fromName: profile.displayName,
              fromAvatar: profile.avatarPreset,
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
            if (pc) {
              const answer = JSON.parse(sig.payload) as RTCSessionDescriptionInit;
              await pc.setRemoteDescription(answer);
            }
          } catch {
            // ignore answer error
          }
        } else if (sig.toUid === profile.uid && sig.type === 'candidate') {
          try {
            const pc = peersRef.current.get(sig.fromUid);
            if (pc) {
              const candidate = JSON.parse(sig.payload) as RTCIceCandidateInit;
              await pc.addIceCandidate(candidate);
            }
          } catch {
            // ignore ICE race
          }
        }
      });
    });

    return () => unsub();
  }, [activeServerId, activeChannelId, profile]);

  // Fixed, real microphone toggle connected directly to navigator.mediaDevices.getUserMedia()
  const toggleMute = useCallback(async () => {
    if (micBusyRef.current) return;
    micBusyRef.current = true;
    try {
      const liveAudioTracks = localStreamRef.current
        ? localStreamRef.current.getAudioTracks().filter((t) => t.readyState === 'live')
        : [];
      const hasLiveAudio = liveAudioTracks.length > 0;
      const isCurrentlyLiveUnmuted = hasLiveAudio && !micMutedRef.current && liveAudioTracks.some((t) => t.enabled);

      if (isCurrentlyLiveUnmuted) {
        // Mute active microphone tracks cleanly
        liveAudioTracks.forEach((t) => {
          t.enabled = false;
        });
        setMicMuted(true);
        setMicActive(false);
        setMicStatus('muted');
        setMicError('');
        stopLevelMeter();
        syncOwnParticipant({ micMuted: true });
        broadcastState({ micMuted: true });
      } else {
        // Activate or unmute microphone via getUserMedia()
        setMicError('');
        setMediaError('');
        setMicStatus('connecting');
        try {
          await acquireAudioTrack();
          setMicMuted(false);
          setMicActive(true);
          setMicStatus('live');
          syncOwnParticipant({ micMuted: false });
          broadcastState({ micMuted: false });
        } catch (err) {
          const msg = formatMediaError(err, 'mic');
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
  }, [acquireAudioTrack, broadcastState, stopLevelMeter, syncOwnParticipant]);

  const toggleDeafen = useCallback(() => {
    const next = !deafenedRef.current;
    setDeafened(next);
    syncOwnParticipant({ deafened: next });
    broadcastState({ deafened: next });
  }, [broadcastState, syncOwnParticipant]);

  const toggleVideo = useCallback(async () => {
    setMediaError('');
    if (!videoOnRef.current) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        const videoTrack = camStream.getVideoTracks()[0];
        if (!videoTrack) throw new Error('No video track available.');

        const existingAudioTracks = localStreamRef.current
          ? localStreamRef.current.getAudioTracks().filter((t) => t.readyState === 'live')
          : [];
        const combined = new MediaStream([...existingAudioTracks, videoTrack]);
        localStreamRef.current = combined;
        setLocalStream(combined);
        setVideoOn(true);
        syncOwnParticipant({ stream: combined, videoOn: true });
        broadcastState({ videoOn: true });

        peersRef.current.forEach((pc) => {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) {
            sender.replaceTrack(videoTrack).catch(() => {});
          } else {
            pc.addTrack(videoTrack, combined);
          }
        });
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
      setVideoOn(false);
      broadcastState({ videoOn: false });
    }
  }, [broadcastState, syncOwnParticipant]);

  const toggleScreenShare = useCallback(async () => {
    setMediaError('');
    if (!screenSharingRef.current) {
      try {
        const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        screenStreamRef.current = display;
        setScreenStream(display);
        setScreenSharing(true);
        broadcastState({ screenSharing: true });
        const track = display.getVideoTracks()[0];
        if (track) {
          track.onended = () => {
            setScreenSharing(false);
            setScreenStream(null);
            screenStreamRef.current = null;
            broadcastState({ screenSharing: false });
          };
        }
      } catch (err) {
        setMediaError(formatMediaError(err, 'screen'));
      }
    } else {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
      }
      setScreenStream(null);
      setScreenSharing(false);
      broadcastState({ screenSharing: false });
    }
  }, [broadcastState]);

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

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupMediaAndPeers();
    };
  }, [cleanupMediaAndPeers]);

  return {
    activeServerId,
    activeChannelId,
    activeChannelName,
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
