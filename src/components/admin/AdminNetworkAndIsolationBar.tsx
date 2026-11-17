import React, { useEffect, useState } from 'react';
import { Globe2, Lock, Save, Shield } from 'lucide-react';
import { apiFetch } from '../../lib/apiBase';
import type { WebServerState } from '../../lib/types';

interface AdminNetworkAndIsolationBarProps {
  state: WebServerState;
  onStateChange: (next: WebServerState) => void;
}

export const AdminNetworkAndIsolationBar: React.FC<AdminNetworkAndIsolationBarProps> = ({
  state,
  onStateChange,
}) => {
  const [networkName, setNetworkName] = useState(state.networkName);
  const [defaultLandingServerId, setDefaultLandingServerId] = useState(state.activeServerId);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setNetworkName(state.networkName);
    setDefaultLandingServerId(state.activeServerId);
  }, [state.networkName, state.activeServerId]);

  const totalRealms = state.servers.reduce((acc, s) => acc + s.realms.length, 0);
  const onlineRealms = state.servers.reduce(
    (acc, s) => acc + s.realms.filter((r) => r.online).length,
    0
  );
  const totalPlayers = state.servers.reduce(
    (acc, s) => acc + s.realms.reduce((ra, r) => ra + (r.online ? r.playersOnline : 0), 0),
    0
  );

  const handleSaveNetwork = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!networkName.trim()) {
      setFeedback({ type: 'err', text: 'Network name cannot be empty.' });
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch('/api/admin/network', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          networkName: networkName.trim(),
          activeServerId: defaultLandingServerId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Failed to save network settings.' });
        return;
      }
      onStateChange(data as WebServerState);
      setFeedback({
        type: 'ok',
        text: `Saved global network settings for ${networkName.trim()} without altering any player launcher preferences.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to reach WebServer.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      data-testid="adm-network-isolation-section"
      className="grid grid-cols-1 gap-6 lg:grid-cols-12"
    >
      <form
        onSubmit={handleSaveNetwork}
        className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-4 lg:col-span-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-[#C8AA6E]" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
              Network Global Settings
            </h2>
          </div>
          <div className="font-mono text-xs tabular-nums text-[#A09B8C]">
            <span>{state.servers.length} Servers</span>
            <span aria-hidden="true"> · </span>
            <span>
              {onlineRealms}/{totalRealms} Realms Online
            </span>
            <span aria-hidden="true"> · </span>
            <span className="text-[#81C995]">{totalPlayers} Players</span>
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="adm-network-name"
              className="mb-1.5 block text-xs font-medium text-[#F0E6D2]"
            >
              WebServer Network Title
            </label>
            <input
              id="adm-network-name"
              type="text"
              value={networkName}
              onChange={(e) => setNetworkName(e.target.value)}
              className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="adm-default-landing-server"
              className="mb-1.5 block text-xs font-medium text-[#F0E6D2]"
            >
              Default Landing Server (New Players)
            </label>
            <select
              id="adm-default-landing-server"
              value={defaultLandingServerId}
              onChange={(e) => setDefaultLandingServerId(e.target.value)}
              className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
            >
              {state.servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortCode} — {s.config.serverName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            data-testid="save-network-settings-btn"
            className="gaming-btn-gold inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#062E6F] whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Network Settings'}
          </button>
        </div>
      </form>

      <aside className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-3 lg:col-span-5">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-[#0AC8B9]" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-[#F0E6D2]">
            Player Launcher Settings Isolation
          </h2>
        </div>

        <p className="text-xs leading-relaxed text-[#C4C6D0]">
          Changes published on this WebServer synchronize live server rates, realms, notices,
          patches, and ConnectServer endpoints without overriding any player&apos;s personal launcher
          configuration.
        </p>

        <div className="space-y-1.5 border-t border-[#1E2837] pt-3 text-[11px] text-[#A09B8C]">
          <div className="flex items-start gap-2">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0AC8B9]" aria-hidden="true" />
            <span>
              <strong className="text-[#F0E6D2]">Launcher &amp; Client-Local Only:</strong>{' '}
              <span className="font-mono">config.ini</span> and{' '}
              <span className="font-mono">Settings.ini</span> are already provided in the game client
              and configured solely by the player&apos;s Launcher alongside character profile (
              <span className="font-mono">browser_window.ini</span>), window size, custom install
              folders (<span className="font-mono">install_paths.ini</span>), and HKCU Webzen Registry.
            </span>
          </div>
        </div>
      </aside>
    </section>
  );
};
