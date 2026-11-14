import React from 'react';
import { FileText, HardDriveDownload, MessageSquare, Play, RefreshCw } from 'lucide-react';
import type { ServerProfile } from '../../lib/types';
import type { AutoUpdatePhase } from './AutoUpdateModule';

export interface PrimaryCtaState {
  label: string;
  onClick: () => void;
  disabled: boolean;
  tone: 'cyan' | 'amber' | 'gold';
}

interface LauncherBottomDockProps {
  servers: ServerProfile[];
  activeServer: ServerProfile;
  primaryCta: PrimaryCtaState;
  phase: AutoUpdatePhase;
  progressPct: number;
  statusLine: string;
  onSelectServer: (serverId: string) => void;
  onOpenPatchNotes: () => void;
  onOpenChat: () => void;
}

export const LauncherBottomDock: React.FC<LauncherBottomDockProps> = ({
  servers,
  activeServer,
  primaryCta,
  phase,
  progressPct,
  statusLine,
  onSelectServer,
  onOpenPatchNotes,
  onOpenChat,
}) => {
  const isOnline = !activeServer.config.maintenanceMode;

  return (
    <div className="flex shrink-0 items-center border-t border-[#463714] bg-gradient-to-t from-[#030A14] via-[#071324] to-[#0A182D] px-3.5 py-2 md:h-[92px]">
      <div className="flex w-full flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-2.5">
        {/* Left: Server Dropdown Picker */}
        <div className="md:w-[152px] md:shrink-0">
          <label htmlFor="dock-server-select" className="sr-only">
            Active Game Server
          </label>
          <select
            id="dock-server-select"
            value={activeServer.id}
            onChange={(e) => onSelectServer(e.target.value)}
            className="w-full truncate rounded-xl border border-[#785A28] bg-[#040B16] px-2.5 py-2 font-display text-[11px] font-bold tracking-wide text-[#F0E6D2] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors hover:border-[#C8AA6E] focus:border-[#C8AA6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          >
            {servers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.shortCode} · {s.config.expRate.split(' ')[0]}
              </option>
            ))}
          </select>
        </div>

        {/* Center: Smooth Sculpted Beveled PLAY / INSTALL CLIENT Centerpiece + Progress Bar */}
        <div className="flex flex-col items-center gap-1 md:w-[206px] md:shrink-0">
          <div
            className={`lol-play-bevel w-full p-[1.5px] ${
              primaryCta.tone === 'cyan'
                ? 'bg-gradient-to-b from-[#6EF5EA] via-[#0AC8B9] to-[#044C5E]'
                : 'bg-gradient-to-b from-[#FFF1C9] via-[#C8AA6E] to-[#6B4A14]'
            }`}
          >
            <button
              type="button"
              onClick={primaryCta.onClick}
              disabled={primaryCta.disabled}
              data-testid="hextech-primary-cta"
              className={`inline-flex h-[38px] w-full items-center justify-center gap-2 rounded-[12.5px] px-4 font-display text-sm font-bold tracking-[0.14em] uppercase text-[#F0E6D2] transition-all disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9] ${
                primaryCta.tone === 'cyan' ? 'lol-play-cyan' : 'lol-play-fire'
              }`}
            >
              {primaryCta.tone === 'cyan' ? (
                <HardDriveDownload className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : primaryCta.tone === 'amber' ? (
                <RefreshCw
                  className={`h-4 w-4 shrink-0 ${phase === 'downloading' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              ) : (
                <Play className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
              )}
              <span>{primaryCta.label}</span>
            </button>
          </div>

          <div className="w-full space-y-0.5 px-0.5">
            <div className="flex items-center justify-between font-mono text-[10px] leading-tight text-[#A09B8C]">
              <span className="truncate" data-testid="dock-launcher-status">
                {statusLine}
              </span>
              <span className="ml-1.5 shrink-0 tabular-nums text-[#0AC8B9]">{progressPct}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Client Readiness Progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPct}
              className="h-2 w-full overflow-hidden rounded-full border border-[#1E2837] bg-[#010A13]"
            >
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  phase === 'maintenance' || phase === 'error'
                    ? 'bg-red-500'
                    : phase === 'outdated'
                      ? 'bg-amber-400'
                      : 'bg-gradient-to-r from-[#089B90] to-[#2CF2E1]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Right: Patch Notes + Game Chat + Server Online */}
        <div className="flex items-center justify-between gap-1.5 md:shrink-0 md:justify-end">
          <button
            type="button"
            onClick={onOpenPatchNotes}
            className="gaming-btn-secondary inline-flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[9.5px] font-semibold uppercase text-[#A09B8C] hover:text-[#F0E6D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          >
            <FileText className="h-3.5 w-3.5 text-[#C8AA6E]" aria-hidden="true" />
            <span>Notes</span>
          </button>

          <button
            type="button"
            onClick={onOpenChat}
            className="gaming-btn-secondary inline-flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[9.5px] font-semibold uppercase text-[#A09B8C] hover:text-[#F0E6D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#8EA1E1]" aria-hidden="true" />
            <span>Chat</span>
          </button>

          <div className="min-w-[42px] pl-0.5 text-right font-mono text-[10px] font-semibold uppercase">
            <span className={isOnline ? 'text-emerald-400' : 'text-red-400'}>
              {isOnline ? 'Online' : 'Maint'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
