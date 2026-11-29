import { useCallback, useEffect, useRef, useState } from 'react';
import { matchesKyrosWakeWord } from '../core/speechEngine';
import {
  WHISPER_BASE_MODEL_ID,
  WhisperBaseClient,
  computeRmsLevel,
  mergeFloat32Chunks,
  resampleTo16kMono,
} from '../core/whisperEngine';
import type { VoiceSettings, WhisperModelStatus } from '../types/kyros';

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
  transcribing: boolean;
  whisperStatus: WhisperModelStatus;
  liveTranscript: string;
  micLevel: number;
  statusText: string;
  errorMessage: string | null;
  startTapToTalk: () => void;
  stopListening: () => void;
  clearTranscript: () => void;
  preloadWhisper: () => Promise<void>;
}

function getSpeechRecConstructor(): (new () => SpeechRecognitionInstance) | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

function getAudioContextConstructor(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  return (
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  );
}

function hasMicCaptureSupport(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean(typeof navigator.mediaDevices?.getUserMedia === 'function' && getAudioContextConstructor());
}

const SPEECH_RMS_THRESHOLD = 0.018;
const SILENCE_AUTO_STOP_MS = 1350;
const NO_SPEECH_TIMEOUT_MS = 8500;
const MAX_TAP_CAPTURE_MS = 20000;
const WAKE_SILENCE_MS = 950;
const WAKE_MAX_WINDOW_MS = 5500;

