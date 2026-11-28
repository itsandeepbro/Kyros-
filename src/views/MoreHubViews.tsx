import React, { useMemo, useState } from 'react';
import {
  Activity,
  AppWindow,
  ArrowLeft,
  Battery,
  Bell,
  Brain,
  CalendarDays,
  CheckSquare,
  Clapperboard,
  Cpu,
  ExternalLink,
  HardDrive,
  History,
  LayoutDashboard,
  Link2,
  Play,
  Plus,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  UserCheck,
  Wifi,
  Youtube,
  Zap,
} from 'lucide-react';
import { ALLOWLISTED_WEB_APPS } from '../core/commandRouter';
import {
  formatBytes,
  inspectDeviceCapabilities,
  type BrowserTelemetrySnapshot,
} from '../core/deviceCapabilities';
import type {
  ActiveOperation,
  HermesStatus,
  KyrosShortcut,
  MemoryCategory,
  MemoryItem,
  MoreSubView,
  SystemMetricsSnapshot,
} from '../types/kyros';

interface MoreHubProps {
  onSelectSubView: (sub: MoreSubView) => void;
  onOpenTerminalHistory: () => void;
  memoryCount: number;
  shortcutCount: number;
  dailyTaskCount?: number;
  videoProjectCount?: number;
  calendarEventCount?: number;
  reminderCount?: number;
}

export const MoreHubPanel: React.FC<MoreHubProps> = ({
  onSelectSubView,
  onOpenTerminalHistory,
  memoryCount,
  shortcutCount,
  dailyTaskCount = 0,
  videoProjectCount = 0,
  calendarEventCount = 0,
  reminderCount = 0,
}) => {
  const tiles = [
    {
      id: 'command_center' as const,
      title: 'My Command Center',
      desc: 'Unified hub for daily tasks, YouTube pipeline, calendar & briefing',
      icon: LayoutDashboard,
      accent: 'text-cyan-300',
    },
    {
      id: 'creator_studio' as const,
      title: `Creator Studio (${videoProjectCount})`,
      desc: 'YouTube ideas, ethical SEO, thumbnails & 9-step MAYA missions',
      icon: Youtube,
      accent: 'text-rose-400',
    },
    {
      id: 'content_calendar' as const,
      title: 'Content Calendar',
      desc: 'Weekly recording, editing, thumbnail & upload milestones',
      icon: Clapperboard,
      accent: 'text-violet-400',
    },
    {
      id: 'daily_tasks' as const,
      title: `Daily Tasks (${dailyTaskCount})`,
      desc: 'Natural-language tasks, step breakdowns & daily schedule',
      icon: CheckSquare,
      accent: 'text-emerald-400',
    },
    {
      id: 'daily_briefing' as const,
      title: 'Daily Briefing',
      desc: 'Voice & text morning briefing across life, creator & study',
      icon: Sun,
      accent: 'text-amber-300',
    },
    {
      id: 'calendar' as const,
      title: `Calendar Intelligence (${calendarEventCount})`,
      desc: 'Conflict checks, free slot suggestions & Google Calendar sync',
      icon: CalendarDays,
      accent: 'text-sky-400',
    },
    {
      id: 'reminders' as const,
      title: `Reminders (${reminderCount})`,
      desc: 'One-time & recurring daily/weekly alerts',
      icon: Bell,
      accent: 'text-amber-400',
    },
    {
      id: 'calendar_connections' as const,
      title: 'Calendar Connections',
      desc: 'Official Google Calendar OAuth & YouTube read-only status',
      icon: Link2,
      accent: 'text-cyan-400',
    },
    {
      id: 'creator_profile' as const,
      title: 'Creator Profile',
      desc: 'Configure channel niche, audience, style & upload cadence',
      icon: UserCheck,
      accent: 'text-indigo-300',
    },
    {
      id: 'launcher' as const,
      title: 'App Launcher & Capabilities',
      desc: 'Allowlisted apps and honest device permission matrix',
      icon: AppWindow,
      accent: 'text-cyan-400',
    },
    {
      id: 'skills' as const,
      title: 'Skills Registry',
      desc: 'Modular intelligence & orchestration capabilities',
      icon: Sparkles,
      accent: 'text-violet-400',
    },
    {
      id: 'memory' as const,
      title: `Memory Vault (${memoryCount})`,
      desc: 'Inspect, search, edit, or disable saved preferences',
      icon: Brain,
      accent: 'text-emerald-400',
    },
    {
      id: 'automations' as const,
      title: `Automations & Shortcuts (${shortcutCount})`,
      desc: 'Validated one-tap command workflows',
      icon: Zap,
      accent: 'text-amber-400',
    },
    {
      id: 'history' as const,
      title: 'Task History',
      desc: 'Audit log of commands, AI calls, and study actions',
      icon: History,
      accent: 'text-sky-400',
    },
    {
      id: 'monitor' as const,
      title: 'System Monitor',
      desc: 'Real host CPU, RAM, storage, and connected services',
      icon: Activity,
      accent: 'text-cyan-300',
    },
    {
      id: 'settings' as const,
      title: 'Settings',
      desc: 'AI providers, ElevenLabs/Gemini voice, security & backup',
      icon: Settings,
      accent: 'text-indigo-300',
    },
  ];

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-2xl font-semibold text-white">More Modules</h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Creator Studio, Daily Life Management, memory management, device capabilities, and configuration
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.id}
              type="button"
              onClick={() =>
                tile.id === 'history' ? onOpenTerminalHistory() : onSelectSubView(tile.id)
              }
              className="kyros-panel rounded-2xl p-5 text-left hover:border-cyan-400/45 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
            >
              <Icon className={`w-6 h-6 ${tile.accent}`} />
              <div>
                <h2 className="font-display text-base font-semibold text-white">{tile.title}</h2>
                <p className="text-xs text-slate-400 mt-1">{tile.desc}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const MoreSubHeader: React.FC<{
  title: string;
  subtitle: string;
  onBack: () => void;
}> = ({ title, subtitle, onBack }) => (
  <div className="flex items-center gap-3 mb-5">
    <button
      type="button"
      onClick={onBack}
      aria-label="Back to More modules"
      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer shrink-0"
    >
      <ArrowLeft className="w-4 h-4" />
    </button>
    <div>
      <h1 className="font-display text-2xl font-semibold text-white">{title}</h1>
      <p className="text-xs text-slate-400">{subtitle}</p>
    </div>
  </div>
);

