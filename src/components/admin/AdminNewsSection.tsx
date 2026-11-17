import React, { useState } from 'react';
import { Megaphone, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';
import type { NewsItem, ServerProfile, WebServerState } from '../../lib/types';

interface AdminNewsSectionProps {
  srv: ServerProfile;
  onStateChange: (next: WebServerState) => void;
}

export const AdminNewsSection: React.FC<AdminNewsSectionProps> = ({
  srv,
  onStateChange,
}) => {
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCategory, setNewsCategory] = useState<NewsItem['category']>('Patch Notes');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [newsError, setNewsError] = useState('');
  const [newsStatus, setNewsStatus] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<NewsItem['category']>('Patch Notes');
  const [editSummary, setEditSummary] = useState('');
  const [editContent, setEditContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const handlePublishNews = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsError('');
    setNewsStatus('');
    if (!newsTitle.trim() || !newsSummary.trim()) {
      setNewsError('Both announcement title and summary are required.');
      return;
    }
    const res = await apiFetch(`/api/admin/servers/${srv.id}/news`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newsTitle.trim(),
        category: newsCategory,
        summary: newsSummary.trim(),
        content: newsContent.trim() || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNewsError(data.error || 'Failed to publish announcement.');
      return;
    }
    onStateChange(data as WebServerState);
    setNewsTitle('');
    setNewsSummary('');
    setNewsContent('');
    setNewsStatus('Announcement published to WebServer.');
  };

  const startEdit = (item: NewsItem) => {
    setNewsError('');
    setNewsStatus('');
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditCategory(item.category);
    setEditSummary(item.summary);
    setEditContent(item.content ?? '');
  };

  const handleSaveEdit = async (itemId: string) => {
    setNewsError('');
    setNewsStatus('');
    if (!editTitle.trim() || !editSummary.trim()) {
      setNewsError('Announcement headline and summary are required.');
      return;
    }
    setSavingEdit(true);
    try {
      const res = await apiFetch(`/api/admin/servers/${srv.id}/news/${itemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle.trim(),
          category: editCategory,
          summary: editSummary.trim(),
          content: editContent.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNewsError(data.error || 'Failed to save announcement changes.');
        return;
      }
      onStateChange(data as WebServerState);
      setEditingId(null);
      setNewsStatus(`Updated announcement "${editTitle.trim()}".`);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteNews = async (id: string) => {
    setNewsError('');
    setNewsStatus('');
    const res = await apiFetch(`/api/admin/servers/${srv.id}/news/${id}`, { method: 'DELETE' });
    if (res.ok) {
      onStateChange((await res.json()) as WebServerState);
      if (editingId === id) setEditingId(null);
    }
  };

  return (
    <section
      data-testid="adm-news-section"
      className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-4"
    >
      <div className="flex items-center gap-2">
        <Megaphone className="h-4 w-4 text-[#C8AA6E]" aria-hidden="true" />
        <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
          Announcements ({srv.shortCode})
        </h2>
      </div>

      <form onSubmit={handlePublishNews} className="space-y-3 border-b border-[#1E2837] pb-4">
        {newsError && <div role="alert" className="text-xs text-red-300">{newsError}</div>}
        {newsStatus && (
          <div role="status" className="text-xs text-[#0AC8B9]">
            {newsStatus}
          </div>
        )}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <input
            type="text"
            aria-label="New Announcement Headline"
            placeholder="Headline..."
            value={newsTitle}
            onChange={(e) => setNewsTitle(e.target.value)}
            className="sm:col-span-2 rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2]"
          />
          <select
            aria-label="New Announcement Category"
            value={newsCategory}
            onChange={(e) => setNewsCategory(e.target.value as NewsItem['category'])}
            className="rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-2 text-xs text-[#F0E6D2]"
          >
            <option value="Patch Notes">Patch Notes</option>
            <option value="Event">Event</option>
            <option value="Notice">Notice</option>
          </select>
        </div>
        <textarea
          rows={2}
          aria-label="New Announcement Summary"
          placeholder="Short summary shown on the news card..."
          value={newsSummary}
          onChange={(e) => setNewsSummary(e.target.value)}
          className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2]"
        />
        <textarea
          rows={4}
          aria-label="New Announcement Full Article Content"
          placeholder="Full detailed description (shown on full-page click view — use blank lines for paragraphs and '-' for bullet points)..."
          value={newsContent}
          onChange={(e) => setNewsContent(e.target.value)}
          className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2]"
        />
        <button
          type="submit"
          className="gaming-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#A8C7FA] hover:text-[#E3E2E6] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Publish Announcement
        </button>
      </form>

      <div className="divide-y divide-[#1E2837]">
        {srv.news.map((item) => {
          const isEditing = editingId === item.id;
          return (
            <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
              {isEditing ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      aria-label={`Edit headline for ${item.title}`}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="sm:col-span-2 rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 text-xs text-[#F0E6D2]"
                    />
                    <select
                      aria-label={`Edit category for ${item.title}`}
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value as NewsItem['category'])}
                      className="rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1.5 text-xs text-[#F0E6D2]"
                    >
                      <option value="Patch Notes">Patch Notes</option>
                      <option value="Event">Event</option>
                      <option value="Notice">Notice</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    aria-label={`Edit summary for ${item.title}`}
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 text-xs text-[#F0E6D2]"
                  />
                  <textarea
                    rows={5}
                    aria-label={`Edit full content for ${item.title}`}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    placeholder="Full detailed article text..."
                    className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-2.5 py-1.5 text-xs text-[#F0E6D2]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 rounded-sm border border-[#1E2837] px-2.5 py-1 text-xs text-[#A09B8C] hover:text-[#F0E6D2]"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => handleSaveEdit(item.id)}
                      data-testid={`save-news-${item.id}`}
                      className="gaming-btn-gold inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-[#062E6F]"
                    >
                      <Save className="h-3 w-3" aria-hidden="true" />
                      {savingEdit ? 'Saving...' : 'Save Article'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#A09B8C]">
                      <span className="text-[#C8AA6E]">{item.category}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{item.publishedAt}</span>
                      {item.content && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className="text-[#81C995]">Full Article</span>
                        </>
                      )}
                    </div>
                    <div className="text-xs font-medium text-[#F0E6D2]">{item.title}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      aria-label={`Edit announcement ${item.title}`}
                      className="rounded p-1.5 text-[#A09B8C] hover:bg-[#1E2837] hover:text-[#F0E6D2]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteNews(item.id)}
                      aria-label={`Delete announcement ${item.title}`}
                      className="rounded p-1.5 text-[#A09B8C] hover:bg-red-950/50 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
