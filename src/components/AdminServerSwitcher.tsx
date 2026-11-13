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
      className="flex flex-wrap items-center gap-1.5 rounded-sm border border-[#1E2837] bg-[#091428] p-1"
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
            className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              active
                ? 'bg-[#C8AA6E] text-[#010A13] font-semibold'
                : 'text-[#A09B8C] hover:text-[#F0E6D2]'
            }`}
          >
            {srv.shortCode} · {srv.config.serverName}
          </button>
        );
      })}
    </div>
  );
};
