import React from 'react';
import { FileCog, RotateCcw, Settings } from 'lucide-react';
import { ArtisticButtonFlourish } from './HexagonalFrameArt';
import { DiscordIcon } from './DiscordIcon';
import { MuWingedCrest } from './MuWingedCrest';

export type LolClientTab = 'home' | 'news' | 'events' | 'chat' | 'config';

interface LauncherActionBarProps {
  lolTab: LolClientTab;
  discordEnabled: boolean;
  discordInviteUrl: string;
  onSelectLolTab: (tab: LolClientTab) => void;
  onOpenOptions: () => void;
  onOpenIni: () => void;
  onReplaySetup: () => void;
}

const LOL_TABS: Array<{ id: Exclude<LolClientTab, 'config'>; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'news', label: 'News' },
  { id: 'events', label: 'Events' },
  { id: 'chat', label: 'Chat' },
];

export const LauncherActionBar: React.FC<LauncherActionBarProps> = ({
  lolTab,
  discordEnabled,
  discordInviteUrl,
  onSelectLolTab,
  onOpenOptions,
  onOpenIni,
  onReplaySetup,
}) => {
  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onSelectLolTab(LOL_TABS[(idx + 1) % LOL_TABS.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onSelectLolTab(LOL_TABS[(idx - 1 + LOL_TABS.length) % LOL_TABS.length].id);
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSelectLolTab(LOL_TABS[0].id);
    } else if (e.key === 'End') {
      e.preventDefault();
      onSelectLolTab(LOL_TABS[LOL_TABS.length - 1].id);
    }
  };

  return (
    <div className="glow-divider-b flex flex-wrap items-center justify-between gap-2 bg-[#181B20] px-3 py-2 md:h-[54px] md:flex-nowrap">
      <div className="flex min-w-0 flex-wrap items-center gap-2.5 md:flex-nowrap md:gap-3">
        <MuWingedCrest compact />

        <div
          role="tablist"
          aria-label="Launcher Client Views"
          className="flex flex-wrap items-center gap-x-1 gap-y-1 md:flex-nowrap"
        >
          {LOL_TABS.map((tab, idx) => {
            const active = lolTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`launcher-tab-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={active}
                aria-controls={`launcher-panel-${tab.id}`}
                tabIndex={active || (lolTab === 'config' && idx === 0) ? 0 : -1}
                onClick={() => onSelectLolTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`art-nav-tab relative shrink-0 whitespace-nowrap px-3 py-1.5 font-display text-[11px] font-bold tracking-[0.08em] uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] ${
                  active
                    ? 'bg-[#272B33] text-[#A8C7FA]'
                    : 'text-[#C4C6D0] hover:bg-[#232730] hover:text-[#E3E2E6]'
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-2 bottom-0 h-[2.5px] rounded-t-full bg-[#A8C7FA]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {discordEnabled && discordInviteUrl && (
          <a
            href={discordInviteUrl}
            target="_blank"
            rel="noreferrer"
            title={`Join Discord Community (${discordInviteUrl})`}
            aria-label="Join Discord Community"
            data-testid="topbar-link-discord"
            className="gaming-btn-discord inline-flex h-[30px] w-[30px] items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
          >
            <DiscordIcon className="h-4 w-4" />
          </a>
        )}

        <button
          type="button"
          onClick={onOpenOptions}
          aria-pressed={lolTab === 'config'}
          title="Gaming Configuration & config.ini"
          aria-label="Client Options and config.ini"
          className={`inline-flex h-[30px] w-[30px] items-center justify-center rounded-[10px] border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] ${
            lolTab === 'config'
              ? 'border-[#A8C7FA] bg-[#0842A0] text-[#D3E3FD]'
              : 'gaming-btn-secondary text-[#C4C6D0] hover:text-[#E3E2E6]'
          }`}
        >
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenIni}
          title="Configure launcher.ini"
          aria-label="Configure launcher.ini"
          className="gaming-btn-secondary inline-flex h-[30px] w-[30px] items-center justify-center text-[#C4C6D0] hover:text-[#E3E2E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
        >
          <FileCog className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onReplaySetup}
          title="Replay First-Time Launcher Setup"
          aria-label="Replay Launcher Setup"
          className="gaming-btn-secondary inline-flex h-[30px] w-[30px] items-center justify-center text-[#C4C6D0] hover:text-[#E3E2E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
