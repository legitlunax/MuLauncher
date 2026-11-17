import React from 'react';
import { CheckCircle2, CircleDot, DownloadCloud, Layers, ShieldAlert, Swords, Users } from 'lucide-react';
import { resolveServerHeroImage } from '../../lib/bundledAssets';
import type { CastleSiegeScheduleSummary } from '../../lib/castleSiege';
import { resolveServerColorTheme } from '../../lib/serverColors';
import type { ClientInstallRecord, ServerLiveStatus, ServerProfile } from '../../lib/types';
import { HexagonalAvatarFrame } from './HexagonalFrameArt';

interface HomeShowcasePanelProps {
  servers: ServerProfile[];
  activeServer: ServerProfile;
  installs: Record<string, ClientInstallRecord>;
  castleSiegeSchedule: CastleSiegeScheduleSummary;
  liveStatus?: ServerLiveStatus | null;
  onSelectServer: (serverId: string) => void;
}

export const HomeShowcasePanel: React.FC<HomeShowcasePanelProps> = ({
  servers,
  activeServer,
  installs,
  castleSiegeSchedule,
  liveStatus,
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
          <CircleDot className="h-3.5 w-3.5 shrink-0 text-[#A8C7FA]" aria-hidden="true" />
          <h1 className="truncate font-display text-xs font-bold tracking-[0.14em] uppercase text-[#E3E2E6]">
            Game Servers &amp; Active Realms
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] text-[#C4C6D0]">
          <span className="inline-flex items-center gap-1 text-[#A8C7FA]">
            <Layers className="h-3 w-3" aria-hidden="true" />
            {servers.length} Servers
          </span>
          <span className="text-[#44474F]">|</span>
          <span className="inline-flex items-center gap-1 text-[#81C995] tabular-nums">
            <Users className="h-3 w-3" aria-hidden="true" />
            {networkOnlineTotal.toLocaleString()} Online
          </span>
        </div>
      </div>

      {/* Merged Game Servers + Active Realms Cards */}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
        {servers.map((serverItem, idx) => {
          const selected = serverItem.id === activeServer.id;
          const rec = installs[serverItem.id];
          const isInstalled = rec?.installed ?? serverItem.installedByDefault;
          const maint = serverItem.config.maintenanceMode;
          const srvOnline = serverItem.realms.reduce(
            (sum, r) => sum + (r.online && !maint ? r.playersOnline : 0),
            0
          );
          const srvCap = serverItem.realms.reduce((sum, r) => sum + r.maxPlayers, 0);

          const cardTheme = resolveServerColorTheme(serverItem.cardColor, idx);
          const cardColorStyle = {
            '--srv-border': selected ? cardTheme.borderSelected : cardTheme.borderIdle,
            '--srv-border-hover': selected ? cardTheme.borderSelected : cardTheme.borderHover,
            '--srv-fill': selected ? cardTheme.fillSelected : cardTheme.fillIdle,
            '--srv-fill-hover': selected ? cardTheme.fillSelected : cardTheme.fillHover,
            boxShadow: selected ? cardTheme.selectedGlow : undefined,
          } as React.CSSProperties;

          return (
            <button
              key={serverItem.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelectServer(serverItem.id)}
              data-testid={`server-select-${serverItem.id}`}
              data-server-color={cardTheme.id}
              style={cardColorStyle}
              className={`group relative flex w-full flex-col gap-2 rounded-xl px-3 py-2.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] bg-[var(--srv-fill)] hover:bg-[var(--srv-fill-hover)] border-[color:var(--srv-border)] hover:border-[color:var(--srv-border-hover)] ${
                selected ? 'border-[1.5px]' : 'border'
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
                          selected ? 'text-[#D3E3FD]' : 'text-[#E3E2E6]'
                        }`}
                      >
                        {serverItem.config.serverName}
                      </span>
                      <span className="font-mono text-[9.5px] font-bold tracking-wider uppercase text-[#A8C7FA]">
                        [{serverItem.shortCode}]
                      </span>
                    </div>
                    <div className="truncate font-mono text-[9.5px] text-[#C4C6D0]">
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
                        ? 'text-[#F28B82]'
                        : !isInstalled
                          ? 'text-[#A8C7FA]'
                          : 'text-[#81C995]'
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
                  <span className="font-mono text-[9.5px] tabular-nums text-[#FDD663]">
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
                          ? 'border-white/15 bg-[#080B12]/52'
                          : 'border-white/10 bg-[#080B12]/46'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex min-w-0 items-center gap-1 text-[10px] font-semibold text-[#E3E2E6]">
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              online ? 'bg-[#81C995]' : 'bg-[#F28B82]'
                            }`}
                          />
                          <span className="truncate">{realm.name}</span>
                        </span>
                        <span
                          className={`shrink-0 font-mono text-[9.5px] font-bold tabular-nums ${
                            online ? 'text-[#81C995]' : 'text-[#F28B82]'
                          }`}
                        >
                          {online ? `${realm.playersOnline}/${realm.maxPlayers}` : 'Off'}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="shrink-0 font-mono text-[8.5px] uppercase text-[#C4C6D0]">
                          {realm.type}
                        </span>
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#1C2334]/75">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              online ? 'bg-[#A8C7FA]' : 'bg-[#F28B82]/50'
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

      {/* Bottom Row: Clean 4-Column Live Telemetry & Castle Siege Strip */}
      <div className="glow-border-sm grid shrink-0 grid-cols-1 divide-y divide-white/10 rounded-xl bg-[#0A0D14]/56 px-3 py-1.5 backdrop-blur-[2px] sm:grid-cols-[0.72fr_0.82fr_1.06fr_1.15fr] sm:divide-x sm:divide-y-0">
        <div className="min-w-0 pb-1 sm:pb-0 sm:pr-2.5">
          <div className="text-[9px] font-semibold tracking-wider uppercase text-[#C4C6D0]">
            Active Players
          </div>
          <div
            className={`mt-0.5 truncate font-mono text-[11.5px] font-bold tabular-nums ${
              activeServer.config.maintenanceMode ? 'text-[#F28B82]' : 'text-[#81C995]'
            }`}
          >
            {activeServer.config.maintenanceMode
              ? 'Maintenance'
              : `${activeOnlineTotal.toLocaleString()} / ${activeCapacityTotal.toLocaleString()}`}
          </div>
        </div>

        <div className="min-w-0 py-1 sm:px-2.5 sm:py-0">
          <div className="text-[9px] font-semibold tracking-wider uppercase text-[#C4C6D0]">
            Client Build
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] font-bold tracking-tight tabular-nums text-[#E3E2E6]">
            v{activeServer.config.clientVersion}{' '}
            <span className="text-[#FDD663]">· {activeServer.shortCode}</span>
          </div>
        </div>

        <div className="min-w-0 py-1 sm:px-2.5 sm:py-0" data-testid="home-connectserver-telemetry">
          <div className="flex items-center justify-between gap-1 text-[9px] font-semibold tracking-wider uppercase text-[#C4C6D0]">
            <span>ConnectServer</span>
            {liveStatus && liveStatus.serverId === activeServer.id && (
              <span
                className={`inline-flex items-center gap-1 font-mono text-[8.5px] ${
                  liveStatus.maintenanceMode
                    ? 'text-[#FDD663]'
                    : liveStatus.connectServer.online
                      ? 'text-[#81C995]'
                      : 'text-[#F28B82]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    liveStatus.maintenanceMode
                      ? 'bg-[#FDD663]'
                      : liveStatus.connectServer.online
                        ? 'bg-[#81C995]'
                        : 'bg-[#F28B82]'
                  }`}
                />
                {liveStatus.maintenanceMode
                  ? 'Maint'
                  : liveStatus.connectServer.online
                    ? `Online ${liveStatus.connectServer.latencyMs ?? 1}ms`
                    : 'Offline'}
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate font-mono text-[11px] font-bold tracking-tight tabular-nums text-[#A8C7FA]">
            {activeServer.config.connectServerHost}:{activeServer.config.connectServerPort}
          </div>
        </div>

        <div
          data-testid="home-castle-siege-telemetry"
          className="min-w-0 pt-1 sm:pl-2.5 sm:pt-0"
          title={`${castleSiegeSchedule.stateLabel} — ${castleSiegeSchedule.formattedSchedule}`}
        >
          <div className="flex items-center gap-1 text-[9px] font-semibold tracking-wider uppercase text-[#FDD663]">
            <Swords className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Castle Siege · {castleSiegeSchedule.stateLabel}</span>
          </div>
          <div
            className={`mt-0.5 truncate font-mono text-[11px] font-bold tracking-tight tabular-nums ${
              !castleSiegeSchedule.enabled
                ? 'text-[#9AA0A6]'
                : castleSiegeSchedule.isLive
                  ? 'text-[#81C995]'
                  : 'text-[#FDD663]'
            }`}
          >
            {castleSiegeSchedule.enabled
              ? `${castleSiegeSchedule.formattedCountdown} · ${castleSiegeSchedule.formattedSchedule}`
              : 'Disabled'}
          </div>
        </div>
      </div>
    </div>
  );
};
