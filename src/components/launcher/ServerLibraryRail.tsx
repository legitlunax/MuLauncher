import React from 'react';
import {
  ChevronRight,
  ExternalLink,
  Globe,
  Maximize2,
  MessageSquare,
  Newspaper,
  Pencil,
  Shield,
  Swords,
} from 'lucide-react';
import siegeBannerImg from '../../assets/images/mu_siege_banner_1794593915627.jpg';
import { resolveServerHeroImage } from '../../lib/bundledAssets';
import type { CastleSiegeScheduleSummary } from '../../lib/castleSiege';
import { getMuClassAvatar } from '../../lib/muClassAvatars';
import { getMuClassById, type MuClassId } from '../../lib/muClasses';
import { GRAPHICS_PRESET_LABELS, type RootConfigIni } from '../../lib/rootConfigIni';
import type { ChatMessage, ServerProfile } from '../../lib/types';
import { DiscordIcon } from './DiscordIcon';
import { HexagonalAvatarFrame } from './HexagonalFrameArt';

interface ServerLibraryRailProps {
  activeServer: ServerProfile;
  accountId: string;
  characterClassId?: MuClassId;
  rootConfig: RootConfigIni;
  castleSiegeSchedule: CastleSiegeScheduleSummary;
  latestChatMessage?: ChatMessage;
  heroFailed: boolean;
  compactRail?: boolean;
  onHeroError: () => void;
  onEditProfile: () => void;
  onReadMore: () => void;
  onSelectNewsItem?: (newsId: string) => void;
  onSelectHome: () => void;
  onOpenChat: () => void;
  onExpandRail?: () => void;
  onCollapseRail?: () => void;
  websiteUrl: string;
  discordUrl: string;
}

