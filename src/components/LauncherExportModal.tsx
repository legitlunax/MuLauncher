import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, Server, Terminal, X } from 'lucide-react';
import { apiDownloadHref, getBrowserAppBaseUrl } from '../lib/apiBase';
import { downloadLauncherKitZip, downloadTextBlob } from '../lib/clientZipExport';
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
  const [downloadingKit, setDownloadingKit] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const origin = getBrowserAppBaseUrl('http://localhost:3000');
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

  const handleDownloadKit = async () => {
    setDownloadingKit(true);
    try {
      await downloadLauncherKitZip(state, origin, activeSrv.id);
    } finally {
      setDownloadingKit(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-kit-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#785A28] bg-[#091428] shadow-[0_28px_72px_rgba(0,0,0,0.88)]">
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
            className="gaming-btn-secondary rounded-xl p-2 text-[#A09B8C] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#1E2837] bg-[#010A13] px-6 py-2.5">
          {(Object.keys(files) as KitFileId[]).map((fileId) => (
            <button
              key={fileId}
              type="button"
              onClick={() => setSelectedFile(fileId)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-mono text-[11px] transition-all duration-150 whitespace-nowrap shrink-0 ${
                selectedFile === fileId
                  ? 'bg-gradient-to-b from-[#152B4E] to-[#0C1930] text-[#F0E6D2] border border-[#C8AA6E]/70 shadow-[inset_0_1px_0_rgba(240,230,210,0.16)]'
                  : 'text-[#A09B8C] hover:bg-[#0D1C34] hover:text-white border border-transparent'
              }`}
            >
              <FileCode2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              {fileId}
            </button>
          ))}
        </div>

        <div className="flex items-start gap-2.5 border-b border-[#1E2837] bg-[#04101E] px-6 py-2.5 text-[11px] text-[#A09B8C]">
          <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0AC8B9]" aria-hidden="true" />
          <span>
            <strong className="text-[#F0E6D2]">How to compile Launcher.exe on Windows:</strong> Download &amp; extract the <span className="font-mono text-[#C8AA6E]">Launcher.exe Build Kit (.zip)</span>, then double-click <span className="font-mono text-[#0AC8B9]">build-launcher.bat</span> — builds a 1:1 <span className="font-mono text-[#F0E6D2]">800×600 Hextech</span> executable (Home showcase cards, News, live Siege countdowns, Active Realms, Discord Chat, Options &amp; <span className="font-mono">launcher.ini</span>) via built-in <span className="font-mono">.NET csc.exe</span>.
          </span>
        </div>

        <div className="relative flex-1 overflow-auto bg-[#010A13] p-5">
          <button
            type="button"
            onClick={handleCopy}
            className="gaming-btn-secondary sticky top-0 float-right inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#F0E6D2]"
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
            <button
              type="button"
              onClick={() => downloadTextBlob('launcher.ini', files['Data/launcher/launcher.ini'])}
              className="gaming-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#F0E6D2]"
            >
              <Download className="h-3.5 w-3.5 text-[#C8AA6E]" aria-hidden="true" />
              launcher.ini
            </button>
            <a
              href={apiDownloadHref('/api/export-xampp-package')}
              download
              className="gaming-btn-cyan inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-[#0AC8B9]"
            >
              <Server className="h-3.5 w-3.5" aria-hidden="true" />
              Download XAMPP htdocs (.zip)
            </a>
            <button
              type="button"
              onClick={handleDownloadKit}
              disabled={downloadingKit}
              className="gaming-btn-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-[#010A13] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {downloadingKit ? 'Packing .zip...' : 'Download Launcher.exe Kit (.zip)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
