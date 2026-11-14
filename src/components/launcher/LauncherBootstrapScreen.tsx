import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { getBrowserAppBaseUrl } from '../../lib/apiBase';
import { downloadLauncherKitZip } from '../../lib/clientZipExport';
import type { WebServerState } from '../../lib/types';

interface LauncherBootstrapScreenProps {
  state: WebServerState;
  launcherDir: string;
  onChangeLauncherDir: (dir: string) => void;
  bootstrappingLauncher: boolean;
  bootstrapProgress: number;
  onInstallLauncher: () => void;
}

export const LauncherBootstrapScreen: React.FC<LauncherBootstrapScreenProps> = ({
  state,
  launcherDir,
  onChangeLauncherDir,
  bootstrappingLauncher,
  bootstrapProgress,
  onInstallLauncher,
}) => {
  const [downloadingKit, setDownloadingKit] = useState(false);

  const handleDownloadBootstrapperZip = async () => {
    setDownloadingKit(true);
    try {
      const origin = getBrowserAppBaseUrl('http://localhost:3000');
      await downloadLauncherKitZip(state, origin, state.activeServerId);
    } finally {
      setDownloadingKit(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[848px] justify-center px-3 py-5 sm:px-6">
      <section
        aria-label="Launcher First-Time Installation"
        data-testid="launcher-shell"
        className="flex w-full max-w-[800px] flex-col overflow-hidden rounded-sm border border-[#463714] bg-[#091428] shadow-2xl md:h-[600px]"
      >
        {/* Hextech Window Caption Bar */}
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-[#1E2837] bg-[#010A13] px-4 text-[11px] font-medium text-[#A09B8C]">
          <span className="font-display tracking-wider uppercase text-[#C8AA6E]">
            {state.networkName} · Bootstrapper Setup
          </span>
          <span className="font-mono tabular-nums text-[#A09B8C]">v2.4.0</span>
        </div>

        <div className="border-b border-[#1E2837] bg-[#010A13]/85 px-6 py-5">
          <h1 className="font-display text-xl font-bold text-[#F0E6D2] sm:text-2xl">
            {state.networkName} — Launcher Bootstrapper Setup
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#A09B8C] sm:text-sm">
            Install the lightweight multi-server launcher (~4.2 MB) first. Game clients (
            {state.servers.map((s) => s.shortCode).join(', ')}) are downloaded as{' '}
            <span className="font-mono text-[#0AC8B9]">.zip</span> packages and updated separately
            inside the launcher.
          </p>
        </div>

        <div className="flex flex-1 flex-col justify-between gap-5 overflow-y-auto p-6">
          <div className="space-y-5">
            <div>
              <label
                htmlFor="bootstrap-dir"
                className="mb-1.5 block text-xs font-medium text-[#F0E6D2]"
              >
                Launcher Installation Directory
              </label>
              <input
                id="bootstrap-dir"
                type="text"
                value={launcherDir}
                onChange={(e) => onChangeLauncherDir(e.target.value)}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3.5 py-2.5 font-mono text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-sm border border-[#1E2837] bg-[#010A13] p-4 text-xs sm:grid-cols-3">
              <div>
                <div className="text-[#A09B8C]">Step 1 · Bootstrapper</div>
                <div className="mt-1 font-mono text-[#F0E6D2]">Launcher.exe (4.2 MB)</div>
              </div>
              <div>
                <div className="text-[#A09B8C]">Step 1 · Assets &amp; INI</div>
                <div className="mt-1 font-mono text-[#C8AA6E]">Data\launcher\launcher.ini</div>
              </div>
              <div>
                <div className="text-[#A09B8C]">Step 2 · Afterwards</div>
                <div className="mt-1 font-mono text-[#0AC8B9]">On-demand Server .zip Clients</div>
              </div>
            </div>

            {bootstrappingLauncher && (
              <div className="space-y-2" aria-live="polite">
                <div className="flex justify-between font-mono text-xs text-[#0AC8B9]">
                  <span>Installing Launcher.exe &amp; Data\launcher\...</span>
                  <span className="tabular-nums">{bootstrapProgress}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Launcher Bootstrapper Installation Progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={bootstrapProgress}
                  className="h-2.5 w-full overflow-hidden rounded-sm border border-[#1E2837] bg-[#010A13]"
                >
                  <div
                    className="h-full bg-[#0AC8B9] transition-all duration-150"
                    style={{ width: `${bootstrapProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#1E2837] pt-4">
            <button
              type="button"
              onClick={handleDownloadBootstrapperZip}
              disabled={downloadingKit}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C8AA6E] hover:underline disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {downloadingKit
                ? 'Packing Launcher Build Kit (.zip)...'
                : 'Download Real Windows Launcher Build Kit (.zip)'}
            </button>

            <button
              type="button"
              onClick={onInstallLauncher}
              disabled={bootstrappingLauncher}
              className="hextech-chamfer bg-[#0AC8B9] px-7 py-2.5 text-sm font-bold tracking-wide text-[#010A13] transition-colors hover:bg-[#19E0D0] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0E6D2]"
            >
              {bootstrappingLauncher ? 'Installing Launcher...' : 'Install Launcher First'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
