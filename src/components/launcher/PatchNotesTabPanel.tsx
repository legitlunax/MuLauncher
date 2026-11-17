import React from 'react';
import type { NewsItem } from '../../lib/types';

interface PatchNotesTabPanelProps {
  news: NewsItem[];
}

export const PatchNotesTabPanel: React.FC<PatchNotesTabPanelProps> = ({ news }) => {
  return (
    <div
      id="launcher-panel-news"
      role="tabpanel"
      aria-labelledby="launcher-tab-news"
      className="space-y-2.5 p-3.5"
    >
      {news.map((item) => (
        <article
          key={item.id}
          className="glow-border-sm rounded-xl bg-[#0E1320]/50 p-3.5 transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#161E32]/65"
        >
          <div className="flex items-center gap-2 text-[11px] text-[#C4C6D0]">
            <span className="font-semibold text-[#FDD663]">{item.category}</span>
            <span aria-hidden="true">·</span>
            <time className="font-mono tabular-nums">{item.publishedAt}</time>
          </div>
          <h2 className="mt-0.5 text-xs font-semibold text-[#E3E2E6] sm:text-sm">{item.title}</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[#C4C6D0]">{item.summary}</p>
        </article>
      ))}
    </div>
  );
};
