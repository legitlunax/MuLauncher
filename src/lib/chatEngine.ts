import type { ChatChannel, ChatMessage } from './types';

export const MAX_CHAT_MESSAGES = 30;
export const MAX_CHAT_TEXT_LENGTH = 240;

export function getRecentChatMessages(
  messages: ChatMessage[],
  limit: number = MAX_CHAT_MESSAGES
): ChatMessage[] {
  if (!Array.isArray(messages) || messages.length === 0) return [];
  const safeLimit = Math.max(1, Math.min(limit, MAX_CHAT_MESSAGES));
  const sorted = [...messages].sort((a, b) => {
    const ta = Date.parse(a.timestamp) || 0;
    const tb = Date.parse(b.timestamp) || 0;
    return ta - tb;
  });
  return sorted.slice(-safeLimit);
}

export function appendChatMessage(
  messages: ChatMessage[],
  incoming: ChatMessage,
  limit: number = MAX_CHAT_MESSAGES
): ChatMessage[] {
  const safeLimit = Math.max(1, Math.min(limit, MAX_CHAT_MESSAGES));
  return getRecentChatMessages([...messages, incoming], safeLimit);
}

export function validateChatInput(author: string, text: string): string | null {
  const cleanAuthor = author.trim();
  const cleanText = text.trim();
  if (!cleanAuthor || cleanAuthor.length < 2) {
    return 'Character or account name must be at least 2 characters.';
  }
  if (cleanAuthor.length > 24) {
    return 'Character name cannot exceed 24 characters.';
  }
  if (!cleanText) {
    return 'Enter a message before sending.';
  }
  if (cleanText.length > MAX_CHAT_TEXT_LENGTH) {
    return `Message cannot exceed ${MAX_CHAT_TEXT_LENGTH} characters.`;
  }
  return null;
}

export function formatChatTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '--:--';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function filterChatByChannel(
  messages: ChatMessage[],
  channel: 'All' | ChatChannel
): ChatMessage[] {
  const recent = getRecentChatMessages(messages, MAX_CHAT_MESSAGES);
  if (channel === 'All') return recent;
  return recent.filter((m) => m.channel === channel);
}

export function buildDiscordWebhookPayload(
  serverName: string,
  channelName: string,
  message: ChatMessage
): {
  username: string;
  content: string;
  embeds: Array<{
    title: string;
    description: string;
    color: number;
    footer: { text: string };
    timestamp: string;
  }>;
} {
  return {
    username: `${serverName} Launcher`,
    content: `**[${message.channel}] ${message.author}**: ${message.text}`,
    embeds: [
      {
        title: `${serverName} · ${message.channel} Chat`,
        description: message.text,
        color: message.role === 'gm' ? 13150830 : 706745,
        footer: {
          text: `${message.author} · ${channelName || '#global-chat'}`,
        },
        timestamp: message.timestamp,
      },
    ],
  };
}
