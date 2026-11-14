import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, Save, ShieldCheck, Terminal } from 'lucide-react';
import { apiFetch } from '../lib/apiBase';
import { buildMainExeCliArgs, validateMainExeConfig } from '../lib/mainExeEngine';
import { getActiveServer } from '../lib/seedState';
import type { MainExeRequirements, WebServerState } from '../lib/types';
import { AdminServerSwitcher } from './AdminServerSwitcher';

interface MainExeConfigViewProps {
  state: WebServerState;
  selectedServerId: string;
  onSelectServer: (id: string) => void;
  onStateChange: (next: WebServerState) => void;
}

const CLI_PRESETS = [
  { label: 'Classic Webzen', template: 'connect /u{HOST} /p{PORT}' },
  { label: 'Token Guard (Recommended)', template: 'connect /u{HOST} /p{PORT} /t{TOKEN}' },
  { label: 'Extended Flags', template: 'connect /u{HOST} /p{PORT} /t{TOKEN} /l{LANG}' },
];

export const MainExeConfigView: React.FC<MainExeConfigViewProps> = ({
  state,
  selectedServerId,
  onSelectServer,
  onStateChange,
}) => {
  const srv = getActiveServer(state, selectedServerId);
  const [draft, setDraft] = useState<MainExeRequirements>(srv.mainExe);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDraft(srv.mainExe);
    setSaveNotice(null);
  }, [srv.id, srv.mainExe]);

  const validationErrors = useMemo(() => validateMainExeConfig(draft), [draft]);

  const liveCommandPreview = useMemo(
    () =>
      `${draft.executableName || 'main.exe'} ${buildMainExeCliArgs(draft, srv.config, {
        launchToken: 'MU-7F9A21C04B8E',
        language: 'Eng',
      })}`,
    [draft, srv.config]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveNotice(null);
    if (validationErrors.length > 0) {
      setSaveNotice({ type: 'err', text: validationErrors[0] });
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch(`/api/admin/servers/${srv.id}/main-exe`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveNotice({ type: 'err', text: data.error || 'Failed to save configuration.' });
        return;
      }
      onStateChange(data as WebServerState);
      setSaveNotice({
        type: 'ok',
        text: `Saved ${srv.config.serverName} main.exe launch requirements.`,
      });
    } catch (err) {
      setSaveNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Network error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2837] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F0E6D2]">
            Main.exe Launch &amp; Compatibility Config
          </h1>
          <p className="mt-1 text-sm text-[#A09B8C]">
            Configure per-server Windows process handoff, Named Mutex, ConnectServer CLI args, and Win7–Win11 AppCompat shims (ideal for both Season X and Classic 99b).
          </p>
        </div>
      </div>

      <AdminServerSwitcher
        servers={state.servers}
        selectedServerId={srv.id}
        onSelect={onSelectServer}
      />

      {saveNotice && (
        <div
          role={saveNotice.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center gap-2.5 rounded-sm border px-4 py-3 text-xs font-medium ${
            saveNotice.type === 'ok'
              ? 'border-[#0AC8B9]/50 bg-[#0AC8B9]/10 text-[#F0E6D2]'
              : 'border-red-900/60 bg-red-950/40 text-red-200'
          }`}
        >
          {saveNotice.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0AC8B9]" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          )}
          <span>{saveNotice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="space-y-6 rounded-sm border border-[#1E2837] bg-[#091428] p-6 lg:col-span-7"
        >
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="cfg-exe-name" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Target Client Executable
              </label>
              <input
                id="cfg-exe-name"
                type="text"
                value={draft.executableName}
                onChange={(e) => setDraft((p) => ({ ...p, executableName: e.target.value }))}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cfg-parent-proc" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Required Parent Process
              </label>
              <input
                id="cfg-parent-proc"
                type="text"
                value={draft.requiredParentProcess}
                onChange={(e) => setDraft((p) => ({ ...p, requiredParentProcess: e.target.value }))}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="cfg-cli-template" className="text-xs font-medium text-[#F0E6D2]">
                ConnectServer CLI Argument Template
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {CLI_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, cliTemplate: preset.template }))}
                    className="rounded-sm border border-[#1E2837] bg-[#010A13] px-2 py-1 text-[11px] text-[#A09B8C] hover:border-[#C8AA6E] hover:text-[#F0E6D2] transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              id="cfg-cli-template"
              type="text"
              value={draft.cliTemplate}
              onChange={(e) => setDraft((p) => ({ ...p, cliTemplate: e.target.value }))}
              className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm text-[#C8AA6E] focus:border-[#C8AA6E] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-5 border-t border-[#1E2837] pt-5 sm:grid-cols-2">
            <div>
              <label htmlFor="cfg-mutex-name" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Named Mutex Guard
              </label>
              <input
                id="cfg-mutex-name"
                type="text"
                value={draft.mutexName}
                onChange={(e) => setDraft((p) => ({ ...p, mutexName: e.target.value }))}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cfg-max-clients" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Max Multi-Client Instances
              </label>
              <input
                id="cfg-max-clients"
                type="number"
                min={1}
                max={16}
                value={draft.maxMultiClient}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, maxMultiClient: Number(e.target.value) || 1 }))
                }
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm tabular-nums text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 border-t border-[#1E2837] pt-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="cfg-registry-path" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Windows Registry Config Subkey
              </label>
              <input
                id="cfg-registry-path"
                type="text"
                value={draft.registryPath}
                onChange={(e) => setDraft((p) => ({ ...p, registryPath: e.target.value }))}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cfg-main-dll" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Custom Hook DLL (Main.dll)
              </label>
              <input
                id="cfg-main-dll"
                type="text"
                value={draft.customMainDll}
                onChange={(e) => setDraft((p) => ({ ...p, customMainDll: e.target.value }))}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cfg-anticheat-dll" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                Anti-Cheat Module DLL
              </label>
              <input
                id="cfg-anticheat-dll"
                type="text"
                value={draft.antiCheatDll}
                onChange={(e) => setDraft((p) => ({ ...p, antiCheatDll: e.target.value }))}
                className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 font-mono text-sm text-[#F0E6D2] focus:border-[#C8AA6E] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-[#1E2837] pt-5 sm:grid-cols-2">
            {(
              [
                ['enforceMutex', 'Create Named Mutex before spawn'],
                ['enforceParentCheck', 'Enforce Parent Process Check'],
                ['requireAdmin', 'Require UAC Administrator Elevation'],
                ['enforceWorkingDir', 'Lock WorkingDirectory to main.exe path'],
                ['writeRegistryOnLaunch', 'Write HKCU Webzen Config before spawn'],
                ['requireLaunchToken', 'Require WebServer Launch Token'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2.5 text-xs text-[#F0E6D2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft[key]}
                  onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.checked }))}
                  className="h-4 w-4 accent-[#C8AA6E]"
                />
                {label}
              </label>
            ))}
          </div>

          <div className="space-y-4 border-t border-[#1E2837] pt-5">
            <div>
              <h2 className="text-sm font-semibold text-[#F0E6D2]">
                Legacy &amp; Modern PC Compatibility (Win 7 – Win 11)
              </h2>
              <p className="mt-0.5 text-xs text-[#A09B8C]">
                Essential for older clients like 99b alongside modern Season X on 4K Windows 11 PCs.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="cfg-target-arch" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  Launcher Runtime Profile
                </label>
                <select
                  id="cfg-target-arch"
                  value={draft.targetArchitecture}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      targetArchitecture: e.target.value as MainExeRequirements['targetArchitecture'],
                    }))
                  }
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2]"
                >
                  <option value="x86-universal">Universal x86 (.NET 4.7.2 · Win7–Win11)</option>
                  <option value="net8-x86">Modern 32-bit (.NET 8 win-x86)</option>
                  <option value="net8-x64">Modern 64-bit (.NET 8 win-x64)</option>
                </select>
              </div>

              <div>
                <label htmlFor="cfg-dpi" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  4K / High-DPI Scaling
                </label>
                <select
                  id="cfg-dpi"
                  value={draft.dpiAwareness}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      dpiAwareness: e.target.value as MainExeRequirements['dpiAwareness'],
                    }))
                  }
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2]"
                >
                  <option value="system">System DPI Aware (Recommended)</option>
                  <option value="perMonitorV2">PerMonitorV2 (Modern 4K)</option>
                  <option value="unaware">Unaware (OS Bitmap Scale)</option>
                </select>
              </div>

              <div>
                <label htmlFor="cfg-compat-layer" className="mb-1.5 block text-xs font-medium text-[#F0E6D2]">
                  AppCompat Shim Layer
                </label>
                <select
                  id="cfg-compat-layer"
                  value={draft.windowsCompatLayer}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      windowsCompatLayer: e.target.value as MainExeRequirements['windowsCompatLayer'],
                    }))
                  }
                  className="w-full rounded-sm border border-[#1E2837] bg-[#010A13] px-3 py-2 text-xs text-[#F0E6D2]"
                >
                  <option value="none">None (Native)</option>
                  <option value="WIN7RTM">Windows 7 (WIN7RTM)</option>
                  <option value="WIN8RTM">Windows 8 (WIN8RTM)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-2.5 text-xs text-[#F0E6D2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.forceTls12Legacy}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, forceTls12Legacy: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#C8AA6E]"
                />
                Force TLS 1.2 shim (Windows 7 HTTPS)
              </label>

              <label className="flex items-center gap-2.5 text-xs text-[#F0E6D2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.registry32BitView}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, registry32BitView: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#C8AA6E]"
                />
                Write 32-bit Registry view (RegistryView.Registry32)
              </label>
            </div>
          </div>

          {validationErrors.length > 0 && (
            <div className="rounded-sm border border-amber-800/60 bg-amber-950/30 p-3 text-xs text-amber-200 space-y-1">
              {validationErrors.map((err) => (
                <div key={err}>• {err}</div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-end border-t border-[#1E2837] pt-4">
            <button
              type="submit"
              disabled={saving || validationErrors.length > 0}
              className="inline-flex items-center gap-2 rounded-sm bg-[#C8AA6E] px-5 py-2.5 text-xs font-semibold text-[#010A13] hover:bg-[#D9BC82] disabled:opacity-50 transition-colors"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </form>

        <aside className="space-y-5 lg:col-span-5">
          <div className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F0E6D2]">
              <Terminal className="h-4 w-4 text-[#C8AA6E]" aria-hidden="true" />
              Live Windows Process Handoff ({srv.shortCode})
            </div>

            <div className="rounded-sm border border-[#1E2837] bg-[#010A13] p-3.5 font-mono text-xs">
              <div className="text-[11px] text-[#A09B8C]">Resolved Command Line</div>
              <div className="mt-1 text-[#C8AA6E] break-all" data-testid="live-cli-preview">
                {liveCommandPreview}
              </div>
            </div>

            <div className="rounded-sm border border-[#1E2837] bg-[#010A13] p-3.5 font-mono text-[11px] leading-relaxed text-[#D1D5DB] overflow-x-auto">
              <pre>{`var psi = new ProcessStartInfo {
    FileName = Path.Combine("${srv.defaultInstallDir.replace(/\\/g, '\\\\')}", "${draft.executableName}"),
    Arguments = "${buildMainExeCliArgs(draft, srv.config, { launchToken: 'TOKEN' })}",
    WorkingDirectory = ${draft.enforceWorkingDir ? 'srv.InstallDir' : 'Environment.CurrentDirectory'},
    UseShellExecute = ${draft.requireAdmin ? 'true' : 'false'},
    Verb = "${draft.requireAdmin ? 'runas' : ''}"
};`}</pre>
            </div>
          </div>

          <div className="rounded-sm border border-[#1E2837] bg-[#091428] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F0E6D2]">
              <ShieldCheck className="h-4 w-4 text-[#0AC8B9]" aria-hidden="true" />
              Why Main.exe Requires This Launcher
            </div>
            <ul className="space-y-2.5 text-xs leading-relaxed text-[#A09B8C]">
              <li className="flex items-start gap-2">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8AA6E]" aria-hidden="true" />
                <span>
                  <strong className="text-[#F0E6D2]">Direct-Launch Protection:</strong> {draft.customMainDll} verifies Named Mutex <span className="font-mono text-[#D1D5DB]">{draft.mutexName}</span>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8AA6E]" aria-hidden="true" />
                <span>
                  <strong className="text-[#F0E6D2]">Isolated Server Installs:</strong> WorkingDir locks cleanly to <span className="font-mono text-[#D1D5DB]">{srv.defaultInstallDir}</span> so Season X and 99b clients never conflict.
                </span>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
};
