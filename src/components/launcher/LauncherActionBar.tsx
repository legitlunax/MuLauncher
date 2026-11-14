import React from 'react';
import { FileCog, MessageCircle, RotateCcw, Settings } from 'lucide-react';
import { MuWingedCrest } from './MuWingedCrest';

export type LolClientTab = 'home' | 'news' | 'events' | 'chat';

interface LauncherActionBarProps {
  lolTab: LolClientTab;
  discordEnabled: boolean;
  discordInviteUrl: string;
  onSelectLolTab: (tab: LolClientTab) => void;
  onOpenOptions: () => void;
  onOpenIni: () => void;
  onReplaySetup: () => void;
}

const LOL_TABS: Array<{ id: LolClientTab; label: string }> = [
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
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#463714] bg-gradient-to-b from-[#0C192E] to-[#060F1E] px-3.5 py-2 md:h-[54px] md:flex-nowrap">
      <div className="flex min-w-0 flex-wrap items-center gap-4 md:flex-nowrap md:gap-5">
        <MuWingedCrest compact />

        <div
          role="tablist"
          aria-label="Launcher Client Views"
          className="flex flex-wrap items-center gap-x-4 gap-y-1 md:flex-nowrap"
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
                tabIndex={active ? 0 : -1}
                onClick={() => onSelectLolTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`relative shrink-0 whitespace-nowrap px-1 py-1.5 font-display text-xs font-bold tracking-[0.1em] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9] ${
                  active
                    ? 'text-[#F0E6D2]'
                    : 'text-[#A09B8C] hover:text-[#F0E6D2]'
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[9px] h-[2px] bg-gradient-to-r from-transparent via-[#C8AA6E] to-transparent"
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
            title="Join Discord Community"
            aria-label="Join Discord Community"
            className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[#4E5D94]/60 bg-[#1B223B]/80 text-[#8EA1E1] transition-colors hover:border-[#8EA1E1] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}

        <button
          type="button"
          onClick={onOpenOptions}
          title="Client Options & config.ini"
          aria-label="Client Options and config.ini"
          className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[#1E2837] bg-[#010A13]/80 text-[#A09B8C] transition-colors hover:border-[#C8AA6E] hover:text-[#F0E6D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenIni}
          title="Configure launcher.ini"
          aria-label="Configure launcher.ini"
          className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[#1E2837] bg-[#010A13]/80 text-[#A09B8C] transition-colors hover:border-[#C8AA6E] hover:text-[#F0E6D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <FileCog className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onReplaySetup}
          title="Replay First-Time Launcher Setup"
          aria-label="Replay Launcher Setup"
          className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[#1E2837] bg-[#010A13]/80 text-[#A09B8C] transition-colors hover:border-[#C8AA6E] hover:text-[#F0E6D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
