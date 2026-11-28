import { useCallback, useEffect, useRef, useState } from 'react';
import { matchesKyrosWakeWord } from '../core/speechEngine';
import type { VoiceSettings } from '../types/kyros';

interface SpeechRecognitionResultItem {
  isFinal?: boolean;
  0?: { transcript?: string };
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((ev: { resultIndex?: number; results: ArrayLike<SpeechRecognitionResultItem> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface UseKyrosVoiceOptions {
  voiceSettings: VoiceSettings;
  isSpeaking: boolean;
  onCommandCaptured: (command: string, viaWakeWord: boolean) => void;
  onListeningChange?: (listening: boolean) => void;
}

export interface KyrosVoiceController {
  isSupported: boolean;
  listening: boolean;
  liveTranscript: string;
  micLevel: number;
  statusText: string;
  errorMessage: string | null;
  startTapToTalk: () => void;
  stopListening: () => void;
  clearTranscript: () => void;
}

function getSpeechRecConstructor(): (new () => SpeechRecognitionInstance) | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

export function useKyrosVoice(options: UseKyrosVoiceOptions): KyrosVoiceController {
  const { voiceSettings, isSpeaking, onCommandCaptured, onListeningChange } = options;

  const [listening, setListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [statusText, setStatusText] = useState('Standby — tap to talk or enable "Wake Word: Kyros"');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const modeRef = useRef<'off' | 'tap' | 'wake'>('off');
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDispatchedRef = useRef<{ text: string; ts: number }>({ text: '', ts: 0 });
  const isSpeakingRef = useRef(isSpeaking);
  const settingsRef = useRef(voiceSettings);
  const onCommandRef = useRef(onCommandCaptured);
  const onListeningChangeRef = useRef(onListeningChange);

  // Audio analyser refs for live cyan glow ring
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const isSupported = Boolean(getSpeechRecConstructor());

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    settingsRef.current = voiceSettings;
  }, [voiceSettings]);

  useEffect(() => {
    onCommandRef.current = onCommandCaptured;
  }, [onCommandCaptured]);

  useEffect(() => {
    onListeningChangeRef.current = onListeningChange;
  }, [onListeningChange]);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => null);
      audioCtxRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const startAudioMeter = useCallback(async () => {
    if (typeof navigator === 'undefined') return;
    // On Android Chrome, opening getUserMedia simultaneously with SpeechRecognition steals the
    // audio focus and causes SpeechRecognition to fail with audio-capture or return empty results.
    const isAndroid = /Android/i.test(navigator.userAgent || '');
    if (isAndroid || !navigator.mediaDevices?.getUserMedia) {
      let phase = 0;
      const animateSynthetic = () => {
        phase += 0.14;
        setMicLevel(0.28 + Math.abs(Math.sin(phase)) * 0.42);
        rafRef.current = requestAnimationFrame(animateSynthetic);
      };
      rafRef.current = requestAnimationFrame(animateSynthetic);
      return;
    }
    if (audioCtxRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = ctx;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const sample = () => {
        if (!audioCtxRef.current) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const normalized = (data[i] - 128) / 128;
          sum += normalized * normalized;
        }
        const rms = Math.sqrt(sum / data.length);
        setMicLevel(Math.min(1, rms * 3.8));
        rafRef.current = requestAnimationFrame(sample);
      };
      rafRef.current = requestAnimationFrame(sample);
    } catch {
      // Gracefully ignore if browser blocks secondary audio meter stream
    }
  }, []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const dispatchOnce = useCallback((cmd: string, viaWakeWord: boolean) => {
    const clean = cmd.trim();
    if (!clean) return;
    const now = Date.now();
    if (
      lastDispatchedRef.current.text === clean.toLowerCase() &&
      now - lastDispatchedRef.current.ts < 1800
    ) {
      return;
    }
    lastDispatchedRef.current = { text: clean.toLowerCase(), ts: now };
    onCommandRef.current(clean, viaWakeWord);
  }, []);

  const startRecognitionSession = useCallback(
    (mode: 'tap' | 'wake') => {
      clearRestartTimer();
      const SpeechRec = getSpeechRecConstructor();
      if (!SpeechRec) {
        setErrorMessage(
          'Browser SpeechRecognition is unavailable here. Use the input bar or Voice Overlay text field.',
        );
        setStatusText('SpeechRecognition unavailable in this browser.');
        return;
      }
      if (settingsRef.current.micHardDisabled) {
        setStatusText('Microphone is hard-disabled in Voice settings.');
        return;
      }
      if (isSpeakingRef.current) {
        return;
      }

      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore abort error
      }

      modeRef.current = mode;
      setErrorMessage(null);

      try {
        const rec = new SpeechRec();
        rec.lang = settingsRef.current.language || 'en-IN';
        rec.interimResults = true;
        rec.continuous = mode === 'wake';

        rec.onstart = () => {
          setListening(true);
          onListeningChangeRef.current?.(true);
          setStatusText(
            mode === 'wake'
              ? 'Wake Word Active — say "Kyros" followed by your command'
              : 'Listening — speak your command now',
          );
          if (mode === 'tap') {
            startAudioMeter();
          }
        };

        rec.onresult = (event) => {
          let interim = '';
          let finalText = '';
          const startIdx = event.resultIndex ?? 0;
          for (let i = startIdx; i < event.results.length; i++) {
            const item = event.results[i];
            const chunk = item[0]?.transcript || '';
            if (item.isFinal) {
              finalText += `${chunk} `;
            } else {
              interim += chunk;
            }
          }

          const combined = (finalText || interim).trim();
          if (combined) {
            setLiveTranscript(combined);
          }

          if (finalText.trim()) {
            const cleanFinal = finalText.trim();
            if (mode === 'wake') {
              const wake = matchesKyrosWakeWord(cleanFinal);
              if (wake.matched) {
                if (wake.command) {
                  setStatusText(`Wake word "${wake.wakeWord}" detected — executing`);
                  dispatchOnce(wake.command, true);
                } else {
                  setStatusText('Kyros is listening — speak your command');
                }
              }
            } else {
              const wake = matchesKyrosWakeWord(cleanFinal);
              const payload = wake.matched && wake.command ? wake.command : cleanFinal;
              modeRef.current = settingsRef.current.wakeWordEnabled ? 'wake' : 'off';
              try {
                rec.stop();
              } catch {
                // ignore
              }
              dispatchOnce(payload, false);
            }
          }
        };

        rec.onerror = (event) => {
          if (event.error === 'aborted') return;
          if (event.error === 'no-speech' && modeRef.current === 'wake') {
            return;
          }
          const msg =
            event.error === 'not-allowed'
              ? 'Microphone access denied. Allow mic permission in browser settings.'
              : event.error === 'no-speech'
                ? 'No speech detected. Tap the orb to speak again.'
                : `Voice capture paused (${event.error}).`;
          setErrorMessage(msg);
          setStatusText(msg);
          if (event.error === 'not-allowed') {
            modeRef.current = 'off';
          }
        };

        rec.onend = () => {
          setListening(false);
          onListeningChangeRef.current?.(false);
          stopAudioMeter();

          // Reliable 300ms backoff auto-restart when wake-word session mode is enabled and not speaking
          if (
            settingsRef.current.wakeWordEnabled &&
            !settingsRef.current.micHardDisabled &&
            !isSpeakingRef.current &&
            modeRef.current !== 'off'
          ) {
            clearRestartTimer();
            restartTimerRef.current = setTimeout(() => {
              if (
                settingsRef.current.wakeWordEnabled &&
                !settingsRef.current.micHardDisabled &&
                !isSpeakingRef.current
              ) {
                startRecognitionSession('wake');
              }
            }, 300);
          } else {
            setStatusText(
              settingsRef.current.wakeWordEnabled
                ? 'Wake word paused while speaking...'
                : 'Standby — tap to talk or enable "Wake Word: Kyros"',
            );
          }
        };

        recognitionRef.current = rec;
        rec.start();
      } catch (err) {
        setListening(false);
        onListeningChangeRef.current?.(false);
        setErrorMessage(err instanceof Error ? err.message : 'Unable to start microphone.');
      }
    },
    [clearRestartTimer, dispatchOnce, startAudioMeter, stopAudioMeter],
  );

  const stopListening = useCallback(() => {
    clearRestartTimer();
    modeRef.current = 'off';
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    stopAudioMeter();
    setListening(false);
    onListeningChangeRef.current?.(false);
    setStatusText('Voice capture paused.');
  }, [clearRestartTimer, stopAudioMeter]);

  const startTapToTalk = useCallback(() => {
    setLiveTranscript('');
    startRecognitionSession('tap');
  }, [startRecognitionSession]);

  // Pause recognition immediately during TTS playback to prevent echo loops;
  // resume automatically after speaking finishes if wakeWordEnabled is active.
  useEffect(() => {
    if (isSpeaking) {
      clearRestartTimer();
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      stopAudioMeter();
      setListening(false);
      onListeningChangeRef.current?.(false);
      return;
    }

    if (voiceSettings.wakeWordEnabled && !voiceSettings.micHardDisabled) {
      if (modeRef.current !== 'tap') {
        clearRestartTimer();
        restartTimerRef.current = setTimeout(() => {
          startRecognitionSession('wake');
        }, 300);
      }
    } else if (modeRef.current === 'wake') {
      stopListening();
    }
  }, [
    isSpeaking,
    voiceSettings.wakeWordEnabled,
    voiceSettings.micHardDisabled,
    clearRestartTimer,
    startRecognitionSession,
    stopAudioMeter,
    stopListening,
  ]);

  useEffect(() => {
    return () => {
      clearRestartTimer();
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      stopAudioMeter();
    };
  }, [clearRestartTimer, stopAudioMeter]);

  return {
    isSupported,
    listening,
    liveTranscript,
    micLevel,
    statusText,
    errorMessage,
    startTapToTalk,
    stopListening,
    clearTranscript: () => setLiveTranscript(''),
  };
}
