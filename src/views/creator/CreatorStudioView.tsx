import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Youtube,
} from 'lucide-react';
import { MoreSubHeader } from '../MoreHubViews';
import type {
  ContentIdea,
  CreatorFormat,
  CreatorLifeState,
  CreatorMission,
  CreatorProfile,
  VideoProject,
} from '../../types/creatorLife';

interface CreatorStudioViewProps {
  creatorLife: CreatorLifeState;
  initialTab?: 'studio' | 'profile';
  onGenerateIdeas: (params: { format: CreatorFormat | 'mixed'; topicHint?: string; count: number }) => Promise<void>;
  onPromoteIdeaToMission: (idea: ContentIdea) => Promise<void>;
  onCreateSeoAndProject: (topic: string, format: CreatorFormat) => Promise<void>;
  onStartCreatorMission: (topic: string, format: CreatorFormat) => Promise<void>;
  onPauseMission: (missionId: string) => void;
  onResumeMission: (mission: CreatorMission) => Promise<void>;
  onCancelMission: (missionId: string) => void;
  onRequestMissionApproval: (mission: CreatorMission) => void;
  onToggleChecklistItem: (projectId: string, itemId: string) => void;
  onUpdateProjectStatus: (projectId: string, status: VideoProject['publishingStatus']) => void;
  onUpdateCreatorProfile: (patch: Partial<CreatorProfile>) => void;
  onSyncYouTubeReadOnly: (oauthTokenInput: string) => Promise<void>;
  onDisconnectYouTube: () => void;
  onBack: () => void;
}

