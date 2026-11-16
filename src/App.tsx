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
import {
  type ClientConfigFormat,
  createDefaultSettingsIni,
  type SettingsIniConfig,
} from './lib/settingsIni';
import type { ClientOptions, WebServerState } from './lib/types';

const CLIENT_OPTIONS_STORAGE_KEY = 'mu_launcher_client_options_v1';
const ROOT_CONFIG_BY_SERVER_KEY = 'mu_root_config_by_srv_v2';
const SETTINGS_INI_BY_SERVER_KEY = 'mu_settings_ini_by_srv_v1';
const CONFIG_FORMAT_BY_SERVER_KEY = 'mu_config_format_by_srv_v1';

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

  const [settingsIniByServer, setSettingsIniByServer] = useState<Record<string, SettingsIniConfig>>(
    () => {
      try {
        const raw = localStorage.getItem(SETTINGS_INI_BY_SERVER_KEY);
        if (raw) return JSON.parse(raw) as Record<string, SettingsIniConfig>;
      } catch {
        // Ignore corrupt local storage
      }
      return {};
    }
  );

  const [configFormatByServer, setConfigFormatByServer] = useState<
    Record<string, ClientConfigFormat>
  >(() => {
    try {
      const raw = localStorage.getItem(CONFIG_FORMAT_BY_SERVER_KEY);
      if (raw) return JSON.parse(raw) as Record<string, ClientConfigFormat>;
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

  useEffect(() => {
    if (activeTab === 'launcher' || activeTab === 'manifest') {
      void fetchState();
    }
  }, [activeTab, fetchState]);

  useEffect(() => {
    const onFocus = () => {
      void fetchState();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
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

  const handleSaveServerSettingsIni = (serverId: string, cfg: SettingsIniConfig) => {
    setSettingsIniByServer((prev) => {
      const next = { ...prev, [serverId]: cfg };
      try {
        localStorage.setItem(SETTINGS_INI_BY_SERVER_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleSaveConfigFormat = (serverId: string, fmt: ClientConfigFormat) => {
    setConfigFormatByServer((prev) => {
      const next = { ...prev, [serverId]: fmt };
      try {
        localStorage.setItem(CONFIG_FORMAT_BY_SERVER_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleSaveClientOptions = (
    next: ClientOptions,
    nextRootConfig: RootConfigIni,
    nextSettingsIni?: SettingsIniConfig,
    nextFormat?: ClientConfigFormat
  ) => {
    setClientOptions(next);
    try {
      localStorage.setItem(CLIENT_OPTIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    handleSaveServerRootConfig(selectedServerId, nextRootConfig);
    if (nextSettingsIni) {
      handleSaveServerSettingsIni(selectedServerId, nextSettingsIni);
    }
    if (nextFormat) {
      handleSaveConfigFormat(selectedServerId, nextFormat);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#111318] text-[#E3E2E6]">
        <div className="border-b border-[#2F333C] px-6 py-4">
          <div className="mx-auto max-w-[1440px] h-6 w-48 animate-pulse rounded bg-[#1D2026]" />
        </div>
        <main className="mx-auto max-w-[1440px] p-6">
          <div className="h-[520px] animate-pulse rounded-xl border border-[#44474F] bg-[#1D2026]" />
        </main>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#111318] p-6 text-center text-[#E3E2E6]">
        <h1 className="font-display text-xl font-bold text-[#E3E2E6]">
          WebServer Connection Failed
        </h1>
        <p className="mt-2 max-w-md text-sm text-[#C4C6D0]">
          {loadError || 'Unable to load AutoUpdate WebServer state.'}
        </p>
        <button
          type="button"
          onClick={fetchState}
          className="gaming-btn-gold mt-5 px-5 py-2.5 text-xs font-semibold text-[#062E6F]"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  const activeSrv = getActiveServer(state, selectedServerId);
  const activeRootConfig = rootConfigByServer[activeSrv.id] ?? activeSrv.rootConfigIni;
  const activeSettingsIni =
    settingsIniByServer[activeSrv.id] ?? activeSrv.settingsIni ?? createDefaultSettingsIni();
  const activeConfigFormat: ClientConfigFormat =
    configFormatByServer[activeSrv.id] ??
    activeSrv.clientConfigFormat ??
    (activeSrv.id === 'srv-season6' ? 'settings_ini_s6' : 'config_ini_v4');

  return (
    <div className="min-h-screen bg-[#111318] text-[#E3E2E6]">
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
            settingsIniByServer={settingsIniByServer}
            configFormatByServer={configFormatByServer}
            onSaveServerRootConfig={handleSaveServerRootConfig}
            onSaveServerSettingsIni={handleSaveServerSettingsIni}
            onSaveConfigFormat={handleSaveConfigFormat}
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
        settingsIni={activeSettingsIni}
        configFormat={activeConfigFormat}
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
