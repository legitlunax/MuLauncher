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

  const quickLinks = [
    {
      id: 'register',
      label: 'Register',
      href: resolvedLinks.registerUrl,
      icon: <UserPlus className="h-3.5 w-3.5 text-[#81C995]" aria-hidden="true" />,
      title: `Create an account on ${activeServer.shortCode} (${resolvedLinks.registerUrl})`,
    },
    {
      id: 'store',
      label: 'Store',
      href: resolvedLinks.storeUrl,
      icon: <ShoppingBag className="h-3.5 w-3.5 text-[#FDD663]" aria-hidden="true" />,
      title: `Open ${activeServer.shortCode} Web Shop (${resolvedLinks.storeUrl})`,
    },
    {
      id: 'rankings',
      label: 'Rankings',
      href: resolvedLinks.rankingsUrl,
      icon: <Trophy className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />,
      title: `View ${activeServer.shortCode} Hall of Fame (${resolvedLinks.rankingsUrl})`,
    },
  ];

  return (
    <div className="glow-divider-t flex shrink-0 items-center bg-[#0A0D14]/60 px-4 py-2 backdrop-blur-[2px] md:h-[92px]">
      <div className="flex w-full flex-col gap-2.5 md:flex-row md:items-center md:justify-between md:gap-3">
        {/* Bottom-Left Anchor: Primary Play/Install Button + Quick Realm Portal Links */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex flex-col items-stretch gap-1 md:w-[236px] md:shrink-0">
            <HeroLaunchCrestButton
              label={primaryCta.label}
              tone={primaryCta.tone}
              disabled={primaryCta.disabled}
              onClick={primaryCta.onClick}
              icon={
                primaryCta.tone === 'cyan' ? (
                  <HardDriveDownload className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : primaryCta.tone === 'amber' ? (
                  <RefreshCw
                    className={`h-4 w-4 shrink-0 ${phase === 'downloading' ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                ) : (
                  <Play className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
                )
              }
            />

            <div className="w-full space-y-0.5 px-1">
              <div className="flex items-center justify-between font-mono text-[10px] leading-tight text-[#C4C6D0]">
                <span className="truncate" data-testid="dock-launcher-status">
                  {statusLine}
                </span>
                <span className="ml-1.5 shrink-0 tabular-nums text-[#A8C7FA]">{progressPct}%</span>
              </div>
              <div
                role="progressbar"
                aria-label="Client Readiness Progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPct}
                className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C2232]/72"
              >
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    phase === 'maintenance' || phase === 'error'
                      ? 'bg-[#F28B82]'
                      : phase === 'outdated'
                        ? 'bg-[#FDD663]'
                        : 'bg-[#A8C7FA]'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          <nav
            aria-label="Server Web Links & Launcher Quick Actions"
            className="flex flex-wrap items-center gap-1.5"
            data-testid="dock-quick-links"
          >
            {quickLinks.map((item) => {
              const warmGold = item.id === 'store' || item.id === 'rankings';
              return (
                <a
                  key={item.id}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={item.title}
                  data-testid={`dock-link-${item.id}`}
                  className={`gaming-btn-secondary inline-flex w-[68px] flex-col items-center justify-center gap-0.5 px-2 py-1.5 font-display text-[9px] font-bold tracking-wider uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] ${
                    warmGold
                      ? 'border-[#C89B42]/50 bg-[#231B0E]/54 text-[#F3DFB6] hover:border-[#FDD663]/75 hover:text-[#FFF3D1]'
                      : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </a>
              );
            })}

            <button
              type="button"
              onClick={onOpenPatchNotes}
              data-testid="dock-link-notes"
              className="gaming-btn-secondary inline-flex w-[68px] flex-col items-center justify-center gap-0.5 px-2 py-1.5 font-display text-[9px] font-bold tracking-wider uppercase text-[#C4C6D0] hover:text-[#E3E2E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
            >
              <FileText className="h-3.5 w-3.5 text-[#FDD663]" aria-hidden="true" />
              <span>Notes</span>
            </button>

            <button
              type="button"
              onClick={onOpenChat}
              data-testid="dock-link-chat"
              className="gaming-btn-secondary inline-flex w-[68px] flex-col items-center justify-center gap-0.5 px-2 py-1.5 font-display text-[9px] font-bold tracking-wider uppercase text-[#C4C6D0] hover:text-[#E3E2E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[#A8B7F5]" aria-hidden="true" />
              <span>Chat</span>
            </button>
          </nav>
        </div>

        {/* Right Side: Server Online / Maintenance Status */}
        <div className="flex items-center justify-end md:shrink-0">
          <div className="shrink-0 pl-1 text-right font-mono text-[10px] font-semibold uppercase">
            <span className={isOnline ? 'text-[#81C995]' : 'text-[#F28B82]'}>
              {isOnline ? 'Online' : 'Maint'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
