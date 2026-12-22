import { useEffect, useRef, useState } from 'react';
import type { VoiceParticipant } from './useWebRTCVoice';

const SPEECH_START_RMS = 0.032;
const SPEECH_CONTINUE_RMS = 0.022;
const HOLD_DELAY_MS = 480;
const SAMPLE_INTERVAL_MS = 55;

interface AnalyserEntry {
  trackId: string;
  track: MediaStreamTrack;
  source: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  data: Uint8Array<ArrayBuffer>;
  lastSpokeAt: number;
  speaking: boolean;
}

/**
 * Discord-style multi-participant active speaker detection using a single shared
 * Web Audio API AudioContext and one AnalyserNode per participant stream.
 */
export function useActiveSpeakers(
  participants: VoiceParticipant[],
  currentUid: string,
  localStream: MediaStream | null,
  localMicMuted: boolean
): Record<string, boolean> {
  const [speakingMap, setSpeakingMap] = useState<Record<string, boolean>>({});

  const audioCtxRef = useRef<AudioContext | null>(null);
  const entriesRef = useRef<Map<string, AnalyserEntry>>(new Map());
  const rafRef = useRef<number | null>(null);
  const lastSampleTsRef = useRef(0);
  const mutedByUidRef = useRef<Map<string, boolean>>(new Map());

  const getAudioContext = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      audioCtxRef.current = ctx;
      return ctx;
    } catch {
      return null;
    }
  };

  const detachEntry = (uid: string) => {
    const entry = entriesRef.current.get(uid);
    if (!entry) return;
    try {
      entry.source.disconnect();
    } catch {
      // ignore disconnect errors
    }
    try {
      entry.analyser.disconnect();
    } catch {
      // ignore disconnect errors
    }
    entriesRef.current.delete(uid);
  };

  // Sync analyser nodes whenever participants, localStream, or mute state changes
  useEffect(() => {
    const activeUids = new Set<string>();
    const nextMuted = new Map<string, boolean>();
    let needsContext = false;

    const desiredTracks = new Map<string, MediaStreamTrack>();
    for (const p of participants) {
      activeUids.add(p.uid);
      const isMe = p.uid === currentUid;
      const isMuted = isMe ? localMicMuted || p.micMuted : p.micMuted;
      nextMuted.set(p.uid, isMuted);

      if (isMuted) continue;

      const stream = isMe ? localStream || p.stream : p.stream;
      if (!stream) continue;
      const track = stream
        .getAudioTracks()
        .find((t) => t.readyState === 'live' && t.enabled);
      if (track) {
        desiredTracks.set(p.uid, track);
        needsContext = true;
      }
    }

    mutedByUidRef.current = nextMuted;

    // Remove entries for participants who left or lost active audio
    for (const uid of Array.from(entriesRef.current.keys())) {
      const desired = desiredTracks.get(uid);
      const existing = entriesRef.current.get(uid);
      if (!activeUids.has(uid) || !desired || (existing && existing.trackId !== desired.id)) {
        detachEntry(uid);
      }
    }

    // Add analysers for new active tracks
    if (needsContext) {
      const ctx = getAudioContext();
      if (ctx) {
        desiredTracks.forEach((track, uid) => {
          if (entriesRef.current.has(uid)) return;
          try {
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 512;
            analyser.smoothingTimeConstant = 0.5;
            const source = ctx.createMediaStreamSource(new MediaStream([track]));
            source.connect(analyser);
            const buffer = new ArrayBuffer(analyser.fftSize);
            entriesRef.current.set(uid, {
              trackId: track.id,
              track,
              source,
              analyser,
              data: new Uint8Array(buffer),
              lastSpokeAt: 0,
              speaking: false,
            });
          } catch {
            // Skip invalid/ended stream gracefully
          }
        });
      }
    }

    // Immediately clear speaking flag for anyone muted or removed
    setSpeakingMap((prev) => {
      let changed = false;
      const next: Record<string, boolean> = {};
      for (const uid of activeUids) {
        const wasSpeaking = Boolean(prev[uid]);
        const isMuted = Boolean(nextMuted.get(uid));
        const hasEntry = entriesRef.current.has(uid);
        const keep = wasSpeaking && !isMuted && hasEntry;
        if (keep) next[uid] = true;
        if (wasSpeaking !== keep) changed = true;
      }
      if (!changed && Object.keys(prev).length === Object.keys(next).length) {
        return prev;
      }
      return next;
    });
  }, [participants, currentUid, localStream, localMicMuted]);

  // Resume suspended AudioContext on user gesture (required by browsers for remote audio analysis)
  useEffect(() => {
    const resume = () => {
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', resume, { passive: true });
    window.addEventListener('touchstart', resume, { passive: true });
    window.addEventListener('keydown', resume, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('touchstart', resume);
      window.removeEventListener('keydown', resume);
    };
  }, []);

  // Single lightweight polling loop analysing all participant analysers simultaneously
  useEffect(() => {
    const tick = (ts: number) => {
      if (ts - lastSampleTsRef.current >= SAMPLE_INTERVAL_MS) {
        lastSampleTsRef.current = ts;
        const now = performance.now();
        let anyChanged = false;
        const snapshot: Record<string, boolean> = {};

        entriesRef.current.forEach((entry, uid) => {
          const isMuted = Boolean(mutedByUidRef.current.get(uid));
          const trackUsable =
            !isMuted &&
            entry.track.readyState === 'live' &&
            entry.track.enabled;

          let nextSpeaking = false;

          if (trackUsable) {
            try {
              entry.analyser.getByteTimeDomainData(entry.data);
              let sum = 0;
              for (let i = 0; i < entry.data.length; i++) {
                const normalized = (entry.data[i] - 128) / 128;
                sum += normalized * normalized;
              }
              const rms = Math.sqrt(sum / entry.data.length);
              const threshold = entry.speaking ? SPEECH_CONTINUE_RMS : SPEECH_START_RMS;

              if (rms >= threshold) {
                entry.lastSpokeAt = now;
                nextSpeaking = true;
              } else if (entry.speaking && now - entry.lastSpokeAt < HOLD_DELAY_MS) {
                nextSpeaking = true;
              }
            } catch {
              nextSpeaking = false;
            }
          } else {
            entry.lastSpokeAt = 0;
            nextSpeaking = false;
          }

          if (nextSpeaking !== entry.speaking) {
            entry.speaking = nextSpeaking;
            anyChanged = true;
          }
          if (nextSpeaking) {
            snapshot[uid] = true;
          }
        });

        if (anyChanged) {
          setSpeakingMap(snapshot);
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      for (const uid of Array.from(entriesRef.current.keys())) {
        detachEntry(uid);
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  return speakingMap;
}
