import React from 'react';
import { ArrowLeft, Calendar, ChevronLeft, ChevronRight, Newspaper } from 'lucide-react';
import type { NewsItem } from '../../lib/types';

interface PatchNotesTabPanelProps {
  news: NewsItem[];
  selectedNewsId?: string | null;
  onSelectNews?: (newsId: string | null) => void;
  serverName?: string;
}

function renderFormattedArticleBody(bodyText: string) {
  const blocks = bodyText
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block, blockIndex) => {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);

    const firstLine = lines[0]?.trim() ?? '';
    const hasHeadingPrefix =
      lines.length > 1 && firstLine.endsWith(':') && !firstLine.startsWith('-') && !firstLine.startsWith('*');

    const headingLine = hasHeadingPrefix ? firstLine.replace(/:$/, '') : null;
    const bodyLines = hasHeadingPrefix ? lines.slice(1) : lines;
    const allBullets =
      bodyLines.length > 0 &&
      bodyLines.every((l) => /^[-*•]\s+/.test(l.trim()));

    return (
      <div key={blockIndex} className="space-y-1.5">
        {headingLine && (
          <h3 className="font-display text-xs font-bold tracking-[0.06em] uppercase text-[#FDD663]">
            {headingLine}
          </h3>
        )}
        {allBullets ? (
          <ul className="space-y-1.5 pl-1">
            {bodyLines.map((line, li) => (
              <li
                key={li}
                className="flex items-start gap-2.5 text-xs leading-relaxed text-[#D8DAE3] sm:text-[13px]"
              >
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#A8C7FA]"
                />
                <span>{line.trim().replace(/^[-*•]\s+/, '')}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-1.5">
            {bodyLines.map((line, li) => (
              <p key={li} className="text-xs leading-relaxed text-[#D8DAE3] sm:text-[13px]">
                {line.trim()}
              </p>
            ))}
          </div>
        )}
      </div>
    );
  });
}

export const PatchNotesTabPanel: React.FC<PatchNotesTabPanelProps> = ({
  news,
  selectedNewsId = null,
  onSelectNews,
  serverName,
}) => {
  const selectedIndex = selectedNewsId ? news.findIndex((item) => item.id === selectedNewsId) : -1;
  const selectedArticle = selectedIndex >= 0 ? news[selectedIndex] : null;

  if (selectedArticle) {
    const prevArticle = selectedIndex > 0 ? news[selectedIndex - 1] : null;
    const nextArticle = selectedIndex >= 0 && selectedIndex < news.length - 1 ? news[selectedIndex + 1] : null;
    const detailedBody = selectedArticle.content?.trim() || selectedArticle.summary;

    return (
      <div
        id="launcher-panel-news"
        role="tabpanel"
        aria-labelledby="launcher-tab-news"
        data-testid="news-full-article-view"
        className="flex min-h-full flex-col gap-3 p-3.5 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            data-testid="news-back-btn"
            onClick={() => onSelectNews?.(null)}
            className="gaming-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 font-display text-[10.5px] font-bold tracking-wider uppercase text-[#A8C7FA] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to All News</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="news-prev-btn"
              disabled={!prevArticle}
              onClick={() => prevArticle && onSelectNews?.(prevArticle.id)}
              className="art-chip inline-flex items-center gap-1 px-2.5 py-1 font-display text-[10px] font-bold tracking-wider uppercase text-[#C4C6D0] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3 w-3" aria-hidden="true" />
              <span>Newer</span>
            </button>
            <button
              type="button"
              data-testid="news-next-btn"
              disabled={!nextArticle}
              onClick={() => nextArticle && onSelectNews?.(nextArticle.id)}
              className="art-chip inline-flex items-center gap-1 px-2.5 py-1 font-display text-[10px] font-bold tracking-wider uppercase text-[#C4C6D0] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>Older</span>
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        <article className="glow-border-sm flex-1 rounded-xl bg-[#0D1320]/78 p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#C4C6D0]">
            <span className="rounded border border-[#FDD663]/35 bg-[#FDD663]/10 px-2 py-0.5 font-display text-[10px] font-bold tracking-wider uppercase text-[#FDD663]">
              {selectedArticle.category}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-[#C4C6D0]">
              <Calendar className="h-3 w-3 text-[#A8C7FA]" aria-hidden="true" />
              {selectedArticle.publishedAt}
            </span>
            {serverName && (
              <>
                <span aria-hidden="true" className="text-[#44474F]">·</span>
                <span className="font-mono text-[10.5px] text-[#A8C7FA]">{serverName}</span>
              </>
            )}
          </div>

          <h1
            data-testid="news-article-title"
            className="mt-3 font-display text-base leading-snug font-bold tracking-wide text-[#F0E6D2] sm:text-xl"
          >
            {selectedArticle.title}
          </h1>

          <p className="mt-3 border-l-2 border-[#C8AA6E]/70 bg-[#131B2E]/65 px-3.5 py-2.5 text-xs leading-relaxed font-medium text-[#E3E2E6] sm:text-[13px]">
            {selectedArticle.summary}
          </p>

          <div className="my-4 border-t border-white/10" />

          <div data-testid="news-article-body" className="space-y-4">
            {renderFormattedArticleBody(detailedBody)}
          </div>
        </article>
      </div>
    );
  }

  return (
    <div
      id="launcher-panel-news"
      role="tabpanel"
      aria-labelledby="launcher-tab-news"
      className="space-y-3 p-3.5"
    >
      <div className="flex items-center justify-between px-0.5">
        <div className="inline-flex items-center gap-2 font-display text-[11px] font-bold tracking-[0.14em] uppercase text-[#C4C6D0]">
          <Newspaper className="h-3.5 w-3.5 text-[#A8C7FA]" aria-hidden="true" />
          <span>Patch Notes &amp; Network Announcements</span>
        </div>
        <span className="font-mono text-[10px] text-[#A8C7FA]">
          {news.length} {news.length === 1 ? 'Article' : 'Articles'}
        </span>
      </div>

      {news.length === 0 ? (
        <div className="glow-border-subtle rounded-xl bg-[#0E1320]/60 p-5 text-center text-xs text-[#C4C6D0]">
          No announcements published for this realm yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {news.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`news-card-${item.id}`}
              onClick={() => onSelectNews?.(item.id)}
              className="glow-border-sm group block w-full cursor-pointer rounded-xl bg-[#0E1320]/58 p-3.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#161E32]/74 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8C7FA]"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#C4C6D0]">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#FDD663]">{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <time className="font-mono tabular-nums">{item.publishedAt}</time>
                </div>
                <span className="inline-flex items-center gap-0.5 font-display text-[9.5px] font-bold tracking-wider uppercase text-[#A8C7FA] transition-transform group-hover:translate-x-0.5 group-hover:text-white">
                  Read Full Article
                  <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </span>
              </div>
              <h2 className="mt-1 text-xs font-semibold text-[#E3E2E6] group-hover:text-white sm:text-sm">
                {item.title}
              </h2>
              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#C4C6D0]">
                {item.summary}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
