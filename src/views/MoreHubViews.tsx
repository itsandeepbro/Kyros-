import React, { useMemo, useState } from 'react';
import {
  Activity,
  AppWindow,
  ArrowLeft,
  Battery,
  Bell,
  BookOpen,
  Brain,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  ChevronRight,
  Clapperboard,
  ClipboardCheck,
  Cpu,
  ExternalLink,
  HardDrive,
  LayoutDashboard,
  Link2,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  User,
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
import { isAndroidUsageStatsPlatformSupported } from '../core/digitalHabits';
import type {
  ActiveOperation,
  AppSettings,
  DigitalHabitsState,
  HermesStatus,
  KyrosShortcut,
  MemoryCategory,
  MemoryItem,
  MoreSubView,
  RescheduleMode,
  StudyProfile,
  StudySubTab,
  StudyWindow,
  SystemMetricsSnapshot,
} from '../types/kyros';

interface MoreHubProps {
  onSelectSubView: (sub: MoreSubView) => void;
  onOpenStudySubTab: (sub: StudySubTab) => void;
  memoryCount: number;
  shortcutCount: number;
  dailyTaskCount?: number;
  videoProjectCount?: number;
  calendarEventCount?: number;
  reminderCount?: number;
  dueRevisionsCount?: number;
}

interface MoreRowItem {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  badge?: string;
  onClick: () => void;
}

export const MoreHubPanel: React.FC<MoreHubProps> = ({
  onSelectSubView,
  onOpenStudySubTab,
  memoryCount,
  shortcutCount,
  dailyTaskCount = 0,
  videoProjectCount = 0,
  calendarEventCount = 0,
  reminderCount = 0,
  dueRevisionsCount = 0,
}) => {
  const [showWorkspaceTools, setShowWorkspaceTools] = useState(false);

  const groups: Array<{ label: string; items: MoreRowItem[] }> = [
    {
      label: 'ACADEMIC',
      items: [
        {
          id: 'study-syllabus',
          title: 'Subjects & Syllabus',
          subtitle: 'Chapters, topics, 5-state tracking & mastery verification',
          icon: BookOpen,
          accent: 'text-[#20C8F5]',
          onClick: () => onOpenStudySubTab('syllabus'),
        },
        {
          id: 'study-revision',
          title: 'Revision Center',
          subtitle: 'Overdue, due today, upcoming & spaced-repetition intervals',
          icon: RotateCcw,
          accent: 'text-amber-300',
          badge: dueRevisionsCount > 0 ? `${dueRevisionsCount} due` : undefined,
          onClick: () => onOpenStudySubTab('revision'),
        },
        {
          id: 'study-tests',
          title: 'Tests & Results',
          subtitle: 'Offline test logs, mistake mapping & evidence-backed weak topics',
          icon: ClipboardCheck,
          accent: 'text-emerald-300',
          onClick: () => onOpenStudySubTab('tests'),
        },
        {
          id: 'study-exams',
          title: 'Exam Planner',
          subtitle: 'Pre-board countdown, pending syllabus & transparent readiness',
          icon: CalendarClock,
          accent: 'text-[#987BFF]',
          onClick: () => onOpenStudySubTab('exams'),
        },
      ],
    },
    {
      label: 'PRODUCTIVITY',
      items: [
        {
          id: 'automations',
          title: 'AI Automations',
          subtitle: `${shortcutCount} validated one-tap command shortcuts`,
          icon: Zap,
          accent: 'text-[#20C8F5]',
          onClick: () => onSelectSubView('automations'),
        },
        {
          id: 'reminders',
          title: 'Reminders',
          subtitle: `${reminderCount} scheduled one-time & recurring alerts`,
          icon: Bell,
          accent: 'text-amber-300',
          onClick: () => onSelectSubView('reminders'),
        },
        {
          id: 'daily_briefing',
          title: 'Daily Briefing',
          subtitle: 'Grounded morning summary across study, tasks & calendar',
          icon: Sun,
          accent: 'text-emerald-300',
          onClick: () => onSelectSubView('daily_briefing'),
        },
      ],
    },
    {
      label: 'PREFERENCES',
      items: [
        {
          id: 'profile_goals',
          title: 'Profile & Goals',
          subtitle: 'CBSE Class 10 profile, pre-board date, target % & study windows',
          icon: User,
          accent: 'text-[#20C8F5]',
          onClick: () => onSelectSubView('profile_goals'),
        },
        {
          id: 'appearance',
          title: 'Appearance',
          subtitle: 'Midnight Glass theme, reduced motion & layout options',
          icon: Palette,
          accent: 'text-[#987BFF]',
          onClick: () => onSelectSubView('appearance'),
        },
        {
          id: 'privacy_permissions',
          title: 'Privacy & Permissions',
          subtitle: 'Android Usage Access, AI data sharing, Memory Vault & voice',
          icon: Shield,
          accent: 'text-emerald-300',
          onClick: () => onSelectSubView('privacy_permissions'),
        },
        {
          id: 'settings',
          title: 'Settings',
          subtitle: 'AI providers, models, TTS voice, Hermes bridge & backups',
          icon: Settings,
          accent: 'text-[#91A3B8]',
          onClick: () => onSelectSubView('settings'),
        },
      ],
    },
  ];

  const workspaceExtras: MoreRowItem[] = [
    {
      id: 'command_center',
      title: 'My Command Center',
      subtitle: 'Unified hub for daily tasks, creator pipeline & calendar',
      icon: LayoutDashboard,
      accent: 'text-[#20C8F5]',
      onClick: () => onSelectSubView('command_center'),
    },
    {
      id: 'daily_tasks',
      title: `Daily Tasks (${dailyTaskCount})`,
      subtitle: 'Personal tasks & daily checklist',
      icon: CheckSquare,
      accent: 'text-emerald-300',
      onClick: () => onSelectSubView('daily_tasks'),
    },
    {
      id: 'calendar',
      title: `Calendar Intelligence (${calendarEventCount})`,
      subtitle: 'Schedule conflicts & Google Calendar sync',
      icon: CalendarDays,
      accent: 'text-sky-400',
      onClick: () => onSelectSubView('calendar'),
    },
    {
      id: 'creator_studio',
      title: `Creator Studio (${videoProjectCount})`,
      subtitle: 'YouTube workflow, scripts & content calendar',
      icon: Youtube,
      accent: 'text-rose-400',
      onClick: () => onSelectSubView('creator_studio'),
    },
    {
      id: 'content_calendar',
      title: 'Content Calendar',
      subtitle: 'Weekly recording & upload schedule',
      icon: Clapperboard,
      accent: 'text-[#987BFF]',
      onClick: () => onSelectSubView('content_calendar'),
    },
    {
      id: 'creator_profile',
      title: 'Creator Profile',
      subtitle: 'Channel niche & style preferences',
      icon: UserCheck,
      accent: 'text-indigo-300',
      onClick: () => onSelectSubView('creator_profile'),
    },
    {
      id: 'calendar_connections',
      title: 'Calendar Connections',
      subtitle: 'Google Calendar OAuth & status',
      icon: Link2,
      accent: 'text-[#20C8F5]',
      onClick: () => onSelectSubView('calendar_connections'),
    },
    {
      id: 'memory',
      title: `Memory Vault (${memoryCount})`,
      subtitle: 'Inspect, edit, or disable saved preferences',
      icon: Brain,
      accent: 'text-emerald-300',
      onClick: () => onSelectSubView('memory'),
    },
    {
      id: 'launcher',
      title: 'App Launcher & Capabilities',
      subtitle: 'Allowlisted apps & device permission matrix',
      icon: AppWindow,
      accent: 'text-[#20C8F5]',
      onClick: () => onSelectSubView('launcher'),
    },
    {
      id: 'skills',
      title: 'Skills Registry',
      subtitle: 'Connected intelligence & orchestration modules',
      icon: Sparkles,
      accent: 'text-[#987BFF]',
      onClick: () => onSelectSubView('skills'),
    },
    {
      id: 'monitor',
      title: 'System Monitor',
      subtitle: 'Live host CPU, RAM, storage & connected services',
      icon: Activity,
      accent: 'text-[#20C8F5]',
      onClick: () => onSelectSubView('monitor'),
    },
  ];

  return (
    <div className="space-y-6 max-w-3xl mx-auto" data-testid="more-hub-panel">
      <header>
        <h1 className="font-display text-2xl font-bold text-[#F3F7FC]">More</h1>
        <p className="text-xs text-[#91A3B8] mt-0.5">
          Academic tools, daily productivity, and KYROS preferences
        </p>
      </header>

      {groups.map((group) => (
        <section key={group.label} className="space-y-2">
          <h2 className="px-1 text-[11px] font-mono-tabular font-semibold uppercase tracking-[0.14em] text-[#91A3B8]">
            {group.label}
          </h2>
          <div className="kyros-panel divide-y divide-slate-800/80 overflow-hidden">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#12243A]/75 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#12243A] border border-slate-700/70 flex items-center justify-center shrink-0">
                      <Icon className={`w-4 h-4 ${item.accent}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium text-[#F3F7FC] truncate">{item.title}</div>
                      <div className="text-xs text-[#91A3B8] truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.badge && (
                      <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-[11px] font-mono-tabular text-amber-200">
                        {item.badge}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-[#91A3B8]" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {/* Collapsible Additional Preserved KYROS Modules (Zero clutter, zero broken links) */}
      <section className="space-y-2">
        <button
          type="button"
          onClick={() => setShowWorkspaceTools((v) => !v)}
          className="w-full px-1 py-1 flex items-center justify-between text-[11px] font-mono-tabular font-semibold uppercase tracking-[0.14em] text-[#91A3B8] hover:text-[#F3F7FC] cursor-pointer"
        >
          <span>WORKSPACE &amp; CREATOR MODULES ({workspaceExtras.length})</span>
          <span>{showWorkspaceTools ? 'Hide' : 'Show'}</span>
        </button>

        {showWorkspaceTools && (
          <div className="kyros-panel divide-y divide-slate-800/80 overflow-hidden">
            {workspaceExtras.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#12243A]/75 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[#12243A] border border-slate-700/70 flex items-center justify-center shrink-0">
                      <Icon className={`w-4 h-4 ${item.accent}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F3F7FC] truncate">{item.title}</div>
                      <div className="text-xs text-[#91A3B8] truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#91A3B8] shrink-0" />
                </button>
              );
            })}
          </div>
        )}
      </section>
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

