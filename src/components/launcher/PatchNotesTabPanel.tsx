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
      className="divide-y divide-[#1E2837] p-4"
    >
      {news.map((item) => (
        <article key={item.id} className="py-3 first:pt-0 last:pb-0">
          <div className="flex items-center gap-2 text-[11px] text-[#A09B8C]">
            <span className="font-medium text-[#C8AA6E]">{item.category}</span>
            <span aria-hidden="true">·</span>
            <time className="font-mono tabular-nums">{item.publishedAt}</time>
          </div>
          <h2 className="mt-0.5 text-xs font-semibold text-[#F0E6D2] sm:text-sm">{item.title}</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[#A09B8C]">{item.summary}</p>
        </article>
      ))}
    </div>
  );
};
