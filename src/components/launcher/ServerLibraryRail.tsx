import React from 'react';
import { ExternalLink, Layers } from 'lucide-react';
import classEmblemImg from '../../assets/images/mu_class_emblem_1794593915292.jpg';
import { diffClientManifest } from '../../lib/crc32';
import { GRAPHICS_PRESET_LABELS, type RootConfigIni } from '../../lib/rootConfigIni';
import type {
  ClientInstallRecord,
  LocalFileMap,
  ServerProfile,
  ServerRealm,
} from '../../lib/types';

interface ServerLibraryRailProps {
  servers: ServerProfile[];
  activeServer: ServerProfile;
  installs: Record<string, ClientInstallRecord>;
  filesByServer: Record<string, LocalFileMap>;
  accountId: string;
  rootConfig: RootConfigIni;
  realms: ServerRealm[];
  websiteUrl: string;
  discordUrl: string;
  onSelectServer: (serverId: string) => void;
}

export const ServerLibraryRail: React.FC<ServerLibraryRailProps> = ({
  servers,
  activeServer,
  installs,
  filesByServer,
  accountId,
  rootConfig,
  realms,
  websiteUrl,
  discordUrl,
  onSelectServer,
}) => {
  const displayUser = accountId.trim() || 'DARK_KNIGHT_99';

  return (
    <aside
      aria-label="Game Servers and Realms"
      className="flex flex-col justify-between border-t border-[#463714] bg-[#071122] md:w-[216px] md:shrink-0 md:border-t-0 md:border-l"
    >
      {/* Top Commander / Profile Header (LoL Social Rail Top Card) */}
      <div className="flex items-center gap-2.5 border-b border-[#1E2837] bg-gradient-to-b from-[#0C1D36] to-[#081326] px-3 py-2.5">
        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border-2 border-[#C8AA6E] shadow-md">
          <img
            src={classEmblemImg}
            alt="Player Class Emblem"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-xs font-bold tracking-wide text-[#F0E6D2]">
            {displayUser}
          </div>
          <div className="truncate font-mono text-[10px] text-[#0AC8B9]">
            {activeServer.shortCode} · {GRAPHICS_PRESET_LABELS[rootConfig.graphics.GraphicsPreset].split(' ')[0]}
          </div>
        </div>
      </div>

      {/* Scrollable Server Library + Realms List */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#1E2837] bg-[#050D1A] px-3 py-1.5 text-[10px] font-bold tracking-[0.14em] uppercase text-[#C8AA6E]">
          <span>Game Servers ({servers.length})</span>
          <Layers className="h-3 w-3 text-[#A09B8C]" aria-hidden="true" />
        </div>

        <div className="flex overflow-x-auto md:block md:divide-y md:divide-[#1E2837]/70">
          {servers.map((serverItem) => {
            const selected = serverItem.id === activeServer.id;
            const rec = installs[serverItem.id];
            const isInstalled = rec?.installed ?? serverItem.installedByDefault;
            const srvLocal = filesByServer[serverItem.id] ?? {};
            const srvDiff = diffClientManifest(serverItem.patches, srvLocal);

            return (
              <button
                key={serverItem.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectServer(serverItem.id)}
                data-testid={`server-select-${serverItem.id}`}
                className={`relative flex min-w-[170px] shrink-0 items-center gap-2.5 px-3 py-2.5 text-left transition-colors md:w-full md:min-w-0 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0AC8B9] ${
                  selected
                    ? 'bg-[#0E223F] text-[#F0E6D2]'
                    : 'text-[#A09B8C] hover:bg-[#0B192E] hover:text-[#F0E6D2]'
                }`}
              >
                {selected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-[3px] bg-[#C8AA6E]"
                  />
                )}
                <div className="h-8 w-8 shrink-0 overflow-hidden rounded-full border border-[#785A28]">
                  <img
                    src={serverItem.heroImageUrl}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-display text-[11px] font-bold text-[#F0E6D2]">
                      {serverItem.shortCode}
                    </span>
                    <span
                      className={`font-mono text-[10px] whitespace-nowrap ${
                        !isInstalled
                          ? 'text-[#0AC8B9]'
                          : !srvDiff.isUpToDate
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                      }`}
                    >
                      {!isInstalled
                        ? serverItem.fullClientZip.displayArchiveSize
                        : !srvDiff.isUpToDate
                          ? `Upd ${srvDiff.pendingDownloads.length}`
                          : `v${serverItem.config.clientVersion}`}
                    </span>
                  </div>
                  <div className="truncate text-[10px] text-[#A09B8C]">
                    {serverItem.config.serverName}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Realms Section (LoL Friends List Style) */}
        <div className="hidden border-t border-[#1E2837] md:block">
          <div className="border-b border-[#1E2837] bg-[#050D1A] px-3 py-1.5 text-[10px] font-bold tracking-[0.14em] uppercase text-[#C8AA6E]">
            Active Realms ({realms.length})
          </div>
          <div className="divide-y divide-[#1E2837]/60">
            {realms.map((r) => {
              const online = r.online && !activeServer.config.maintenanceMode;
              return (
                <div key={r.id} className="flex items-center justify-between px-3 py-2 text-[11px]">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[#F0E6D2]">{r.name}</div>
                    <div className="truncate text-[10px] text-[#A09B8C]">{r.type}</div>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[10px] tabular-nums ${
                      online ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {online ? `${r.playersOnline}/${r.maxPlayers}` : 'Offline'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer Links */}
      <div className="hidden shrink-0 items-center justify-between border-t border-[#1E2837] bg-[#050D1A] px-3 py-2 text-[10px] md:flex">
        <a
          href={websiteUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[#A09B8C] hover:text-[#C8AA6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          Portal <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
        <a
          href={discordUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[#A09B8C] hover:text-[#C8AA6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          Discord <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
      </div>
    </aside>
  );
};
