import React from 'react';
import { Download, Lock } from 'lucide-react';
import { ArtisticButtonFlourish } from './launcher/HexagonalFrameArt';

export type ActiveTab = 'launcher' | 'manifest' | 'mainexe' | 'admin';

interface TopBarProps {
  networkName: string;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenExport: () => void;
  onLockWebServer?: () => void;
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
  onLockWebServer,
}) => {
  return (
    <header className="glow-divider-b sticky top-0 z-30 bg-[#181B20]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:gap-8 sm:px-6 sm:py-3.5">
        <button
          type="button"
          onClick={() => onSelectTab('launcher')}
          className="flex items-center gap-2.5 font-display text-sm font-bold tracking-wide text-[#E3E2E6] hover:text-[#A8C7FA] transition-colors whitespace-nowrap truncate sm:text-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A8C7FA]"
        >
          <img
            src="/assets/aistudio/Caballero_Alado_del_Emblema_ZENDA_MU_eceffcc0.png"
            alt="Zenda MU Emblem"
            className="h-8 w-8 shrink-0 object-contain"
          />
          <span>{networkName}</span>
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
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A8C7FA] ${
                  active
                    ? 'text-[#A8C7FA]'
                    : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2.5px] rounded-t-full bg-[#A8C7FA]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenExport}
            aria-label="Export Launcher.exe"
            className="gaming-btn-secondary inline-flex items-center gap-1.5 px-4 py-1.5 font-display text-[11px] font-bold tracking-wider uppercase text-[#E3E2E6] transition-all whitespace-nowrap shrink-0 sm:gap-2 sm:px-5 sm:py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
          >
            <Download className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
            <span className="sm:hidden">Export .exe</span>
            <span className="hidden sm:inline">Export Launcher.exe</span>
          </button>
          {onLockWebServer && (
            <button
              type="button"
              onClick={onLockWebServer}
              aria-label="Lock WebServer"
              title="Lock WebServer session"
              className="gaming-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 font-display text-[11px] font-bold tracking-wider uppercase text-[#C4C6D0] hover:text-[#FDD663] transition-all whitespace-nowrap shrink-0 sm:py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
            >
              <Lock className="h-3.5 w-3.5 text-[#FDD663]" aria-hidden="true" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav
        aria-label="Mobile Navigation"
        className="flex md:hidden items-center gap-4 overflow-x-auto border-t border-[#2F333C] px-4 py-2"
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
                active ? 'text-[#A8C7FA] underline underline-offset-4' : 'text-[#C4C6D0]'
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
