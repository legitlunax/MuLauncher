import React, { useCallback, useEffect, useState } from 'react';
import { ClientOptionsModal } from './components/ClientOptionsModal';
import { LauncherClientView } from './components/LauncherClientView';
import { LauncherExportModal } from './components/LauncherExportModal';
import { MainExeConfigView } from './components/MainExeConfigView';
import { PatchManifestAdmin } from './components/PatchManifestAdmin';
import { ServerAdminView } from './components/ServerAdminView';
import { type ActiveTab, TopBar } from './components/TopBar';
import { apiFetch } from './lib/apiBase';
import { DEFAULT_CLIENT_OPTIONS } from './lib/mainExeEngine';
import type { RootConfigIni } from './lib/rootConfigIni';
import { getActiveServer } from './lib/seedState';
import type { ClientOptions, WebServerState } from './lib/types';

const CLIENT_OPTIONS_STORAGE_KEY = 'mu_launcher_client_options_v1';
const ROOT_CONFIG_BY_SERVER_KEY = 'mu_root_config_by_srv_v2';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('launcher');
  const [state, setState] = useState<WebServerState | null>(null);
  const [selectedServerId, setSelectedServerId] = useState<string>('srv-seasonx');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>('');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const [clientOptions, setClientOptions] = useState<ClientOptions>(() => {
    try {
      const raw = localStorage.getItem(CLIENT_OPTIONS_STORAGE_KEY);
      if (raw) return { ...DEFAULT_CLIENT_OPTIONS, ...(JSON.parse(raw) as Partial<ClientOptions>) };
    } catch {
      // Ignore corrupt local storage
    }
    return DEFAULT_CLIENT_OPTIONS;
  });

  const [rootConfigByServer, setRootConfigByServer] = useState<Record<string, RootConfigIni>>(() => {
    try {
      const raw = localStorage.getItem(ROOT_CONFIG_BY_SERVER_KEY);
      if (raw) return JSON.parse(raw) as Record<string, RootConfigIni>;
    } catch {
      // Ignore corrupt local storage
    }
    return {};
  });

  const fetchState = useCallback(async () => {
    try {
      const res = await apiFetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as WebServerState;
      setState(data);
      setSelectedServerId((prev) =>
        data.servers.some((s) => s.id === prev) ? prev : data.activeServerId || data.servers[0]?.id
      );
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to WebServer');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  const handleSaveServerRootConfig = (serverId: string, cfg: RootConfigIni) => {
    setRootConfigByServer((prev) => {
      const next = { ...prev, [serverId]: cfg };
      try {
        localStorage.setItem(ROOT_CONFIG_BY_SERVER_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleSaveClientOptions = (next: ClientOptions, nextRootConfig: RootConfigIni) => {
    setClientOptions(next);
    try {
      localStorage.setItem(CLIENT_OPTIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    handleSaveServerRootConfig(selectedServerId, nextRootConfig);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#010A13] text-[#F0E6D2]">
        <div className="border-b border-[#1E2837] px-6 py-4">
          <div className="mx-auto max-w-[1440px] h-6 w-48 animate-pulse rounded bg-[#091428]" />
        </div>
        <main className="mx-auto max-w-[1440px] p-6">
          <div className="h-[520px] animate-pulse rounded-sm border border-[#1E2837] bg-[#091428]" />
        </main>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#010A13] p-6 text-center text-[#F0E6D2]">
        <h1 className="font-display text-xl font-bold text-[#F0E6D2]">
          WebServer Connection Failed
        </h1>
        <p className="mt-2 max-w-md text-sm text-[#A09B8C]">
          {loadError || 'Unable to load AutoUpdate WebServer state.'}
        </p>
        <button
          type="button"
          onClick={fetchState}
          className="mt-5 rounded-sm bg-[#C8AA6E] px-5 py-2.5 text-xs font-semibold text-[#010A13] hover:bg-[#D9BC82]"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  const activeSrv = getActiveServer(state, selectedServerId);
  const activeRootConfig = rootConfigByServer[activeSrv.id] ?? activeSrv.rootConfigIni;

  return (
    <div className="min-h-screen bg-[#010A13] text-[#F0E6D2]">
      <TopBar
        networkName={state.networkName}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenExport={() => setExportOpen(true)}
      />

      <main>
        {activeTab === 'launcher' && (
          <LauncherClientView
            state={state}
            selectedServerId={activeSrv.id}
            onSelectServer={setSelectedServerId}
            clientOptions={clientOptions}
            rootConfigByServer={rootConfigByServer}
            onSaveServerRootConfig={handleSaveServerRootConfig}
            onSaveOptions={handleSaveClientOptions}
            onOpenOptions={() => setOptionsOpen(true)}
            onRefreshState={fetchState}
          />
        )}

        {activeTab === 'manifest' && (
          <PatchManifestAdmin
            state={state}
            selectedServerId={activeSrv.id}
            onSelectServer={setSelectedServerId}
            onStateChange={setState}
          />
        )}

        {activeTab === 'mainexe' && (
          <MainExeConfigView
            state={state}
            selectedServerId={activeSrv.id}
            onSelectServer={setSelectedServerId}
            onStateChange={setState}
          />
        )}

        {activeTab === 'admin' && (
          <ServerAdminView
            state={state}
            selectedServerId={activeSrv.id}
            onSelectServer={setSelectedServerId}
            onStateChange={setState}
          />
        )}
      </main>

      <ClientOptionsModal
        open={optionsOpen}
        options={clientOptions}
        rootConfig={activeRootConfig}
        mainExe={activeSrv.mainExe}
        onClose={() => setOptionsOpen(false)}
        onSave={handleSaveClientOptions}
      />

      <LauncherExportModal
        open={exportOpen}
        state={state}
        selectedServerId={activeSrv.id}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
