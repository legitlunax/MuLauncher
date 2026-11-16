import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Download,
  FilePlus2,
  FileText,
  FolderOpen,
  FolderSync,
  HardDrive,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiDownloadHref, apiFetch } from '../lib/apiBase';
import { formatBytes } from '../lib/crc32';
import { formatPatchListTxt } from '../lib/mainExeEngine';
import { getActiveServer } from '../lib/seedState';
import type { PatchCategory, PatchEntry, WebServerState } from '../lib/types';
import { inferPatchCategory, normalizeRelativePatchPath } from '../lib/updateFolder';
import { AdminServerSwitcher } from './AdminServerSwitcher';

interface PatchManifestAdminProps {
  state: WebServerState;
  selectedServerId: string;
  onSelectServer: (id: string) => void;
  onStateChange: (next: WebServerState) => void;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export const PatchManifestAdmin: React.FC<PatchManifestAdminProps> = ({
  state,
  selectedServerId,
  onSelectServer,
  onStateChange,
}) => {
  const srv = getActiveServer(state, selectedServerId);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PatchCategory>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPatchListPreview, setShowPatchListPreview] = useState(false);

  const [relativePath, setRelativePath] = useState('');
  const [category, setCategory] = useState<PatchCategory>('data');
  const [version, setVersion] = useState(srv.config.clientVersion);
  const [required, setRequired] = useState(true);
  const [content, setContent] = useState('');
  const [contentBase64, setContentBase64] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Drop-folder & auto-detection controls
  const [scanning, setScanning] = useState(false);
  const [uploadingDrop, setUploadingDrop] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [dropNotice, setDropNotice] = useState('');
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  // Launcher self-updater state
  const launcherUpdate = state.launcherUpdate ?? {
    version: srv.config.minLauncherVersion || '2.4.0',
    executableName: 'Launcher.exe',
    sizeBytes: 0,
    crc32: '',
    sha256: '',
    releaseNotes: 'Drop compiled Launcher.exe into updates/launcher/ to auto-update clients.',
    updatedAt: '',
    hasDiskBinary: false,
    source: 'kit' as const,
  };
  const [launcherVersionDraft, setLauncherVersionDraft] = useState(launcherUpdate.version);
  const [launcherNotesDraft, setLauncherNotesDraft] = useState(launcherUpdate.releaseNotes);
  const [launcherSaving, setLauncherSaving] = useState(false);
  const [launcherNotice, setLauncherNotice] = useState('');

  useEffect(() => {
    setVersion(srv.config.clientVersion);
  }, [srv.id, srv.config.clientVersion]);

  useEffect(() => {
    setLauncherVersionDraft(launcherUpdate.version);
    setLauncherNotesDraft(launcherUpdate.releaseNotes);
  }, [launcherUpdate.version, launcherUpdate.releaseNotes]);