export const CreatorStudioView: React.FC<CreatorStudioViewProps> = ({
  creatorLife,
  initialTab = 'studio',
  onGenerateIdeas,
  onPromoteIdeaToMission,
  onCreateSeoAndProject,
  onStartCreatorMission,
  onPauseMission,
  onResumeMission,
  onCancelMission,
  onRequestMissionApproval,
  onToggleChecklistItem,
  onUpdateProjectStatus,
  onUpdateCreatorProfile,
  onSyncYouTubeReadOnly,
  onDisconnectYouTube,
  onBack,
}) => {
  const [subTab, setSubTab] = useState<'studio' | 'missions' | 'pipeline' | 'profile'>(
    initialTab === 'profile' ? 'profile' : 'studio',
  );
  const [ideaTopicHint, setIdeaTopicHint] = useState('');
  const [ideaFormat, setIdeaFormat] = useState<CreatorFormat | 'mixed'>('mixed');
  const [seoTopic, setSeoTopic] = useState('');
  const [seoFormat, setSeoFormat] = useState<CreatorFormat>('long');
  const [missionTopic, setMissionTopic] = useState('');
  const [missionFormat, setMissionFormat] = useState<CreatorFormat>('long');
  const [ytTokenInput, setYtTokenInput] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const profile = creatorLife.creatorProfile;
  const ytAccount = creatorLife.connectedAccounts.find((a) => a.provider === 'youtube');

  const handleRunIdeas = async () => {
    setBusyAction('ideas');
    setStatusNotice(null);
    try {
      await onGenerateIdeas({ format: ideaFormat, topicHint: ideaTopicHint.trim() || undefined, count: 4 });
      setStatusNotice('Generated fresh creator video ideas grounded in your Creator Profile.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunSeo = async () => {
    const clean = seoTopic.trim();
    if (!clean) {
      setStatusNotice('Enter a video topic first before generating a YouTube SEO package.');
      return;
    }
    setBusyAction('seo');
    setStatusNotice(null);
    try {
      await onCreateSeoAndProject(clean, seoFormat);
      setSeoTopic('');
      setStatusNotice(`Created SEO package and production project for "${clean}".`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunMission = async () => {
    setBusyAction('mission');
    setStatusNotice(null);
    try {
      await onStartCreatorMission(missionTopic.trim(), missionFormat);
      if (missionTopic.trim()) setMissionTopic('');
      setSubTab('missions');
    } finally {
      setBusyAction(null);
    }
  };

  const handleYtSync = async () => {
    if (!ytTokenInput.trim()) {
      setStatusNotice('Paste a Google OAuth token with youtube.readonly scope first.');
      return;
    }
    setBusyAction('youtube');
    setStatusNotice(null);
    try {
      await onSyncYouTubeReadOnly(ytTokenInput.trim());
      setYtTokenInput('');
      setStatusNotice('Synced YouTube channel metrics via official YouTube Data API v3.');
    } catch (err) {
      setStatusNotice(err instanceof Error ? err.message : 'YouTube sync failed.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6" data-testid="creator-studio-view">
      <MoreSubHeader
        title="YouTube Creator Studio"
        subtitle="Idea intelligence, ethical YouTube SEO, thumbnail studio, 9-step MAYA production missions & profile"
        onBack={onBack}
      />

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'studio', label: 'Ideas & SEO Studio' },
            { id: 'missions', label: `MAYA Missions (${creatorLife.missions.length})` },
            { id: 'pipeline', label: `Video Pipeline (${creatorLife.videoProjects.length})` },
            { id: 'profile', label: 'Creator Profile' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-medium cursor-pointer ${
              subTab === tab.id
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {statusNotice && (
        <div className="rounded-xl px-3.5 py-2.5 text-xs bg-cyan-500/10 border border-cyan-400/30 text-cyan-100">
          {statusNotice}
        </div>
      )}

      {subTab === 'studio' && (
        <div className="space-y-5">
          {/* Idea Generator */}
          <section className="kyros-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              <h2 className="font-display text-base font-semibold text-white">YouTube Video Idea Generator</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="creator-idea-topic" className="block text-[11px] text-slate-400 mb-1">
                  Optional Focus Topic (defaults to Creator Profile niche)
                </label>
                <input
                  id="creator-idea-topic"
                  type="text"
                  value={ideaTopicHint}
                  onChange={(e) => setIdeaTopicHint(e.target.value)}
                  placeholder={`e.g. ${profile.niche}`}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label htmlFor="creator-idea-format" className="block text-[11px] text-slate-400 mb-1">
                  Format
                </label>
                <select
                  id="creator-idea-format"
                  value={ideaFormat}
                  onChange={(e) => setIdeaFormat(e.target.value as CreatorFormat | 'mixed')}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
                >
                  <option value="mixed">Mixed (Long + Shorts)</option>
                  <option value="long">Long-form Videos</option>
                  <option value="short">YouTube Shorts</option>
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleRunIdeas()}
              disabled={busyAction === 'ideas'}
              className="min-h-[38px] px-4 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busyAction === 'ideas' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Generate Video Ideas</span>
            </button>

            {creatorLife.ideas.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                {creatorLife.ideas.slice(0, 8).map((idea) => (
                  <div
                    key={idea.id}
                    className="rounded-xl bg-slate-950/75 border border-slate-800/90 p-3.5 space-y-2 flex flex-col justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono-tabular uppercase text-cyan-300">
                          {idea.format === 'short' ? 'YouTube Short' : 'Long-Form'}
                        </span>
                        <span className="text-[10px] text-slate-500 capitalize">{idea.status}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-white">{idea.title}</h3>
                      <p className="text-xs text-slate-300">{idea.hook}</p>
                      <p className="text-[11px] text-slate-400">{idea.rationale}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onPromoteIdeaToMission(idea)}
                      className="min-h-[34px] px-3 rounded-lg bg-slate-900 border border-slate-700 text-xs text-cyan-200 hover:border-cyan-400/50 cursor-pointer"
                    >
                      Launch MAYA Production Mission
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* YouTube SEO & Project Builder */}
          <section className="kyros-panel rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-white">YouTube SEO, Titles & Thumbnail Package</h2>
            <p className="text-xs text-slate-400">
              Generates titles, description, tags, hashtags, thumbnail concepts, outline, and pinned comment drafts. Never claims guaranteed views or clickbait rankings.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="creator-seo-topic" className="block text-[11px] text-slate-400 mb-1">
                  Video Topic
                </label>
                <input
                  id="creator-seo-topic"
                  type="text"
                  value={seoTopic}
                  onChange={(e) => setSeoTopic(e.target.value)}
                  placeholder="e.g. How to organize daily study & YouTube schedule"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label htmlFor="creator-seo-format" className="block text-[11px] text-slate-400 mb-1">
                  Format
                </label>
                <select
                  id="creator-seo-format"
                  value={seoFormat}
                  onChange={(e) => setSeoFormat(e.target.value as CreatorFormat)}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
                >
                  <option value="long">Long-form Video</option>
                  <option value="short">YouTube Short</option>
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleRunSeo()}
              disabled={busyAction === 'seo'}
              className="min-h-[38px] px-4 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-xs font-medium text-indigo-200 hover:bg-indigo-500/30 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busyAction === 'seo' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Generate SEO Pack & Add to Pipeline</span>
            </button>
          </section>

          {/* Official YouTube Data API v3 Read-Only Connection */}
          <section className="kyros-panel rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Youtube className="w-4 h-4 text-rose-400" />
                <h2 className="font-display text-base font-semibold text-white">
                  YouTube Data API v3 (Read-Only Channel Metrics)
                </h2>
              </div>
              <span className="text-xs font-mono-tabular text-slate-400">
                Status: {ytAccount?.status || 'disconnected'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Tokens stay strictly in-memory for this session and are never persisted to disk. KYROS only displays real metrics fetched from Google.
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="password"
                value={ytTokenInput}
                onChange={(e) => setYtTokenInput(e.target.value)}
                placeholder="Paste OAuth 2.0 Bearer Token (youtube.readonly)"
                aria-label="YouTube OAuth Read-Only Bearer Token"
                className="flex-1 min-w-[220px] rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white font-mono-tabular"
              />
              <button
                type="button"
                onClick={() => void handleYtSync()}
                disabled={busyAction === 'youtube'}
                className="min-h-[36px] px-3.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 hover:border-cyan-400/50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Fetch Channel Stats</span>
              </button>
              {ytAccount?.status === 'connected' && (
                <button
                  type="button"
                  onClick={onDisconnectYouTube}
                  className="min-h-[36px] px-3 rounded-xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200 cursor-pointer"
                >
                  Disconnect
                </button>
              )}
            </div>
            {creatorLife.youtubeSnapshot && (
              <div className="rounded-xl bg-slate-950/75 border border-slate-800/90 p-3.5 text-xs space-y-1">
                <div className="font-semibold text-white">{creatorLife.youtubeSnapshot.title}</div>
                <div className="text-slate-300 font-mono-tabular">
                  Subscribers: {creatorLife.youtubeSnapshot.subscriberCount ?? 'Hidden'} · Views:{' '}
                  {creatorLife.youtubeSnapshot.viewCount ?? 0} · Videos: {creatorLife.youtubeSnapshot.videoCount ?? 0}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'missions' && (
        <div className="space-y-4">
          <section className="kyros-panel rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-white">Launch 9-Step MAYA Creator Mission</h2>
            <p className="text-xs text-slate-400">
              End-to-end production workflow: locks topic, prepares outline, titles, SEO, thumbnail ideas, creator tasks, Content Calendar dates, upload checklist, and pauses at Step 9 for your explicit approval before any external action.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="mission-topic-input" className="block text-[11px] text-slate-400 mb-1">
                  Video Topic
                </label>
                <input
                  id="mission-topic-input"
                  type="text"
                  value={missionTopic}
                  onChange={(e) => setMissionTopic(e.target.value)}
                  placeholder="Enter exact video topic (e.g. Focus Timer Setup Guide)"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label htmlFor="mission-format-select" className="block text-[11px] text-slate-400 mb-1">
                  Format
                </label>
                <select
                  id="mission-format-select"
                  value={missionFormat}
                  onChange={(e) => setMissionFormat(e.target.value as CreatorFormat)}
                  className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
                >
                  <option value="long">Long-form Video</option>
                  <option value="short">YouTube Short</option>
                </select>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleRunMission()}
              disabled={busyAction === 'mission'}
              className="min-h-[38px] px-4 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busyAction === 'mission' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>Start 9-Step Creator Mission</span>
            </button>
          </section>

          {creatorLife.missions.map((mission) => (
            <div key={mission.id} className="kyros-panel rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">{mission.goal}</h3>
                  <div className="text-[11px] text-slate-400 font-mono-tabular">
                    Status: {mission.status} · Topic: {mission.topic || 'Missing topic'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {mission.status === 'running' && (
                    <button
                      type="button"
                      onClick={() => onPauseMission(mission.id)}
                      className="min-h-[32px] px-3 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  )}
                  {(mission.status === 'paused' || mission.status === 'failed') && (
                    <button
                      type="button"
                      onClick={() => void onResumeMission(mission)}
                      className="min-h-[32px] px-3 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-xs text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </button>
                  )}
                  {mission.status === 'waiting_approval' && mission.topic.trim() && (
                    <button
                      type="button"
                      onClick={() => onRequestMissionApproval(mission)}
                      className="min-h-[32px] px-3 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-xs text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Review & Approve Step 9</span>
                    </button>
                  )}
                  {mission.status !== 'completed' && mission.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => onCancelMission(mission.id)}
                      className="min-h-[32px] px-3 rounded-lg bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
              </div>
              <ol className="space-y-1.5 text-xs">
                {mission.steps.map((step, i) => (
                  <li
                    key={step.id}
                    className="rounded-xl bg-slate-950/70 border border-slate-800/80 px-3 py-2 flex items-start justify-between gap-3"
                  >
                    <div>
                      <div className="text-slate-100 font-medium">
                        {i + 1}. {step.title}
                      </div>
                      {step.outputSummary && <div className="text-[11px] text-slate-400 mt-0.5">{step.outputSummary}</div>}
                    </div>
                    <span
                      className={`text-[10px] font-mono-tabular shrink-0 ${
                        step.status === 'completed'
                          ? 'text-emerald-300'
                          : step.status === 'waiting_approval'
                            ? 'text-amber-300'
                            : step.status === 'failed'
                              ? 'text-rose-300'
                              : 'text-slate-400'
                      }`}
                    >
                      {step.status}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}

      {subTab === 'pipeline' && (
        <div className="space-y-4">
          {creatorLife.videoProjects.length === 0 ? (
            <div className="kyros-panel rounded-2xl p-6 text-xs text-slate-400">
              No video projects yet. Generate an SEO package or launch a MAYA Creator Mission to create one.
            </div>
          ) : (
            creatorLife.videoProjects.map((project) => (
              <div key={project.id} className="kyros-panel rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono-tabular text-cyan-300 uppercase">
                      {project.format} · Upload Target {project.uploadDate || 'Unscheduled'}
                    </div>
                    <h3 className="text-base font-semibold text-white mt-0.5">{project.recommendedTitle}</h3>
                    <p className="text-xs text-slate-400 mt-1">{project.openingHook}</p>
                  </div>
                  <select
                    aria-label={`Publishing status for ${project.recommendedTitle}`}
                    value={project.publishingStatus}
                    onChange={(e) =>
                      onUpdateProjectStatus(project.id, e.target.value as VideoProject['publishingStatus'])
                    }
                    className="rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-1.5 text-xs text-white"
                  >
                    {(['idea', 'scripting', 'recording', 'editing', 'ready', 'scheduled', 'published'] as const).map(
                      (st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3 space-y-1">
                    <div className="text-slate-400 font-medium">Thumbnail Texts & Concepts</div>
                    <div className="text-cyan-200">{project.thumbnailTexts.join(' · ')}</div>
                    <ul className="list-disc pl-4 text-slate-300 space-y-1 pt-1">
                      {project.thumbnailConcepts.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-slate-400 font-medium">
                      <ClipboardCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Upload Verification Checklist</span>
                    </div>
                    {project.uploadChecklist.map((item) => (
                      <label key={item.id} className="flex items-start gap-2 text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.completed}
                          onChange={() => onToggleChecklistItem(project.id, item.id)}
                          className="accent-cyan-400 mt-0.5"
                        />
                        <span className={item.completed ? 'line-through text-slate-500' : ''}>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'profile' && (
        <section className="kyros-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-cyan-400" />
            <h2 className="font-display text-base font-semibold text-white">Creator Profile</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cp-channel-name" className="block text-[11px] text-slate-400 mb-1">
                Channel Name
              </label>
              <input
                id="cp-channel-name"
                type="text"
                value={profile.channelName}
                onChange={(e) => onUpdateCreatorProfile({ channelName: e.target.value })}
                placeholder="Your YouTube channel name"
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="cp-channel-url" className="block text-[11px] text-slate-400 mb-1">
                Channel URL
              </label>
              <input
                id="cp-channel-url"
                type="url"
                value={profile.channelUrl}
                onChange={(e) => onUpdateCreatorProfile({ channelUrl: e.target.value })}
                placeholder="https://youtube.com/@yourchannel"
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="cp-niche" className="block text-[11px] text-slate-400 mb-1">
                Niche
              </label>
              <input
                id="cp-niche"
                type="text"
                value={profile.niche}
                onChange={(e) => onUpdateCreatorProfile({ niche: e.target.value })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="cp-audience" className="block text-[11px] text-slate-400 mb-1">
                Target Audience
              </label>
              <input
                id="cp-audience"
                type="text"
                value={profile.targetAudience}
                onChange={(e) => onUpdateCreatorProfile({ targetAudience: e.target.value })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="cp-language" className="block text-[11px] text-slate-400 mb-1">
                Preferred Language
              </label>
              <input
                id="cp-language"
                type="text"
                value={profile.preferredLanguage}
                onChange={(e) => onUpdateCreatorProfile({ preferredLanguage: e.target.value })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="cp-frequency" className="block text-[11px] text-slate-400 mb-1">
                Upload Frequency
              </label>
              <input
                id="cp-frequency"
                type="text"
                value={profile.uploadFrequency}
                onChange={(e) => onUpdateCreatorProfile({ uploadFrequency: e.target.value })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cp-style" className="block text-[11px] text-slate-400 mb-1">
                Video Style & Title Preferences
              </label>
              <input
                id="cp-style"
                type="text"
                value={profile.videoStyle}
                onChange={(e) => onUpdateCreatorProfile({ videoStyle: e.target.value })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cp-goals" className="block text-[11px] text-slate-400 mb-1">
                Channel Goals
              </label>
              <input
                id="cp-goals"
                type="text"
                value={profile.goals}
                onChange={(e) => onUpdateCreatorProfile({ goals: e.target.value })}
                className="w-full rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
