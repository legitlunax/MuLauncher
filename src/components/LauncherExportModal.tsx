import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, Server, Terminal, X } from 'lucide-react';
import { apiDownloadFile, getBrowserAppBaseUrl } from '../lib/apiBase';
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
  const [downloadingXampp, setDownloadingXampp] = useState(false);
  const [downloadError, setDownloadError] = useState('');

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
    setDownloadError('');
    try {
      await downloadLauncherKitZip(state, origin, activeSrv.id);
    } finally {
      setDownloadingKit(false);
    }
  };

  const handleDownloadXampp = async () => {
    setDownloadingXampp(true);
    setDownloadError('');
    try {
      const safeName = state.networkName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'MuOnline';
      await apiDownloadFile('/api/export-xampp-package', `${safeName}-XAMPP-htdocs.zip`);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Unable to download XAMPP package.');
    } finally {
      setDownloadingXampp(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-kit-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="glow-border-sm relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-[#1D2026]">
        <div className="glow-divider-b relative z-10 flex items-center justify-between bg-[#181B20] px-7 py-4">
          <div>
            <h2
              id="export-kit-title"
              className="font-display text-lg font-semibold text-[#E3E2E6]"
            >
              Launcher.exe &amp; XAMPP Deployment Kits ({state.servers.length} Servers)
            </h2>
            <p className="mt-0.5 text-xs text-[#C4C6D0]">
              Export the Windows <span className="font-mono text-[#E3E2E6]">Launcher.exe</span> kit (<span className="font-mono text-[#A8C7FA]">{assetsDir.replace(/\//g, '\\')}\</span>) or the complete <span className="font-mono text-[#81C995]">XAMPP Apache + PHP</span> <span className="font-mono text-[#E3E2E6]">htdocs</span> package.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Export Modal"
            className="gaming-btn-secondary rounded-xl p-2 text-[#C4C6D0] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="glow-divider-b flex shrink-0 items-center gap-1.5 overflow-x-auto bg-[#181B20] px-6 py-2.5">
          {(Object.keys(files) as KitFileId[]).map((fileId) => (
            <button
              key={fileId}
              type="button"
              onClick={() => setSelectedFile(fileId)}
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] transition-all duration-150 whitespace-nowrap shrink-0 ${
                selectedFile === fileId
                  ? 'art-chip art-chip-active text-[#D3E3FD]'
                  : 'text-[#C4C6D0] hover:bg-[#272B33] hover:text-white'
              }`}
            >
              <FileCode2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              {fileId}
            </button>
          ))}
        </div>

        <div className="glow-divider-b flex shrink-0 items-start gap-2.5 bg-[#1D2026] px-6 py-2.5 text-[11px] text-[#C4C6D0]">
          <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A8C7FA]" aria-hidden="true" />
          <span>
            <strong className="text-[#E3E2E6]">Single-EXE Self-Installer on Windows:</strong> Download &amp; extract the <span className="font-mono text-[#A8C7FA]">Launcher.exe Build Kit (.zip)</span> (includes multi-res <span className="font-mono text-[#FDD663]">app.ico</span> + embedded ZendaMU emblem) and run <span className="font-mono text-[#81C995]">build-launcher.bat</span> to compile standalone <span className="font-mono text-[#E3E2E6]">dist\Launcher.exe</span> with the custom `.exe` icon &amp; logo baked in.
          </span>
        </div>

        <div className="relative flex-1 overflow-auto bg-[#111318] p-5">
          <button
            type="button"
            onClick={handleCopy}
            className="gaming-btn-secondary sticky top-0 float-right inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#E3E2E6]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#81C995]" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy File
              </>
            )}
          </button>
          <pre className="font-mono text-xs leading-relaxed text-[#E3E2E6] whitespace-pre-wrap break-words">
            {files[selectedFile]}
          </pre>
        </div>

        <div className="glow-divider-t flex shrink-0 flex-wrap items-center justify-between gap-4 bg-[#181B20] px-6 py-4">
          <div className="text-xs text-[#C4C6D0]">
            <span>
              Active preview: <span className="font-mono text-[#E3E2E6]">{activeSrv.config.serverName}</span> ({activeSrv.shortCode})
            </span>
            {downloadError && (
              <span className="ml-3 text-red-300">{downloadError}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="/assets/aistudio/launcher_app.ico"
              download="app.ico"
              data-testid="download-app-ico-link"
              className="gaming-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#FDD663]"
            >
              <img
                src="/assets/aistudio/Caballero_Alado_del_Emblema_ZENDA_MU_eceffcc0.png"
                alt="Launcher app.ico"
                className="h-4 w-4 shrink-0 object-contain"
              />
              app.ico
            </a>
            <button
              type="button"
              onClick={() => downloadTextBlob('launcher.ini', files['Data/launcher/launcher.ini'])}
              className="gaming-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#E3E2E6]"
            >
              <Download className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
              launcher.ini
            </button>
            <button
              type="button"
              onClick={handleDownloadXampp}
              disabled={downloadingXampp}
              className="gaming-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-[#A8C7FA] disabled:opacity-60"
            >
              <Server className="h-3.5 w-3.5" aria-hidden="true" />
              {downloadingXampp ? 'Packing XAMPP...' : 'Download XAMPP htdocs (.zip)'}
            </button>
            <button
              type="button"
              onClick={handleDownloadKit}
              disabled={downloadingKit}
              className="gaming-btn-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-[#062E6F] disabled:opacity-60"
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