// --- PROFILE & GOALS (ACADEMIC PROFILE & STUDY WINDOWS) ---
const ALL_WEEK_DAYS: StudyWindow['days'] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const ProfileGoalsView: React.FC<{
  profile: StudyProfile;
  onUpdateProfile: (patch: Partial<StudyProfile>) => void;
  onBack: () => void;
}> = ({ profile, onUpdateProfile, onBack }) => {
  const [winLabel, setWinLabel] = useState('Evening Study Block');
  const [winStart, setWinStart] = useState('17:30');
  const [winEnd, setWinEnd] = useState('19:30');
  const [winDays, setWinDays] = useState<StudyWindow['days']>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);

  const handleToggleDay = (day: StudyWindow['days'][number]) => {
    setWinDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const handleAddWindow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!winLabel.trim() || !winStart || !winEnd || winEnd <= winStart) return;
    const next: StudyWindow = {
      id: `win-${Date.now().toString(36)}`,
      label: winLabel.trim(),
      startTime: winStart,
      endTime: winEnd,
      days: winDays.length > 0 ? winDays : ALL_WEEK_DAYS,
    };
    onUpdateProfile({
      availableStudyWindows: [...(profile.availableStudyWindows || []), next],
    });
    setWinLabel('');
  };

  const handleDeleteWindow = (id: string) => {
    onUpdateProfile({
      availableStudyWindows: (profile.availableStudyWindows || []).filter((w) => w.id !== id),
    });
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto" data-testid="profile-goals-view">
      <MoreSubHeader
        title="Profile & Academic Goals"
        subtitle="Confirmed board, class, pre-board target, school timing, and available study windows"
        onBack={onBack}
      />

      <section className="kyros-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#F3F7FC]">Academic Profile</h2>
            <p className="text-xs text-[#91A3B8]">
              {profile.profileConfirmed
                ? 'Profile confirmed — used by Adaptive Study Planner & Exam Planner.'
                : 'Defaults pre-filled — confirm or edit your details below.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateProfile({ profileConfirmed: true })}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
              profile.profileConfirmed
                ? 'bg-emerald-500/15 border border-emerald-400/35 text-emerald-200'
                : 'bg-[#20C8F5] text-[#07111F]'
            }`}
          >
            {profile.profileConfirmed ? 'Profile Confirmed' : 'Confirm Profile'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[11px] text-[#91A3B8] mb-1">Student Name</label>
            <input
              type="text"
              value={profile.studentName}
              onChange={(e) => onUpdateProfile({ studentName: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-[#F3F7FC]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#91A3B8] mb-1">Board</label>
            <input
              type="text"
              value={profile.board}
              onChange={(e) => onUpdateProfile({ board: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-[#F3F7FC]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#91A3B8] mb-1">Class</label>
            <input
              type="text"
              value={profile.className}
              onChange={(e) => onUpdateProfile({ className: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-[#F3F7FC]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#91A3B8] mb-1">Pre-Board Date</label>
            <input
              type="date"
              value={profile.preBoardDate}
              onChange={(e) => onUpdateProfile({ preBoardDate: e.target.value })}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-[#F3F7FC] font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#91A3B8] mb-1">School Timing</label>
            <select
              value={profile.schoolTiming}
              onChange={(e) =>
                onUpdateProfile({
                  schoolTiming: e.target.value as StudyProfile['schoolTiming'],
                })
              }
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-[#F3F7FC]"
            >
              <option value="Morning">Morning</option>
              <option value="Afternoon">Afternoon</option>
              <option value="Evening">Evening</option>
              <option value="Flexible">Flexible</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#91A3B8] mb-1">Exact School Hours (optional)</label>
            <input
              type="text"
              value={profile.schoolHours}
              onChange={(e) => onUpdateProfile({ schoolHours: e.target.value })}
              placeholder="e.g., 07:30 - 13:30"
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-[#F3F7FC]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#91A3B8] mb-1">Target Percentage (%)</label>
            <input
              type="number"
              min={40}
              max={100}
              value={profile.academicTargetPercent}
              onChange={(e) => onUpdateProfile({ academicTargetPercent: Number(e.target.value) })}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-[#F3F7FC] font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#91A3B8] mb-1">Daily Self-Study Target (minutes)</label>
            <input
              type="number"
              min={0}
              max={720}
              value={profile.dailyTargetMinutes}
              onChange={(e) => onUpdateProfile({ dailyTargetMinutes: Math.max(0, Number(e.target.value)) })}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-[#F3F7FC] font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#91A3B8] mb-1">Preferred Session Length (min)</label>
            <input
              type="number"
              min={15}
              max={90}
              value={profile.preferredSessionMinutes}
              onChange={(e) =>
                onUpdateProfile({ preferredSessionMinutes: Math.max(15, Number(e.target.value)) })
              }
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-[#F3F7FC] font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#91A3B8] mb-1">Missed-Task Reschedule Mode</label>
            <select
              value={profile.rescheduleMode}
              onChange={(e) => onUpdateProfile({ rescheduleMode: e.target.value as RescheduleMode })}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-[#F3F7FC]"
            >
              <option value="recommend">Recommend (ask before applying)</option>
              <option value="adaptive">Adaptive (capacity-aware)</option>
              <option value="manual">Manual only</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] text-[#91A3B8] mb-1">Schedule Constraints / Tuition Notes</label>
          <input
            type="text"
            value={profile.constraintsNotes}
            onChange={(e) => onUpdateProfile({ constraintsNotes: e.target.value })}
            placeholder="e.g., Coaching Tue/Thu 16:00-17:30"
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
          />
        </div>
      </section>

      {/* Available Study Windows */}
      <section className="kyros-panel p-5 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-[#F3F7FC]">Available Study Windows</h2>
          <p className="text-xs text-[#91A3B8]">
            Used by Adaptive Study Planner for time-slotting and by Android Digital Habits for study-window overlap analysis.
          </p>
        </div>

        {(profile.availableStudyWindows || []).length === 0 ? (
          <div className="text-xs text-[#91A3B8] py-2">No study windows added yet.</div>
        ) : (
          <div className="space-y-2">
            {profile.availableStudyWindows.map((win) => (
              <div
                key={win.id}
                className="p-3 rounded-xl bg-[#07111F] border border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-medium text-[#F3F7FC]">{win.label}</div>
                  <div className="text-[11px] text-[#91A3B8] font-mono-tabular">
                    {win.startTime} – {win.endTime} · {win.days.join(', ')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteWindow(win.id)}
                  aria-label={`Remove ${win.label}`}
                  className="min-h-[34px] min-w-[34px] rounded-lg text-[#91A3B8] hover:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddWindow} className="pt-3 border-t border-slate-800 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={winLabel}
              onChange={(e) => setWinLabel(e.target.value)}
              placeholder="Window label"
              required
              className="min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
            />
            <input
              type="time"
              value={winStart}
              onChange={(e) => setWinStart(e.target.value)}
              className="min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
            />
            <input
              type="time"
              value={winEnd}
              onChange={(e) => setWinEnd(e.target.value)}
              className="min-h-[40px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC] font-mono-tabular"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {ALL_WEEK_DAYS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleToggleDay(d)}
                className={`min-h-[32px] px-2.5 rounded-lg border text-xs cursor-pointer ${
                  winDays.includes(d)
                    ? 'bg-[#20C8F5]/18 border-[#20C8F5]/50 text-[#F3F7FC]'
                    : 'bg-[#07111F] border-slate-800 text-[#91A3B8]'
                }`}
              >
                {d}
              </button>
            ))}
            <button
              type="submit"
              className="ml-auto min-h-[36px] px-4 rounded-xl bg-[#20C8F5] text-[#07111F] text-xs font-semibold cursor-pointer"
            >
              Add Window
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};

// --- APPEARANCE PREFERENCES ---
export const AppearanceView: React.FC<{
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onBack: () => void;
}> = ({ settings, onUpdateSettings, onBack }) => (
  <div className="space-y-5 max-w-3xl mx-auto" data-testid="appearance-view">
    <MoreSubHeader
      title="Appearance"
      subtitle="Midnight Glass surface density, motion accessibility, and desktop panels"
      onBack={onBack}
    />

    <section className="kyros-panel divide-y divide-slate-800/80 overflow-hidden">
      <div className="p-4 flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium text-[#F3F7FC]">Surface Theme</div>
          <div className="text-xs text-[#91A3B8]">Midnight Glass (#07111F) with Electric Cyan accents</div>
        </div>
        <select
          value={settings.theme}
          onChange={(e) => onUpdateSettings({ theme: e.target.value as AppSettings['theme'] })}
          className="min-h-[38px] px-3 rounded-xl bg-[#07111F] border border-slate-700 text-xs text-[#F3F7FC]"
        >
          <option value="midnight">Midnight Glass</option>
          <option value="cosmic">Deep Cosmic</option>
        </select>
      </div>

      <label className="p-4 flex items-center justify-between gap-3 cursor-pointer">
        <div>
          <div className="text-sm font-medium text-[#F3F7FC]">Reduced Motion</div>
          <div className="text-xs text-[#91A3B8]">Disable ambient orb pulses and spring transitions</div>
        </div>
        <input
          type="checkbox"
          checked={settings.reducedMotion}
          onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
          className="accent-[#20C8F5] w-4 h-4"
        />
      </label>

      <label className="p-4 flex items-center justify-between gap-3 cursor-pointer">
        <div>
          <div className="text-sm font-medium text-[#F3F7FC]">Desktop Study &amp; Ops Sidebar</div>
          <div className="text-xs text-[#91A3B8]">Show live study pulse rail on wide desktop viewports</div>
        </div>
        <input
          type="checkbox"
          checked={settings.showRightActivityPanel}
          onChange={(e) => onUpdateSettings({ showRightActivityPanel: e.target.checked })}
          className="accent-[#20C8F5] w-4 h-4"
        />
      </label>
    </section>
  </div>
);

// --- PRIVACY & PERMISSIONS ---
export const PrivacyPermissionsView: React.FC<{
  settings: AppSettings;
  studyProfile: StudyProfile;
  digitalHabits: DigitalHabitsState;
  accessibilityEnabled: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateProfile: (patch: Partial<StudyProfile>) => void;
  onUpdateDigitalHabits: (patch: Partial<DigitalHabitsState>) => void;
  onOpenAndroidUsageSettings: () => void;
  onRequestAccessibility: () => void;
  onClearUsageData: () => void;
  onOpenMemoryVault: () => void;
  onBack: () => void;
}> = ({
  settings,
  studyProfile,
  digitalHabits,
  accessibilityEnabled,
  onUpdateSettings,
  onUpdateProfile,
  onUpdateDigitalHabits,
  onOpenAndroidUsageSettings,
  onRequestAccessibility,
  onClearUsageData,
  onOpenMemoryVault,
  onBack,
}) => {
  const nativeUsageSupported = isAndroidUsageStatsPlatformSupported();

  return (
    <div className="space-y-5 max-w-3xl mx-auto" data-testid="privacy-permissions-view">
      <MoreSubHeader
        title="Privacy & Permissions"
        subtitle="Explicit consent controls for AI context, Android Usage Access, Memory, and Voice"
        onBack={onBack}
      />

      <section className="kyros-panel divide-y divide-slate-800/80 overflow-hidden">
        <label className="p-4 flex items-center justify-between gap-3 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-[#F3F7FC]">AI Study Context Permission</div>
            <div className="text-xs text-[#91A3B8]">
              Share verified local study state with AI only on study-related prompts
            </div>
          </div>
          <input
            type="checkbox"
            checked={studyProfile.aiCoachPermission}
            onChange={(e) => onUpdateProfile({ aiCoachPermission: e.target.checked })}
            className="accent-[#20C8F5] w-4 h-4"
          />
        </label>

        <label className="p-4 flex items-center justify-between gap-3 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-[#F3F7FC]">Share Digital Habits Summary with AI</div>
            <div className="text-xs text-[#91A3B8]">
              Opt-in only · Aggregated foreground minutes only (never messages or passwords)
            </div>
          </div>
          <input
            type="checkbox"
            checked={digitalHabits.shareWithAi}
            onChange={(e) => onUpdateDigitalHabits({ shareWithAi: e.target.checked })}
            className="accent-[#20C8F5] w-4 h-4"
          />
        </label>

        <label className="p-4 flex items-center justify-between gap-3 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-[#F3F7FC]">Persistent Memory Injection</div>
            <div className="text-xs text-[#91A3B8]">Include saved Memory Vault preferences in AI chat</div>
          </div>
          <input
            type="checkbox"
            checked={settings.memoryEnabled}
            onChange={(e) => onUpdateSettings({ memoryEnabled: e.target.checked })}
            className="accent-[#20C8F5] w-4 h-4"
          />
        </label>

        <div className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Smartphone className="w-4 h-4 text-[#20C8F5] mt-0.5 shrink-0" />
            <div>
              <div className="text-sm font-medium text-[#F3F7FC]">Android Usage Access (UsageStatsManager)</div>
              <div className="text-xs text-[#91A3B8]">
                Status: {digitalHabits.permissionStatus} ·{' '}
                {nativeUsageSupported ? 'Android APK detected' : 'Requires Android APK'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {nativeUsageSupported && (
              <button
                type="button"
                onClick={onOpenAndroidUsageSettings}
                className="min-h-[36px] px-3 rounded-xl bg-[#12243A] border border-slate-700 text-xs text-[#20C8F5] cursor-pointer"
              >
                Open Settings
              </button>
            )}
            {digitalHabits.dailySummaries.length > 0 && (
              <button
                type="button"
                onClick={onClearUsageData}
                className="min-h-[36px] px-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200 cursor-pointer"
              >
                Clear Usage Data
              </button>
            )}
          </div>
        </div>

        <div className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-[#F3F7FC]">Android Accessibility Service</div>
            <div className="text-xs text-[#91A3B8]">
              Status: {accessibilityEnabled ? 'Connected' : 'Not enabled (optional Android APK automation)'}
            </div>
          </div>
          <button
            type="button"
            onClick={onRequestAccessibility}
            className="min-h-[36px] px-3 rounded-xl bg-[#12243A] border border-slate-700 text-xs text-[#F3F7FC] cursor-pointer"
          >
            Configure
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenMemoryVault}
          className="w-full p-4 flex items-center justify-between gap-3 hover:bg-[#12243A]/70 text-left cursor-pointer"
        >
          <div>
            <div className="text-sm font-medium text-[#F3F7FC]">Inspect &amp; Edit Memory Vault</div>
            <div className="text-xs text-[#91A3B8]">Review or delete any stored preference</div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#91A3B8]" />
        </button>
      </section>
    </div>
  );
};

