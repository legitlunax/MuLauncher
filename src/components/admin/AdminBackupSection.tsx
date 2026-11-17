import React, { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { apiDownloadFile, apiFetch } from '../../lib/apiBase';
import type { WebServerState } from '../../lib/types';

interface AdminBackupSectionProps {
  state: WebServerState;
  onStateChange: (next: WebServerState) => void;
}

export const AdminBackupSection: React.FC<AdminBackupSectionProps> = ({
  state,
  onStateChange,
}) => {
  const [importingBackup, setImportingBackup] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportBackup = async () => {
    setFeedback(null);
    const safeName =
      state.networkName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'MuOnline';
    try {
      await apiDownloadFile('/api/admin/state/export', `${safeName}-webserver-state.json`);
      setFeedback({ type: 'ok', text: `Downloaded ${safeName}-webserver-state.json snapshot.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to export WebServer state.',
      });
    }
  };

  const handleImportBackupFile = async (file: File | null | undefined) => {
    if (!file) return;
    setFeedback(null);
    setImportingBackup(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<WebServerState>;
      const res = await apiFetch('/api/admin/state/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Failed to import WebServer JSON.' });
        return;
      }
      onStateChange(data as WebServerState);
      setFeedback({
        type: 'ok',
        text: `Restored WebServer configuration from ${file.name}. Player launcher & client INI files were not modified.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Invalid JSON backup file.',
      });
    } finally {
      setImportingBackup(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  return (
    <section
      data-testid="adm-backup-section"
      className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-[#C8AA6E]" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
              WebServer Data Backup &amp; Restore
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-[#A09B8C]">
            Export all servers, realms, Castle Siege schedules, news articles, patch manifests, and
            link settings into a single portable <span className="font-mono text-[#F0E6D2]">.json</span>{' '}
            snapshot (Discord webhook secrets remain protected), or restore a saved configuration onto
            Node.js or XAMPP PHP. Client <span className="font-mono text-[#F0E6D2]">config.ini</span> and{' '}
            <span className="font-mono text-[#F0E6D2]">Settings.ini</span> files stay managed strictly inside
            each player&apos;s Launcher.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="export-webserver-json-btn"
            onClick={handleExportBackup}
            className="gaming-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0AC8B9] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export WebServer JSON
          </button>

          <input
            ref={importInputRef}
            id="adm-import-state-json"
            data-testid="import-webserver-json-input"
            type="file"
            accept=".json,application/json"
            onChange={(e) => handleImportBackupFile(e.target.files?.[0])}
            className="sr-only"
          />
          <label
            htmlFor="adm-import-state-json"
            className="gaming-btn-secondary cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#A8C7FA] hover:text-white whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            {importingBackup ? 'Restoring...' : 'Import / Restore JSON'}
          </label>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-sm border px-3 py-2 text-xs ${
            feedback.type === 'ok'
              ? 'border-[#0AC8B9]/45 bg-[#0AC8B9]/10 text-[#F0E6D2]'
              : 'border-red-900/60 bg-red-950/35 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}
    </section>
  );
};
