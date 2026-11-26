import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileText,
  Folder,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatBytes } from '../core/deviceCapabilities';
import type { WorkspaceFile } from '../types/kyros';

interface FilesViewProps {
  files: WorkspaceFile[];
  bridgeConnected: boolean;
  onCreateFile: (file: Omit<WorkspaceFile, 'id' | 'createdAt' | 'updatedAt' | 'source'>) => void;
  onUpdateFileContent: (id: string, content: string) => void;
  onMoveToTrash: (id: string) => void;
  onRestoreFromTrash: (id: string) => void;
  onRequestPermanentDelete: (file: WorkspaceFile) => void;
}

const CATEGORIES: Array<'All' | WorkspaceFile['category'] | 'Trash'> = [
  'All',
  'Documents',
  'Images',
  'Notes',
  'Others',
  'Trash',
];

export const FilesView: React.FC<FilesViewProps> = ({
  files,
  bridgeConnected,
  onCreateFile,
  onUpdateFileContent,
  onMoveToTrash,
  onRestoreFromTrash,
  onRequestPermanentDelete,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | WorkspaceFile['category'] | 'Trash'>('All');
  const [activeFolder, setActiveFolder] = useState<string>('All');
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [showNewNote, setShowNewNote] = useState(false);
  const [noteName, setNoteName] = useState('');
  const [noteFolder, setNoteFolder] = useState('Study Notes');
  const [noteContent, setNoteContent] = useState('');
  const [editBuffer, setEditBuffer] = useState('');
  const [editing, setEditing] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const activeFiles = useMemo(() => files.filter((f) => !f.trashedAt), [files]);
  const trashedFiles = useMemo(() => files.filter((f) => Boolean(f.trashedAt)), [files]);

  const folders = useMemo(() => {
    const map = new Map<string, { count: number; bytes: number }>();
    for (const f of activeFiles) {
      const existing = map.get(f.folder) || { count: 0, bytes: 0 };
      map.set(f.folder, { count: existing.count + 1, bytes: existing.bytes + f.sizeBytes });
    }
    return Array.from(map.entries());
  }, [activeFiles]);

  const visibleFiles = useMemo(() => {
    const base = category === 'Trash' ? trashedFiles : activeFiles;
    return base.filter((f) => {
      if (category !== 'All' && category !== 'Trash' && f.category !== category) return false;
      if (category !== 'Trash' && activeFolder !== 'All' && f.folder !== activeFolder) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return f.name.toLowerCase().includes(q) || f.folder.toLowerCase().includes(q);
      }
      return true;
    });
  }, [activeFiles, trashedFiles, category, activeFolder, search]);

  const selectedFile = files.find((f) => f.id === selectedFileId) || null;

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteName.trim()) return;
    const finalName = noteName.includes('.') ? noteName.trim() : `${noteName.trim()}.md`;
    onCreateFile({
      name: finalName,
      folder: noteFolder.trim() || 'Study Notes',
      category: 'Notes',
      mimeType: 'text/markdown',
      sizeBytes: new Blob([noteContent]).size,
      content: noteContent,
    });
    setNoteName('');
    setNoteContent('');
    setShowNewNote(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploaded = e.target.files?.[0];
    if (!uploaded) return;
    if (uploaded.size > 1_500_000) {
      e.target.value = '';
      return;
    }

    const isImage = uploaded.type.startsWith('image/');
    const isText =
      uploaded.type.startsWith('text/') ||
      /\.(md|txt|json|csv|js|ts|py|html|css)$/i.test(uploaded.name);

    let content = '';
    if (isImage) {
      content = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(uploaded);
      });
    } else if (isText) {
      content = await uploaded.text();
    } else {
      content = `[Binary file stored locally: ${uploaded.name} (${formatBytes(uploaded.size)})]`;
    }

    onCreateFile({
      name: uploaded.name,
      folder: activeFolder !== 'All' ? activeFolder : 'Uploads',
      category: isImage ? 'Images' : isText ? 'Documents' : 'Others',
      mimeType: uploaded.type || 'application/octet-stream',
      sizeBytes: uploaded.size,
      content,
    });
    e.target.value = '';
  };

  const handleDownload = (file: WorkspaceFile) => {
    const a = document.createElement('a');
    if (file.content.startsWith('data:')) {
      a.href = file.content;
    } else {
      const blob = new Blob([file.content], { type: file.mimeType || 'text/plain' });
      a.href = URL.createObjectURL(blob);
    }
    a.download = file.name;
    a.click();
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Files Workspace</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Local-first browser workspace with recoverable Trash and transparent device bridge boundaries
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewNote((v) => !v)}
            className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Note</span>
          </button>
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 border border-slate-700/80 text-xs font-medium text-slate-200 hover:border-cyan-400/50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload</span>
          </button>
          <input
            ref={uploadInputRef}
            type="file"
            onChange={handleFileUpload}
            className="hidden"
            aria-label="Upload file to browser workspace"
          />
        </div>
      </header>

      {/* Honest Scope Distinction: Browser Workspace vs Android Device Files */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="kyros-panel rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="font-medium text-cyan-200">Browser Workspace Storage (Active)</div>
            <div className="text-slate-400 mt-0.5">
              {activeFiles.length} files persisted locally in IndexedDB · Offline accessible
            </div>
          </div>
          <span className="font-mono-tabular text-cyan-300 shrink-0">Available</span>
        </div>
        <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Smartphone className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
            <div>
              <div className="font-medium text-slate-200">Android Device Storage</div>
              <div className="text-slate-400 mt-0.5">
                {bridgeConnected
                  ? 'Bridge detected · Explicit folder approval required'
                  : 'Connection unavailable · Requires installed Android/Termux bridge'}
              </div>
            </div>
          </div>
          <span className="font-mono-tabular text-amber-300 shrink-0">
            {bridgeConnected ? 'Permission req.' : 'Offline'}
          </span>
        </div>
      </div>

      {/* Create Note Drawer */}
      {showNewNote && (
        <form onSubmit={handleCreateNote} className="kyros-panel rounded-2xl p-4 space-y-3">
          <div className="text-xs font-medium text-cyan-200">Create Workspace Note</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={noteName}
              onChange={(e) => setNoteName(e.target.value)}
              placeholder="Filename (e.g. Electricity_Formulas.md)"
              aria-label="Note filename"
              className="rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              value={noteFolder}
              onChange={(e) => setNoteFolder(e.target.value)}
              placeholder="Folder name"
              aria-label="Folder name"
              className="rounded-xl bg-slate-900 border border-slate-700/80 px-3 py-2 text-sm text-white"
            />
          </div>
          <textarea
            rows={4}
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            placeholder="Write study notes or markdown content..."
            aria-label="Note content"
            className="w-full rounded-xl bg-slate-900 border border-slate-700/80 p-3 text-xs text-slate-100 font-mono-tabular"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewNote(false)}
              className="min-h-[36px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[36px] px-4 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              Save Note
            </button>
          </div>
        </form>
      )}

      {/* Search & Category Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <label htmlFor="files-search-input" className="sr-only">
            Search workspace files
          </label>
          <input
            id="files-search-input"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search files or folders..."
            className="w-full rounded-xl bg-slate-900/90 border border-slate-800 pl-9 pr-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/50"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                if (cat === 'Trash') setActiveFolder('All');
              }}
              className={`px-3 py-2 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap ${
                category === cat
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                  : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {cat === 'Trash' ? `Trash (${trashedFiles.length})` : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Folders Strip */}
      {category !== 'Trash' && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveFolder('All')}
            className={`px-3 py-2 rounded-xl border text-xs inline-flex items-center gap-2 cursor-pointer shrink-0 ${
              activeFolder === 'All'
                ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                : 'bg-slate-900/70 border-slate-800 text-slate-300'
            }`}
          >
            <Folder className="w-4 h-4 text-amber-400" />
            <span>All Folders</span>
          </button>
          {folders.map(([folderName, info]) => (
            <button
              key={folderName}
              type="button"
              onClick={() => setActiveFolder(folderName)}
              className={`px-3 py-2 rounded-xl border text-xs inline-flex items-center gap-2 cursor-pointer shrink-0 ${
                activeFolder === folderName
                  ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300'
              }`}
            >
              <Folder className="w-4 h-4 text-amber-400" />
              <span>{folderName}</span>
              <span className="text-[10px] text-slate-400 font-mono-tabular">
                {info.count} · {formatBytes(info.bytes)}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* File List + Preview Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 kyros-panel rounded-2xl divide-y divide-slate-800/80">
          {visibleFiles.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              {category === 'Trash' ? 'Trash is empty.' : 'No files match this filter.'}
            </div>
          ) : (
            visibleFiles.map((file) => {
              const selected = selectedFile?.id === file.id;
              return (
                <div
                  key={file.id}
                  className={`p-3.5 flex items-center justify-between gap-3 transition-colors ${
                    selected ? 'bg-cyan-500/10' : 'hover:bg-slate-900/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFileId(file.id);
                      setEditBuffer(file.content);
                      setEditing(false);
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                      {file.category === 'Images' ? (
                        <ImageIcon className="w-4 h-4 text-violet-400" />
                      ) : (
                        <FileText className="w-4 h-4 text-cyan-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-100 truncate">{file.name}</div>
                      <div className="text-xs text-slate-400 font-mono-tabular">
                        {file.folder} · {formatBytes(file.sizeBytes)} · Browser Workspace
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {!file.trashedAt ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDownload(file)}
                          aria-label={`Download ${file.name}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-cyan-300 cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveToTrash(file.id)}
                          aria-label={`Move ${file.name} to Trash`}
                          className="p-2 rounded-lg text-slate-400 hover:text-amber-300 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onRestoreFromTrash(file.id)}
                          aria-label={`Restore ${file.name}`}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestPermanentDelete(file)}
                          aria-label={`Permanently delete ${file.name}`}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200 cursor-pointer"
                        >
                          Delete Forever
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* File Inspector & Preview */}
        <div className="lg:col-span-5 kyros-panel rounded-2xl p-4 flex flex-col min-h-[300px]">
          {!selectedFile ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-400 p-4">
              <FileText className="w-8 h-8 text-slate-600 mb-2" />
              <p className="text-sm text-slate-300">Select a file to inspect or edit</p>
              <p className="text-xs text-slate-500 mt-1">
                Markdown notes, text documents, and images preview directly inside KYROS.
              </p>
            </div>
          ) : (
            <div className="flex flex-col h-full gap-3">
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-800/80">
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-semibold text-white truncate">
                    {selectedFile.name}
                  </h2>
                  <p className="text-[11px] text-slate-400 font-mono-tabular">
                    {selectedFile.mimeType} · {formatBytes(selectedFile.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFileId(null)}
                  aria-label="Close file preview"
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {selectedFile.category === 'Images' && selectedFile.content.startsWith('data:image/') ? (
                <img
                  src={selectedFile.content}
                  alt={selectedFile.name}
                  className="w-full max-h-64 object-contain rounded-xl bg-slate-950 border border-slate-800"
                />
              ) : editing ? (
                <div className="flex-1 flex flex-col gap-2">
                  <textarea
                    rows={10}
                    value={editBuffer}
                    onChange={(e) => setEditBuffer(e.target.value)}
                    aria-label="Edit file content"
                    className="flex-1 w-full rounded-xl bg-slate-950 border border-cyan-500/30 p-3 text-xs font-mono-tabular text-slate-100"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateFileContent(selectedFile.id, editBuffer);
                        setEditing(false);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold text-xs cursor-pointer"
                    >
                      Save Changes
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <pre className="flex-1 rounded-xl bg-slate-950/90 border border-slate-800/80 p-3 text-xs font-mono-tabular text-slate-200 whitespace-pre-wrap overflow-auto max-h-80">
                    {selectedFile.content}
                  </pre>
                  {!selectedFile.trashedAt && (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditBuffer(selectedFile.content);
                          setEditing(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-cyan-200 hover:border-cyan-400/50 cursor-pointer"
                      >
                        Edit Content
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestPermanentDelete(selectedFile)}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                      >
                        Delete Forever (T2)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
