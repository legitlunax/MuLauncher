import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, MessageSquare, Send } from 'lucide-react';
import {
  filterChatByChannel,
  formatChatTime,
  MAX_CHAT_MESSAGES,
  MAX_CHAT_TEXT_LENGTH,
} from '../../lib/chatEngine';
import type { ChatChannel, ChatMessage, DiscordConfig, ServerProfile } from '../../lib/types';

interface GameChatTabPanelProps {
  server: ServerProfile;
  messages: ChatMessage[];
  discord: Omit<DiscordConfig, 'webhookUrl'> | DiscordConfig;
  defaultAuthor: string;
  sending: boolean;
  chatError: string;
  discordNotice: string;
  onSendMessage: (author: string, channel: ChatChannel, text: string) => Promise<boolean>;
}

const CHANNEL_FILTERS: Array<'All' | ChatChannel> = ['All', 'Global', 'Trade', 'Guild', 'Discord'];
const COMPOSER_CHANNELS: ChatChannel[] = ['Global', 'Trade', 'Guild'];

export const GameChatTabPanel: React.FC<GameChatTabPanelProps> = ({
  server,
  messages,
  discord,
  defaultAuthor,
  sending,
  chatError,
  discordNotice,
  onSendMessage,
}) => {
  const [channelFilter, setChannelFilter] = useState<'All' | ChatChannel>('All');
  const [composerChannel, setComposerChannel] = useState<ChatChannel>('Global');
  const [author, setAuthor] = useState(defaultAuthor.trim() || 'DarkKnight99');
  const [text, setText] = useState('');
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (defaultAuthor.trim()) {
      setAuthor(defaultAuthor.trim());
    }
  }, [defaultAuthor]);

  const visibleMessages = useMemo(
    () => filterChatByChannel(messages, channelFilter),
    [messages, channelFilter]
  );

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [visibleMessages.length, server.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    const ok = await onSendMessage(author, composerChannel, text);
    if (ok) {
      setText('');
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
      {/* Top Chat Filter & Discord Community Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2837] pb-2.5">
        <div className="flex flex-wrap items-center gap-1">
          {CHANNEL_FILTERS.map((ch) => {
            const active = channelFilter === ch;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                aria-pressed={active}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9] ${
                  active
                    ? 'bg-gradient-to-b from-[#152B4E] to-[#0C1930] text-[#F0E6D2] border border-[#C8AA6E]/70 shadow-[inset_0_1px_0_rgba(240,230,210,0.16)]'
                    : 'text-[#A09B8C] hover:bg-[#0D1C34] hover:text-[#F0E6D2] border border-transparent'
                }`}
              >
                {ch}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-[11px]">
          <span className="font-mono tabular-nums text-[#A09B8C]">
            Last {Math.min(messages.length, MAX_CHAT_MESSAGES)}/{MAX_CHAT_MESSAGES}
          </span>
          {discord.enabled && (discord.inviteUrl || server.config.discordUrl) && (
            <a
              href={discord.inviteUrl || server.config.discordUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#8EA1E1] hover:text-[#C7D2FE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
            >
              <span>Discord {discord.channelName}</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {/* Scrollable 30-Message Game Chat Feed */}
      <div
        aria-live="polite"
        aria-label="Game Chat Message History"
        data-testid="game-chat-feed"
        className="my-2.5 min-h-0 flex-1 space-y-1.5 overflow-y-auto rounded-xl border border-[#1E2837] bg-[#020812] p-3 shadow-inner"
      >
        {visibleMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center text-xs text-[#A09B8C]">
            <MessageSquare className="mb-2 h-5 w-5 text-[#463714]" aria-hidden="true" />
            <p>No messages in {channelFilter} chat yet. Say hello to {server.shortCode}!</p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const authorColor =
              msg.role === 'gm'
                ? 'text-[#C8AA6E]'
                : msg.role === 'discord'
                  ? 'text-[#8EA1E1]'
                  : msg.role === 'guild'
                    ? 'text-emerald-400'
                    : 'text-[#0AC8B9]';
            const channelColor =
              msg.channel === 'Discord'
                ? 'text-[#8EA1E1]'
                : msg.channel === 'Trade'
                  ? 'text-amber-300'
                  : msg.channel === 'Guild'
                    ? 'text-emerald-400'
                    : 'text-[#A09B8C]';

            return (
              <div
                key={msg.id}
                data-testid="chat-message-row"
                className="flex items-baseline gap-2 text-xs leading-relaxed"
              >
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#6B7280]">
                  {formatChatTime(msg.timestamp)}
                </span>
                <span className={`shrink-0 font-mono text-[10px] font-semibold ${channelColor}`}>
                  [{msg.channel}]
                </span>
                <span className={`shrink-0 font-semibold ${authorColor}`}>{msg.author}:</span>
                <span className="min-w-0 break-words text-[#F0E6D2]">{msg.text}</span>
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
          className={`mb-2 text-[11px] ${chatError ? 'text-red-300' : 'text-[#8EA1E1]'}`}
        >
          {chatError || discordNotice}
        </div>
      )}

      {/* Composer Form */}
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <label htmlFor="chat-channel-select" className="sr-only">
          Chat Channel
        </label>
        <select
          id="chat-channel-select"
          value={composerChannel}
          onChange={(e) => setComposerChannel(e.target.value as ChatChannel)}
          className="rounded-xl border border-[#1E2837] bg-[#091428] px-2.5 py-2 text-[11px] font-medium text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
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
          className="w-28 shrink-0 rounded-xl border border-[#1E2837] bg-[#091428] px-3 py-2 text-[11px] text-[#F0E6D2] placeholder:text-[#6B7280] focus:border-[#C8AA6E] focus:outline-none"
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
          className="min-w-0 flex-1 rounded-xl border border-[#1E2837] bg-[#091428] px-3 py-2 text-xs text-[#F0E6D2] placeholder:text-[#6B7280] focus:border-[#C8AA6E] focus:outline-none"
        />

        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="gaming-btn-gold inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-[#010A13] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0AC8B9]"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{sending ? 'Sending' : 'Send'}</span>
        </button>
      </form>
    </div>
  );
};
