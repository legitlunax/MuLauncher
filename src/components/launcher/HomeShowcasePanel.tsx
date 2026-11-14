import React from 'react';
import { Archive, ChevronRight, MessageSquare, Shield, Swords } from 'lucide-react';
import classEmblemImg from '../../assets/images/mu_class_emblem_1794593915292.jpg';
import siegeBannerImg from '../../assets/images/mu_siege_banner_1794593915627.jpg';
import { resolveServerHeroImage } from '../../lib/bundledAssets';
import type { ChatMessage, ServerProfile } from '../../lib/types';

interface HomeShowcasePanelProps {
  server: ServerProfile;
  isInstalled: boolean;
  isInstallingZip: boolean;
  castleSiegeTimer: string;
  latestChatMessage?: ChatMessage;
  heroFailed: boolean;
  onHeroError: () => void;
  onReadMore: () => void;
  onOpenEvents: () => void;
  onOpenChat: () => void;
  onInstallZip: () => void;
}

export const HomeShowcasePanel: React.FC<HomeShowcasePanelProps> = ({
  server,
  isInstalled,
  isInstallingZip,
  castleSiegeTimer,
  latestChatMessage,
  heroFailed,
  onHeroError,
  onReadMore,
  onOpenEvents,
  onOpenChat,
  onInstallZip,
}) => {
  const headlineParts = server.config.serverName.toUpperCase();
  const topNews = server.news[0];
  const heroSrc = resolveServerHeroImage(server);

  return (
    <div
      id="launcher-panel-home"
      role="tabpanel"
      aria-labelledby="launcher-tab-home"
      className="grid h-full grid-cols-1 gap-3 p-3.5 sm:grid-cols-12"
    >
      {/* Left Major Featured Hero Banner */}
      <div className="relative flex min-h-[240px] flex-col justify-end overflow-hidden rounded-xl border border-[#785A28] bg-[#040B16] shadow-[0_12px_28px_rgba(0,0,0,0.55)] sm:col-span-7 md:min-h-0">
        {!heroFailed ? (
          <img
            src={heroSrc}
            alt={`${server.config.serverName} Key Artwork`}
            referrerPolicy="no-referrer"
            onError={onHeroError}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#091428] to-[#010A13]">
            <Shield className="h-14 w-14 text-[#C8AA6E]/35" aria-hidden="true" />
          </div>
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#010A13] via-[#010A13]/45 to-black/15"
        />

        {/* Subtle Inner Corner Gold Trim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1.5 rounded-lg border border-[#C8AA6E]/25"
        />

        <div className="relative z-10 flex flex-col items-start gap-2.5 p-4">
          <div className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[#C8AA6E]">
            {server.config.seasonLabel}
          </div>
          <h1 className="font-display text-xl leading-tight font-bold tracking-wide text-[#F0E6D2] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] sm:text-2xl">
            {headlineParts}
          </h1>
          {topNews && (
            <p className="line-clamp-2 text-[11px] leading-relaxed text-[#D1D5DB]">
              {topNews.title}
            </p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onReadMore}
              className="gaming-btn-secondary inline-flex items-center gap-1 rounded-xl border-[#C8AA6E]/80 px-3.5 py-1.5 font-display text-[11px] font-bold tracking-wider uppercase text-[#F0E6D2] hover:text-[#C8AA6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
            >
              Read More
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            </button>
            {!isInstalled && (
              <button
                type="button"
                disabled={isInstallingZip}
                onClick={onInstallZip}
                className="gaming-btn-cyan inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-display text-[11px] font-bold tracking-wider uppercase text-[#0AC8B9] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F0E6D2]"
              >
                <Archive className="h-3 w-3" aria-hidden="true" />
                {isInstallingZip
                  ? 'Installing...'
                  : `Install .zip (${server.fullClientZip.displayArchiveSize})`}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right Column: 3 Stacked Gaming Promo / Feature Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:col-span-5 sm:grid-rows-3">
        {/* Card 1: EXP & Drop Weekend */}
        <button
          type="button"
          onClick={onOpenEvents}
          className="group relative flex flex-col justify-end overflow-hidden rounded-xl border border-[#785A28]/80 bg-[#091428] p-3 text-left shadow-[0_6px_18px_rgba(0,0,0,0.4)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#C8AA6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <img
            src={classEmblemImg}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover opacity-50 transition-transform duration-300 group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#010A13]/95 via-[#010A13]/70 to-transparent"
          />
          <div className="relative z-10">
            <div className="font-mono text-[10px] font-bold tracking-wider uppercase text-[#0AC8B9]">
              EXP {server.config.expRate} · Drop {server.config.dropRate}
            </div>
            <div className="mt-0.5 font-display text-xs font-bold tracking-wide uppercase text-[#F0E6D2]">
              Server Rates &amp; Bonuses
            </div>
          </div>
        </button>

        {/* Card 2: Castle Siege Championship */}
        <button
          type="button"
          onClick={onOpenEvents}
          className="group relative flex flex-col justify-end overflow-hidden rounded-xl border border-[#785A28]/80 bg-[#091428] p-3 text-left shadow-[0_6px_18px_rgba(0,0,0,0.4)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#C8AA6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <img
            src={siegeBannerImg}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover opacity-50 transition-transform duration-300 group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#010A13]/95 via-[#010A13]/70 to-transparent"
          />
          <div className="relative z-10 flex items-end justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#C8AA6E]">
                <Swords className="h-3 w-3" aria-hidden="true" />
                Next Siege: {castleSiegeTimer}
              </div>
              <div className="mt-0.5 font-display text-xs font-bold tracking-wide uppercase text-[#F0E6D2]">
                Castle Siege Championship
              </div>
            </div>
          </div>
        </button>

        {/* Card 3: Game Chat & Discord Live Channel */}
        <button
          type="button"
          onClick={onOpenChat}
          className="group relative flex flex-col justify-end overflow-hidden rounded-xl border border-[#785A28]/80 bg-[#091428] p-3 text-left shadow-[0_6px_18px_rgba(0,0,0,0.4)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#8EA1E1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <img
            src={heroSrc}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover opacity-40 transition-transform duration-300 group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#010A13]/95 via-[#010A13]/75 to-transparent"
          />
          <div className="relative z-10">
            <div className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#8EA1E1]">
              <MessageSquare className="h-3 w-3" aria-hidden="true" />
              <span className="truncate max-w-[180px]">
                {latestChatMessage
                  ? `${latestChatMessage.author}: ${latestChatMessage.text}`
                  : `${server.discord.channelName} · Live Chat`}
              </span>
            </div>
            <div className="mt-0.5 font-display text-xs font-bold tracking-wide uppercase text-[#F0E6D2]">
              Game Chat &amp; Discord
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
