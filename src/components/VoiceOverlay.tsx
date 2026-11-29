import React, { useEffect, useState } from 'react';
import { Mic, MicOff, Radio, Send, Volume2, VolumeX, X } from 'lucide-react';
import { KyrosCoreOrb, getCoreStateBadge } from './KyrosCoreOrb';
import type { KyrosVoiceController } from '../hooks/useKyrosVoice';
import type { KyrosCoreState, VoiceSettings } from '../types/kyros';

interface VoiceOverlayProps {
  open: boolean;
  coreState: KyrosCoreState;
  voice: KyrosVoiceController;
  voiceSettings: VoiceSettings;
  lastReply?: string;
  onUpdateVoiceSettings: (patch: Partial<VoiceSettings>) => void;
  onSubmitTranscript: (text: string) => void;
  onStopSpeaking: () => void;
  onClose: () => void;
}

const WAVE_BARS = [16, 28, 42, 24, 38, 20, 32];

export const VoiceOverlay: React.FC<VoiceOverlayProps> = ({
  open,
  coreState,
  voice,
  voiceSettings,
  lastReply,
  onUpdateVoiceSettings,
  onSubmitTranscript,
  onStopSpeaking,
  onClose,
}) => {
  const [manualText, setManualText] = useState('');

  useEffect(() => {
    if (voice.liveTranscript) {
      setManualText(voice.liveTranscript);
    }
  }, [voice.liveTranscript]);

  if (!open) return null;

  const sttProvider = voiceSettings.sttProvider || 'whisper-base';

  const orbState: KyrosCoreState = voice.errorMessage
    ? 'error'
    : voice.listening
      ? 'listening'
      : voice.transcribing
        ? 'thinking'
        : coreState;

  const handleSend = () => {
    const clean = manualText.trim();
    if (!clean) return;
    if (!voiceSettings.wakeWordEnabled) {
      voice.stopListening();
    }
    onSubmitTranscript(clean);
    setManualText('');
    voice.clearTranscript();
    onClose();
  };

  const handleClose = () => {
    if (!voiceSettings.wakeWordEnabled) {
      voice.stopListening();
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="KYROS Voice Assistant"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#03060c]/92 backdrop-blur-xl"
    >
      <div className="w-full max-w-md rounded-3xl kyros-obsidian-hud p-6 flex flex-col items-center text-center relative">
        <div className="w-full flex items-center justify-between mb-3">
          <div className="text-left">
            <div className="font-mono-tabular text-[11px] uppercase tracking-wider text-cyan-300">
              {voice.transcribing ? 'KYROS • TRANSCRIBING' : getCoreStateBadge(orbState)}
            </div>
            <h2 className="font-display text-lg font-semibold text-white">KYROS Voice Command</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close voice assistant"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Audio-reactive waveform + Hologram Orb */}
        <div className="my-4 flex items-center justify-center gap-3">
          <div className="flex items-center gap-1 h-12" aria-hidden="true">
            {WAVE_BARS.slice(0, 5).map((h, idx) => (
              <span
                key={idx}
                className={`w-1 rounded-full bg-cyan-400/80 transition-all duration-150 ${
                  voice.listening ? 'animate-kyros-wave' : 'opacity-30'
                }`}
                style={{
                  height: voice.listening
                    ? `${Math.max(10, Math.round(h * (0.55 + voice.micLevel * 0.9)))}px`
                    : '8px',
                  animationDelay: `${idx * 100}ms`,
                }}
              />
            ))}
          </div>

          <KyrosCoreOrb
            variant="hero"
            size="lg"
            state={orbState}
            micLevel={voice.micLevel}
            showMicIcon={!voice.listening && !voice.transcribing && orbState !== 'speaking'}
            onClick={voice.listening ? voice.stopListening : voice.startTapToTalk}
            ariaLabel={voice.listening ? 'Stop listening' : 'Tap to speak to KYROS'}
          />

          <div className="flex items-center gap-1 h-12" aria-hidden="true">
            {WAVE_BARS.slice(0, 5)
              .reverse()
              .map((h, idx) => (
                <span
                  key={idx}
                  className={`w-1 rounded-full bg-cyan-400/80 transition-all duration-150 ${
                    voice.listening ? 'animate-kyros-wave' : 'opacity-30'
                  }`}
                  style={{
                    height: voice.listening
                      ? `${Math.max(10, Math.round(h * (0.55 + voice.micLevel * 0.9)))}px`
                      : '8px',
                    animationDelay: `${idx * 100}ms`,
                  }}
                />
              ))}
          </div>
        </div>

        <p className="text-sm font-medium text-white">
          {voice.transcribing
            ? 'Transcribing with Whisper Base...'
            : voice.listening
              ? voiceSettings.wakeWordEnabled
                ? 'Wake Word Active — Say "Kyros..."'
                : 'Listening...'
              : coreState === 'speaking'
                ? 'KYROS is speaking...'
                : 'Tap Orb to Speak'}
        </p>
        <p className="text-xs text-slate-400 mt-1">{voice.statusText}</p>

        {sttProvider === 'whisper-base' && voice.whisperStatus.state === 'loading' && (
          <div className="mt-2.5 w-full rounded-xl bg-cyan-500/10 border border-cyan-400/30 px-3 py-2 text-left">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular text-cyan-200 mb-1">
              <span>Loading Whisper Base (q8)</span>
              <span>{voice.whisperStatus.progress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-200"
                style={{ width: `${Math.max(8, voice.whisperStatus.progress)}%` }}
              />
            </div>
          </div>
        )}

        {!voice.isSupported && (
          <div className="mt-3 w-full rounded-xl bg-amber-500/10 border border-amber-400/25 px-3 py-2 text-xs text-amber-200 text-left">
            {sttProvider === 'whisper-base'
              ? 'Microphone capture is unavailable in this runtime. Type your command below to execute immediately.'
              : 'Browser SpeechRecognition is unavailable in this runtime. Switch STT Engine to Whisper Base in Settings or type below.'}
          </div>
        )}

        {voice.errorMessage && (
          <div className="mt-3 w-full rounded-xl bg-rose-500/10 border border-rose-400/30 px-3 py-2 text-xs text-rose-200 text-left">
            {voice.errorMessage}
          </div>
        )}

        {lastReply && (
          <div
            data-testid="voice-jarvis-reply"
            className="mt-3 w-full rounded-xl bg-[#0a1120]/90 border-l-2 border-cyan-400 border-y border-r border-cyan-500/20 px-3 py-2.5 text-xs text-slate-100 text-left leading-relaxed max-h-28 overflow-y-auto"
          >
            <div className="text-[10px] font-mono-tabular text-cyan-300 mb-0.5 uppercase tracking-wider">
              KYROS Reply
            </div>
            <p>{lastReply}</p>
          </div>
        )}

        {/* Wake Word + Language + TTS Controls */}
        <div className="mt-4 w-full grid grid-cols-2 gap-2 text-left">
          <button
            type="button"
            onClick={() =>
              onUpdateVoiceSettings({
                wakeWordEnabled: !voiceSettings.wakeWordEnabled,
                micHardDisabled: false,
              })
            }
            className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              voiceSettings.wakeWordEnabled
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                : 'bg-slate-900/80 border-slate-700/70 text-slate-300'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Wake Word: {voiceSettings.wakeWordEnabled ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateVoiceSettings({ ttsEnabled: !voiceSettings.ttsEnabled })}
            className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              voiceSettings.ttsEnabled
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                : 'bg-slate-900/80 border-slate-700/70 text-slate-300'
            }`}
          >
            {voiceSettings.ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{voiceSettings.ttsEnabled ? 'Voice Reply On' : 'Voice Reply Off'}</span>
          </button>
        </div>

        <div className="mt-2.5 w-full text-left">
          <label htmlFor="voice-lang-select" className="block text-[11px] text-slate-400 mb-1">
            Speech Language (Matches kyros / kairos / kairo / cyrus)
          </label>
          <select
            id="voice-lang-select"
            value={voiceSettings.language}
            onChange={(e) =>
              onUpdateVoiceSettings({ language: e.target.value as VoiceSettings['language'] })
            }
            className="w-full rounded-xl bg-slate-900/90 border border-slate-700/70 px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-400/60"
          >
            <option value="en-IN">English / Hinglish (en-IN)</option>
            <option value="en-US">English (en-US)</option>
            <option value="hi-IN">Hindi (hi-IN)</option>
          </select>
        </div>

        {/* Editable transcript & submit */}
        <div className="mt-4 w-full flex items-center gap-2">
          <label htmlFor="voice-transcript-input" className="sr-only">
            Voice command transcript
          </label>
          <input
            id="voice-transcript-input"
            type="text"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSend();
            }}
            placeholder='Try "Open Study", "Check battery", or "YouTube pe Veritasium subscribe karo"...'
            className="flex-1 rounded-xl bg-slate-900/90 border border-slate-700/70 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!manualText.trim()}
            aria-label="Send voice command"
            className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>Run</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={voice.listening ? voice.stopListening : voice.startTapToTalk}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900/90 border border-cyan-500/30 text-xs font-medium text-cyan-200 hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {voice.listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{voice.listening ? 'Stop Capture' : 'Tap to Talk'}</span>
          </button>

          {coreState === 'speaking' && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="min-h-[40px] px-4 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
            >
              Stop Speaking
            </button>
          )}

          <button
            type="button"
            onClick={handleClose}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900/70 border border-slate-700/70 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
