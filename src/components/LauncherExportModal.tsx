import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, Server, X } from 'lucide-react';
import { apiDownloadHref } from '../lib/apiBase';
import {
  generateAppManifest,
  generateBuildBat,
  generateCsproj,
  generateLauncherCs,
  generateReadmeMd,
} from '../lib/launcherGenerator';
import {
  generateLauncherIni,
  generateVersionDat,
  normalizeAssetsDir,
} from '../lib/launcherIni';
import { serializeRootConfigIni } from '../lib/rootConfigIni';
import { getActiveServer } from '../lib/seedState';
import type { WebServerState } from '../lib/types';
import {
  generateXamppAdminPhp,
  generateXamppApiPhp,
  generateXamppHtaccess,
  generateXamppSetupMd,
} from '../lib/xamppGenerator';

interface LauncherExportModalProps {
  open: boolean;
  state: WebServerState;
  selectedServerId: string;
  onClose: () => void;
}

type KitFileId =
  | 'Data/launcher/launcher.ini'
  | 'config.ini'
  | 'Data/launcher/version.dat'
  | 'Launcher.cs'
  | 'MuLauncher.csproj'
  | 'app.manifest'
  | 'build-launcher.bat'
  | 'README.md'
  | 'xampp/.htaccess'
  | 'xampp/api.php'
  | 'xampp/admin.php'
  | 'xampp/XAMPP-SETUP.md';

export const LauncherExportModal: React.FC<LauncherExportModalProps> = ({
  open,
  state,
  selectedServerId,
  onClose,
}) => {
  const [selectedFile, setSelectedFile] = useState<KitFileId>('Data/launcher/launcher.ini');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const activeSrv = getActiveServer(state, selectedServerId);
  const assetsDir = normalizeAssetsDir(activeSrv.config.launcherAssetsDir);

  const files = useMemo<Record<KitFileId, string>>(
    () => ({
      'Data/launcher/launcher.ini': generateLauncherIni(state, origin, activeSrv.id),
      'config.ini': serializeRootConfigIni(activeSrv.rootConfigIni),
      'Data/launcher/version.dat': generateVersionDat(activeSrv),
      'Launcher.cs': generateLauncherCs(state, origin),
      'MuLauncher.csproj': generateCsproj(state),
      'app.manifest': generateAppManifest(state),
      'build-launcher.bat': generateBuildBat(state),
      'README.md': generateReadmeMd(state, origin),
      'xampp/.htaccess': generateXamppHtaccess(activeSrv.config.launcherWebBasePath || '/mu-launcher'),
      'xampp/api.php': generateXamppApiPhp(state),
      'xampp/admin.php': generateXamppAdminPhp(state),
      'xampp/XAMPP-SETUP.md': generateXamppSetupMd(
        state,
        activeSrv.config.launcherWebBasePath || '/mu-launcher'
      ),
    }),
    [state, origin, activeSrv]
  );

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(files[selectedFile]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-kit-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-sm border border-[#463714] bg-[#091428] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1E2837] px-6 py-4">
          <div>
            <h2
              id="export-kit-title"
              className="font-display text-lg font-semibold text-[#F0E6D2]"
            >
              Launcher.exe &amp; XAMPP Deployment Kits ({state.servers.length} Servers)
            </h2>
            <p className="mt-0.5 text-xs text-[#A09B8C]">
              Export the Windows <span className="font-mono text-[#F0E6D2]">Launcher.exe</span> kit (<span className="font-mono text-[#C8AA6E]">{assetsDir.replace(/\//g, '\\')}\</span>) or the complete <span className="font-mono text-[#0AC8B9]">XAMPP Apache + PHP</span> <span className="font-mono text-[#F0E6D2]">htdocs</span> package.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Export Modal"
            className="rounded-sm p-2 text-[#A09B8C] hover:bg-[#1E2837] hover:text-white transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto border-b border-[#1E2837] bg-[#010A13] px-6 py-2.5">
          {(Object.keys(files) as KitFileId[]).map((fileId) => (
            <button
              key={fileId}
              type="button"
              onClick={() => setSelectedFile(fileId)}
              className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 font-mono text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                selectedFile === fileId
                  ? 'bg-[#091428] text-[#C8AA6E] border border-[#463714]'
                  : 'text-[#A09B8C] hover:text-white border border-transparent'
              }`}
            >
              <FileCode2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              {fileId}
            </button>
          ))}
        </div>

        <div className="relative flex-1 overflow-auto bg-[#010A13] p-5">
          <button
            type="button"
            onClick={handleCopy}
            className="sticky top-0 float-right inline-flex items-center gap-1.5 rounded-sm border border-[#463714] bg-[#091428] px-3 py-1.5 text-xs font-medium text-[#F0E6D2] hover:border-[#C8AA6E] hover:text-white transition-colors"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy File
              </>
            )}
          </button>
          <pre className="font-mono text-xs leading-relaxed text-[#D1D5DB] whitespace-pre-wrap break-words">
            {files[selectedFile]}
          </pre>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#1E2837] bg-[#091428] px-6 py-4">
          <div className="text-xs text-[#A09B8C]">
            Active preview: <span className="font-mono text-[#F0E6D2]">{activeSrv.config.serverName}</span> ({activeSrv.shortCode})
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={apiDownloadHref(`/api/launcher.ini?serverId=${encodeURIComponent(activeSrv.id)}`)}
              download="launcher.ini"
              className="inline-flex items-center gap-1.5 rounded-sm border border-[#1E2837] px-3 py-2 text-xs font-medium text-[#F0E6D2] hover:bg-[#1E2837] transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-[#C8AA6E]" aria-hidden="true" />
              launcher.ini
            </a>
            <a
              href={apiDownloadHref('/api/export-xampp-package')}
              download
              className="inline-flex items-center gap-1.5 rounded-sm border border-[#0AC8B9] bg-[#033A47] px-4 py-2 text-xs font-semibold text-[#0AC8B9] hover:bg-[#0AC8B9] hover:text-[#010A13] transition-colors"
            >
              <Server className="h-3.5 w-3.5" aria-hidden="true" />
              Download XAMPP htdocs (.zip)
            </a>
            <a
              href={apiDownloadHref('/api/export-launcher-kit')}
              download
              className="inline-flex items-center gap-1.5 rounded-sm bg-[#C8AA6E] px-4 py-2 text-xs font-semibold text-[#010A13] hover:bg-[#D9BC82] transition-colors"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download Launcher.exe Kit (.zip)
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
