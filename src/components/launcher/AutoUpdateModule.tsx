import React from 'react';
import {
  CheckCircle2,
  FolderCheck,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wrench,
} from 'lucide-react';
import { GRAPHICS_PRESET_LABELS, type RootConfigIni } from '../../lib/rootConfigIni';
import type { ClientOptions, ServerProfile } from '../../lib/types';

export type AutoUpdatePhase =
  | 'not_installed'
  | 'installing_zip'
  | 'checking'
  | 'outdated'
  | 'downloading'
  | 'ready'
  | 'maintenance'
  | 'error';

interface AutoUpdateModuleProps {
  server: ServerProfile;
  phase: AutoUpdatePhase;
  statusMessage: string;
  progressPct: number;
  transferredText: string;
  currentFile: string;
  installDir: string;
  launcherDir: string;
  assetsDirWin: string;
  pendingCount: number;
  isUpToDate: boolean;
  clientOptions: ClientOptions;
  rootConfig: RootConfigIni;
  onVerifyUpdates: () => void;
  onSimulateOutdated: () => void;
  onUninstallClient: () => void;
  onRunDeltaUpdate: () => void;
}

export const AutoUpdateModule: React.FC<AutoUpdateModuleProps> = ({
  server,
  phase,
  statusMessage,
  progressPct,
  transferredText,
  currentFile,
  installDir,
  launcherDir,
  assetsDirWin,
  pendingCount,
  isUpToDate,
  clientOptions,
  rootConfig,
  onVerifyUpdates,
  onSimulateOutdated,
  onUninstallClient,
  onRunDeltaUpdate,
}) => {
  return (
    <section aria-label="Incremental AutoUpdate and Launch" className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2" aria-live="polite">
            {phase === 'ready' && (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            )}
            {(phase === 'outdated' || phase === 'checking' || phase === 'downloading') && (
              <RefreshCw
                className={`h-4 w-4 shrink-0 text-amber-400 ${
                  phase === 'checking' || phase === 'downloading' ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              />
            )}
            {(phase === 'maintenance' || phase === 'error') && (
              <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            )}
            <span
              className="truncate text-xs font-medium text-[#F0E6D2]"
              data-testid="launcher-status"
            >
              {statusMessage}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 font-mono text-[11px] tabular-nums text-[#A09B8C]">
            {transferredText && <span>{transferredText}</span>}
            <span className="text-[#0AC8B9]">{progressPct}%</span>
          </div>
        </div>

        <div
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Client AutoUpdate Progress"
          className="h-2.5 w-full overflow-hidden rounded-sm border border-[#1E2837] bg-[#091428]"
        >
          <div
            className={`h-full transition-all duration-200 ${
              phase === 'maintenance' || phase === 'error'
                ? 'bg-red-600'
                : phase === 'outdated'
                  ? 'bg-amber-500'
                  : 'bg-[#0AC8B9]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 font-mono text-[11px] text-[#A09B8C]">
          <span className="truncate">
            {currentFile
              ? `Syncing delta: ${currentFile}`
              : `${installDir}\\${server.mainExe.executableName} → ${server.config.connectServerHost}:${server.config.connectServerPort}`}
          </span>
          <span className="truncate">
            {server.mainExe.enforceMutex ? `Mutex: ${server.mainExe.mutexName}` : 'No Mutex'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 font-mono text-[11px] text-[#A09B8C]">
          <span className="max-w-full truncate">
            INI: {launcherDir}\{assetsDirWin}\launcher.ini
          </span>
          <span className="max-w-full truncate">Config: {installDir}\config.ini</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border-y border-[#1E2837] py-3 sm:grid-cols-4">
        <div>
          <div className="text-[11px] text-[#A09B8C]">Delta Files</div>
          <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#F0E6D2]">
            {server.patches.length - pendingCount} / {server.patches.length}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#A09B8C]">Display &amp; config.ini</div>
          <div className="mt-0.5 truncate font-mono text-xs font-semibold text-[#F0E6D2]">
            {clientOptions.resolution} ·{' '}
            {GRAPHICS_PRESET_LABELS[rootConfig.graphics.GraphicsPreset].split(' ')[0]}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#A09B8C]">Engine &amp; UAC</div>
          <div className="mt-0.5 font-mono text-xs font-semibold text-[#F0E6D2]">
            {rootConfig.graphics.NewEngine === 1 ? 'NewEngine' : 'Legacy'} ·{' '}
            {server.mainExe.requireAdmin ? 'UAC' : 'Std'}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#A09B8C]">Client Package</div>
          <div className="mt-0.5 truncate font-mono text-xs font-semibold text-[#0AC8B9]">
            {server.fullClientZip.packageName}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onVerifyUpdates}
            disabled={phase === 'downloading' || phase === 'checking'}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[#1E2837] bg-[#091428] px-3 py-1.5 text-[11px] font-medium text-[#F0E6D2] transition-colors hover:border-[#C8AA6E] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          >
            <FolderCheck className="h-3.5 w-3.5 text-[#C8AA6E]" aria-hidden="true" />
            Verify Updates
          </button>

          <button
            type="button"
            onClick={onSimulateOutdated}
            disabled={phase === 'downloading'}
            className="inline-flex items-center gap-1 rounded-sm border border-transparent px-2.5 py-1.5 text-[11px] font-medium text-[#A09B8C] transition-colors hover:border-[#1E2837] hover:text-[#F0E6D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          >
            <Wrench className="h-3 w-3" aria-hidden="true" />
            Simulate Outdated
          </button>

          <button
            type="button"
            onClick={onUninstallClient}
            disabled={phase === 'downloading'}
            className="inline-flex items-center gap-1 rounded-sm border border-transparent px-2.5 py-1.5 text-[11px] font-medium text-[#A09B8C] transition-colors hover:border-red-900/50 hover:text-red-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Uninstall Client
          </button>
        </div>

        {!isUpToDate && !server.config.maintenanceMode && (
          <button
            type="button"
            onClick={onRunDeltaUpdate}
            disabled={phase === 'downloading'}
            className="inline-flex items-center gap-1.5 rounded-sm bg-amber-500 px-3.5 py-1.5 text-[11px] font-bold text-[#010A13] transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0E6D2]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${phase === 'downloading' ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Download Delta Updates
          </button>
        )}
      </div>
    </section>
  );
};
