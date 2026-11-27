import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Cpu,
  Mic,
  Plus,
  RefreshCw,
  Send,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { KyrosCoreOrb } from '../components/KyrosCoreOrb';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { MODEL_PICKER_OPTIONS, type ModelQuickOption } from '../core/commandRouter';
import type { AIProviderId, Conversation, KyrosCoreState, ProviderSettings } from '../types/kyros';

interface ChatViewProps {
  conversations: Conversation[];
  activeConversationId: string;
  providers: ProviderSettings;
  coreState: KyrosCoreState;
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  isGenerating: boolean;
  includeStudyContext: boolean;
  onToggleStudyContext: (enabled: boolean) => void;
  onSelectConversation: (id: string) => void;
  onCreateConversation: () => void;
  onDeleteConversation: (id: string) => void;
  onChangeProvider: (provider: AIProviderId) => void;
  onSelectModel: (option: ModelQuickOption) => void;
  onSendMessage: (content: string) => void;
  onStopGeneration: () => void;
  onRegenerateLast: () => void;
  onSpeakText: (text: string) => void;
  onOpenVoice: () => void;
}

const PROVIDER_TABS: Array<{ id: AIProviderId; label: string }> = [
  { id: 'gemini', label: 'Gemini' },
  { id: 'ollama', label: 'Ollama' },
  { id: 'openai', label: 'OpenAI' },
];

