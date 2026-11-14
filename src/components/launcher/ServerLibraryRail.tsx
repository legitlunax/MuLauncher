import React from 'react';
import { ChevronRight, ExternalLink, MessageSquare, Newspaper, Shield, Swords } from 'lucide-react';
import classEmblemImg from '../../assets/images/mu_class_emblem_1794593915292.jpg';
import siegeBannerImg from '../../assets/images/mu_siege_banner_1794593915627.jpg';
import { resolveServerHeroImage } from '../../lib/bundledAssets';
import { GRAPHICS_PRESET_LABELS, type RootConfigIni } from '../../lib/rootConfigIni';
import type { ChatMessage, ServerProfile } from '../../lib/types';
import { ArtisticButtonFlourish, HexagonalAvatarFrame } from './HexagonalFrameArt';

interface ServerLibraryRailProps {
  activeServer: ServerProfile;
  accountId: string;
  rootConfig: RootConfigIni;
  castleSiegeTimer: string;
  latestChatMessage?: ChatMessage;
  heroFailed: boolean;
  onHeroError: () => void;
  onReadMore: () => void;
  onOpenEvents: () => void;
  onOpenChat: () => void;
  websiteUrl: string;
  discordUrl: string;
}

export const ServerLibraryRail: React.FC<ServerLibraryRailProps> = ({
  activeServer,
  accountId,
  rootConfig,
  castleSiegeTimer,
  latestChatMessage,
  heroFailed,
  onHeroError,
  onReadMore,
  onOpenEvents,
  onOpenChat,
  websiteUrl,
  discordUrl,
}) => {
  const displayUser = accountId.trim() || 'DARK_KNIGHT_99';
  const heroSrc = resolveServerHeroImage(activeServer);
  const featuredNews = activeServer.news.slice(0, 2);

  return (
    <aside
      aria-label="Featured News and Server Highlights"
      className="glow-divider-l flex flex-col justify-between bg-[#071122] md:w-[216px] md:shrink-0"
    >
      {/* Top Commander / Profile Header */}
      <div className="glow-divider-b flex items-center gap-2.5 bg-gradient-to-b from-[#0E203C] to-[#081326] px-2.5 py-2">
        <HexagonalAvatarFrame
          src={classEmblemImg}
          alt="Player Class Emblem"
          size="md"
          active
        />
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-xs font-bold tracking-wide text-[#F0E6D2]">
            {displayUser}
          </div>
          <div className="truncate font-mono text-[10px] text-[#0AC8B9]">
            {activeServer.shortCode} ·{' '}
            {GRAPHICS_PRESET_LABELS[rootConfig.graphics.GraphicsPreset].split(' ')[0]}
          </div>
        </div>
      </div>

      {/* Exchanged Content: Hero Spotlight + News Feed + Event & Chat Highlights */}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
        <div className="flex items-center justify-between px-0.5 text-[9.5px] font-bold tracking-[0.14em] uppercase text-[#C8AA6E]">
          <span className="inline-flex items-center gap-1">
            <Newspaper className="h-3 w-3 text-[#0AC8B9]" aria-hidden="true" />
            Featured &amp; News
          </span>
          <span className="font-mono text-[9px] text-[#0AC8B9]">{activeServer.shortCode}</span>
        </div>

        {/* Hero Key-Art Spotlight Card */}
        <div className="glow-border-card relative flex h-[132px] shrink-0 flex-col justify-end overflow-hidden rounded-xl bg-[#040B16] p-2.5">
          {!heroFailed ? (
            <img
              src={heroSrc}
              alt={`${activeServer.config.serverName} Spotlight Artwork`}
              referrerPolicy="no-referrer"
              onError={onHeroError}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#091428] to-[#010A13]">
              <Shield className="h-10 w-10 text-[#C8AA6E]/35" aria-hidden="true" />
            </div>
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#010A13] via-[#010A13]/65 to-black/15"
          />
          <div className="relative z-10 space-y-1">
            <div className="truncate text-[9px] font-semibold tracking-[0.14em] uppercase text-[#C8AA6E]">
              {activeServer.config.seasonLabel}
            </div>
            <div className="truncate font-display text-[12px] leading-tight font-bold text-[#F0E6D2]">
              {activeServer.config.serverName}
            </div>
            <div className="pt-0.5">
              <button
                type="button"
                onClick={onReadMore}
                className="gaming-btn-secondary inline-flex items-center gap-1 px-4 py-1 font-display text-[9.5px] font-bold tracking-wider uppercase text-[#F0E6D2] hover:text-[#C8AA6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
              >
                <ArtisticButtonFlourish variant="plaque" />
                <span>Read More</span>
                <ChevronRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Latest News Cards */}
        <div className="space-y-1.5">
          {featuredNews.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={onReadMore}
              className="glow-border-subtle block w-full rounded-lg bg-[#060F20]/85 p-2 text-left transition-colors hover:bg-[#0B192E] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0AC8B9]"
            >
              <div className="flex items-center justify-between gap-1 font-mono text-[8.5px] font-bold uppercase text-[#0AC8B9]">
                <span className="truncate text-[#C8AA6E]">{item.category}</span>
                <span className="shrink-0 text-[#A09B8C]">{item.publishedAt}</span>
              </div>
              <div className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug font-semibold text-[#F0E6D2]">
                {item.title}
              </div>
              <p className="mt-0.5 line-clamp-2 text-[9.5px] leading-snug text-[#A09B8C]">
                {item.summary}
              </p>
            </button>
          ))}
        </div>

        {/* Castle Siege & Lobby Chat Quick Cards */}
        <div className="mt-auto grid grid-cols-1 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={onOpenEvents}
            className="glow-border-sm group relative flex items-center justify-between gap-2 overflow-hidden rounded-lg bg-[#091428] px-2.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0AC8B9]"
          >
            <img
              src={siegeBannerImg}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-30 transition-transform duration-300 group-hover:scale-105"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#010A13]/95 via-[#010A13]/80 to-[#010A13]/55"
            />
            <div className="relative z-10 min-w-0">
              <div className="inline-flex items-center gap-1 font-display text-[10px] font-bold uppercase text-[#F0E6D2]">
                <Swords className="h-3 w-3 shrink-0 text-[#C8AA6E]" aria-hidden="true" />
                Castle Siege
              </div>
              <div className="truncate font-mono text-[9.5px] tabular-nums text-[#C8AA6E]">
                Next: {castleSiegeTimer}
              </div>
            </div>
            <ChevronRight className="relative z-10 h-3.5 w-3.5 shrink-0 text-[#A09B8C]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenChat}
            className="glow-border-subtle flex items-center justify-between gap-2 rounded-lg bg-[#071326] px-2.5 py-1.5 text-left transition-colors hover:bg-[#0D1E3A] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0AC8B9]"
          >
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 font-display text-[10px] font-bold uppercase text-[#8EA1E1]">
                <MessageSquare className="h-3 w-3 shrink-0" aria-hidden="true" />
                Lobby Chat
              </div>
              <div className="truncate font-mono text-[9px] text-[#A09B8C]">
                {latestChatMessage
                  ? `${latestChatMessage.author}: ${latestChatMessage.text}`
                  : `${activeServer.discord.channelName} · Live`}
              </div>
            </div>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#A09B8C]" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Footer Links */}
      <div className="glow-divider-t hidden shrink-0 items-center justify-between gap-2 bg-[#050D1A] px-2.5 py-2 text-[10px] md:flex">
        <a
          href={websiteUrl}
          target="_blank"
          rel="noreferrer"
          className="art-chip inline-flex flex-1 items-center justify-center gap-1 px-2 py-1 font-display text-[9.5px] font-bold tracking-wider uppercase text-[#A09B8C] hover:text-[#C8AA6E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          Portal <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
        <a
          href={discordUrl}
          target="_blank"
          rel="noreferrer"
          className="art-chip inline-flex flex-1 items-center justify-center gap-1 px-2 py-1 font-display text-[9.5px] font-bold tracking-wider uppercase text-[#8EA1E1] hover:text-[#C7D2FE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          Discord <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
      </div>
    </aside>
  );
};
