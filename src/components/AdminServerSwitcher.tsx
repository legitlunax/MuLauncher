import React from 'react';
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
      {servers.map((srv) => {
        const active = srv.id === selectedServerId;
        return (
          <button
            key={srv.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(srv.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              active
                ? 'border-[#A8C7FA] bg-[#0842A0] text-[#D3E3FD] font-semibold'
                : 'border-transparent text-[#C4C6D0] hover:bg-[#272B33] hover:text-[#E3E2E6]'
            }`}
          >
            {srv.shortCode} · {srv.config.serverName}
          </button>
        );
      })}
    </div>
  );
};
