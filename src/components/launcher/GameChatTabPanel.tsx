import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCheck,
  ExternalLink,
  MessageSquare,
  RotateCcw,
  Send,
} from 'lucide-react';
import {
  filterChatByChannel,
  formatChatTime,
  MAX_CHAT_MESSAGES,
  MAX_CHAT_TEXT_LENGTH,
} from '../../lib/chatEngine';
import { resolveServerLinks } from '../../lib/launcherIni';
import { getMuClassAvatar } from '../../lib/muClassAvatars';
import { getMuClassById, type MuClassId, resolveMuClassId } from '../../lib/muClasses';
import type { ChatChannel, ChatMessage, DiscordConfig, ServerProfile } from '../../lib/types';
import { DiscordIcon } from './DiscordIcon';

interface GameChatTabPanelProps {
  server: ServerProfile;
  messages: ChatMessage[];
  discord: Omit<DiscordConfig, 'webhookUrl'> | DiscordConfig;
  defaultAuthor: string;
  selectedClassId: MuClassId;
  sending: boolean;
  syncOnline: boolean;
  chatError: string;
  discordNotice: string;
  onOpenProfilePicker: () => void;
  onSendMessage: (
    author: string,
    channel: ChatChannel,
    text: string,
    characterClassId: MuClassId
  ) => Promise<boolean>;
  onRetryMessage?: (message: ChatMessage) => void;
}

const CHANNEL_FILTERS: Array<'All' | ChatChannel> = ['All', 'Global', 'Trade', 'Guild', 'Discord'];
const COMPOSER_CHANNELS: ChatChannel[] = ['Global', 'Trade', 'Guild'];

