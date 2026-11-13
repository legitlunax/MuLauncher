import React from 'react';
import { AlertTriangle, Shield } from 'lucide-react';
import type { ServerProfile } from '../../lib/types';

interface ServerSplashBannerProps {
  server: ServerProfile;
  imageFailed: boolean;
  onImageError: () => void;
  totalOnlinePlayers: number;
}

export const ServerSplashBanner: React.FC<ServerSplashBannerProps> = ({
  server,
  imageFailed,
  onImageError,
  totalOnlinePlayers,
}) => {
  return (
    <>
      <div className="relative h-36 w-full shrink-0 overflow-hidden border-b border-[#1E2837] md:h-[154px]">
        {!imageFailed ? (
          <img
            src={server.heroImageUrl}
            alt={`${server.config.serverName} Key Artwork`}
            referrerPolicy="no-referrer"
            onError={onImageError}
            className="h-full w-full object-cover object-center"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#091428] to-[#010A13]">
            <Shield className="h-12 w-12 text-[#C8AA6E]/35" aria-hidden="true" />
          </div>
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#010A13] via-[#010A13]/55 to-black/20"
        />

        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-bold tracking-wide text-[#F0E6D2] sm:text-xl">
              {server.config.serverName}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#D1D5DB]">
              <span>{server.config.seasonLabel}</span>
              <span aria-hidden="true" className="text-[#463714]">
                ·
              </span>
              <span>EXP {server.config.expRate}</span>
              <span aria-hidden="true" className="text-[#463714]">
                ·
              </span>
              <span>Drop {server.config.dropRate}</span>
              <span aria-hidden="true" className="text-[#463714]">
                ·
              </span>
              <span className="font-mono text-[#C8AA6E]">v{server.config.clientVersion}</span>
            </div>
          </div>

          <div className="shrink-0 font-mono text-[11px] tabular-nums text-[#0AC8B9]">
            {server.config.maintenanceMode ? 'Maintenance Mode' : `${totalOnlinePlayers} Online`}
          </div>
        </div>
      </div>

      {server.config.maintenanceMode && (
        <div
          role="alert"
          className="flex shrink-0 items-start gap-2.5 border-b border-red-900/50 bg-red-950/40 px-4 py-2 text-[11px] text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
          <span>{server.config.maintenanceMessage}</span>
        </div>
      )}
    </>
  );
};
