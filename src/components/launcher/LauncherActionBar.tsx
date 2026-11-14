import React from 'react';
import { FileCog, MessageCircle, RotateCcw, Settings } from 'lucide-react';
import { ArtisticButtonFlourish } from './HexagonalFrameArt';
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
    <div className="glow-divider-b flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-[#0E1E38] to-[#060F1E] px-3 py-2 md:h-[54px] md:flex-nowrap">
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
                className={`art-nav-tab relative shrink-0 whitespace-nowrap px-2.5 py-1.5 font-display text-[11px] font-bold tracking-[0.09em] uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9] ${
                  active
                    ? 'bg-gradient-to-b from-[#173058] to-[#0B1931] text-[#F0E6D2] shadow-[inset_0_1px_0_rgba(245,226,172,0.3)]'
                    : 'text-[#A09B8C] hover:bg-[#0D1E3A]/75 hover:text-[#F0E6D2]'
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-1 bottom-0 flex items-center justify-center"
                  >
                    <span className="h-[2.5px] w-full bg-gradient-to-r from-[#22E4EC] via-[#0AC8B9] to-[#F5E2AC] shadow-[0_0_8px_rgba(34,228,236,0.65)]" />
                    <span className="absolute h-1.5 w-1.5 rotate-45 bg-[#F5E2AC] shadow-[0_0_6px_#22E4EC]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {discordEnabled && discordInviteUrl && (
          <a
            href={discordInviteUrl}
            target="_blank"
            rel="noreferrer"
            title="Join Discord Community"
            aria-label="Join Discord Community"
            className="gaming-btn-discord gaming-btn-gem inline-flex h-[30px] w-[30px] items-center justify-center text-[#9FB2F0] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          >
            <ArtisticButtonFlourish variant="gem" tone="discord" />
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}

        <button
          type="button"
          onClick={onOpenOptions}
          aria-pressed={lolTab === 'config'}
          title="Gaming Configuration & config.ini"
          aria-label="Client Options and config.ini"
          className={`gaming-btn-gem inline-flex h-[30px] w-[30px] items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9] ${
            lolTab === 'config'
              ? 'gaming-btn-cyan text-[#E7FEFC]'
              : 'gaming-btn-secondary text-[#A09B8C] hover:text-[#F0E6D2]'
          }`}
        >
          <ArtisticButtonFlourish variant="gem" tone={lolTab === 'config' ? 'cyan' : 'secondary'} />
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenIni}
          title="Configure launcher.ini"
          aria-label="Configure launcher.ini"
          className="gaming-btn-secondary gaming-btn-gem inline-flex h-[30px] w-[30px] items-center justify-center text-[#A09B8C] hover:text-[#F0E6D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <ArtisticButtonFlourish variant="gem" />
          <FileCog className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onReplaySetup}
          title="Replay First-Time Launcher Setup"
          aria-label="Replay Launcher Setup"
          className="gaming-btn-secondary gaming-btn-gem inline-flex h-[30px] w-[30px] items-center justify-center text-[#A09B8C] hover:text-[#F0E6D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <ArtisticButtonFlourish variant="gem" />
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