export const GameChatTabPanel: React.FC<GameChatTabPanelProps> = ({
  server,
  messages,
  discord,
  defaultAuthor,
  selectedClassId,
  sending,
  syncOnline,
  chatError,
  discordNotice,
  onOpenProfilePicker,
  onSendMessage,
  onRetryMessage,
}) => {
  const [channelFilter, setChannelFilter] = useState<'All' | ChatChannel>('All');
  const [composerChannel, setComposerChannel] = useState<ChatChannel>('Global');
  const [author, setAuthor] = useState(defaultAuthor.trim() || 'DARK_KNIGHT_99');
  const [text, setText] = useState('');
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const selectedClass = getMuClassById(selectedClassId);
  const composerAvatar = getMuClassAvatar(selectedClass.id);

  useEffect(() => {
    if (defaultAuthor.trim()) {
      setAuthor(defaultAuthor.trim());
    }
  }, [defaultAuthor]);

  const visibleMessages = useMemo(
    () => filterChatByChannel(messages, channelFilter),
    [messages, channelFilter]
  );

  const latestMsgKey = visibleMessages[visibleMessages.length - 1]?.id ?? '';
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [visibleMessages.length, latestMsgKey, server.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    const draft = text;
    setText('');
    const ok = await onSendMessage(author, composerChannel, draft, selectedClass.id);
    if (!ok && author.trim().length < 2) {
      setText(draft);
    }
  };

  return (
    <div
      id="launcher-panel-chat"
      role="tabpanel"
      aria-labelledby="launcher-tab-chat"
      data-testid="game-chat-panel"
      className="flex h-full flex-col justify-between p-3.5"
    >
      {/* Top Chat Filter, 1s Auto-Sync Pill & Discord Community Strip */}
      <div className="glow-divider-b flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <div className="flex flex-wrap items-center gap-1">
          {CHANNEL_FILTERS.map((ch) => {
            const active = channelFilter === ch;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                aria-pressed={active}
                className={`art-chip relative px-3 py-1 font-display text-[10.5px] font-bold tracking-wider uppercase whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA] ${
                  active ? 'art-chip-active text-[#D3E3FD]' : 'text-[#C4C6D0] hover:text-[#E3E2E6]'
                }`}
              >
                {ch}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-[11px]">
          <span
            data-testid="chat-sync-indicator"
            data-sync-online={syncOnline ? 'true' : 'false'}
            title={
              syncOnline
                ? 'Auto-updating chat history from WebServer every 1 second'
                : 'WebServer unreachable — retrying every 1 second'
            }
            className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold ${
              syncOnline ? 'text-[#81C995]' : 'text-[#F28B82]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                syncOnline ? 'animate-pulse bg-[#81C995]' : 'bg-[#F28B82]'
              }`}
            />
            <span>{syncOnline ? 'Live · 1s sync' : 'WebServer offline · 1s retry'}</span>
          </span>
          <span className="font-mono tabular-nums text-[#C4C6D0]">
            Last {Math.min(messages.length, MAX_CHAT_MESSAGES)}/{MAX_CHAT_MESSAGES}
          </span>
          {discord.enabled && (discord.inviteUrl || server.config.discordUrl) && (
            <a
              href={resolveServerLinks(server.config, discord).discordUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-[#A8B7F5] hover:text-[#C7D2FE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
            >
              <DiscordIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{discord.channelName}</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {/* Scrollable 30-Message Game Chat Feed with WhatsApp-Style WebServer Verification */}
      <div
        aria-live="polite"
        aria-label="Game Chat Message History"
        data-testid="game-chat-feed"
        className="glow-border-sm my-2.5 min-h-0 flex-1 space-y-1.5 overflow-y-auto rounded-xl bg-[#0B0F18]/50 p-3"
      >
        {visibleMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center text-xs text-[#C4C6D0]">
            <MessageSquare className="mb-2 h-5 w-5 text-[#44474F]" aria-hidden="true" />
            <p>No messages in {channelFilter} chat yet. Say hello to {server.shortCode}!</p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const msgClassId = resolveMuClassId(msg.characterClassId, msg.characterClass, msg.author);
            const msgClass = getMuClassById(msgClassId);
            const msgAvatar = getMuClassAvatar(msgClassId);
            const deliveryStatus =
              msg.deliveryStatus ?? (msg.verifiedByServer ? 'verified' : 'sending');
            const isVerified = deliveryStatus === 'verified' || msg.verifiedByServer === true;
            const isFailed = deliveryStatus === 'failed';
            const authorColor =
              msg.role === 'gm'
                ? 'text-[#FDD663]'
                : msg.role === 'discord'
                  ? 'text-[#A8B7F5]'
                  : msg.role === 'guild'
                    ? 'text-[#81C995]'
                    : 'text-[#A8C7FA]';
            const channelColor =
              msg.channel === 'Discord'
                ? 'text-[#A8B7F5]'
                : msg.channel === 'Trade'
                  ? 'text-[#FDD663]'
                  : msg.channel === 'Guild'
                    ? 'text-[#81C995]'
                    : 'text-[#C4C6D0]';

            return (
              <div
                key={msg.id}
                data-testid="chat-message-row"
                data-class-id={msgClass.id}
                data-delivery-status={isVerified ? 'verified' : deliveryStatus}
                className={`flex items-center gap-2 rounded-lg px-2 py-1 text-xs leading-relaxed transition-colors ${
                  isFailed
                    ? 'border border-[#F28B82]/35 bg-[#3A1619]/35'
                    : 'hover:bg-[#141A29]/55'
                }`}
              >
                <div
                  title={`${msg.author} (${msgClass.name})`}
                  className="relative h-6 w-6 shrink-0 rounded-full border border-[#44474F] bg-[#0E1320]/70"
                >
                  <img
                    src={msgAvatar}
                    alt={`${msgClass.name} icon`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full rounded-full object-cover"
                  />
                  {msg.role === 'discord' && (
                    <span
                      title="Discord Bridge"
                      className="absolute -right-0.5 -bottom-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-[#5865F2] text-white ring-1 ring-[#181B20]"
                    >
                      <DiscordIcon className="h-2 w-2" />
                    </span>
                  )}
                </div>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#8E9099]">
                  {formatChatTime(msg.timestamp)}
                </span>
                <span className={`shrink-0 font-mono text-[10px] font-semibold ${channelColor}`}>
                  [{msg.channel}]
                </span>
                <span
                  title={msgClass.name}
                  className="hidden shrink-0 rounded bg-[#272B33] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#C4C6D0] sm:inline-block"
                >
                  {msgClass.shortTag}
                </span>
                <span className={`shrink-0 font-semibold ${authorColor}`}>{msg.author}:</span>
                <span className="min-w-0 flex-1 break-words text-[#E3E2E6]">{msg.text}</span>

                {/* WhatsApp-style WebServer delivery verification indicator */}
                <span
                  data-testid="chat-delivery-badge"
                  data-status={isVerified ? 'verified' : deliveryStatus}
                  className="ml-auto inline-flex shrink-0 items-center gap-1"
                >
                  {isVerified ? (
                    <span
                      title="Verified on WebServer · Visible to everyone"
                      aria-label="Verified on WebServer"
                      className="inline-flex items-center text-[#53BDEB]"
                    >
                      <CheckCheck className="h-3.5 w-3.5 stroke-[2.4]" aria-hidden="true" />
                    </span>
                  ) : isFailed ? (
                    <span className="inline-flex items-center gap-1">
                      <span
                        title="Not sent through WebServer · Only visible locally"
                        aria-label="Not delivered to WebServer"
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[#F28B82]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="hidden sm:inline">Local only</span>
                      </span>
                      {onRetryMessage && (
                        <button
                          type="button"
                          onClick={() => onRetryMessage(msg)}
                          data-testid={`chat-retry-${msg.id}`}
                          aria-label={`Retry sending message from ${msg.author}`}
                          className="inline-flex items-center gap-1 rounded border border-[#F28B82]/40 bg-[#4A1C20]/60 px-1.5 py-0.5 text-[10px] font-semibold text-[#F8D7DA] hover:bg-[#5F2329]"
                        >
                          <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      )}
                    </span>
                  ) : (
                    <span
                      title="Sending to WebServer..."
                      aria-label="Sending to WebServer"
                      className="inline-flex items-center text-[#8E9099]"
                    >
                      <Check className="h-3.5 w-3.5 stroke-[2.2]" aria-hidden="true" />
                    </span>
                  )}
                </span>
              </div>
            );
          })
        )}
        <div ref={feedEndRef} />
      </div>

      {/* Feedback Banner (Validation or Discord Relay) */}
      {(chatError || discordNotice) && (
        <div
          role={chatError ? 'alert' : 'status'}
          className={`mb-2 text-[11px] ${chatError ? 'text-[#F28B82]' : 'text-[#A8B7F5]'}`}
        >
          {chatError || discordNotice}
        </div>
      )}

      {/* Composer Form */}
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <button
          type="button"
          onClick={onOpenProfilePicker}
          data-testid="chat-choose-icon-btn"
          aria-label="Choose Character Icon"
          title={`Class Icon: ${selectedClass.name} — Click to change icon & name`}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#44474F] bg-[#0F1420]/60 pr-2.5 pl-1 transition-colors hover:border-[#A8C7FA] hover:bg-[#172033]/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
        >
          <img
            src={composerAvatar}
            alt={selectedClass.name}
            referrerPolicy="no-referrer"
            className="h-7 w-7 rounded-full border border-[#A8C7FA] object-cover"
          />
          <span className="font-mono text-[10px] font-semibold text-[#D3E3FD]">
            {selectedClass.shortTag}
          </span>
        </button>

        <label htmlFor="chat-channel-select" className="sr-only">
          Chat Channel
        </label>
        <select
          id="chat-channel-select"
          value={composerChannel}
          onChange={(e) => setComposerChannel(e.target.value as ChatChannel)}
          className="glow-border-input rounded-xl px-2.5 py-2 text-[11px] font-medium text-[#E3E2E6]"
        >
          {COMPOSER_CHANNELS.map((ch) => (
            <option key={ch} value={ch}>
              {ch}
            </option>
          ))}
        </select>

        <label htmlFor="chat-author-input" className="sr-only">
          Character Name
        </label>
        <input
          id="chat-author-input"
          type="text"
          maxLength={24}
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder="Character"
          className="glow-border-input w-28 shrink-0 rounded-xl px-3 py-2 text-[11px] text-[#E3E2E6] placeholder:text-[#8E9099]"
        />

        <label htmlFor="chat-message-input" className="sr-only">
          Game Chat Message
        </label>
        <input
          id="chat-message-input"
          type="text"
          maxLength={MAX_CHAT_TEXT_LENGTH}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Message ${server.shortCode}${discord.enabled && discord.bridgeChatToDiscord ? ` (synced to ${discord.channelName})` : ''}...`}
          className="glow-border-input min-w-0 flex-1 rounded-xl px-3 py-2 text-xs text-[#E3E2E6] placeholder:text-[#8E9099]"
        />

        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="gaming-btn-gold inline-flex shrink-0 items-center gap-1.5 px-5 py-2 font-display text-xs font-bold tracking-wider uppercase text-[#062E6F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{sending ? 'Sending' : 'Send'}</span>
        </button>
      </form>
    </div>
  );
};
