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
        <h2 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#C8AA6E]">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          In-Game Event Schedule
        </h2>
        <div className="divide-y divide-[#1E2837] rounded-xl border border-[#1E2837] bg-[#091428] px-3.5 shadow-[0_6px_18px_rgba(0,0,0,0.35)]">
          {events.map((ev) => {
            const cd = getNextEventCountdown(ev.intervalMinutes, ev.offsetMinutes, nowMs);
            return (
              <div key={ev.id} className="flex items-center justify-between py-2.5 text-[11px]">
                <div>
                  <div className="font-medium text-[#F0E6D2]">{ev.name}</div>
                  <div className="text-[10px] text-[#A09B8C]">{ev.mapName}</div>
                </div>
                <span className="font-mono font-medium tabular-nums text-[#C8AA6E]">
                  {cd.formatted}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <h2 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#C8AA6E]">
          <Server className="h-3.5 w-3.5" aria-hidden="true" />
          Sub-Server Realms
        </h2>
        <div className="space-y-2.5 rounded-xl border border-[#1E2837] bg-[#091428] p-3.5 shadow-[0_6px_18px_rgba(0,0,0,0.35)]">
          {realms.map((realm) => {
            const pct = Math.min(
              100,
              Math.round((realm.playersOnline / Math.max(1, realm.maxPlayers)) * 100)
            );
            const isOnline = realm.online && !maintenanceMode;
            return (
              <div key={realm.id} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#F0E6D2]">
                    {realm.name}
                    <span className="ml-1 text-[#A09B8C]">· {realm.type}</span>
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      isOnline ? 'text-emerald-400' : 'text-red-400'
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
                  className="h-2 w-full overflow-hidden rounded-full bg-[#010A13]"
                >
                  <div
                    className={`h-full rounded-full ${isOnline ? 'bg-gradient-to-r from-[#089B90] to-[#2CF2E1]' : 'bg-red-700'}`}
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