  const filteredPatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return srv.patches.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.relativePath.toLowerCase().includes(q) ||
        p.crc32.toLowerCase().includes(q) ||
        p.sha256.toLowerCase().includes(q)
      );
    });
  }, [srv.patches, search, categoryFilter]);

  const totalBytes = useMemo(
    () => srv.patches.reduce((sum, p) => sum + p.sizeBytes, 0),
    [srv.patches]
  );

  const requiredCount = useMemo(
    () => srv.patches.filter((p) => p.required).length,
    [srv.patches]
  );

  const diskSyncedCount = useMemo(
    () => srv.patches.filter((p) => p.source === 'disk').length,
    [srv.patches]
  );

  const handleModalFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const relCandidate = normalizeRelativePatchPath(
      (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
        relativePath.trim() ||
        file.name
    );
    if (!relativePath.trim()) {
      setRelativePath(relCandidate);
    }
    setCategory(inferPatchCategory(relativePath.trim() || relCandidate));
    const buf = await file.arrayBuffer();
    setContentBase64(arrayBufferToBase64(buf));
    setUploadedFileName(`${file.name} (${formatBytes(buf.byteLength)})`);
    setContent('');
  };

  const handleBatchUploadToDropFolder = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setUploadingDrop(true);
    setDropNotice('');
    let uploaded = 0;
    let latestState: WebServerState | null = null;
    try {
      for (const file of files) {
        const rawRel =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        const cleanRel = normalizeRelativePatchPath(rawRel);
        if (!cleanRel) continue;
        // If user selected a folder (e.g. "MyPatch/Data/World1/Terrain.att"), keep root if it already starts with Data/main/Launcher or strip top wrapper if multiple segments
        const segments = cleanRel.split('/');
        const effectiveRel =
          segments.length > 1 &&
          !['data', 'main.exe', 'main.dll', 'config.ini', 'settings.ini'].includes(
            segments[0].toLowerCase()
          ) &&
          ['data', 'main.exe', 'main.dll', 'launcher.exe', 'config.ini', 'settings.ini'].includes(
            (segments[1] || '').toLowerCase()
          )
            ? segments.slice(1).join('/')
            : cleanRel;

        const buf = await file.arrayBuffer();
        const b64 = arrayBufferToBase64(buf);
        const res = await apiFetch(`/api/admin/servers/${srv.id}/patches`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            relativePath: effectiveRel,
            category: inferPatchCategory(effectiveRel),
            version: srv.config.clientVersion,
            required: true,
            contentBase64: b64,
            writeToDisk: true,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          latestState = data.state as WebServerState;
          uploaded++;
        }
      }
      if (latestState) {
        onStateChange(latestState);
      }
      setDropNotice(
        uploaded > 0
          ? `Uploaded ${uploaded} file(s) into updates/${srv.id}/ with auto-computed CRC32 & SHA-256.`
          : 'No valid files uploaded.'
      );
    } catch (err) {
      setDropNotice(err instanceof Error ? err.message : 'Drop folder upload failed.');
    } finally {
      setUploadingDrop(false);
    }
  };

  const handleScanServerFolder = async () => {
    setScanning(true);
    setDropNotice('');
    try {
      const res = await apiFetch(`/api/admin/servers/${srv.id}/scan-updates`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        onStateChange(data.state as WebServerState);
        const st = data.stats as { added: number; updated: number; removed: number; totalDiskFiles: number };
        setDropNotice(
          `Scanned updates/${srv.id}/: ${st.totalDiskFiles} file(s) on disk (${st.added} added, ${st.updated} updated, ${st.removed} removed).`
        );
      }
    } finally {
      setScanning(false);
    }
  };

  const handleScanAllFolders = async () => {
    setScanning(true);
    setDropNotice('');
    try {
      const res = await apiFetch('/api/admin/scan-all-updates', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        onStateChange(data.state as WebServerState);
        const st = data.stats as { added: number; updated: number; removed: number; totalDiskFiles: number };
        setDropNotice(
          `Scanned all server & launcher drop folders: ${st.totalDiskFiles} disk file(s) (${st.added} added, ${st.updated} updated, ${st.removed} removed).`
        );
      }
    } finally {
      setScanning(false);
    }
  };

  const handleAddOrUpdatePatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!relativePath.trim()) {
      setFormError('Relative client path is required (e.g. Data/Local/ServerList.bmd).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/admin/servers/${srv.id}/patches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          relativePath: relativePath.trim(),
          category,
          version: version.trim() || srv.config.clientVersion,
          required,
          contentBase64: contentBase64 || undefined,
          content: contentBase64 ? undefined : content.trim() || undefined,
          writeToDisk: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Failed to publish patch.');
        return;
      }
      onStateChange(data.state as WebServerState);
      setRelativePath('');
      setContent('');
      setContentBase64(null);
      setUploadedFileName('');
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePatch = async (patch: PatchEntry) => {
    const res = await apiFetch(`/api/admin/servers/${srv.id}/patches/${patch.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const next = (await res.json()) as WebServerState;
      onStateChange(next);
    }
  };

  const handleBumpVersion = async () => {
    const res = await apiFetch(`/api/admin/servers/${srv.id}/bump-version`, { method: 'POST' });
    if (res.ok) {
      const next = (await res.json()) as WebServerState;
      onStateChange(next);
      const updatedSrv = getActiveServer(next, srv.id);
      setVersion(updatedSrv.config.clientVersion);
    }
  };

  const handleLauncherBinaryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLauncherSaving(true);
    setLauncherNotice('');
    try {
      const buf = await file.arrayBuffer();
      const b64 = arrayBufferToBase64(buf);
      const res = await apiFetch('/api/admin/launcher-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          executableName: file.name,
          bumpVersion: true,
          releaseNotes: launcherNotesDraft.trim() || undefined,
          contentBase64: b64,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLauncherNotice(data.error || 'Failed to upload Launcher binary.');
        return;
      }
      onStateChange(data.state as WebServerState);
      setLauncherNotice(
        `Published ${data.launcherUpdate.executableName} v${data.launcherUpdate.version} (${data.launcherUpdate.crc32}) to updates/launcher/.`
      );
    } catch (err) {
      setLauncherNotice(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setLauncherSaving(false);
    }
  };

  const handleSaveLauncherMeta = async (bumpVersion = false) => {
    setLauncherSaving(true);
    setLauncherNotice('');
    try {
      const res = await apiFetch('/api/admin/launcher-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: bumpVersion ? undefined : launcherVersionDraft.trim() || undefined,
          bumpVersion,
          releaseNotes: launcherNotesDraft.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLauncherNotice(data.error || 'Failed to update launcher release.');
        return;
      }
      onStateChange(data.state as WebServerState);
      setLauncherNotice(`Launcher update metadata synced (v${data.launcherUpdate.version}).`);
    } finally {
      setLauncherSaving(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const patchListTxt = useMemo(
    () =>
      formatPatchListTxt(
        srv.patches,
        srv.config.updateBaseUrl.trim() || `${origin}/api/servers/${srv.id}/updates`
      ),
    [srv.patches, srv.config.updateBaseUrl, srv.id, origin]
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2837] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F0E6D2]">
            Incremental AutoUpdate & Drop Folders
          </h1>
          <p className="mt-1 text-sm text-[#A09B8C]">
            Drop client files or folders into <span className="font-mono text-[#0AC8B9]">updates/{srv.id}/</span> — WebServer auto-detects paths, computes IEEE CRC32 + SHA-256, and updates <span className="font-mono text-[#F0E6D2]">/api/servers/{srv.id}/manifest</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleScanServerFolder}
            disabled={scanning}
            className="gaming-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#A8C7FA] disabled:opacity-60"
          >
            <FolderSync className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} aria-hidden="true" />
            {scanning ? 'Scanning...' : 'Scan Update Folder'}
          </button>

          <button
            type="button"
            onClick={handleScanAllFolders}
            disabled={scanning}
            className="gaming-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#E3E2E6] disabled:opacity-60"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#81C995]" aria-hidden="true" />
            Scan All
          </button>

          <button
            type="button"
            onClick={() => setShowPatchListPreview((v) => !v)}
            className="gaming-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#E3E2E6]"
          >
            <FileText className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
            {showPatchListPreview ? 'Hide PatchList.txt' : 'View PatchList.txt'}
          </button>

          <button
            type="button"
            onClick={handleBumpVersion}
            className="gaming-btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#E3E2E6]"
          >
            <ArrowUpCircle className="h-3.5 w-3.5 text-[#FDD663]" aria-hidden="true" />
            Bump Version
          </button>

          <button
            type="button"
            onClick={() => {
              setVersion(srv.config.clientVersion);
              setContentBase64(null);
              setUploadedFileName('');
              setShowAddModal(true);
            }}
            className="gaming-btn-gold inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#062E6F]"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            Add Patch File
          </button>
        </div>
      </div>

      <AdminServerSwitcher
        servers={state.servers}
        selectedServerId={srv.id}
        onSelect={onSelectServer}
      />

      {/* Two-Column Operational Cards: Client Update Drop Folder + Launcher Self-Updater */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            if (e.dataTransfer.files?.length) {
              void handleBatchUploadToDropFolder(e.dataTransfer.files);
            }
          }}
          className={`rounded-sm border p-5 transition-colors ${
            isDragOver
              ? 'border-[#0AC8B9] bg-[#0B2239]'
              : 'border-[#1E2837] bg-[#091428]'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-[#0AC8B9]" aria-hidden="true" />
                <h2 className="font-display text-sm font-bold text-[#F0E6D2]">
                  Client Update Drop Folder ({srv.shortCode})
                </h2>
              </div>
              <p className="mt-1 font-mono text-xs text-[#A8C7FA]">
                updates/{srv.id}/
              </p>
              <p className="mt-1 text-xs text-[#A09B8C]">
                Drop <span className="font-mono text-[#E3E2E6]">main.exe</span>, <span className="font-mono text-[#E3E2E6]">Main.dll</span>, <span className="font-mono text-[#E3E2E6]">Data/Local/ServerList.bmd</span>, or entire <span className="font-mono text-[#E3E2E6]">Data/World1/</span> folders.
              </p>
            </div>

            <span className="rounded border border-[#1E2837] bg-[#010A13] px-2.5 py-1 font-mono text-[11px] text-[#81C995]">
              {diskSyncedCount} disk file(s)
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <label className="gaming-btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E3E2E6]">
              <Upload className="h-3.5 w-3.5 text-[#0AC8B9]" aria-hidden="true" />
              {uploadingDrop ? 'Uploading...' : 'Drop / Upload Files'}
              <input
                type="file"
                multiple
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleBatchUploadToDropFolder(e.target.files);
                  }
                }}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              disabled={uploadingDrop}
              className="gaming-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E3E2E6] disabled:opacity-60"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#FDD663]" aria-hidden="true" />
              Upload Folder (Data/...)
            </button>
            <input
              ref={(el) => {
                folderInputRef.current = el;
                if (el) {
                  el.setAttribute('webkitdirectory', '');
                  el.setAttribute('directory', '');
                }
              }}
              type="file"
              multiple
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleBatchUploadToDropFolder(e.target.files);
                }
              }}
              className="sr-only"
            />
          </div>

          {dropNotice && (
            <div className="mt-3 rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#81C995]">
              {dropNotice}
            </div>
          )}
        </div>

        {/* Dedicated Launcher.exe Self-Updater Card */}
        <div
          data-testid="launcher-self-update-card"
          className="rounded-sm border border-[#463714] bg-[#091428] p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-[#C8AA6E]" aria-hidden="true" />
                <h2 className="font-display text-sm font-bold text-[#F0E6D2]">
                  Launcher Self-Updater (Launcher.exe)
                </h2>
              </div>
              <p className="mt-1 font-mono text-xs text-[#C8AA6E]">
                updates/launcher/ &rarr; /api/launcher-update
              </p>
            </div>

            <span
              className={`rounded border px-2.5 py-1 font-mono text-[11px] ${
                launcherUpdate.hasDiskBinary
                  ? 'border-emerald-800/60 bg-emerald-950/40 text-[#81C995]'
                  : 'border-[#2F333C] bg-[#010A13] text-[#A09B8C]'
              }`}
            >
              {launcherUpdate.hasDiskBinary
                ? `v${launcherUpdate.version} · ${formatBytes(launcherUpdate.sizeBytes)}`
                : `v${launcherUpdate.version} · Drop Launcher.exe`}
            </span>
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
            <div>
              <label htmlFor="launcher-ver-input" className="mb-1 block text-[11px] text-[#A09B8C]">
                Release Version
              </label>
              <input
                id="launcher-ver-input"
                type="text"
                value={launcherVersionDraft}
                onChange={(e) => setLauncherVersionDraft(e.target.value)}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 font-mono text-xs text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="launcher-notes-input" className="mb-1 block text-[11px] text-[#A09B8C]">
                Release Notes
              </label>
              <input
                id="launcher-notes-input"
                type="text"
                value={launcherNotesDraft}
                onChange={(e) => setLauncherNotesDraft(e.target.value)}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 text-xs text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono text-[11px] text-[#A09B8C]">
              {launcherUpdate.crc32 ? `CRC32 ${launcherUpdate.crc32}` : 'CRC32 pending binary'}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="gaming-btn-secondary inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#FDD663]">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {launcherSaving ? 'Uploading...' : 'Upload Launcher.exe'}
                <input
                  type="file"
                  accept=".exe"
                  onChange={handleLauncherBinaryUpload}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={() => handleSaveLauncherMeta(false)}
                disabled={launcherSaving}
                className="gaming-btn-secondary px-3 py-1.5 text-xs font-medium text-[#E3E2E6]"
              >
                Save Version
              </button>

              <button
                type="button"
                onClick={() => handleSaveLauncherMeta(true)}
                disabled={launcherSaving}
                className="gaming-btn-secondary px-3 py-1.5 text-xs font-medium text-[#C8AA6E]"
              >
                Bump Launcher
              </button>
            </div>
          </div>

          {launcherNotice && (
            <div className="mt-3 rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#FDD663]">
              {launcherNotice}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 divide-y divide-[#1E2837] rounded-sm border border-[#1E2837] bg-[#091428] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-5 py-4">
          <div className="text-xs text-[#A09B8C]">Published Client Version</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#C8AA6E]">
            v{srv.config.clientVersion}
          </div>
        </div>
        <div className="px-5 py-4">
          <div className="text-xs text-[#A09B8C]">Tracked Manifest Files</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F0E6D2]">
            {srv.patches.length}
          </div>
        </div>
        <div className="px-5 py-4">
          <div className="text-xs text-[#A09B8C]">Delta Update Payload</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F0E6D2]">
            {formatBytes(totalBytes)}
          </div>
        </div>
        <div className="px-5 py-4">
          <div className="text-xs text-[#A09B8C]">Mandatory Core Files</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F0E6D2]">
            {requiredCount} / {srv.patches.length}
          </div>
        </div>
      </div>

      {showPatchListPreview && (
        <div className="rounded-sm border border-[#1E2837] bg-[#091428] p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-xs font-medium text-[#C8AA6E]">
              GET /api/servers/{srv.id}/patchlist.txt
            </span>
            <a
              href={apiDownloadHref(`/api/servers/${srv.id}/patchlist.txt`)}
              download="PatchList.txt"
              className="inline-flex items-center gap-1.5 text-xs text-[#F0E6D2] hover:underline"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download Raw
            </a>
          </div>
          <pre className="overflow-x-auto rounded-sm border border-[#1E2837] bg-[#010A13] p-3 font-mono text-xs text-[#D1D5DB]">
            {patchListTxt}
          </pre>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A09B8C]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by path, CRC32, or SHA-256..."
            aria-label="Filter manifest files"
            className="w-full rounded-sm border border-[#1E2837] bg-[#091428] py-2 pl-9 pr-3 text-sm text-[#F0E6D2] placeholder:text-[#6B7280] focus:border-[#C8AA6E] focus:outline-none"
          />
        </div>

        <div
          role="group"
          aria-label="Patch Category Filter"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-[#44474F] bg-[#181B20] p-1"
        >
          {(
            [
              { id: 'all', label: 'All Files' },
              { id: 'executable', label: 'Executable' },
              { id: 'library', label: 'DLL / Hook' },
              { id: 'data', label: 'Data / BMD' },
              { id: 'launcher', label: 'Self-Update' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                categoryFilter === tab.id
                  ? 'border-[#A8C7FA] bg-[#0842A0] text-[#D3E3FD]'
                  : 'border-transparent text-[#C4C6D0] hover:bg-[#272B33] hover:text-[#E3E2E6]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-sm border border-[#1E2837] bg-[#091428]">
        {filteredPatches.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <p className="text-sm font-medium text-[#F0E6D2]">
              No manifest entries match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
              }}
              className="gaming-btn-secondary mt-4 px-4 py-2 text-xs font-medium text-[#E3E2E6]"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E2837] bg-[#010A13] text-[#A09B8C]">
                <th className="px-4 py-3 font-medium">Relative Client Path</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Version</th>
                <th className="px-4 py-3 font-medium text-right">Size</th>
                <th className="px-4 py-3 font-medium">IEEE CRC32</th>
                <th className="px-4 py-3 font-medium">SHA-256</th>
                <th className="px-4 py-3 font-medium">Policy</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2837]">
              {filteredPatches.map((patch) => (
                <tr key={patch.id} className="hover:bg-[#0D1C36] transition-colors">
                  <td className="px-4 py-2.5 font-mono font-medium text-[#F0E6D2]">
                    {patch.relativePath}
                  </td>
                  <td className="px-4 py-2.5 capitalize text-[#D1D5DB]">{patch.category}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px]">
                    {patch.source === 'disk' ? (
                      <span className="text-[#0AC8B9]">Disk Folder</span>
                    ) : (
                      <span className="text-[#A09B8C]">Manifest</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[#A09B8C]">
                    v{patch.version}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#D1D5DB]">
                    {formatBytes(patch.sizeBytes)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[#C8AA6E]">{patch.crc32}</td>
                  <td className="px-4 py-2.5 font-mono text-[#A09B8C]">
                    {patch.sha256.slice(0, 14)}…
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={patch.required ? 'font-medium text-[#0AC8B9]' : 'text-[#A09B8C]'}>
                      {patch.required ? 'Required' : 'Optional'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <a
                        href={apiDownloadHref(`/api/servers/${srv.id}/updates/${patch.relativePath.replace(/^\/+/, '')}`)}
                        download
                        aria-label={`Download ${patch.relativePath}`}
                        className="rounded p-1.5 text-[#A09B8C] hover:bg-[#1E2837] hover:text-white transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDeletePatch(patch)}
                        aria-label={`Delete ${patch.relativePath}`}
                        className="rounded p-1.5 text-[#A09B8C] hover:bg-red-950/50 hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-patch-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-sm border border-[#463714] bg-[#091428] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1E2837] px-6 py-4">
              <h2 id="add-patch-title" className="font-display text-lg font-semibold text-[#F0E6D2]">
                Publish Patch File ({srv.shortCode})
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close Publish Patch Modal"
                className="rounded-sm p-2 text-[#A09B8C] hover:bg-[#1E2837] hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleAddOrUpdatePatch} className="p-6 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-sm border border-red-900/60 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200"
                >
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="patch-path" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  Relative Client Path (saved inside updates/{srv.id}/)
                </label>
                <input
                  id="patch-path"
                  type="text"
                  placeholder="Data/Local/ServerList.bmd"
                  value={relativePath}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setRelativePath(nextVal);
                    setCategory(inferPatchCategory(nextVal));
                  }}
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="patch-category" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                    Category
                  </label>
                  <select
                    id="patch-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PatchCategory)}
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
                  >
                    <option value="data">Data / BMD</option>
                    <option value="executable">Executable (main.exe)</option>
                    <option value="library">Library (DLL)</option>
                    <option value="launcher">Launcher Self-Update</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="patch-version" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                    Patch Version
                  </label>
                  <input
                    id="patch-version"
                    type="text"
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="patch-content" className="text-xs font-medium text-[#F0E6D2]">
                    Binary Upload or Text Payload
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#C8AA6E] hover:underline">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Choose Binary / File
                    <input type="file" onChange={handleModalFileUpload} className="sr-only" />
                  </label>
                </div>
                {uploadedFileName ? (
                  <div className="flex items-center justify-between rounded-sm border border-[#0AC8B9]/50 bg-[#010A13] px-3 py-2 font-mono text-xs text-[#0AC8B9]">
                    <span>Binary ready: {uploadedFileName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setContentBase64(null);
                        setUploadedFileName('');
                      }}
                      className="text-[#A09B8C] hover:text-white"
                    >
                      Clear
                    </button>
                  </div>
                ) : (
                  <textarea
                    id="patch-content"
                    rows={4}
                    placeholder="Enter text payload or choose a binary (.exe, .dll, .bmd, .att). WebServer writes to updates/ and computes IEEE CRC32 & SHA-256."
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
                  />
                )}
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#F0E6D2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={required}
                  onChange={(e) => setRequired(e.target.checked)}
                  className="h-4 w-4 accent-[#C8AA6E]"
                />
                Enforce integrity check before launching {srv.mainExe.executableName}
              </label>

              <div className="flex items-center justify-end gap-3 border-t border-[#2F333C] pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="gaming-btn-secondary px-4 py-2 text-xs font-medium text-[#C4C6D0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="gaming-btn-gold px-5 py-2 text-xs font-semibold text-[#062E6F] disabled:opacity-60"
                >
                  {submitting ? 'Publishing...' : 'Publish to Drop Folder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

