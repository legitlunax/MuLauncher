import React from 'react';
import { FileCog, MessageCircle, RotateCcw, Settings } from 'lucide-react';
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
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#463714] bg-gradient-to-b from-[#0E1E38] to-[#060F1E] px-3.5 py-2 md:h-[54px] md:flex-nowrap">
      <div className="flex min-w-0 flex-wrap items-center gap-4 md:flex-nowrap md:gap-5">
        <MuWingedCrest compact />

        <div
          role="tablist"
          aria-label="Launcher Client Views"
          className="flex flex-wrap items-center gap-x-2 gap-y-1 md:flex-nowrap"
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
                className={`relative shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 font-display text-xs font-bold tracking-[0.1em] uppercase transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9] ${
                  active
                    ? 'bg-[#112442]/80 text-[#F0E6D2] shadow-[inset_0_1px_0_rgba(240,230,210,0.14)]'
                    : 'text-[#A09B8C] hover:bg-[#0D1C34]/60 hover:text-[#F0E6D2]'
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-1.5 -bottom-[6px] h-[2.5px] rounded-full bg-gradient-to-r from-transparent via-[#C8AA6E] to-transparent"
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#4E5D94]/70 bg-gradient-to-b from-[#232D52] to-[#141A33] text-[#8EA1E1] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#8EA1E1] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}

        <button
          type="button"
          onClick={onOpenOptions}
          aria-pressed={lolTab === 'config'}
          title="Gaming Configuration & config.ini"
          aria-label="Client Options and config.ini"
          className={`inline-flex h-8 w-8 items-center justify-center rounded-xl transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9] ${
            lolTab === 'config'
              ? 'border border-[#C8AA6E] bg-gradient-to-b from-[#1A3359] to-[#0D1E38] text-[#F0E6D2] shadow-[inset_0_1px_0_rgba(240,230,210,0.25)]'
              : 'gaming-btn-secondary text-[#A09B8C] hover:text-[#F0E6D2]'
          }`}
        >
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenIni}
          title="Configure launcher.ini"
          aria-label="Configure launcher.ini"
          className="gaming-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-xl text-[#A09B8C] hover:text-[#F0E6D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <FileCog className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onReplaySetup}
          title="Replay First-Time Launcher Setup"
          aria-label="Replay Launcher Setup"
          className="gaming-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-xl text-[#A09B8C] hover:text-[#F0E6D2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
