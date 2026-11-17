import React from 'react';
import { resolveServerColorTheme } from '../lib/serverColors';
import type { ServerProfile } from '../lib/types';

interface AdminServerSwitcherProps {
  servers: ServerProfile[];
  selectedServerId: string;
  onSelect: (serverId: string) => void;
}

export const AdminServerSwitcher: React.FC<AdminServerSwitcherProps> = ({
  servers,
  selectedServerId,
  onSelect,
}) => {
  return (
    <div
      role="tablist"
      aria-label="Select MuOnline Server Profile"
      className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#44474F] bg-[#181B20] p-1"
    >
      {servers.map((srv, idx) => {
        const active = srv.id === selectedServerId;
        const theme = resolveServerColorTheme(srv.cardColor, idx);
        return (
          <button
            key={srv.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(srv.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              active
                ? 'border-[#A8C7FA] bg-[#0842A0] text-[#D3E3FD] font-semibold'
                : 'border-transparent text-[#C4C6D0] hover:bg-[#272B33] hover:text-[#E3E2E6]'
            }`}
          >
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: theme.swatchHex }}
            />
            {srv.shortCode} · {srv.config.serverName}
          </button>
        );
      })}
    </div>
  );
};
