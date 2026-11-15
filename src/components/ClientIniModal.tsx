import React, { useEffect, useState } from 'react';
import { Download, FileCog, RotateCcw, X } from 'lucide-react';
import { downloadTextBlob } from '../lib/clientZipExport';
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
      <div className="glow-border-sm relative w-full max-w-2xl overflow-hidden rounded-2xl bg-[#1D2026]">
        <div className="glow-divider-b relative z-10 flex items-center justify-between bg-[#181B20] px-7 py-4">
          <div className="flex items-center gap-2.5">
            <FileCog className="h-5 w-5 text-[#A8C7FA]" aria-hidden="true" />
            <div>
              <h2
                id="client-ini-title"
                className="font-display text-lg font-semibold text-[#E3E2E6]"
              >
                Client %root%\{assetsDirWin}\launcher.ini
              </h2>
              <p className="mt-0.5 text-xs text-[#C4C6D0]">
                Configures WebServer IP/domain, multi-server <span className="font-mono text-[#E3E2E6]">[ServerList]</span>, and <span className="font-mono text-[#E3E2E6]">.zip</span> / AutoUpdate endpoints.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close launcher.ini Modal"
            className="gaming-btn-secondary rounded-xl p-2 text-[#C4C6D0] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div className="glow-border-subtle grid grid-cols-1 gap-3 rounded-xl bg-[#181B20] p-3.5 text-xs sm:grid-cols-2">
            <div>
              <span className="text-[#C4C6D0]">Primary Manifest URL: </span>
              <span className="font-mono text-[#A8C7FA] break-all">{resolvedManifestUrl}</span>
            </div>
            <div>
              <span className="text-[#C4C6D0]">Configured Servers: </span>
              <span className="font-mono text-[#81C995]">{parsed.serverCount} server(s) in [ServerList]</span>
            </div>
            <div>
              <span className="text-[#C4C6D0]">Assets Directory: </span>
              <span className="font-mono text-[#E3E2E6]">%root%\{assetsDirWin}\assets\</span>
            </div>
            <div>
              <span className="text-[#C4C6D0]">Download Staging Cache: </span>
              <span className="font-mono text-[#E3E2E6]">%root%\{parsed.cacheDir.replace(/\//g, '\\')}\</span>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="client-ini-editor"
                className="text-xs font-medium text-[#E3E2E6]"
              >
                launcher.ini Contents
              </label>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 text-xs text-[#C4C6D0] hover:text-[#A8C7FA]"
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
              className="glow-border-input w-full rounded-xl p-3 font-mono text-xs leading-relaxed text-[#E3E2E6]"
            />
          </div>

          <div className="glow-divider-t flex flex-wrap items-center justify-between gap-3 pt-4">
            <button
              type="button"
              onClick={() => downloadTextBlob('launcher.ini', draft)}
              className="gaming-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#E3E2E6]"
            >
              <Download className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
              Download launcher.ini
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="gaming-btn-secondary rounded-xl px-4 py-2 text-xs font-semibold text-[#C4C6D0] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="gaming-btn-gold rounded-xl px-5 py-2 text-xs font-bold text-[#062E6F]"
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