// --- APP LAUNCHER & DEVICE CAPABILITIES ---
export const AppLauncherView: React.FC<{
  bridgeConnected: boolean;
  onBack: () => void;
  onLaunchApp: (appId: string) => void;
  onRequestNotificationPerm: () => void;
}> = ({ bridgeConnected, onBack, onLaunchApp, onRequestNotificationPerm }) => {
  const capabilities = inspectDeviceCapabilities(bridgeConnected);

  return (
    <div className="space-y-6">
      <MoreSubHeader
        title="App Launcher & Device Capabilities"
        subtitle="Allowlisted web links and transparent capability discovery (T0–T3)"
        onBack={onBack}
      />

      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-white">Allowlisted Quick Links</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ALLOWLISTED_WEB_APPS.map((app) => (
            <div key={app.id} className="kyros-panel rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="text-[11px] text-cyan-300">{app.category}</div>
                <h3 className="font-display text-base font-semibold text-white mt-0.5">{app.name}</h3>
                <p className="text-xs text-slate-400 mt-1">{app.description}</p>
              </div>
              <a
                href={app.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onLaunchApp(app.id)}
                className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 border border-cyan-500/25 text-xs font-medium text-cyan-200 hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
              >
                <span>Open {app.name}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">Device Capability Matrix</h2>
          <button
            type="button"
            onClick={onRequestNotificationPerm}
            className="min-h-[36px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 hover:border-cyan-400/50 cursor-pointer"
          >
            Request Notification Permission
          </button>
        </div>

        <div className="kyros-panel rounded-2xl divide-y divide-slate-800/80">
          {capabilities.map((cap) => (
            <div key={cap.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-white">
                  {cap.name}{' '}
                  <span className="text-xs font-mono-tabular text-slate-400">
                    ({cap.riskLevel} · {cap.scope})
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">{cap.detail}</div>
              </div>
              <span
                className={`text-xs font-mono-tabular font-medium shrink-0 ${
                  cap.availability === 'Available'
                    ? 'text-emerald-300'
                    : cap.availability === 'Permission required'
                      ? 'text-amber-300'
                      : 'text-slate-400'
                }`}
              >
                {cap.availability}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

// --- SKILLS REGISTRY ---
export const SkillsView: React.FC<{ hermesConnected: boolean; onBack: () => void }> = ({
  hermesConnected,
  onBack,
}) => {
  const skills = [
    {
      name: 'Deterministic Command Router',
      scope: 'Core Engine',
      status: 'Active',
      detail: 'Routes safe T0/T1 commands directly without waiting for an LLM; gates T2 and blocks T3.',
    },
    {
      name: 'Intelligent Study Manager (C→N→Q→T→R)',
      scope: 'Academic System',
      status: 'Active',
      detail: 'Tracks syllabus stages, spaced revisions, mistake retries, real test analytics, and focus sessions.',
    },
    {
      name: 'Multi-Provider AI Gateway',
      scope: 'Server Proxy',
      status: 'Active',
      detail: 'Unified streaming adapters for Google Gemini, Ollama (Native + OpenAI-compatible), and OpenAI-compatible APIs.',
    },
    {
      name: 'Hermes Bridge Adapter',
      scope: 'Optional Integration',
      status: hermesConnected ? 'Connected' : 'Standby (Offline)',
      detail: 'Non-destructive bridge discovering capabilities from an external Hermes agent without modifying it.',
    },
    {
      name: 'Local-First Workspace Vault',
      scope: 'Persistence',
      status: 'Active',
      detail: 'IndexedDB + localStorage storage with full JSON backup, restore, and recoverable Trash.',
    },
  ];

  return (
    <div className="space-y-5">
      <MoreSubHeader
        title="KYROS Skills Registry"
        subtitle="Modular capabilities connected to the KYROS orchestration shell"
        onBack={onBack}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {skills.map((skill) => (
          <div key={skill.name} className="kyros-panel rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-cyan-300">{skill.scope}</span>
              <span className="font-mono-tabular text-slate-300">{skill.status}</span>
            </div>
            <h2 className="font-display text-base font-semibold text-white">{skill.name}</h2>
            <p className="text-xs text-slate-400 leading-relaxed">{skill.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

// --- MEMORY VAULT ---
const MEMORY_CATEGORIES: MemoryCategory[] = [
  'User preference',
  'Project context',
  'Study preference',
  'Conversation summary',
  'Saved fact',
];

export const MemoryView: React.FC<{
  memories: MemoryItem[];
  memoryEnabled: boolean;
  onToggleMemoryEnabled: (enabled: boolean) => void;
  onAddMemory: (item: { category: MemoryCategory; title: string; content: string }) => void;
  onUpdateMemory: (id: string, title: string, content: string) => void;
  onDeleteMemory: (id: string) => void;
  onBack: () => void;
}> = ({
  memories,
  memoryEnabled,
  onToggleMemoryEnabled,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onBack,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('Study preference');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');

  const filtered = useMemo(() => {
    if (!search.trim()) return memories;
    const q = search.toLowerCase();
    return memories.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.content.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q),
    );
  }, [memories, search]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    onAddMemory({ category, title: title.trim(), content: content.trim() });
    setTitle('');
    setContent('');
  };

  return (
    <div className="space-y-5">
      <MoreSubHeader
        title="Persistent Memory Vault"
        subtitle="Inspect, edit, search, or disable context stored by KYROS"
        onBack={onBack}
      />

      <div className="kyros-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Shield className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-medium text-white">Memory Context Injection</div>
            <div className="text-xs text-slate-400">
              When disabled, stored memories are never sent to AI models. Avoid saving passwords or sensitive secrets here.
            </div>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={memoryEnabled}
          onClick={() => onToggleMemoryEnabled(!memoryEnabled)}
          className={`min-h-[38px] px-4 rounded-xl border text-xs font-medium cursor-pointer shrink-0 ${
            memoryEnabled
              ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
              : 'bg-slate-900 border-slate-700 text-slate-400'
          }`}
        >
          {memoryEnabled ? 'Memory Active' : 'Memory Disabled'}
        </button>
      </div>

      <form onSubmit={handleAdd} className="kyros-panel rounded-2xl p-4 space-y-3">
        <div className="text-xs font-medium text-cyan-200">Store New Memory Entry</div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-4">
            <select
              aria-label="Memory category"
              value={category}
              onChange={(e) => setCategory(e.target.value as MemoryCategory)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-2.5 py-2 text-xs text-white"
            >
              {MEMORY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-8">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (e.g. Exam Revision Preference)"
              aria-label="Memory title"
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="sm:col-span-10">
            <input
              type="text"
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Concise fact or preference to remember..."
              aria-label="Memory content"
              className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full min-h-[36px] rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          </div>
        </div>
      </form>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search stored memories..."
          aria-label="Search stored memories"
          className="w-full rounded-xl bg-slate-900/90 border border-slate-800 pl-9 pr-3 py-2.5 text-sm text-slate-100"
        />
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="kyros-panel rounded-2xl p-8 text-center text-sm text-slate-400">
            No memory entries found.
          </div>
        ) : (
          filtered.map((mem) => (
            <div key={mem.id} className="kyros-panel rounded-2xl p-4 space-y-2">
              {editingId === mem.id ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-cyan-500/40 px-3 py-1.5 text-sm text-white"
                  />
                  <textarea
                    rows={2}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full rounded-xl bg-slate-900 border border-cyan-500/40 p-2.5 text-xs text-slate-100"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateMemory(mem.id, editTitle.trim(), editContent.trim());
                        setEditingId(null);
                      }}
                      className="px-3 py-1 rounded-lg bg-cyan-500 text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-cyan-300">{mem.category}</div>
                    <h3 className="text-sm font-semibold text-white mt-0.5">{mem.title}</h3>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">{mem.content}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(mem.id);
                        setEditTitle(mem.title);
                        setEditContent(mem.content);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-300 hover:text-cyan-200 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(mem.id)}
                      aria-label={`Delete memory ${mem.title}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// --- AUTOMATIONS & SHORTCUTS ---
export const AutomationsView: React.FC<{
  shortcuts: KyrosShortcut[];
  onRunShortcut: (shortcut: KyrosShortcut) => void;
  onAddShortcut: (sc: Omit<KyrosShortcut, 'id'>) => void;
  onDeleteShortcut: (id: string) => void;
  onBack: () => void;
}> = ({ shortcuts, onRunShortcut, onAddShortcut, onDeleteShortcut, onBack }) => {
  const [name, setName] = useState('');
  const [command, setCommand] = useState('');
  const [description, setDescription] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !command.trim()) return;
    onAddShortcut({
      name: name.trim(),
      command: command.trim(),
      description: description.trim() || `Executes validated command: ${command.trim()}`,
      category: 'Workspace',
      riskLevel: 'T0',
    });
    setName('');
    setCommand('');
    setDescription('');
  };

  return (
    <div className="space-y-5">
      <MoreSubHeader
        title="Automations & Shortcuts"
        subtitle="One-tap validated KYROS commands · Manual execution (background cron requires native scheduler)"
        onBack={onBack}
      />

      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 text-xs text-slate-300">
        Transparency notice: Browser tabs cannot guarantee background cron execution while closed. Every shortcut below executes a validated command on demand; scheduled triggers require a persistent server or Android WorkManager service.
      </div>

      <form onSubmit={handleAdd} className="kyros-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Shortcut name"
            aria-label="Shortcut name"
            className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
          />
        </div>
        <div className="sm:col-span-4">
          <input
            type="text"
            required
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder='Command (e.g. "Start Maths revision")'
            aria-label="Shortcut command"
            className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
          />
        </div>
        <div className="sm:col-span-3">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description"
            aria-label="Shortcut description"
            className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full min-h-[36px] rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs cursor-pointer"
          >
            Add
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {shortcuts.map((sc) => (
          <div key={sc.id} className="kyros-panel rounded-2xl p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-cyan-300">{sc.category}</span>
                <span className="font-mono-tabular text-slate-400">{sc.riskLevel}</span>
              </div>
              <h3 className="font-display text-base font-semibold text-white mt-1">{sc.name}</h3>
              <p className="text-xs text-slate-400 mt-0.5">{sc.description}</p>
              <div className="mt-2 font-mono-tabular text-[11px] text-slate-300 bg-slate-950/70 rounded-lg px-2.5 py-1.5 border border-slate-800">
                {sc.command}
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
              <span className="text-[11px] text-slate-500 font-mono-tabular">
                {sc.lastRunAt ? `Last run ${new Date(sc.lastRunAt).toLocaleTimeString()}` : 'Not run yet'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onDeleteShortcut(sc.id)}
                  aria-label={`Delete shortcut ${sc.name}`}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onRunShortcut(sc)}
                  className="min-h-[34px] px-3.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Run</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// --- SYSTEM MONITOR (REAL TELEMETRY ONLY) ---
export const SystemMonitorView: React.FC<{
  hostMetrics: SystemMetricsSnapshot | null;
  metricsHistory: Array<{ cpu: number; ram: number; ts: number }>;
  browserTelemetry: BrowserTelemetrySnapshot | null;
  hermesStatus: HermesStatus;
  geminiConfigured: boolean;
  activeOps: ActiveOperation[];
  onRefresh: () => void;
  onBack: () => void;
}> = ({
  hostMetrics,
  metricsHistory,
  browserTelemetry,
  hermesStatus,
  geminiConfigured,
  activeOps,
  onRefresh,
  onBack,
}) => {
  const buildPolyline = (key: 'cpu' | 'ram') => {
    if (metricsHistory.length < 2) return '';
    return metricsHistory
      .map((pt, idx) => {
        const x = 16 + (idx / Math.max(1, metricsHistory.length - 1)) * 468;
        const y = 128 - (Math.min(100, Math.max(0, pt[key])) / 100) * 108;
        return `${x},${y}`;
      })
      .join(' ');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <MoreSubHeader
          title="System Monitor"
          subtitle="Live host OS & browser telemetry — zero fabricated values"
          onBack={onBack}
        />
        <button
          type="button"
          onClick={onRefresh}
          className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 border border-cyan-500/30 text-xs text-cyan-200 hover:bg-slate-800 cursor-pointer shrink-0 mb-5"
        >
          Sample Now
        </button>
      </div>

      {/* 4 Core Real Metric Cards matching Reference */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="kyros-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Host CPU</span>
            <Cpu className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {hostMetrics ? `${hostMetrics.cpu.usagePercent}%` : 'Unavailable'}
          </div>
          <div className="mt-1 text-[11px] text-slate-400 truncate">
            {hostMetrics ? `${hostMetrics.cpu.cores} logical cores` : 'Host endpoint offline'}
          </div>
        </div>

        <div className="kyros-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Host RAM</span>
            <Activity className="w-4 h-4 text-violet-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {hostMetrics ? `${hostMetrics.ram.usagePercent}%` : 'Unavailable'}
          </div>
          <div className="mt-1 text-[11px] text-slate-400 font-mono-tabular">
            {hostMetrics
              ? `${formatBytes(hostMetrics.ram.usedBytes)} / ${formatBytes(hostMetrics.ram.totalBytes)}`
              : '—'}
          </div>
        </div>

        <div className="kyros-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Browser Storage</span>
            <HardDrive className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {browserTelemetry?.storagePercent !== null && browserTelemetry?.storagePercent !== undefined
              ? `${browserTelemetry.storagePercent}%`
              : 'Unavailable'}
          </div>
          <div className="mt-1 text-[11px] text-slate-400 font-mono-tabular">
            {browserTelemetry?.storageUsedBytes !== null && browserTelemetry?.storageUsedBytes !== undefined
              ? `${formatBytes(browserTelemetry.storageUsedBytes)} used`
              : 'StorageManager restricted'}
          </div>
        </div>

        <div className="kyros-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Battery</span>
            <Battery className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {browserTelemetry?.batteryLevelPercent !== null &&
            browserTelemetry?.batteryLevelPercent !== undefined
              ? `${browserTelemetry.batteryLevelPercent}%`
              : 'Unsupported'}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            {browserTelemetry?.batteryCharging === true
              ? 'Charging'
              : browserTelemetry?.batteryCharging === false
                ? 'On battery'
                : 'Browser does not expose Battery API'}
          </div>
        </div>
      </div>

      {/* Network + Real Rolling CPU/RAM Activity Graph */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 kyros-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-white">Real-Time Host Activity Graph</h2>
              <p className="text-[11px] text-slate-400">
                Plotted from observed /api/system/metrics samples ({metricsHistory.length} points)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono-tabular">
              <span className="text-cyan-300">CPU</span>
              <span className="text-violet-300">RAM</span>
            </div>
          </div>

          <svg viewBox="0 0 500 140" className="w-full h-36">
            {[25, 50, 75, 100].map((v) => {
              const y = 128 - (v / 100) * 108;
              return (
                <line
                  key={v}
                  x1="12"
                  y1={y}
                  x2="488"
                  y2={y}
                  stroke="rgba(148,163,184,0.12)"
                  strokeDasharray="3 4"
                />
              );
            })}
            {metricsHistory.length >= 2 ? (
              <>
                <polyline fill="none" stroke="#22d3ee" strokeWidth="2.2" points={buildPolyline('cpu')} />
                <polyline fill="none" stroke="#a78bfa" strokeWidth="2.2" points={buildPolyline('ram')} />
              </>
            ) : (
              <text x="250" y="74" textAnchor="middle" fill="#64748b" fontSize="12">
                Collecting live telemetry samples...
              </text>
            )}
          </svg>
        </div>

        <div className="lg:col-span-4 kyros-panel rounded-2xl p-5 space-y-3 text-xs">
          <h2 className="font-display text-sm font-semibold text-white">Network & Connected Services</h2>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-400 inline-flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5 text-cyan-400" />
                Connectivity
              </span>
              <span className="font-mono-tabular text-slate-100">
                {browserTelemetry?.online === false ? 'Offline' : 'Online'}
                {browserTelemetry?.networkEffectiveType ? ` (${browserTelemetry.networkEffectiveType})` : ''}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Gemini Server Secret</span>
              <span className={`font-mono-tabular ${geminiConfigured ? 'text-emerald-300' : 'text-amber-300'}`}>
                {geminiConfigured ? 'Configured' : 'Not set'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Hermes Bridge</span>
              <span className={`font-mono-tabular ${hermesStatus.connected ? 'text-emerald-300' : 'text-slate-400'}`}>
                {hermesStatus.connected ? 'Connected' : 'Offline'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Running KYROS Ops</span>
              <span className="font-mono-tabular text-cyan-300">{activeOps.length}</span>
            </div>
            {hostMetrics && (
              <div className="pt-2 border-t border-slate-800/80 space-y-1 text-[11px] text-slate-400 font-mono-tabular">
                <div>Runtime: Node {hostMetrics.process.nodeVersion} ({hostMetrics.process.platform}/{hostMetrics.process.arch})</div>
                <div>Server uptime: {hostMetrics.process.uptimeSeconds}s</div>
                <div>Process RSS: {formatBytes(hostMetrics.process.rssBytes)}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
