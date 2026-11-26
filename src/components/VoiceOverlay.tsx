import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Volume2, VolumeX, X } from 'lucide-react';
import { KyrosCoreOrb } from './KyrosCoreOrb';
import type { VoiceSettings } from '../types/kyros';

interface VoiceOverlayProps {
  open: boolean;
  voiceSettings: VoiceSettings;
  onUpdateVoiceSettings: (patch: Partial<VoiceSettings>) => void;
  onSubmitTranscript: (text: string) => void;
  onClose: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export const VoiceOverlay: React.FC<VoiceOverlayProps> = ({
  open,
  voiceSettings,
  onUpdateVoiceSettings,
  onSubmitTranscript,
  onClose,
}) => {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [statusMessage, setStatusMessage] = useState('Push-to-talk ready. Tap the core to speak.');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const speechRecConstructor =
    typeof window !== 'undefined'
      ? (window as Window & {
          SpeechRecognition?: new () => SpeechRecognitionInstance;
          webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
        }).SpeechRecognition ||
        (window as Window & { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition
      : undefined;

  const isSupported = Boolean(speechRecConstructor);

  useEffect(() => {
    if (!open) {
      recognitionRef.current?.abort();
      setListening(false);
      setErrorMsg(null);
    }
  }, [open]);

  const startListening = () => {
    setErrorMsg(null);
    if (!speechRecConstructor) {
      setErrorMsg('Web Speech Recognition is not supported in this browser. Type your command below instead.');
      return;
    }

    try {
      const rec = new speechRecConstructor();
      rec.lang = voiceSettings.language;
      rec.interimResults = true;
      rec.continuous = false;

      rec.onstart = () => {
        setListening(true);
        setStatusMessage('Listening... Speak now.');
      };

      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0]?.transcript || '';
        }
        setTranscript(combined.trim());
      };

      rec.onerror = (event) => {
        setListening(false);
        const reason =
          event.error === 'not-allowed'
            ? 'Microphone permission denied. Allow microphone access in browser settings.'
            : event.error === 'no-speech'
              ? 'No speech detected. Try speaking closer to your microphone.'
              : `Speech recognition error: ${event.error}`;
        setErrorMsg(reason);
        setStatusMessage('Voice capture paused.');
      };

      rec.onend = () => {
        setListening(false);
        setStatusMessage('Capture finished. Review or execute below.');
      };

      recognitionRef.current = rec;
      rec.start();
    } catch (err) {
      setListening(false);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start speech recognition.');
    }
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setListening(false);
    setStatusMessage('Stopped listening.');
  };

  const handleCancelVoice = () => {
    recognitionRef.current?.abort();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setListening(false);
    setTranscript('');
    onClose();
  };

  const handleSend = () => {
    const clean = transcript.trim();
    if (!clean) return;
    recognitionRef.current?.stop();
    setListening(false);
    onSubmitTranscript(clean);
    setTranscript('');
    onClose();
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="KYROS Voice Assistant"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#030612]/90 backdrop-blur-xl"
    >
      <div className="w-full max-w-md rounded-3xl kyros-panel p-6 flex flex-col items-center text-center relative">
        <div className="w-full flex items-center justify-between mb-4">
          <div className="text-left">
            <h2 className="font-display text-lg font-semibold text-white">Voice Assistant</h2>
            <p className="text-xs text-slate-400">Push-to-talk · No always-on wake word</p>
          </div>
          <button
            type="button"
            onClick={handleCancelVoice}
            aria-label="Close voice assistant"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Audio-reactive waveform + KYROS Voice Core */}
        <div className="my-5 flex items-center justify-center gap-3">
          <div className="flex items-center gap-1 h-12" aria-hidden="true">
            {[16, 28, 42, 22, 34].map((h, idx) => (
              <span
                key={idx}
                className={`w-1 rounded-full bg-cyan-400/75 transition-all duration-200 ${
                  listening ? 'animate-kyros-pulse' : 'opacity-30'
                }`}
                style={{ height: listening ? `${h}px` : '10px', animationDelay: `${idx * 120}ms` }}
              />
            ))}
          </div>

          <KyrosCoreOrb
            state={errorMsg ? 'error' : listening ? 'listening' : 'idle'}
            size="lg"
            showMicIcon
            onClick={listening ? stopListening : startListening}
            ariaLabel={listening ? 'Stop listening' : 'Start push-to-talk'}
          />

          <div className="flex items-center gap-1 h-12" aria-hidden="true">
            {[34, 22, 42, 28, 16].map((h, idx) => (
              <span
                key={idx}
                className={`w-1 rounded-full bg-indigo-400/75 transition-all duration-200 ${
                  listening ? 'animate-kyros-pulse' : 'opacity-30'
                }`}
                style={{ height: listening ? `${h}px` : '10px', animationDelay: `${idx * 120}ms` }}
              />
            ))}
          </div>
        </div>

        <p className="text-base font-medium text-white">{listening ? 'Listening...' : 'Push to Speak'}</p>
        <p className="text-xs text-slate-400 mt-1">{statusMessage}</p>

        {!isSupported && (
          <div className="mt-3 w-full rounded-xl bg-amber-500/10 border border-amber-400/25 px-3 py-2 text-xs text-amber-200 text-left">
            Browser SpeechRecognition is unavailable in this runtime. You can type a voice command below and still use Text-to-Speech.
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 w-full rounded-xl bg-rose-500/10 border border-rose-400/30 px-3 py-2 text-xs text-rose-200 text-left">
            {errorMsg}
          </div>
        )}

        {/* Language + TTS controls */}
        <div className="mt-5 w-full grid grid-cols-2 gap-2 text-left">
          <div>
            <label htmlFor="voice-lang-select" className="block text-[11px] text-slate-400 mb-1">
              Speech Language
            </label>
            <select
              id="voice-lang-select"
              value={voiceSettings.language}
              onChange={(e) =>
                onUpdateVoiceSettings({ language: e.target.value as VoiceSettings['language'] })
              }
              className="w-full rounded-xl bg-slate-900/90 border border-slate-700/70 px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400/60"
            >
              <option value="en-IN">English / Hinglish (IN)</option>
              <option value="en-US">English (US)</option>
              <option value="hi-IN">Hindi (hi-IN)</option>
            </select>
          </div>
          <div className="flex flex-col justify-end">
            <button
              type="button"
              onClick={() => onUpdateVoiceSettings({ ttsEnabled: !voiceSettings.ttsEnabled })}
              className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                voiceSettings.ttsEnabled
                  ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                  : 'bg-slate-900/80 border-slate-700/70 text-slate-300'
              }`}
            >
              {voiceSettings.ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>{voiceSettings.ttsEnabled ? 'Voice Reply On' : 'Voice Reply Off'}</span>
            </button>
          </div>
        </div>

        {/* Editable transcript & submit */}
        <div className="mt-4 w-full flex items-center gap-2">
          <label htmlFor="voice-transcript-input" className="sr-only">
            Voice command transcript
          </label>
          <input
            id="voice-transcript-input"
            type="text"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSend();
            }}
            placeholder="Transcript appears here or type command..."
            className="flex-1 rounded-xl bg-slate-900/90 border border-slate-700/70 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!transcript.trim()}
            aria-label="Send voice command"
            className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>Execute</span>
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={listening ? stopListening : startListening}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900/90 border border-cyan-500/25 text-xs font-medium text-cyan-200 hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{listening ? 'Stop Capture' : 'Push to Talk'}</span>
          </button>
          <button
            type="button"
            onClick={handleCancelVoice}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900/70 border border-slate-700/70 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
