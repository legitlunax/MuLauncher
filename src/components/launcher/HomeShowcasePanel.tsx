import React from 'react';
import { CheckCircle2, DownloadCloud, Hexagon, Layers, ShieldAlert, Users } from 'lucide-react';
import { resolveServerHeroImage } from '../../lib/bundledAssets';
import type { ClientInstallRecord, ServerProfile } from '../../lib/types';
import { HexagonalAvatarFrame } from './HexagonalFrameArt';

interface HomeShowcasePanelProps {
  servers: ServerProfile[];
  activeServer: ServerProfile;
  installs: Record<string, ClientInstallRecord>;
  onSelectServer: (serverId: string) => void;
}

export const HomeShowcasePanel: React.FC<HomeShowcasePanelProps> = ({
  servers,
  activeServer,
  installs,
  onSelectServer,
}) => {
  const activeOnlineTotal = activeServer.realms.reduce(
    (sum, r) => sum + (r.online && !activeServer.config.maintenanceMode ? r.playersOnline : 0),
    0
  );
  const activeCapacityTotal = activeServer.realms.reduce((sum, r) => sum + r.maxPlayers, 0);

  const networkOnlineTotal = servers.reduce(
    (netSum, s) =>
      netSum +
      s.realms.reduce(
        (rSum, r) => rSum + (r.online && !s.config.maintenanceMode ? r.playersOnline : 0),
        0
      ),
    0
  );

  return (
    <div
      id="launcher-panel-home"
      role="tabpanel"
      aria-labelledby="launcher-tab-home"
      className="flex h-full flex-col gap-2 p-3"
    >
      {/* Header Row */}
      <div className="flex shrink-0 items-center justify-between gap-2 px-0.5">
        <div className="flex min-w-0 items-center gap-2">
          <Hexagon className="h-3.5 w-3.5 shrink-0 text-[#0AC8B9]" aria-hidden="true" />
          <h1 className="truncate font-display text-xs font-bold tracking-[0.14em] uppercase text-[#F0E6D2]">
            Game Servers &amp; Active Realms
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] text-[#A09B8C]">
          <span className="inline-flex items-center gap-1 text-[#0AC8B9]">
            <Layers className="h-3 w-3" aria-hidden="true" />
            {servers.length} Servers
          </span>
          <span className="text-[#463714]">|</span>
          <span className="inline-flex items-center gap-1 text-emerald-400 tabular-nums">
            <Users className="h-3 w-3" aria-hidden="true" />
            {networkOnlineTotal.toLocaleString()} Online
          </span>
        </div>
      </div>

      {/* Merged Game Servers + Active Realms Cards */}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
        {servers.map((serverItem) => {
          const selected = serverItem.id === activeServer.id;
          const rec = installs[serverItem.id];
          const isInstalled = rec?.installed ?? serverItem.installedByDefault;
          const maint = serverItem.config.maintenanceMode;
          const srvOnline = serverItem.realms.reduce(
            (sum, r) => sum + (r.online && !maint ? r.playersOnline : 0),
            0
          );
          const srvCap = serverItem.realms.reduce((sum, r) => sum + r.maxPlayers, 0);

          return (
            <button
              key={serverItem.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelectServer(serverItem.id)}
              data-testid={`server-select-${serverItem.id}`}
              className={`group relative flex w-full flex-col gap-2 rounded-xl px-3 py-2.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9] ${
                selected
                  ? 'glow-border-card bg-[linear-gradient(135deg,rgba(14,35,68,0.96)_0%,rgba(7,17,34,0.96)_62%,rgba(19,28,44,0.95)_100%)]'
                  : 'glow-border-subtle bg-[#060F20]/85 hover:bg-[#0A1931]/90'
              }`}
            >
              {/* Server Identity & Status Row */}
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <HexagonalAvatarFrame
                    src={resolveServerHeroImage(serverItem)}
                    alt={`${serverItem.config.serverName} Emblem`}
                    size="sm"
                    active={selected}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`truncate font-display text-[12.5px] font-bold tracking-wide ${
                          selected ? 'text-[#F5E2AC]' : 'text-[#F0E6D2]'
                        }`}
                      >
                        {serverItem.config.serverName}
                      </span>
                      <span className="font-mono text-[9.5px] font-bold tracking-wider uppercase text-[#0AC8B9]">
                        [{serverItem.shortCode}]
                      </span>
                    </div>
                    <div className="truncate font-mono text-[9.5px] text-[#A09B8C]">
                      {serverItem.config.seasonLabel} · EXP {serverItem.config.expRate} · Drop{' '}
                      {serverItem.config.dropRate}
                    </div>
                  </div>
                </div>

                {/* Status & Total Players */}
                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold ${
                      maint
                        ? 'text-red-400'
                        : !isInstalled
                          ? 'text-[#22E4EC]'
                          : 'text-emerald-400'
                    }`}
                  >
                    {maint ? (
                      <>
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        Maint
                      </>
                    ) : !isInstalled ? (
                      <>
                        <DownloadCloud className="h-3 w-3" aria-hidden="true" />
                        {serverItem.fullClientZip.displayArchiveSize}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Ready v{serverItem.config.clientVersion}
                      </>
                    )}
                  </span>
                  <span className="font-mono text-[9.5px] tabular-nums text-[#C8AA6E]">
                    {maint
                      ? 'Offline'
                      : `${srvOnline.toLocaleString()} / ${srvCap.toLocaleString()} players`}
                  </span>
                </div>
              </div>

              {/* Embedded Active Realms Grid */}
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {serverItem.realms.map((realm) => {
                  const online = realm.online && !maint;
                  const pct =
                    online && realm.maxPlayers > 0
                      ? Math.min(100, Math.round((realm.playersOnline / realm.maxPlayers) * 100))
                      : 0;

                  return (
                    <div
                      key={realm.id}
                      className={`rounded-lg border px-2 py-1 ${
                        selected
                          ? 'border-[#1E3B5A]/90 bg-[#040B16]/85'
                          : 'border-[#182436] bg-[#040A14]/75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex min-w-0 items-center gap-1 text-[10px] font-semibold text-[#F0E6D2]">
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              online ? 'bg-emerald-400 shadow-[0_0_5px_#34D399]' : 'bg-red-500'
                            }`}
                          />
                          <span className="truncate">{realm.name}</span>
                        </span>
                        <span
                          className={`shrink-0 font-mono text-[9.5px] font-bold tabular-nums ${
                            online ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {online ? `${realm.playersOnline}/${realm.maxPlayers}` : 'Off'}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="shrink-0 font-mono text-[8.5px] uppercase text-[#A09B8C]">
                          {realm.type}
                        </span>
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#0D1A2D]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              online
                                ? 'bg-gradient-to-r from-[#22E4EC] via-[#0AC8B9] to-[#F5E2AC]'
                                : 'bg-red-900/60'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom Row: Clean 3-Column Live Telemetry Strip for Active Server */}
      <div className="glow-border-sm grid shrink-0 grid-cols-1 divide-y divide-[#1E2837] rounded-xl bg-[#071122]/90 px-3 py-1.5 sm:grid-cols-[0.78fr_0.92fr_1.30fr] sm:divide-x sm:divide-y-0">
        <div className="min-w-0 pb-1 sm:pb-0 sm:pr-2.5">
          <div className="text-[9px] font-semibold tracking-wider uppercase text-[#A09B8C]">
            Active Players
          </div>
          <div
            className={`mt-0.5 truncate font-mono text-[11.5px] font-bold tabular-nums ${
              activeServer.config.maintenanceMode ? 'text-red-400' : 'text-emerald-400'
            }`}
          >
            {activeServer.config.maintenanceMode
              ? 'Maintenance'
              : `${activeOnlineTotal.toLocaleString()} / ${activeCapacityTotal.toLocaleString()}`}
          </div>
        </div>

        <div className="min-w-0 py-1 sm:px-2.5 sm:py-0">
          <div className="text-[9px] font-semibold tracking-wider uppercase text-[#A09B8C]">
            Client Build
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] font-bold tracking-tight tabular-nums text-[#F0E6D2]">
            v{activeServer.config.clientVersion}{' '}
            <span className="text-[#C8AA6E]">· {activeServer.shortCode}</span>
          </div>
        </div>

        <div className="min-w-0 pt-1 sm:pl-2.5 sm:pt-0">
          <div className="text-[9px] font-semibold tracking-wider uppercase text-[#A09B8C]">
            ConnectServer
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] font-bold tracking-tight tabular-nums text-[#0AC8B9]">
            {activeServer.config.connectServerHost}:{activeServer.config.connectServerPort}
          </div>
        </div>
      </div>
    </div>
  );
};
