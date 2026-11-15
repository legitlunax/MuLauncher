import React from 'react';
import { Clock, Server } from 'lucide-react';
import { getNextEventCountdown } from '../../lib/mainExeEngine';
import type { EventScheduleItem, ServerRealm } from '../../lib/types';

interface RealmsEventsTabPanelProps {
  events: EventScheduleItem[];
  realms: ServerRealm[];
  maintenanceMode: boolean;
  nowMs: number;
}

export const RealmsEventsTabPanel: React.FC<RealmsEventsTabPanelProps> = ({
  events,
  realms,
  maintenanceMode,
  nowMs,
}) => {
  return (
    <div
      id="launcher-panel-events"
      role="tabpanel"
      aria-labelledby="launcher-tab-events"
      className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2"
    >
      <div>
        <h2 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A8C7FA]">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          In-Game Event Schedule
        </h2>
        <div className="glow-border-sm divide-y divide-[#2F333C] rounded-xl bg-[#1D2026] px-3.5">
          {events.map((ev) => {
            const cd = getNextEventCountdown(ev.intervalMinutes, ev.offsetMinutes, nowMs);
            return (
              <div key={ev.id} className="flex items-center justify-between py-2.5 text-[11px]">
                <div>
                  <div className="font-medium text-[#E3E2E6]">{ev.name}</div>
                  <div className="text-[10px] text-[#C4C6D0]">{ev.mapName}</div>
                </div>
                <span className="font-mono font-medium tabular-nums text-[#FDD663]">
                  {cd.formatted}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <h2 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A8C7FA]">
          <Server className="h-3.5 w-3.5" aria-hidden="true" />
          Sub-Server Realms
        </h2>
        <div className="glow-border-sm space-y-2.5 rounded-xl bg-[#1D2026] p-3.5">
          {realms.map((realm) => {
            const pct = Math.min(
              100,
              Math.round((realm.playersOnline / Math.max(1, realm.maxPlayers)) * 100)
            );
            const isOnline = realm.online && !maintenanceMode;
            return (
              <div key={realm.id} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#E3E2E6]">
                    {realm.name}
                    <span className="ml-1 text-[#C4C6D0]">· {realm.type}</span>
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      isOnline ? 'text-[#81C995]' : 'text-[#F28B82]'
                    }`}
                  >
                    {isOnline ? `${realm.playersOnline}/${realm.maxPlayers}` : 'Offline'}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${realm.name} capacity`}
                  aria-valuemin={0}
                  aria-valuemax={realm.maxPlayers}
                  aria-valuenow={isOnline ? realm.playersOnline : 0}
                  className="h-2 w-full overflow-hidden rounded-full bg-[#2B303A]"
                >
                  <div
                    className={`h-full rounded-full ${isOnline ? 'bg-[#A8C7FA]' : 'bg-[#F28B82]/50'}`}
                    style={{ width: `${isOnline ? pct : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
