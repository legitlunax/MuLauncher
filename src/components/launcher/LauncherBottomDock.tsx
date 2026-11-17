import React from 'react';
import {
  FileText,
  HardDriveDownload,
  MessageSquare,
  Play,
  RefreshCw,
  ShoppingBag,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { resolveServerLinks } from '../../lib/launcherIni';
import type { ServerProfile } from '../../lib/types';
import type { AutoUpdatePhase } from './AutoUpdateModule';
import { HeroLaunchCrestButton } from './HexagonalFrameArt';

export interface PrimaryCtaState {
  label: string;
  onClick: () => void;
  disabled: boolean;
  tone: 'cyan' | 'amber' | 'gold';
}

interface LauncherBottomDockProps {
  activeServer: ServerProfile;
  primaryCta: PrimaryCtaState;
  phase: AutoUpdatePhase;
  progressPct: number;
  statusLine: string;
  onOpenPatchNotes: () => void;
  onOpenChat: () => void;
}

export const LauncherBottomDock: React.FC<LauncherBottomDockProps> = ({
  activeServer,
  primaryCta,
  phase,
  progressPct,
  statusLine,
  onOpenPatchNotes,
  onOpenChat,
}) => {
  const isOnline = !activeServer.config.maintenanceMode;
  const resolvedLinks = resolveServerLinks(activeServer.config, activeServer.discord);

  const portalLinks = [
    {
      id: 'register',
      label: 'Register',
      href: resolvedLinks.registerUrl,
      warmGold: false,
      icon: <UserPlus className="h-3.5 w-3.5 text-[#81C995]" aria-hidden="true" />,
      title: `Create an account on ${activeServer.shortCode} (${resolvedLinks.registerUrl})`,
    },
    {
      id: 'store',
      label: 'Store',
      href: resolvedLinks.storeUrl,
      warmGold: true,
      icon: <ShoppingBag className="h-3.5 w-3.5 text-[#FDD663]" aria-hidden="true" />,
      title: `Open ${activeServer.shortCode} Web Shop (${resolvedLinks.storeUrl})`,
    },
    {
      id: 'rankings',
      label: 'Rankings',
      href: resolvedLinks.rankingsUrl,
      warmGold: true,
      icon: <Trophy className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />,
      title: `View ${activeServer.shortCode} Hall of Fame (${resolvedLinks.rankingsUrl})`,
    },
  ];

  return (
    <div
      data-testid="launcher-bottom-dock"
      className="glow-divider-t flex shrink-0 items-center bg-[#0A0D14]/64 px-3.5 py-2 backdrop-blur-[3px] md:h-[76px]"
    >
      <div className="flex w-full flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-2.5">
        {/* Module 1: Compact Launch & Readiness Pod */}
        <div
          data-testid="dock-launch-pod"
          className="flex items-center gap-2.5 rounded-xl border border-[#8E9099]/22 bg-[#0D1320]/74 p-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.38)] md:shrink-0"
        >
          <HeroLaunchCrestButton
            label={primaryCta.label}
            tone={primaryCta.tone}
            disabled={primaryCta.disabled}
            compact
            onClick={primaryCta.onClick}
            icon={
              primaryCta.tone === 'cyan' ? (
                <HardDriveDownload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : primaryCta.tone === 'amber' ? (
                <RefreshCw
                  className={`h-3.5 w-3.5 shrink-0 ${phase === 'downloading' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              ) : (
                <Play className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
              )
            }
          />

          <div className="min-w-0 flex-1 pr-1 md:w-[154px] md:flex-none">
            <div className="flex items-center justify-between font-mono text-[10px] leading-tight">
              <span className="truncate font-semibold text-[#D6DAE6]" data-testid="dock-launcher-status">
                {statusLine}
              </span>
              <span className="ml-1.5 shrink-0 font-bold tabular-nums text-[#A8C7FA]">
                {progressPct}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Client Readiness Progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPct}
              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1C2232]/85 ring-1 ring-white/5"
            >
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  phase === 'maintenance' || phase === 'error'
                    ? 'bg-[#F28B82]'
                    : phase === 'outdated'
                      ? 'bg-[#FDD663]'
                      : 'bg-gradient-to-r from-[#6EA8FF] to-[#A8C7FA]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between font-mono text-[9px] text-[#8E9099]">
              <span className="truncate">{activeServer.config.serverName}</span>
              <span className="ml-1 shrink-0 uppercase text-[#C4C6D0]">{activeServer.shortCode}</span>
            </div>
          </div>
        </div>

        {/* Module 2: Modular Segmented Portal & Launcher Actions */}
        <nav
          aria-label="Server Web Links & Launcher Quick Actions"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-[#8E9099]/20 bg-[#0D1320]/66 p-1 shadow-[0_2px_10px_rgba(0,0,0,0.32)]"
          data-testid="dock-quick-links"
        >
          <div className="flex items-center gap-1">
            {portalLinks.map((item) => (
              <a
                key={item.id}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                title={item.title}
                data-testid={`dock-link-${item.id}`}
                className={`inline-flex h-[40px] w-[62px] flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 font-display text-[8.5px] font-bold tracking-wider uppercase transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] ${
                  item.warmGold
                    ? 'border-[#C89B42]/45 bg-[#231B0E]/60 text-[#F3DFB6] hover:border-[#FDD663]/75 hover:bg-[#2E2312]/75 hover:text-[#FFF3D1]'
                    : 'border-[#8E9099]/22 bg-[#141A28]/72 text-[#C4C6D0] hover:border-[#A8C7FA]/45 hover:bg-[#1C2538]/82 hover:text-[#E3E2E6]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </a>
            ))}
          </div>

          <span
            aria-hidden="true"
            className="mx-0.5 hidden h-6 w-px bg-white/12 sm:inline-block"
          />

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenPatchNotes}
              data-testid="dock-link-notes"
              className="inline-flex h-[40px] w-[58px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-[#8E9099]/22 bg-[#141A28]/72 px-1.5 font-display text-[8.5px] font-bold tracking-wider uppercase text-[#C4C6D0] transition-all duration-150 hover:border-[#FDD663]/55 hover:bg-[#1C2538]/82 hover:text-[#E3E2E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
            >
              <FileText className="h-3.5 w-3.5 text-[#FDD663]" aria-hidden="true" />
              <span>Notes</span>
            </button>

            <button
              type="button"
              onClick={onOpenChat}
              data-testid="dock-link-chat"
              className="inline-flex h-[40px] w-[58px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-[#8E9099]/22 bg-[#141A28]/72 px-1.5 font-display text-[8.5px] font-bold tracking-wider uppercase text-[#C4C6D0] transition-all duration-150 hover:border-[#A8B7F5]/55 hover:bg-[#1C2538]/82 hover:text-[#E3E2E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[#A8B7F5]" aria-hidden="true" />
              <span>Chat</span>
            </button>
          </div>
        </nav>

        {/* Module 3: Framed Server Status Capsule */}
        <div
          data-testid="dock-status-pod"
          className="flex items-center justify-between gap-2.5 rounded-xl border border-[#8E9099]/22 bg-[#0D1320]/74 px-3 py-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.32)] md:shrink-0 md:justify-end"
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${
              isOnline
                ? 'bg-[#81C995] shadow-[0_0_8px_rgba(129,201,149,0.75)]'
                : 'bg-[#F28B82] shadow-[0_0_8px_rgba(242,139,130,0.75)]'
            }`}
          />
          <div className="flex flex-col text-right font-mono leading-tight">
            <span
              className={`text-[10.5px] font-bold tracking-wider uppercase ${
                isOnline ? 'text-[#81C995]' : 'text-[#F28B82]'
              }`}
            >
              {isOnline ? 'Online' : 'Maint'}
            </span>
            <span className="text-[9px] text-[#9AA0AC] tabular-nums">
              {activeServer.shortCode} · v{activeServer.config.clientVersion}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
