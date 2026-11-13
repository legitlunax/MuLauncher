import React from 'react';
import { Archive, Download, HardDriveDownload } from 'lucide-react';
import { resolveClientZipUrl } from '../../lib/launcherIni';
import type { ServerProfile } from '../../lib/types';

interface ZipInstallerModuleProps {
  server: ServerProfile;
  installDir: string;
  onChangeInstallDir: (dir: string) => void;
  isInstallingZip: boolean;
  zipDownloadPct: number;
  zipExtractPct: number;
  zipActiveEntry: string;
  zipBytesSummary: string;
  onStartInstallZip: () => void;
}

export const ZipInstallerModule: React.FC<ZipInstallerModuleProps> = ({
  server,
  installDir,
  onChangeInstallDir,
  isInstallingZip,
  zipDownloadPct,
  zipExtractPct,
  zipActiveEntry,
  zipBytesSummary,
  onStartInstallZip,
}) => {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const sourceUrl = resolveClientZipUrl(server, origin);

  return (
    <section
      aria-label="Full Client Zip Installation"
      data-testid="full-zip-installer-panel"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <Archive className="mt-0.5 h-4 w-4 shrink-0 text-[#0AC8B9]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-sm font-semibold text-[#F0E6D2]">
              Full Client Archive Installer (.zip)
            </h2>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#A09B8C]">
              Streams <span className="font-mono text-[#0AC8B9]">{server.fullClientZip.packageName}</span> and extracts{' '}
              <span className="font-mono text-[#F0E6D2]">{server.mainExe.executableName}</span>,{' '}
              <span className="font-mono text-[#F0E6D2]">config.ini</span>, and base{' '}
              <span className="font-mono text-[#F0E6D2]">Data/</span> before AutoUpdates run.
            </p>
          </div>
        </div>
        <a
          href={`/api/servers/${server.id}/client-package.zip`}
          download={server.fullClientZip.packageName}
          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium whitespace-nowrap text-[#C8AA6E] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <Download className="h-3 w-3" aria-hidden="true" />
          Save .zip
        </a>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-sm border border-[#1E2837] bg-[#091428] p-3.5 sm:grid-cols-12">
        <div className="sm:col-span-6">
          <label
            htmlFor="install-folder-input"
            className="mb-1 block text-[11px] font-medium text-[#F0E6D2]"
          >
            Target Client Install Folder (%root%)
          </label>
          <input
            id="install-folder-input"
            type="text"
            disabled={isInstallingZip}
            value={installDir}
            onChange={(e) => onChangeInstallDir(e.target.value)}
            className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 font-mono text-[11px] text-[#F0E6D2] focus:border-[#0AC8B9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          />
        </div>

        <div className="sm:col-span-3">
          <div className="text-[11px] text-[#A09B8C]">Compressed .zip</div>
          <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-[#0AC8B9]">
            {server.fullClientZip.displayArchiveSize}
          </div>
        </div>

        <div className="sm:col-span-3">
          <div className="text-[11px] text-[#A09B8C]">Disk Required</div>
          <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-[#F0E6D2]">
            {server.fullClientZip.displayExtractedSize}
          </div>
        </div>
      </div>

      {isInstallingZip ? (
        <div
          aria-live="polite"
          className="space-y-3 rounded-sm border border-[#0AC8B9]/40 bg-[#091428] p-3.5"
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="text-[#0AC8B9]">
                1. Streaming .zip Archive ({server.fullClientZip.packageName})
              </span>
              <span className="tabular-nums text-[#F0E6D2]">
                {zipBytesSummary && `${zipBytesSummary} · `}
                {zipDownloadPct}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Streaming client .zip archive"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={zipDownloadPct}
              className="h-2 w-full overflow-hidden rounded-sm bg-[#010A13]"
            >
              <div
                className="h-full bg-[#0AC8B9] transition-all duration-150"
                style={{ width: `${zipDownloadPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="max-w-[78%] truncate text-[#C8AA6E]">
                2. Simultaneous Extraction: {zipActiveEntry || 'Preparing entries...'}
              </span>
              <span className="tabular-nums text-[#F0E6D2]">{zipExtractPct}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Simultaneous zip extraction progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={zipExtractPct}
              className="h-2 w-full overflow-hidden rounded-sm bg-[#010A13]"
            >
              <div
                className="h-full bg-[#C8AA6E] transition-all duration-150"
                style={{ width: `${zipExtractPct}%` }}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            className="max-w-[290px] truncate font-mono text-[11px] text-[#A09B8C]"
            title={sourceUrl}
          >
            Source: {sourceUrl}
          </div>
          <button
            type="button"
            onClick={onStartInstallZip}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-[#0AC8B9] px-4 py-2 text-xs font-bold whitespace-nowrap text-[#010A13] transition-colors hover:bg-[#19E0D0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0E6D2]"
          >
            <HardDriveDownload className="h-3.5 w-3.5" aria-hidden="true" />
            Download &amp; Install .zip Client
          </button>
        </div>
      )}
    </section>
  );
};
