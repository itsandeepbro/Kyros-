import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  ExternalLink,
  History,
  Mic,
  MoreVertical,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import { KyrosCoreOrb } from '../components/KyrosCoreOrb';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { MODEL_PICKER_OPTIONS, type ModelQuickOption } from '../core/commandRouter';
import type {
  AIProviderId,
  ChatAttachment,
  Conversation,
  KyrosCoreState,
  ProviderSettings,
} from '../types/kyros';

export interface ChatViewProps {
  conversations: Conversation[];
  activeConversationId: string;
  providers: ProviderSettings;
  coreState: KyrosCoreState;
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  isGenerating: boolean;
  includeStudyContext: boolean;
  voiceSupported?: boolean;
  onToggleStudyContext: (enabled: boolean) => void;
  onSelectConversation: (id: string) => void;
  onCreateConversation: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onChangeProvider: (provider: AIProviderId) => void;
  onSelectModel: (option: ModelQuickOption) => void;
  onSendMessage: (content: string, attachments?: ChatAttachment[]) => void;
  onStopGeneration: () => void;
  onRegenerateLast: () => void;
  onRetryLastError: () => void;
  onFeedbackMessage: (messageId: string, feedback: 'helpful' | 'not_helpful') => void;
  onSpeakText: (text: string) => void;
  onOpenVoice: () => void;
}

const PROVIDER_TABS: Array<{ id: AIProviderId; label: string }> = [
  { id: 'gemini', label: 'Gemini' },
  { id: 'ollama', label: 'Ollama' },
  { id: 'openai', label: 'OpenAI' },
];

const QUICK_PROMPTS = [
  'Plan my study for today',
  'Explain the quadratic formula with 2 CBSE Class 10 examples',
  'What revisions are overdue right now?',
  'Summarize my weak topics from tests',
];