export const ChatView: React.FC<ChatViewProps> = ({
  conversations,
  activeConversationId,
  providers,
  coreState,
  geminiConfigured,
  openaiConfigured,
  isGenerating,
  includeStudyContext,
  onToggleStudyContext,
  onSelectConversation,
  onCreateConversation,
  onDeleteConversation,
  onChangeProvider,
  onSelectModel,
  onSendMessage,
  onStopGeneration,
  onRegenerateLast,
  onSpeakText,
  onOpenVoice,
}) => {
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSidebarMobile, setShowSidebarMobile] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const activeConv = conversations.find((c) => c.id === activeConversationId) || conversations[0];

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv?.messages.length, isGenerating]);

  const showModelPicker = draft.trim().toLowerCase().startsWith('/model');
  const modelFilter = draft.trim().slice(6).trim().toLowerCase();
  const filteredModels = useMemo(() => {
    if (!modelFilter) return MODEL_PICKER_OPTIONS;
    return MODEL_PICKER_OPTIONS.filter(
      (opt) =>
        opt.id.toLowerCase().includes(modelFilter) ||
        opt.label.toLowerCase().includes(modelFilter) ||
        opt.command.toLowerCase().includes(modelFilter),
    );
  }, [modelFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || isGenerating) return;
    onSendMessage(draft.trim());
    setDraft('');
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const activeModelName =
    providers.activeProvider === 'gemini'
      ? providers.geminiModel
      : providers.activeProvider === 'ollama'
        ? providers.ollamaModel
        : providers.openaiModel;

  const providerReadinessNote =
    providers.activeProvider === 'gemini' && !geminiConfigured
      ? 'GEMINI_API_KEY not detected in server Secrets.'
      : providers.activeProvider === 'openai' && !openaiConfigured
        ? 'OPENAI_API_KEY not set in server environment Secrets.'
        : providers.activeProvider === 'ollama'
          ? `Local: ${providers.ollamaBaseUrl}`
          : `${activeModelName}`;

  return (
    <div
      data-testid="obsidian-chat-view"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-7.5rem)] min-h-[560px]"
    >
      {/* Conversations List */}
      <aside
        className={`lg:col-span-3 rounded-2xl bg-[#050a14]/95 border border-cyan-500/15 p-3 flex-col ${
          showSidebarMobile ? 'flex' : 'hidden lg:flex'
        }`}
      >
        <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-slate-800/80">
          <h2 className="font-display text-sm font-semibold text-white">Conversations</h2>
          <button
            type="button"
            onClick={onCreateConversation}
            aria-label="New conversation"
            className="min-h-[34px] px-2.5 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1">
          {conversations.map((conv) => {
            const isActive = conv.id === activeConv?.id;
            return (
              <div
                key={conv.id}
                className={`group flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition-colors ${
                  isActive
                    ? 'bg-cyan-500/15 border border-cyan-400/30 text-white'
                    : 'text-slate-300 hover:bg-slate-900/70 border border-transparent'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectConversation(conv.id);
                    setShowSidebarMobile(false);
                  }}
                  className="flex-1 text-left truncate cursor-pointer py-0.5"
                >
                  <div className="font-medium truncate">{conv.title}</div>
                  <div className="text-[10px] text-slate-400 font-mono-tabular mt-0.5">
                    {conv.messages.length} msgs · {conv.provider}
                  </div>
                </button>
                {conversations.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteConversation(conv.id)}
                    aria-label={`Delete conversation ${conv.title}`}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* Ultra-Dark Obsidian Main Chat Pane (#03060c) */}
      <section className="lg:col-span-9 rounded-2xl bg-[#03060c] border border-cyan-500/20 flex flex-col overflow-hidden relative shadow-2xl shadow-black/60">
        {/* Centered Ambient Hologram Orb glowing softly behind messages */}
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0 overflow-hidden"
          aria-hidden="true"
        >
          <KyrosCoreOrb variant="ambient" state={isGenerating ? 'thinking' : coreState} />
        </div>

        {/* Chat Top Toolbar with Provider Switcher */}
        <div className="relative z-10 px-4 py-3 border-b border-slate-800/75 bg-[#03060c]/80 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSidebarMobile((v) => !v)}
              className="lg:hidden min-h-[34px] px-2.5 rounded-lg bg-slate-900 border border-slate-700/70 text-xs text-slate-200 cursor-pointer"
            >
              Chats ({conversations.length})
            </button>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#070e1c] border border-slate-800/90">
              {PROVIDER_TABS.map((tab) => {
                const selected = providers.activeProvider === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onChangeProvider(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeStudyContext}
                onChange={(e) => onToggleStudyContext(e.target.checked)}
                className="accent-cyan-400 rounded"
              />
              <span>Study Context</span>
            </label>
            <span className="hidden sm:inline text-slate-600" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setDraft('/model ')}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#081020] border border-cyan-500/25 text-cyan-300 font-mono-tabular hover:border-cyan-400/50 cursor-pointer"
              title="Type /model to switch models instantly"
            >
              <Cpu className="w-3 h-3" />
              <span className="truncate max-w-[190px]">{providerReadinessNote}</span>
            </button>
          </div>
        </div>

        {/* Messages Feed */}
        <div className="relative z-10 flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {activeConv?.messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const isLastAssistant = !isUser && idx === activeConv.messages.length - 1;
            return (
              <div key={msg.id} className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
                {!isUser && (
                  <div className="shrink-0 mt-0.5">
                    <KyrosCoreOrb
                      variant="compact"
                      size="sm"
                      state={msg.streaming ? 'thinking' : msg.error ? 'error' : 'idle'}
                    />
                  </div>
                )}

                <div
                  data-testid={isUser ? 'chat-user-bubble' : 'chat-ai-bubble'}
                  className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3 backdrop-blur-md ${
                    isUser ? 'kyros-user-bubble text-white' : 'kyros-ai-bubble text-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-1.5 text-[11px] text-slate-400">
                    <span className={isUser ? 'text-cyan-100 font-medium' : 'text-cyan-300 font-medium'}>
                      {isUser ? 'You' : 'KYROS'}
                      {!isUser && msg.model ? ` · ${msg.model}` : ''}
                    </span>
                    <span className={`font-mono-tabular ${isUser ? 'text-blue-200/80' : 'text-slate-500'}`}>
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  {msg.error ? (
                    <div className="flex items-start gap-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl p-3">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-medium">Request failed</div>
                        <div className="mt-0.5 text-rose-200/90">{msg.error}</div>
                      </div>
                    </div>
                  ) : isUser ? (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <>
                      {msg.content ? (
                        <MarkdownRenderer content={msg.content} />
                      ) : msg.streaming ? (
                        <div className="inline-flex items-center gap-2 text-xs text-cyan-300/90">
                          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                          <span>Streaming response...</span>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-400">No response returned.</div>
                      )}
                    </>
                  )}

                  {!isUser && !msg.streaming && (
                    <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center gap-3 text-xs text-slate-400">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="inline-flex items-center gap-1 hover:text-cyan-300 transition-colors cursor-pointer"
                        aria-label="Copy response"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>

                      {msg.content && (
                        <button
                          type="button"
                          onClick={() => onSpeakText(msg.content)}
                          className="inline-flex items-center gap-1 hover:text-cyan-300 transition-colors cursor-pointer"
                          aria-label="Read response aloud"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Speak</span>
                        </button>
                      )}

                      {isLastAssistant && !isGenerating && (
                        <button
                          type="button"
                          onClick={onRegenerateLast}
                          className="inline-flex items-center gap-1 hover:text-cyan-300 transition-colors cursor-pointer"
                          aria-label="Regenerate response"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Regenerate</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={scrollEndRef} />
        </div>

        {/* Prompt Suggestions for Quick Start */}
        {activeConv && activeConv.messages.length <= 2 && (
          <div className="relative z-10 px-4 pb-2 flex flex-wrap gap-1.5">
            {[
              'Plan my study for today using my saved schedule',
              'Explain Quadratic Discriminant with 2 examples',
              'YouTube pe Veritasium subscribe karo',
              '/model gemini-3.8-flash',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onSendMessage(prompt)}
                disabled={isGenerating}
                className="px-3 py-1.5 rounded-xl bg-[#0a1120]/90 border border-slate-800 text-xs text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Unified Single Bottom Dark Glass Input Bar (+ inline /model picker) */}
        <form
          onSubmit={handleSubmit}
          className="relative z-20 p-3 border-t border-cyan-500/15 bg-[#050a14]/90 backdrop-blur-xl"
        >
          {showModelPicker && (
            <div
              data-testid="chat-model-picker"
              className="absolute left-3 right-3 bottom-full mb-2 rounded-2xl bg-[#070f1f]/98 border border-cyan-400/40 p-2.5 shadow-2xl shadow-black/80"
            >
              <div className="text-[11px] font-mono-tabular text-cyan-300 mb-1.5 px-1">
                Instant /model Switcher — click to switch immediately
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {filteredModels.map((opt) => {
                  const isSelected = activeModelName === opt.model;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onSelectModel(opt);
                        setDraft('');
                      }}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-cyan-500/15 border-cyan-400/50 text-white'
                          : 'bg-slate-900/85 border-slate-800 text-slate-200 hover:border-cyan-400/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{opt.label}</div>
                        <div className="text-[10px] font-mono-tabular text-slate-400 truncate">
                          {opt.command}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-slate-950 text-cyan-300 border border-cyan-500/25 shrink-0">
                        {opt.badge.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 rounded-2xl bg-[#081020]/90 border border-cyan-500/25 px-2 py-1.5 focus-within:border-cyan-400/60 transition-colors">
            <button
              type="button"
              onClick={onOpenVoice}
              aria-label="Voice input"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-slate-900/90 border border-slate-700/70 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/40 cursor-pointer shrink-0"
            >
              <Mic className="w-4 h-4" />
            </button>
            <label htmlFor="kyros-chat-input" className="sr-only">
              Message KYROS AI Assistant
            </label>
            <input
              id="kyros-chat-input"
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask KYROS anything... (or type /model)"
              disabled={isGenerating}
              className="flex-1 min-w-0 bg-transparent px-2 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
            {isGenerating ? (
              <button
                type="button"
                onClick={onStopGeneration}
                aria-label="Stop generation"
                className="min-h-[40px] px-4 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-medium text-xs inline-flex items-center gap-1.5 hover:bg-rose-500/30 cursor-pointer shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label="Send message"
                className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 hover:brightness-110 disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
};