export function useKyrosVoice(options: UseKyrosVoiceOptions): KyrosVoiceController {
  const { voiceSettings, isSpeaking, onCommandCaptured, onListeningChange } = options;

  const sttProvider = voiceSettings.sttProvider || 'whisper-base';

  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [statusText, setStatusText] = useState(
    'Whisper Base Ready — tap to talk or enable "Wake Word: Kyros"',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [whisperStatus, setWhisperStatus] = useState<WhisperModelStatus>(() => ({
    state: 'idle',
    progress: 0,
    modelId: voiceSettings.whisperModelId || WHISPER_BASE_MODEL_ID,
    message: 'Whisper Base ready (loads on first voice capture or preload)',
    updatedAt: Date.now(),
  }));

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const modeRef = useRef<'off' | 'tap' | 'wake'>('off');
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDispatchedRef = useRef<{ text: string; ts: number }>({ text: '', ts: 0 });
  const isSpeakingRef = useRef(isSpeaking);
  const settingsRef = useRef(voiceSettings);
  const onCommandRef = useRef(onCommandCaptured);
  const onListeningChangeRef = useRef(onListeningChange);

  // Audio capture & meter refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const rafRef = useRef<number | null>(null);

  // Whisper buffer refs
  const whisperClientRef = useRef<WhisperBaseClient | null>(null);
  const whisperChunksRef = useRef<Float32Array[]>([]);
  const whisperSampleRateRef = useRef<number>(16000);
  const speechStartedAtRef = useRef<number>(0);
  const lastSpeechAtRef = useRef<number>(0);
  const captureStartedAtRef = useRef<number>(0);
  const finalizingRef = useRef<boolean>(false);

  const isSupported =
    sttProvider === 'whisper-base' ? hasMicCaptureSupport() : Boolean(getSpeechRecConstructor());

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

  useEffect(() => {
    const client = new WhisperBaseClient();
    whisperClientRef.current = client;
    const unsub = client.subscribe((next) => {
      setWhisperStatus(next);
    });
    return () => {
      unsub();
      client.dispose();
      whisperClientRef.current = null;
    };
  }, []);

  const teardownAudioGraph = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore disconnect errors
      }
      processorRef.current = null;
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

  const startBrowserAudioMeter = useCallback(async () => {
    if (typeof navigator === 'undefined') return;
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
      const AudioCtx = getAudioContextConstructor();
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
      // Ignore secondary meter failures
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

  const startWhisperCaptureRef = useRef<(mode: 'tap' | 'wake') => Promise<void>>(async () => {});

  const finalizeWhisperTapCapture = useCallback(
    async (hadSpeech: boolean) => {
      if (finalizingRef.current) return;
      finalizingRef.current = true;

      const chunks = whisperChunksRef.current;
      const sampleRate = whisperSampleRateRef.current;
      whisperChunksRef.current = [];
      speechStartedAtRef.current = 0;
      lastSpeechAtRef.current = 0;

      teardownAudioGraph();
      setListening(false);
      onListeningChangeRef.current?.(false);

      if (!hadSpeech || chunks.length === 0) {
        finalizingRef.current = false;
        const msg = 'No speech detected. Tap the orb to speak again.';
        setStatusText(msg);
        if (settingsRef.current.wakeWordEnabled && !settingsRef.current.micHardDisabled && !isSpeakingRef.current) {
          modeRef.current = 'wake';
          restartTimerRef.current = setTimeout(() => {
            void startWhisperCaptureRef.current('wake');
          }, 350);
        } else {
          modeRef.current = 'off';
        }
        return;
      }

      const client = whisperClientRef.current;
      if (!client) {
        finalizingRef.current = false;
        return;
      }

      setTranscribing(true);
      setStatusText('Transcribing with Whisper Base...');
      try {
        const merged = mergeFloat32Chunks(chunks);
        const pcm16k = resampleTo16kMono(merged, sampleRate);
        const result = await client.transcribe(pcm16k, {
          language: settingsRef.current.language,
          modelId: settingsRef.current.whisperModelId,
        });
        const cleanText = result.text.trim();
        if (cleanText) {
          setLiveTranscript(cleanText);
          const wake = matchesKyrosWakeWord(cleanText);
          const payload = wake.matched && wake.command ? wake.command : cleanText;
          setStatusText(`Captured via Whisper Base (${result.backend.toUpperCase()})`);
          modeRef.current = settingsRef.current.wakeWordEnabled ? 'wake' : 'off';
          dispatchOnce(payload, false);
        } else {
          setStatusText('No clear speech recognized. Tap the orb to try again.');
          modeRef.current = settingsRef.current.wakeWordEnabled ? 'wake' : 'off';
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Whisper Base transcription failed.';
        setErrorMessage(msg);
        setStatusText(msg);
        modeRef.current = 'off';
      } finally {
        setTranscribing(false);
        finalizingRef.current = false;
        if (
          modeRef.current === 'wake' &&
          settingsRef.current.wakeWordEnabled &&
          !settingsRef.current.micHardDisabled &&
          !isSpeakingRef.current
        ) {
          clearRestartTimer();
          restartTimerRef.current = setTimeout(() => {
            void startWhisperCaptureRef.current('wake');
          }, 400);
        }
      }
    },
    [clearRestartTimer, dispatchOnce, teardownAudioGraph],
  );

  const processWakeSegment = useCallback(
    async (chunks: Float32Array[], sampleRate: number) => {
      if (finalizingRef.current || chunks.length === 0) return;
      const client = whisperClientRef.current;
      if (!client) return;
      finalizingRef.current = true;
      try {
        const merged = mergeFloat32Chunks(chunks);
        const pcm16k = resampleTo16kMono(merged, sampleRate);
        const res = await client.transcribe(pcm16k, {
          language: settingsRef.current.language,
          modelId: settingsRef.current.whisperModelId,
        });
        const clean = res.text.trim();
        if (!clean) return;
        const wake = matchesKyrosWakeWord(clean);
        if (wake.matched) {
          setLiveTranscript(clean);
          if (wake.command) {
            setStatusText(`Wake word "${wake.wakeWord}" detected — executing`);
            dispatchOnce(wake.command, true);
          } else {
            setStatusText('Kyros is listening — speak your command');
            finalizingRef.current = false;
            void startWhisperCaptureRef.current('tap');
            return;
          }
        }
      } catch {
        // Keep wake listener resilient on transient decode errors
      } finally {
        finalizingRef.current = false;
      }
    },
    [dispatchOnce],
  );

  const startWhisperCapture = useCallback(
    async (mode: 'tap' | 'wake') => {
      clearRestartTimer();
      if (!hasMicCaptureSupport()) {
        setErrorMessage(
          'Microphone capture is unavailable in this browser. Type your command in the input bar or Voice Overlay.',
        );
        setStatusText('Microphone capture unavailable.');
        return;
      }
      if (settingsRef.current.micHardDisabled) {
        setStatusText('Microphone is hard-disabled in Voice settings.');
        return;
      }
      if (isSpeakingRef.current) return;

      teardownAudioGraph();
      whisperChunksRef.current = [];
      speechStartedAtRef.current = 0;
      lastSpeechAtRef.current = 0;
      captureStartedAtRef.current = Date.now();
      finalizingRef.current = false;
      modeRef.current = mode;
      setErrorMessage(null);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        const AudioCtx = getAudioContextConstructor();
        if (!AudioCtx) {
          stream.getTracks().forEach((t) => t.stop());
          setErrorMessage('AudioContext is unsupported in this browser.');
          return;
        }

        let ctx: AudioContext;
        try {
          ctx = new AudioCtx({ sampleRate: 16000 });
        } catch {
          ctx = new AudioCtx();
        }
        await ctx.resume().catch(() => null);

        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;

        source.connect(analyser);
        source.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(ctx.destination);

        streamRef.current = stream;
        audioCtxRef.current = ctx;
        processorRef.current = processor;
        whisperSampleRateRef.current = ctx.sampleRate || 16000;

        setListening(true);
        onListeningChangeRef.current?.(true);
        setStatusText(
          mode === 'wake'
            ? 'Wake Word Active (Whisper Base) — say "Kyros" + command'
            : 'Listening (Whisper Base) — speak your command now',
        );

        // Warm Whisper Base worker in parallel while user speaks
        const statusNow = whisperClientRef.current?.getStatus().state;
        if (statusNow === 'idle') {
          void whisperClientRef.current?.preload(settingsRef.current.whisperModelId);
        }

        const wakePreBuffer: Float32Array[] = [];

        processor.onaudioprocess = (ev) => {
          if (modeRef.current === 'off' || isSpeakingRef.current) return;
          const inputData = ev.inputBuffer.getChannelData(0);
          const copy = new Float32Array(inputData.length);
          copy.set(inputData);

          const rms = computeRmsLevel(copy);
          setMicLevel(Math.min(1, rms * 4.5));
          const now = Date.now();

          if (modeRef.current === 'tap') {
            whisperChunksRef.current.push(copy);
            if (rms >= SPEECH_RMS_THRESHOLD) {
              if (speechStartedAtRef.current === 0) {
                speechStartedAtRef.current = now;
              }
              lastSpeechAtRef.current = now;
            }

            if (speechStartedAtRef.current > 0) {
              const silenceMs = now - lastSpeechAtRef.current;
              const totalMs = now - captureStartedAtRef.current;
              if (silenceMs >= SILENCE_AUTO_STOP_MS || totalMs >= MAX_TAP_CAPTURE_MS) {
                void finalizeWhisperTapCapture(true);
              }
            } else if (now - captureStartedAtRef.current >= NO_SPEECH_TIMEOUT_MS) {
              void finalizeWhisperTapCapture(false);
            }
          } else if (modeRef.current === 'wake') {
            if (speechStartedAtRef.current === 0) {
              wakePreBuffer.push(copy);
              if (wakePreBuffer.length > 4) wakePreBuffer.shift();
              if (rms >= SPEECH_RMS_THRESHOLD * 1.15) {
                speechStartedAtRef.current = now;
                lastSpeechAtRef.current = now;
                whisperChunksRef.current = [...wakePreBuffer, copy];
                wakePreBuffer.length = 0;
              }
            } else {
              whisperChunksRef.current.push(copy);
              if (rms >= SPEECH_RMS_THRESHOLD) {
                lastSpeechAtRef.current = now;
              }
              const silenceMs = now - lastSpeechAtRef.current;
              const segmentMs = now - speechStartedAtRef.current;
              if (silenceMs >= WAKE_SILENCE_MS || segmentMs >= WAKE_MAX_WINDOW_MS) {
                const captured = whisperChunksRef.current;
                whisperChunksRef.current = [];
                speechStartedAtRef.current = 0;
                lastSpeechAtRef.current = 0;
                void processWakeSegment(captured, whisperSampleRateRef.current);
              }
            }
          }
        };
      } catch (err) {
        teardownAudioGraph();
        setListening(false);
        onListeningChangeRef.current?.(false);
        modeRef.current = 'off';
        const rawMsg = err instanceof Error ? err.message : String(err || '');
        const msg = /NotAllowedError|Permission|denied/i.test(rawMsg)
          ? 'Microphone access denied. Allow mic permission in browser or Android settings.'
          : /NotFoundError|device not found/i.test(rawMsg)
            ? 'No microphone detected on this device. Type commands directly below.'
            : rawMsg || 'Unable to start Whisper microphone capture.';
        setErrorMessage(msg);
        setStatusText(msg);
      }
    },
    [clearRestartTimer, finalizeWhisperTapCapture, processWakeSegment, teardownAudioGraph],
  );

  useEffect(() => {
    startWhisperCaptureRef.current = startWhisperCapture;
  }, [startWhisperCapture]);

  const startBrowserRecognitionSession = useCallback(
    (mode: 'tap' | 'wake') => {
      clearRestartTimer();
      const SpeechRec = getSpeechRecConstructor();
      if (!SpeechRec) {
        setErrorMessage(
          'Browser SpeechRecognition is unavailable here. Switch STT Engine to Whisper Base or type below.',
        );
        setStatusText('SpeechRecognition unavailable in this browser.');
        return;
      }
      if (settingsRef.current.micHardDisabled) {
        setStatusText('Microphone is hard-disabled in Voice settings.');
        return;
      }
      if (isSpeakingRef.current) return;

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
            void startBrowserAudioMeter();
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
          if (combined) setLiveTranscript(combined);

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
          if (event.error === 'no-speech' && modeRef.current === 'wake') return;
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
          teardownAudioGraph();

          if (
            settingsRef.current.wakeWordEnabled &&
            !settingsRef.current.micHardDisabled &&
            !isSpeakingRef.current &&
            modeRef.current !== 'off' &&
            (settingsRef.current.sttProvider || 'whisper-base') === 'browser'
          ) {
            clearRestartTimer();
            restartTimerRef.current = setTimeout(() => {
              if (
                settingsRef.current.wakeWordEnabled &&
                !settingsRef.current.micHardDisabled &&
                !isSpeakingRef.current
              ) {
                startBrowserRecognitionSession('wake');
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
    [clearRestartTimer, dispatchOnce, startBrowserAudioMeter, teardownAudioGraph],
  );

  const stopListening = useCallback(() => {
    clearRestartTimer();
    const activeProvider = settingsRef.current.sttProvider || 'whisper-base';
    if (activeProvider === 'whisper-base' && modeRef.current === 'tap' && whisperChunksRef.current.length > 0) {
      const hadSpeech = speechStartedAtRef.current > 0;
      void finalizeWhisperTapCapture(hadSpeech);
      return;
    }

    modeRef.current = 'off';
    whisperChunksRef.current = [];
    speechStartedAtRef.current = 0;
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    teardownAudioGraph();
    setListening(false);
    onListeningChangeRef.current?.(false);
    setStatusText('Voice capture paused.');
  }, [clearRestartTimer, finalizeWhisperTapCapture, teardownAudioGraph]);

  const startTapToTalk = useCallback(() => {
    setLiveTranscript('');
    const activeProvider = settingsRef.current.sttProvider || 'whisper-base';
    if (activeProvider === 'whisper-base') {
      void startWhisperCapture('tap');
    } else {
      startBrowserRecognitionSession('tap');
    }
  }, [startBrowserRecognitionSession, startWhisperCapture]);

  const preloadWhisper = useCallback(async () => {
    if (!whisperClientRef.current) return;
    await whisperClientRef.current.preload(settingsRef.current.whisperModelId);
  }, []);

  // Pause active mic immediately during TTS playback to prevent echo loops;
  // resume wake-word listener after speaking finishes when wakeWordEnabled is active.
  useEffect(() => {
    if (isSpeaking) {
      clearRestartTimer();
      modeRef.current = 'off';
      whisperChunksRef.current = [];
      speechStartedAtRef.current = 0;
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      teardownAudioGraph();
      setListening(false);
      onListeningChangeRef.current?.(false);
      return;
    }

    if (voiceSettings.wakeWordEnabled && !voiceSettings.micHardDisabled) {
      if (modeRef.current !== 'tap') {
        clearRestartTimer();
        restartTimerRef.current = setTimeout(() => {
          if (sttProvider === 'whisper-base') {
            void startWhisperCapture('wake');
          } else {
            startBrowserRecognitionSession('wake');
          }
        }, 320);
      }
    } else if (modeRef.current === 'wake') {
      stopListening();
    }
  }, [
    isSpeaking,
    sttProvider,
    voiceSettings.wakeWordEnabled,
    voiceSettings.micHardDisabled,
    clearRestartTimer,
    startBrowserRecognitionSession,
    startWhisperCapture,
    stopListening,
    teardownAudioGraph,
  ]);

  useEffect(() => {
    return () => {
      clearRestartTimer();
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      teardownAudioGraph();
    };
  }, [clearRestartTimer, teardownAudioGraph]);

  return {
    isSupported,
    listening,
    transcribing,
    whisperStatus,
    liveTranscript,
    micLevel,
    statusText,
    errorMessage,
    startTapToTalk,
    stopListening,
    clearTranscript: () => setLiveTranscript(''),
    preloadWhisper,
  };
}
