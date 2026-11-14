import React from 'react';
import { Download } from 'lucide-react';
import { ArtisticButtonFlourish } from './launcher/HexagonalFrameArt';

export type ActiveTab = 'launcher' | 'manifest' | 'mainexe' | 'admin';

interface TopBarProps {
  networkName: string;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenExport: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'launcher', label: 'Launcher' },
  { id: 'manifest', label: 'Patch Manifest' },
  { id: 'mainexe', label: 'Main.exe Config' },
  { id: 'admin', label: 'Server Admin' },
];

export const TopBar: React.FC<TopBarProps> = ({
  networkName,
  activeTab,
  onSelectTab,
  onOpenExport,
}) => {
  return (
    <header className="glow-divider-b sticky top-0 z-30 bg-[#010A13]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:gap-8 sm:px-6 sm:py-3.5">
        <button
          type="button"
          onClick={() => onSelectTab('launcher')}
          className="font-display text-sm font-bold tracking-wide text-[#C8AA6E] hover:text-[#F0E6D2] transition-colors whitespace-nowrap truncate sm:text-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C8AA6E]"
        >
          {networkName}
        </button>

        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C8AA6E] ${
                  active
                    ? 'text-[#F0E6D2]'
                    : 'text-[#A09B8C] hover:text-[#F0E6D2]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-gradient-to-r from-[#22E4EC] via-[#0AC8B9] to-[#F5E2AC] shadow-[0_0_8px_rgba(34,228,236,0.5)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenExport}
            aria-label="Export Launcher.exe"
            className="gaming-btn-secondary inline-flex items-center gap-1.5 px-4 py-1.5 font-display text-[11px] font-bold tracking-wider uppercase text-[#F0E6D2] transition-all whitespace-nowrap shrink-0 sm:gap-2 sm:px-5 sm:py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
          >
            <ArtisticButtonFlourish variant="plaque" />
            <Download className="h-3.5 w-3.5 text-[#C8AA6E]" aria-hidden="true" />
            <span className="sm:hidden">Export .exe</span>
            <span className="hidden sm:inline">Export Launcher.exe</span>
          </button>
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav
        aria-label="Mobile Navigation"
        className="flex md:hidden items-center gap-4 overflow-x-auto border-t border-[#1E2837] px-4 py-2"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                active ? 'text-[#C8AA6E] underline underline-offset-4' : 'text-[#A09B8C]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