export const ServerLibraryRail: React.FC<ServerLibraryRailProps> = ({
  activeServer,
  accountId,
  characterClassId,
  rootConfig,
  castleSiegeSchedule,
  latestChatMessage,
  heroFailed,
  compactRail = false,
  onHeroError,
  onEditProfile,
  onReadMore,
  onSelectNewsItem,
  onSelectHome,
  onOpenChat,
  onExpandRail,
  onCollapseRail,
  websiteUrl,
  discordUrl,
}) => {
  const displayUser = accountId.trim() || 'DARK_KNIGHT_99';
  const selectedClass = getMuClassById(characterClassId);
  const playerAvatarSrc = getMuClassAvatar(selectedClass.id);
  const heroSrc = resolveServerHeroImage(activeServer);
  const featuredNews = activeServer.news.slice(0, 3);

  if (compactRail) {
    return (
      <aside
        aria-label="Compact Highlights Strip"
        data-testid="rail-compact"
        className="glow-divider-l flex flex-row items-center justify-between bg-[#0A0D14]/56 px-2 py-2 md:w-[64px] md:shrink-0 md:flex-col md:px-0 md:py-2.5"
      >
        <div className="flex items-center gap-2 md:flex-col md:gap-2.5">
          <button
            type="button"
            onClick={onEditProfile}
            data-testid="edit-player-profile-btn"
            aria-label="Edit Player Name and Character Icon"
            title={`${displayUser} (${selectedClass.name}) — Click to change name & icon`}
            className="cursor-pointer rounded-full transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
          >
            <HexagonalAvatarFrame
              src={playerAvatarSrc}
              alt={`${displayUser} — ${selectedClass.name}`}
              size="sm"
              active
            />
          </button>

          {onExpandRail && (
            <button
              type="button"
              onClick={onExpandRail}
              data-testid="expand-rail-btn"
              title="Show Featured News Sidebar"
              aria-label="Expand Sidebar"
              className="gaming-btn-secondary inline-flex h-8 w-8 items-center justify-center text-[#A8C7FA] hover:text-[#E3E2E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onReadMore}
            title={`Featured News · ${activeServer.config.serverName}`}
            aria-label="Open Featured News"
            className="gaming-btn-secondary inline-flex h-9 w-9 items-center justify-center text-[#FDD663] hover:text-[#E3E2E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
          >
            <Newspaper className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onSelectHome}
            title={`Castle Siege (${castleSiegeSchedule.stateLabel}) · ${castleSiegeSchedule.formattedCountdown} · ${castleSiegeSchedule.formattedSchedule}`}
            aria-label="Castle Siege Schedule"
            className="gaming-btn-secondary inline-flex h-9 w-9 items-center justify-center text-[#FDD663] hover:text-[#E3E2E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
          >
            <Swords className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenChat}
            title="Lobby Chat"
            aria-label="Open Lobby Chat"
            className="gaming-btn-secondary inline-flex h-9 w-9 items-center justify-center text-[#A8B7F5] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2 md:flex-col">
          <a
            href={websiteUrl}
            target="_blank"
            rel="noreferrer"
            title={`Server Portal (${websiteUrl})`}
            aria-label="Open Server Portal"
            data-testid="compact-link-portal"
            className="art-chip inline-flex h-8 w-8 items-center justify-center text-[#C4C6D0] hover:text-[#E3E2E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <a
            href={discordUrl}
            target="_blank"
            rel="noreferrer"
            title={`Discord (${discordUrl})`}
            aria-label="Join Discord"
            data-testid="compact-link-discord"
            className="gaming-btn-discord inline-flex h-8 w-8 items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
          >
            <DiscordIcon className="h-4 w-4" />
          </a>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Featured News and Server Highlights"
      data-testid="rail-expanded"
      className="glow-divider-l flex flex-col justify-between bg-[#0B0F19] md:w-[258px] lg:w-[272px] md:shrink-0"
    >
      {/* Top Player / Character Class Profile Header + Optional News Collapse Toggle */}
      <div className="glow-divider-b flex w-full items-center gap-1.5 bg-[#101522] px-2.5 py-2.5">
        <button
          type="button"
          onClick={onEditProfile}
          data-testid="edit-player-profile-btn"
          aria-label="Edit Player Name and Character Icon"
          title="Click to change Player Name and Character Class Icon"
          className="group flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-0.5 text-left transition-colors hover:bg-[#172033]/68 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#A8C7FA]"
        >
          <HexagonalAvatarFrame
            src={playerAvatarSrc}
            alt={`${displayUser} — ${selectedClass.name}`}
            size="md"
            active
          />
          <div className="min-w-0 flex-1">
            <div
              data-testid="player-profile-name"
              className="truncate font-display text-xs font-bold tracking-wide text-[#E3E2E6] group-hover:text-white"
            >
              {displayUser}
            </div>
            <div
              data-testid="player-profile-class"
              className="truncate font-mono text-[10px] text-[#A8C7FA]"
            >
              {selectedClass.name} · {activeServer.shortCode} ·{' '}
              {GRAPHICS_PRESET_LABELS[rootConfig.graphics.GraphicsPreset].split(' ')[0]}
            </div>
          </div>
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#33363F] bg-[#181B20]/80 text-[#9AA0A6] transition-colors group-hover:border-[#A8C7FA] group-hover:text-[#A8C7FA]">
            <Pencil className="h-3 w-3" aria-hidden="true" />
          </span>
        </button>

        {onCollapseRail && (
          <button
            type="button"
            onClick={onCollapseRail}
            data-testid="collapse-rail-btn"
            title="Hide News Sidebar (Compact Strip)"
            aria-label="Collapse Sidebar"
            className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#33363F] bg-[#181B20]/90 text-[#9AA0A6] transition-colors hover:border-[#A8C7FA] hover:text-[#A8C7FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Hero Spotlight + News Feed + Event & Chat Highlights */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5">
        <div className="flex items-center justify-between px-0.5 text-[10px] font-bold tracking-[0.14em] uppercase text-[#C4C6D0]">
          <span className="inline-flex items-center gap-1">
            <Newspaper className="h-3 w-3 text-[#A8C7FA]" aria-hidden="true" />
            Featured &amp; News
          </span>
          <span className="font-mono text-[9.5px] text-[#A8C7FA]">{activeServer.shortCode}</span>
        </div>

        {/* Hero Key-Art Spotlight Card */}
        <div className="glow-border-sm relative flex h-[146px] shrink-0 flex-col justify-end overflow-hidden rounded-xl bg-[#1D2026]/72 p-3">
          {!heroFailed ? (
            <img
              src={heroSrc}
              alt={`${activeServer.config.serverName} Spotlight Artwork`}
              referrerPolicy="no-referrer"
              onError={onHeroError}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-[#1D2026]/75">
              <Shield className="h-10 w-10 text-[#C4C6D0]/35" aria-hidden="true" />
            </div>
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#111318]/90 via-[#111318]/55 to-black/10"
          />
          <div className="relative z-10 space-y-1">
            <div className="truncate text-[9.5px] font-semibold tracking-[0.14em] uppercase text-[#FDD663]">
              {activeServer.config.seasonLabel}
            </div>
            <div className="truncate font-display text-[13px] leading-tight font-bold text-[#E3E2E6]">
              {activeServer.config.serverName}
            </div>
            <div className="pt-0.5">
              <button
                type="button"
                onClick={onReadMore}
                className="gaming-btn-secondary inline-flex items-center gap-1 px-3.5 py-1 font-display text-[9.5px] font-bold tracking-wider uppercase text-[#E3E2E6] hover:text-[#A8C7FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
              >
                <span>Read More</span>
                <ChevronRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Latest News Cards */}
        <div className="space-y-2">
          {featuredNews.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => (onSelectNewsItem ? onSelectNewsItem(item.id) : onReadMore())}
              className="glow-border-subtle block w-full rounded-lg bg-[#0F1420]/48 p-2.5 text-left transition-colors hover:bg-[#182136]/66 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#A8C7FA]"
            >
              <div className="flex items-center justify-between gap-1 font-mono text-[8.5px] font-bold uppercase text-[#A8C7FA]">
                <span className="truncate text-[#FDD663]">{item.category}</span>
                <span className="shrink-0 text-[#C4C6D0]">{item.publishedAt}</span>
              </div>
              <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug font-semibold text-[#E3E2E6]">
                {item.title}
              </div>
              <p className="mt-0.5 line-clamp-2 text-[9.5px] leading-snug text-[#C4C6D0]">
                {item.summary}
              </p>
            </button>
          ))}
        </div>

        {/* Castle Siege & Lobby Chat Quick Cards */}
        <div className="mt-auto grid grid-cols-1 gap-2 pt-0.5">
          <button
            type="button"
            onClick={onSelectHome}
            data-testid="rail-castle-siege-card"
            className="glow-border-sm group relative flex items-center justify-between gap-2 overflow-hidden rounded-lg bg-[#1D2026]/70 px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#A8C7FA]"
          >
            <img
              src={siegeBannerImg}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-28 transition-transform duration-300 group-hover:scale-105"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#111318]/88 via-[#111318]/70 to-[#111318]/45"
            />
            <div className="relative z-10 min-w-0">
              <div className="inline-flex items-center gap-1 font-display text-[10px] font-bold uppercase text-[#E3E2E6]">
                <Swords className="h-3 w-3 shrink-0 text-[#FDD663]" aria-hidden="true" />
                <span>Castle Siege · S{castleSiegeSchedule.stateCode}</span>
              </div>
              <div className="truncate font-mono text-[9.5px] font-semibold tabular-nums text-[#FDD663]">
                {castleSiegeSchedule.enabled
                  ? `${castleSiegeSchedule.stateLabel} · ${castleSiegeSchedule.formattedCountdown}`
                  : 'Disabled'}
              </div>
              {castleSiegeSchedule.enabled && (
                <div className="truncate font-mono text-[8.5px] text-[#C4C6D0]">
                  {castleSiegeSchedule.formattedSchedule}
                </div>
              )}
            </div>
            <ChevronRight className="relative z-10 h-3.5 w-3.5 shrink-0 text-[#C4C6D0]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenChat}
            className="glow-border-subtle flex items-center justify-between gap-2 rounded-lg bg-[#0F1420]/48 px-3 py-2 text-left transition-colors hover:bg-[#182136]/66 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#A8C7FA]"
          >
            <div className="flex min-w-0 items-center gap-2">
              {latestChatMessage && (
                <img
                  src={getMuClassAvatar(
                    latestChatMessage.characterClassId,
                    latestChatMessage.characterClass,
                    latestChatMessage.author
                  )}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="h-6 w-6 shrink-0 rounded-full border border-[#44474F] object-cover"
                />
              )}
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1 font-display text-[10px] font-bold uppercase text-[#A8B7F5]">
                  <MessageSquare className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Lobby Chat
                </div>
                <div className="truncate font-mono text-[9.5px] text-[#C4C6D0]">
                  {latestChatMessage
                    ? `${latestChatMessage.author}: ${latestChatMessage.text}`
                    : `${activeServer.discord.channelName} · Live`}
                </div>
              </div>
            </div>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#C4C6D0]" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Footer Links */}
      <div className="glow-divider-t hidden shrink-0 items-center justify-between gap-2 bg-[#0A0D14]/60 px-2.5 py-2 text-[10px] md:flex">
        <a
          href={websiteUrl}
          target="_blank"
          rel="noreferrer"
          title={`Open Server Portal (${websiteUrl})`}
          data-testid="rail-link-portal"
          className="art-chip inline-flex flex-1 items-center justify-center gap-1 px-2 py-1 font-display text-[9.5px] font-bold tracking-wider uppercase text-[#C4C6D0] hover:text-[#E3E2E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
        >
          Portal <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
        <a
          href={discordUrl}
          target="_blank"
          rel="noreferrer"
          title={`Join Discord (${discordUrl})`}
          data-testid="rail-link-discord"
          className="art-chip inline-flex flex-1 items-center justify-center gap-1.5 px-2 py-1 font-display text-[9.5px] font-bold tracking-wider uppercase text-[#A8B7F5] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
        >
          <DiscordIcon className="h-3.5 w-3.5 shrink-0" />
          <span>Discord</span>
          <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
        </a>
      </div>
    </aside>
  );
};
