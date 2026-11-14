import React, { useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Download,
  FilePlus2,
  FileText,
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
import { AdminServerSwitcher } from './AdminServerSwitcher';

interface PatchManifestAdminProps {
  state: WebServerState;
  selectedServerId: string;
  onSelectServer: (id: string) => void;
  onStateChange: (next: WebServerState) => void;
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
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!relativePath.trim()) {
      setRelativePath(`Data/Local/${file.name}`);
    }
    const text = await file.text();
    setContent(text);
  };

  const handleAddOrUpdatePatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!relativePath.trim()) {
      setFormError('Relative client path is required (e.g. Data/Local/Skill_eng.bmd).');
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
          content: content.trim() || undefined,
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
            Incremental AutoUpdate Manifest
          </h1>
          <p className="mt-1 text-sm text-[#A09B8C]">
            Delta updates served at <span className="font-mono text-[#F0E6D2]">/api/servers/{srv.id}/manifest</span> — separate from initial <span className="font-mono text-[#0AC8B9]">.zip</span> Full Client Installation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPatchListPreview((v) => !v)}
            className="inline-flex items-center gap-2 rounded-sm border border-[#1E2837] bg-[#091428] px-3.5 py-2 text-xs font-medium text-[#F0E6D2] hover:border-[#C8AA6E] transition-colors"
          >
            <FileText className="h-3.5 w-3.5 text-[#C8AA6E]" aria-hidden="true" />
            {showPatchListPreview ? 'Hide PatchList.txt' : 'View PatchList.txt'}
          </button>

          <button
            type="button"
            onClick={handleBumpVersion}
            className="inline-flex items-center gap-2 rounded-sm border border-[#1E2837] bg-[#091428] px-3.5 py-2 text-xs font-medium text-[#F0E6D2] hover:border-[#C8AA6E] transition-colors"
          >
            <ArrowUpCircle className="h-3.5 w-3.5 text-[#C8AA6E]" aria-hidden="true" />
            Bump Version
          </button>

          <button
            type="button"
            onClick={() => {
              setVersion(srv.config.clientVersion);
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-sm bg-[#C8AA6E] px-4 py-2 text-xs font-semibold text-[#010A13] hover:bg-[#D9BC82] transition-colors"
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
          className="flex flex-wrap items-center gap-1 rounded-sm border border-[#1E2837] bg-[#091428] p-1"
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
              className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                categoryFilter === tab.id
                  ? 'bg-[#C8AA6E] text-[#010A13]'
                  : 'text-[#A09B8C] hover:text-white'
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
              className="mt-4 rounded-sm border border-[#1E2837] px-4 py-2 text-xs font-medium text-[#F0E6D2] hover:bg-[#1E2837]"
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
                  Relative Client Path
                </label>
                <input
                  id="patch-path"
                  type="text"
                  placeholder="Data/Local/Eng/Skill_eng.bmd"
                  value={relativePath}
                  onChange={(e) => setRelativePath(e.target.value)}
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
                    File Payload (or Upload Local File)
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#C8AA6E] hover:underline">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Choose File
                    <input type="file" onChange={handleFileUpload} className="sr-only" />
                  </label>
                </div>
                <textarea
                  id="patch-content"
                  rows={4}
                  placeholder="Enter patch contents or upload a file. Server computes IEEE CRC32 & SHA-256."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-xs text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
                />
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

              <div className="flex items-center justify-end gap-3 border-t border-[#1E2837] pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-sm border border-[#1E2837] px-4 py-2 text-xs font-medium text-[#A09B8C] hover:bg-[#1E2837]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-sm bg-[#C8AA6E] px-5 py-2 text-xs font-semibold text-[#010A13] hover:bg-[#D9BC82] disabled:opacity-60"
                >
                  {submitting ? 'Publishing...' : 'Publish to Manifest'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