function createAttachmentId(): string {
  return `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const ChatView: React.FC<ChatViewProps> = ({
  conversations,
  activeConversationId,
  providers,
  coreState,
  geminiConfigured,
  openaiConfigured,
  isGenerating,
  includeStudyContext,
  voiceSupported = true,
  onToggleStudyContext,
  onSelectConversation,
  onCreateConversation,
  onRenameConversation,
  onDeleteConversation,
  onChangeProvider,
  onSelectModel,
  onSendMessage,
  onStopGeneration,
  onRegenerateLast,
  onRetryLastError,
  onFeedbackMessage,
  onSpeakText,
  onOpenVoice,
}) => {
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedDiagnostics, setExpandedDiagnostics] = useState<Record<string, boolean>>({});

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeConv = conversations.find((c) => c.id === activeConversationId) || conversations[0];

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    // Scroll only the internal message feed so window scroll never clips the sticky mobile header
    if ((activeConv?.messages.length || 0) > 1 || isGenerating) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [activeConv?.messages.length, isGenerating]);

  // Auto-grow textarea up to 4 lines
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [draft]);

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

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  }, [conversations, searchQuery]);

  const visibleMessages = useMemo(() => {
    const msgs = activeConv?.messages || [];
    const q = showSearchBar ? searchQuery.trim().toLowerCase() : '';
    if (!q) return msgs;
    return msgs.filter((m) => m.content.toLowerCase().includes(q));
  }, [activeConv?.messages, searchQuery, showSearchBar]);

  const lastMessage = activeConv?.messages[activeConv.messages.length - 1];
  const lastTurnFailed = Boolean(lastMessage && lastMessage.role === 'assistant' && (lastMessage.error || lastMessage.errorInfo));

  const activeModelName =
    providers.activeProvider === 'gemini'
      ? providers.geminiModel
      : providers.activeProvider === 'ollama'
        ? providers.ollamaModel
        : providers.openaiModel;

  const runtimeOrbState: KyrosCoreState = isGenerating ? 'thinking' : coreState;

  const statusLine = useMemo(() => {
    if (isGenerating) return `Generating · ${activeModelName}`;
    if (coreState === 'listening') return 'Listening for voice input';
    if (coreState === 'speaking') return 'Speaking response';
    if (coreState === 'executing') return 'Running action';
    if (providers.activeProvider === 'gemini' && !geminiConfigured) {
      return `${activeModelName} · Key not configured`;
    }
    if (providers.activeProvider === 'openai' && !openaiConfigured) {
      return `${activeModelName} · Key not configured`;
    }
    if (providers.activeProvider === 'ollama') {
      return `Local · ${activeModelName}`;
    }
    return `${providers.activeProvider.toUpperCase()} · ${activeModelName}`;
  }, [activeModelName, coreState, geminiConfigured, isGenerating, openaiConfigured, providers.activeProvider]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isGenerating) return;
    if (!draft.trim() && attachments.length === 0) return;
    onSendMessage(draft.trim(), attachments.length > 0 ? attachments : undefined);
    setDraft('');
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const next: ChatAttachment[] = [];

    for (const file of files.slice(0, 4)) {
      if (file.size > 4 * 1024 * 1024) continue; // 4 MB safety guard
      const item: ChatAttachment = {
        id: createAttachmentId(),
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      };
      if (file.type.startsWith('image/')) {
        try {
          item.previewUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Failed to read image'));
            reader.readAsDataURL(file);
          });
        } catch {
          // ignore unreadable image
        }
      } else if (
        file.type.startsWith('text/') ||
        /\.(txt|md|json|csv|js|ts|py|html|css)$/i.test(file.name)
      ) {
        try {
          const text = await file.text();
          item.textExcerpt = text.slice(0, 2400);
        } catch {
          // ignore unreadable text file
        }
      }
      next.push(item);
    }

    setAttachments((prev) => [...prev, ...next].slice(0, 4));
    e.target.value = '';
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

  const startRename = () => {
    if (!activeConv) return;
    setTitleDraft(activeConv.title);
    setEditingTitle(true);
    setShowOptionsMenu(false);
  };

  const commitRename = () => {
    if (activeConv && titleDraft.trim()) {
      onRenameConversation(activeConv.id, titleDraft.trim());
    }
    setEditingTitle(false);
  };

  const requestDelete = (id: string) => {
    setShowOptionsMenu(false);
    setConfirmDeleteId(id);
  };

  const confirmDelete = () => {
    if (confirmDeleteId) {
      onDeleteConversation(confirmDeleteId);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div
      data-testid="kyros-chat-view"
      className="relative flex flex-col lg:grid lg:grid-cols-12 gap-4 h-[calc(100dvh-8.5rem)] md:h-[calc(100vh-5.5rem)] min-h-[460px]"
    >
      {/* Desktop Conversation Sidebar & Mobile Slide-Over Drawer */}
      {showHistoryDrawer && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setShowHistoryDrawer(false)}
          aria-hidden="true"
        />
      )}

      <aside
        data-testid="chat-history-drawer"
        className={`kyros-panel p-3 flex-col lg:col-span-3 lg:flex lg:static lg:z-auto ${
          showHistoryDrawer
            ? 'fixed inset-y-3 left-3 z-50 w-[85vw] max-w-[320px] flex shadow-2xl'
            : 'hidden'
        }`}
      >
        <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-slate-800/80">
          <h2 className="font-display text-sm font-semibold text-[#F3F7FC]">Conversations</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onCreateConversation();
                setShowHistoryDrawer(false);
              }}
              aria-label="New conversation"
              className="min-h-[38px] px-3 rounded-xl bg-[#20C8F5]/15 border border-[#20C8F5]/35 text-xs font-medium text-[#20C8F5] hover:bg-[#20C8F5]/25 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHistoryDrawer(false)}
              aria-label="Close history drawer"
              className="lg:hidden min-h-[38px] min-w-[38px] rounded-xl bg-[#12243A] text-[#91A3B8] hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative mb-2.5">
          <Search className="w-3.5 h-3.5 text-[#91A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full min-h-[38px] pl-8 pr-3 rounded-xl bg-[#07111F] border border-slate-800 text-xs text-[#F3F7FC] placeholder:text-[#91A3B8]/70 focus:outline-none focus:border-[#20C8F5]/50"
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
          {filteredConversations.map((conv) => {
            const isActive = conv.id === activeConv?.id;
            return (
              <div
                key={conv.id}
                className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs transition-colors ${
                  isActive
                    ? 'bg-[#20C8F5]/14 border border-[#20C8F5]/35 text-[#F3F7FC]'
                    : 'text-[#91A3B8] hover:bg-[#12243A]/70 hover:text-[#F3F7FC] border border-transparent'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectConversation(conv.id);
                    setShowHistoryDrawer(false);
                  }}
                  className="flex-1 text-left min-w-0 cursor-pointer"
                >
                  <div className="font-medium truncate text-[13px]">{conv.title}</div>
                  <div className="text-[11px] text-[#91A3B8] font-mono-tabular mt-0.5">
                    {conv.messages.length} msgs · {conv.provider}
                  </div>
                </button>
                {conversations.length > 1 && (
                  <button
                    type="button"
                    onClick={() => requestDelete(conv.id)}
                    aria-label={`Delete conversation ${conv.title}`}
                    className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-[#91A3B8] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
          {filteredConversations.length === 0 && (
            <div className="text-center py-6 text-xs text-[#91A3B8]">No matching conversations.</div>
          )}
        </div>
      </aside>

      {/* Main Midnight Glass Chat Surface */}
      <section className="flex-1 lg:col-span-9 rounded-[20px] bg-[#07111F] border border-[#20C8F5]/18 flex flex-col overflow-hidden relative shadow-xl shadow-black/40">
        {/* Compact Header with KYROS Orb + Real Provider/Model Status + Actions */}
        <header className="relative z-20 px-2.5 sm:px-4 py-2 sm:py-2.5 border-b border-slate-800/80 bg-[#0D1B2D]/95 backdrop-blur-md flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setShowHistoryDrawer(true)}
              aria-label="Open conversation history"
              className="lg:hidden min-h-[38px] min-w-[38px] rounded-xl bg-[#12243A] border border-slate-700/70 text-[#F3F7FC] hover:border-[#20C8F5]/40 inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <History className="w-4 h-4" />
            </button>

            <div className="shrink-0" data-testid="chat-header-orb">
              <KyrosCoreOrb variant="compact" size="sm" state={runtimeOrbState} />
            </div>

            <div className="min-w-0 flex-1">
              {editingTitle ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setEditingTitle(false);
                    }}
                    autoFocus
                    className="h-8 px-2.5 rounded-lg bg-[#07111F] border border-[#20C8F5]/50 text-xs text-white focus:outline-none w-36 sm:w-56"
                  />
                  <button
                    type="button"
                    onClick={commitRename}
                    className="h-8 px-2.5 rounded-lg bg-[#20C8F5] text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <h1 className="font-display text-sm sm:text-[15px] font-semibold text-[#F3F7FC] truncate">
                    {activeConv?.title || 'KYROS AI'}
                  </h1>
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[11px] text-[#91A3B8] font-mono-tabular truncate">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isGenerating
                      ? 'bg-[#20C8F5] animate-pulse'
                      : (providers.activeProvider === 'gemini' && !geminiConfigured) ||
                          (providers.activeProvider === 'openai' && !openaiConfigured)
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                  }`}
                />
                <span className="truncate">{statusLine}</span>
              </div>
            </div>
          </div>

          {/* Header Actions */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowSearchBar((v) => !v)}
              aria-label="Search messages"
              className={`min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl inline-flex items-center justify-center transition-colors cursor-pointer ${
                showSearchBar
                  ? 'bg-[#20C8F5]/20 text-[#20C8F5] border border-[#20C8F5]/40'
                  : 'text-[#91A3B8] hover:text-[#F3F7FC] hover:bg-[#12243A]'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onCreateConversation}
              aria-label="Start new chat"
              className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl text-[#91A3B8] hover:text-[#20C8F5] hover:bg-[#12243A] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowOptionsMenu((v) => !v)}
                aria-label="Chat options"
                className="min-h-[38px] min-w-[38px] sm:min-h-[42px] sm:min-w-[42px] rounded-xl text-[#91A3B8] hover:text-[#F3F7FC] hover:bg-[#12243A] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {showOptionsMenu && (
                <div className="absolute right-0 top-full mt-1.5 w-60 rounded-2xl bg-[#12243A] border border-slate-700/80 p-2 shadow-2xl z-30 space-y-1">
                  <div className="px-2.5 py-1.5 text-[11px] font-mono-tabular uppercase tracking-wider text-[#91A3B8]">
                    AI Provider
                  </div>
                  <div className="grid grid-cols-3 gap-1 px-1 pb-2 border-b border-slate-700/60">
                    {PROVIDER_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          onChangeProvider(tab.id);
                          setShowOptionsMenu(false);
                        }}
                        className={`min-h-[34px] rounded-lg text-xs font-medium cursor-pointer ${
                          providers.activeProvider === tab.id
                            ? 'bg-[#20C8F5]/20 text-[#20C8F5] border border-[#20C8F5]/40'
                            : 'bg-[#0D1B2D] text-[#91A3B8] hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setDraft('/model ');
                      setShowOptionsMenu(false);
                      textareaRef.current?.focus();
                    }}
                    className="w-full min-h-[40px] px-2.5 rounded-xl text-left text-xs text-[#F3F7FC] hover:bg-[#0D1B2D] flex items-center gap-2 cursor-pointer"
                  >
                    <Cpu className="w-3.5 h-3.5 text-[#20C8F5]" />
                    <span>Switch Model (/model)</span>
                  </button>

                  <label className="w-full min-h-[40px] px-2.5 rounded-xl text-xs text-[#F3F7FC] hover:bg-[#0D1B2D] flex items-center justify-between gap-2 cursor-pointer">
                    <span>Auto Study Context</span>
                    <input
                      type="checkbox"
                      checked={includeStudyContext}
                      onChange={(e) => onToggleStudyContext(e.target.checked)}
                      className="accent-[#20C8F5]"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={startRename}
                    className="w-full min-h-[40px] px-2.5 rounded-xl text-left text-xs text-[#F3F7FC] hover:bg-[#0D1B2D] flex items-center gap-2 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#91A3B8]" />
                    <span>Rename Conversation</span>
                  </button>

                  {conversations.length > 1 && activeConv && (
                    <button
                      type="button"
                      onClick={() => requestDelete(activeConv.id)}
                      className="w-full min-h-[40px] px-2.5 rounded-xl text-left text-xs text-rose-300 hover:bg-rose-500/15 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Conversation</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Inline Search Bar */}
        {showSearchBar && (
          <div className="px-4 py-2 bg-[#0D1B2D] border-b border-slate-800/80 flex items-center gap-2">
            <Search className="w-4 h-4 text-[#91A3B8] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter messages in this chat..."
              autoFocus
              className="flex-1 bg-transparent text-sm text-[#F3F7FC] placeholder:text-[#91A3B8] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-[#91A3B8] hover:text-white px-2 py-1 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* Delete Confirmation Banner */}
        {confirmDeleteId && (
          <div
            role="alertdialog"
            aria-label="Confirm delete conversation"
            className="px-4 py-2.5 bg-rose-950/70 border-b border-rose-500/35 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <span className="text-rose-100">Delete this conversation permanently?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="min-h-[34px] px-3 rounded-lg bg-[#0D1B2D] text-[#F3F7FC] border border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="min-h-[34px] px-3 rounded-lg bg-rose-500 text-white font-semibold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        )}

        {/* Message Feed */}
        <div
          ref={messagesContainerRef}
          className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-4"
        >
          {visibleMessages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const isLastAssistant =
              !isUser && activeConv && msg.id === activeConv.messages[activeConv.messages.length - 1]?.id;
            const diagOpen = Boolean(expandedDiagnostics[msg.id]);

            return (
              <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <div
                  data-testid={isUser ? 'chat-user-bubble' : 'chat-ai-bubble'}
                  className={`max-w-[90%] sm:max-w-[82%] rounded-[18px] px-4 py-3 ${
                    isUser
                      ? 'kyros-user-bubble text-[#F3F7FC]'
                      : 'kyros-ai-bubble text-[#F3F7FC]'
                  }`}
                >
                  {/* Subtle Meta Header */}
                  <div className="flex items-center justify-between gap-3 mb-1.5 text-[11px]">
                    <span className={isUser ? 'text-cyan-100 font-medium' : 'text-[#20C8F5] font-medium'}>
                      {isUser ? 'You' : 'KYROS'}
                      {!isUser && msg.model ? ` · ${msg.model}` : ''}
                    </span>
                    <span className="font-mono-tabular text-[#91A3B8]/80">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  {/* User Attachments */}
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-2">
                      {msg.attachments.map((att) => (
                        <div
                          key={att.id}
                          className="rounded-xl bg-[#07111F]/70 border border-slate-700/70 p-2 max-w-[220px]"
                        >
                          {att.previewUrl ? (
                            <img
                              src={att.previewUrl}
                              alt={att.name}
                              className="max-h-32 rounded-lg object-cover mb-1"
                            />
                          ) : null}
                          <div className="text-[11px] text-[#F3F7FC] truncate">{att.name}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tool / Action Execution Cards */}
                  {!isUser && msg.toolCards && msg.toolCards.length > 0 && (
                    <div className="mb-2.5 space-y-1.5">
                      {msg.toolCards.map((card) => (
                        <div
                          key={card.id}
                          className={`rounded-xl px-3 py-2 border text-xs flex items-start gap-2 ${
                            card.status === 'failed'
                              ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                              : card.status === 'running'
                                ? 'bg-[#20C8F5]/10 border-[#20C8F5]/30 text-cyan-200'
                                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                          }`}
                        >
                          <Wrench className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium">{card.action}</div>
                            <div className="text-[11px] opacity-90">{card.summary}</div>
                            {card.detail && <div className="text-[11px] opacity-75 mt-0.5">{card.detail}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Friendly Error Card OR Message Content */}
                  {msg.errorInfo || msg.error ? (
                    <div
                      data-testid="chat-error-card"
                      className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-100 space-y-2"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="font-semibold text-rose-200">
                            {msg.errorInfo?.title || 'Request failed'}
                          </div>
                          <div className="mt-0.5 text-rose-100/90 leading-relaxed">
                            {msg.errorInfo?.summary || msg.error}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {isLastAssistant && !isGenerating && (
                          <button
                            type="button"
                            onClick={onRetryLastError}
                            className="min-h-[34px] px-3 rounded-lg bg-rose-500/25 border border-rose-400/40 text-rose-100 font-medium hover:bg-rose-500/35 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Retry</span>
                          </button>
                        )}
                        {msg.errorInfo?.diagnostic && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDiagnostics((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                            }
                            className="min-h-[34px] px-2.5 rounded-lg text-[11px] text-rose-200/80 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            {diagOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            <span>Technical details</span>
                          </button>
                        )}
                      </div>

                      {diagOpen && msg.errorInfo?.diagnostic && (
                        <pre className="p-2.5 rounded-lg bg-[#07111F] border border-rose-500/20 text-[11px] font-mono-tabular text-rose-200/80 overflow-x-auto whitespace-pre-wrap">
                          {msg.errorInfo.diagnostic}
                        </pre>
                      )}
                    </div>
                  ) : isUser ? (
                    <p className="text-[15px] leading-[1.6] whitespace-pre-wrap break-words">{msg.content}</p>
                  ) : (
                    <>
                      {msg.content ? (
                        <MarkdownRenderer content={msg.content} />
                      ) : msg.streaming ? (
                        <div className="inline-flex items-center gap-2 text-xs text-[#20C8F5]">
                          <span className="w-2 h-2 rounded-full bg-[#20C8F5] animate-ping" />
                          <span>Generating response...</span>
                        </div>
                      ) : (
                        <div className="text-xs text-[#91A3B8]">No response returned.</div>
                      )}
                      {msg.stopped && (
                        <div className="mt-2 text-[11px] font-mono-tabular text-amber-300">
                          Generation stopped by user.
                        </div>
                      )}
                    </>
                  )}

                  {/* Source Cards */}
                  {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex flex-wrap gap-1.5">
                      {msg.sources.map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#07111F] border border-slate-700/70 text-[11px] text-[#20C8F5] hover:border-[#20C8F5]/50"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span className="truncate max-w-[180px]">{src.title}</span>
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Assistant Action Bar: Copy, Speak, Regenerate, Helpful / Not helpful */}
                  {!isUser && !msg.streaming && (msg.content || msg.error || msg.errorInfo) && (
                    <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2 text-xs text-[#91A3B8]">
                      {msg.content && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            className="min-h-[34px] px-2 rounded-lg inline-flex items-center gap-1 hover:text-[#20C8F5] hover:bg-[#12243A] transition-colors cursor-pointer"
                            aria-label="Copy response"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onSpeakText(msg.content)}
                            className="min-h-[34px] px-2 rounded-lg inline-flex items-center gap-1 hover:text-[#20C8F5] hover:bg-[#12243A] transition-colors cursor-pointer"
                            aria-label="Read response aloud"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Speak</span>
                          </button>
                        </>
                      )}

                      {isLastAssistant && !isGenerating && idx > 0 && (
                        <button
                          type="button"
                          onClick={onRegenerateLast}
                          className="min-h-[34px] px-2 rounded-lg inline-flex items-center gap-1 hover:text-[#20C8F5] hover:bg-[#12243A] transition-colors cursor-pointer"
                          aria-label="Regenerate response"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Regenerate</span>
                        </button>
                      )}

                      {msg.content && (
                        <div className="ml-auto flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onFeedbackMessage(msg.id, 'helpful')}
                            aria-label="Mark helpful"
                            className={`min-h-[34px] min-w-[34px] rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                              msg.feedback === 'helpful'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'hover:bg-[#12243A] hover:text-emerald-300'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onFeedbackMessage(msg.id, 'not_helpful')}
                            aria-label="Mark not helpful"
                            className={`min-h-[34px] min-w-[34px] rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                              msg.feedback === 'not_helpful'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'hover:bg-[#12243A] hover:text-rose-300'
                            }`}
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Starter Prompts when thread is fresh */}
        {activeConv && activeConv.messages.length <= 1 && !searchQuery && (
          <div className="px-3.5 pb-2 flex items-center gap-2 overflow-x-auto no-scrollbar sm:flex-wrap">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onSendMessage(prompt)}
                disabled={isGenerating}
                className="shrink-0 sm:shrink px-3 py-1.5 rounded-xl bg-[#0D1B2D] border border-slate-700/70 text-xs text-[#F3F7FC]/90 hover:border-[#20C8F5]/50 hover:text-[#20C8F5] transition-colors text-left cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Fixed Bottom Keyboard-Aware Composer */}
        <form
          onSubmit={handleSubmit}
          className="relative z-20 p-3 border-t border-slate-800/85 bg-[#0D1B2D]/95 backdrop-blur-xl"
        >
          {/* Inline /model Picker */}
          {showModelPicker && (
            <div
              data-testid="chat-model-picker"
              className="absolute left-3 right-3 bottom-full mb-2 rounded-2xl bg-[#12243A] border border-[#20C8F5]/40 p-2.5 shadow-2xl"
            >
              <div className="text-[11px] font-mono-tabular text-[#20C8F5] mb-1.5 px-1">
                Model Switcher — select to switch active model
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto">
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
                          ? 'bg-[#20C8F5]/15 border-[#20C8F5]/50 text-white'
                          : 'bg-[#0D1B2D] border-slate-700/70 text-slate-200 hover:border-[#20C8F5]/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{opt.label}</div>
                        <div className="text-[10px] font-mono-tabular text-[#91A3B8] truncate">
                          {opt.command}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-[#07111F] text-[#20C8F5] border border-[#20C8F5]/25 shrink-0">
                        {opt.badge.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Attachment Previews */}
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#12243A] border border-slate-700/80 text-xs text-[#F3F7FC]"
                >
                  {att.previewUrl && (
                    <img src={att.previewUrl} alt={att.name} className="w-6 h-6 rounded object-cover" />
                  )}
                  <span className="truncate max-w-[140px]">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((item) => item.id !== att.id))}
                    aria-label={`Remove ${att.name}`}
                    className="text-[#91A3B8] hover:text-rose-300 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Quick Retry Bar if last response failed */}
          {lastTurnFailed && !isGenerating && (
            <div className="mb-2 px-3 py-1.5 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-between gap-2 text-xs">
              <span className="text-rose-200">Last reply failed. Retry without duplicating your prompt.</span>
              <button
                type="button"
                onClick={onRetryLastError}
                className="min-h-[30px] px-2.5 rounded-lg bg-rose-500/25 text-rose-100 font-medium hover:bg-rose-500/35 cursor-pointer"
              >
                Retry now
              </button>
            </div>
          )}

          <div className="flex items-end gap-2 rounded-2xl bg-[#07111F] border border-slate-700/80 px-2 py-1.5 focus-within:border-[#20C8F5]/60 transition-colors">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.txt,.md,.json,.csv"
              multiple
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach image or text file"
              className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-[#91A3B8] hover:text-[#20C8F5] hover:bg-[#12243A] cursor-pointer shrink-0"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <label htmlFor="kyros-chat-input" className="sr-only">
              Message KYROS AI Assistant
            </label>
            <textarea
              ref={textareaRef}
              id="kyros-chat-input"
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask KYROS anything... (type /model to switch)"
              disabled={isGenerating}
              className="flex-1 min-w-0 bg-transparent px-1.5 py-2.5 text-[15px] leading-snug text-[#F3F7FC] placeholder:text-[#91A3B8]/70 focus:outline-none resize-none max-h-[120px]"
            />

            {voiceSupported && (
              <button
                type="button"
                onClick={onOpenVoice}
                aria-label="Voice input"
                className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-[#91A3B8] hover:text-[#20C8F5] hover:bg-[#12243A] cursor-pointer shrink-0"
              >
                <Mic className="w-4 h-4" />
              </button>
            )}

            {isGenerating ? (
              <button
                type="button"
                onClick={onStopGeneration}
                aria-label="Stop generation"
                className="min-h-[42px] px-3.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-medium text-xs inline-flex items-center gap-1.5 hover:bg-rose-500/30 cursor-pointer shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!draft.trim() && attachments.length === 0}
                aria-label="Send message"
                className="min-h-[42px] min-w-[42px] px-3.5 rounded-xl bg-[#20C8F5] text-[#07111F] font-semibold text-xs inline-flex items-center justify-center gap-1.5 hover:brightness-110 disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
};
