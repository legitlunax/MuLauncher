import React, { useEffect, useState } from 'react';
import { Download, FileCog, RotateCcw, X } from 'lucide-react';
import { apiDownloadHref } from '../lib/apiBase';
import {
  buildManifestUrlFromIni,
  generateLauncherIni,
  normalizeAssetsDir,
  parseLauncherIni,
} from '../lib/launcherIni';
import type { WebServerState } from '../lib/types';

interface ClientIniModalProps {
  open: boolean;
  state: WebServerState;
  activeServerId: string;
  iniText: string;
  onClose: () => void;
  onSaveIni: (nextIniText: string) => void;
}

export const ClientIniModal: React.FC<ClientIniModalProps> = ({
  open,
  state,
  activeServerId,
  iniText,
  onClose,
  onSaveIni,
}) => {
  const [draft, setDraft] = useState(iniText);

  useEffect(() => {
    if (open) setDraft(iniText);
  }, [open, iniText]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const parsed = parseLauncherIni(draft);
  const resolvedManifestUrl = buildManifestUrlFromIni(parsed);
  const assetsDirWin = normalizeAssetsDir(parsed.assetsDir).replace(/\//g, '\\');

  const handleReset = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    setDraft(generateLauncherIni(state, origin, activeServerId));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveIni(draft);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-ini-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-2xl rounded-sm border border-[#463714] bg-[#091428] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1E2837] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileCog className="h-5 w-5 text-[#C8AA6E]" aria-hidden="true" />
            <div>
              <h2
                id="client-ini-title"
                className="font-display text-lg font-semibold text-[#F0E6D2]"
              >
                Client %root%\{assetsDirWin}\launcher.ini
              </h2>
              <p className="mt-0.5 text-xs text-[#A09B8C]">
                Configures WebServer IP/domain, multi-server <span className="font-mono text-[#F0E6D2]">[ServerList]</span>, and <span className="font-mono text-[#F0E6D2]">.zip</span> / AutoUpdate endpoints.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close launcher.ini Modal"
            className="rounded-sm p-2 text-[#A09B8C] hover:bg-[#1E2837] hover:text-white transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-sm border border-[#1E2837] bg-[#010A13] p-3.5 text-xs sm:grid-cols-2">
            <div>
              <span className="text-[#A09B8C]">Primary Manifest URL: </span>
              <span className="font-mono text-[#C8AA6E] break-all">{resolvedManifestUrl}</span>
            </div>
            <div>
              <span className="text-[#A09B8C]">Configured Servers: </span>
              <span className="font-mono text-[#0AC8B9]">{parsed.serverCount} server(s) in [ServerList]</span>
            </div>
            <div>
              <span className="text-[#A09B8C]">Assets Directory: </span>
              <span className="font-mono text-[#F0E6D2]">%root%\{assetsDirWin}\assets\</span>
            </div>
            <div>
              <span className="text-[#A09B8C]">Download Staging Cache: </span>
              <span className="font-mono text-[#F0E6D2]">%root%\{parsed.cacheDir.replace(/\//g, '\\')}\</span>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="client-ini-editor"
                className="text-xs font-medium text-[#F0E6D2]"
              >
                launcher.ini Contents
              </label>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 text-xs text-[#A09B8C] hover:text-[#C8AA6E]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset to WebServer Default
              </button>
            </div>
            <textarea
              id="client-ini-editor"
              rows={13}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              spellCheck={false}
              className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] p-3 font-mono text-xs leading-relaxed text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1E2837] pt-4">
            <a
              href={apiDownloadHref(`/api/launcher.ini?serverId=${encodeURIComponent(activeServerId)}`)}
              download="launcher.ini"
              className="inline-flex items-center gap-1.5 rounded-sm border border-[#463714] px-3.5 py-2 text-xs font-medium text-[#F0E6D2] hover:bg-[#1E2837]"
            >
              <Download className="h-3.5 w-3.5 text-[#C8AA6E]" aria-hidden="true" />
              Download launcher.ini
            </a>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-sm border border-[#1E2837] px-4 py-2 text-xs font-medium text-[#A09B8C] hover:bg-[#1E2837] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-sm bg-[#C8AA6E] px-5 py-2 text-xs font-semibold text-[#010A13] hover:bg-[#D9BC82]"
              >
                Save launcher.ini
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
