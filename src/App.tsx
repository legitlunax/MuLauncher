import React, { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { ClientOptionsModal } from './components/ClientOptionsModal';
import { LauncherClientView } from './components/LauncherClientView';
import { LauncherExportModal } from './components/LauncherExportModal';
import { MainExeConfigView } from './components/MainExeConfigView';
import { PatchManifestAdmin } from './components/PatchManifestAdmin';
import { ServerAdminView } from './components/ServerAdminView';
import { type ActiveTab, TopBar } from './components/TopBar';
import { apiFetch, getStoredAdminKey, setStoredAdminKey } from './lib/apiBase';
import { DEFAULT_CLIENT_OPTIONS } from './lib/mainExeEngine';
import type { RootConfigIni } from './lib/rootConfigIni';
import { getActiveServer } from './lib/seedState';
import {
  type ClientConfigFormat,
  createDefaultSettingsIni,
  inferClientConfigFormatFromFiles,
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
  const [selectedServerId, setSelectedServerId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>('');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [modalDetectedFormat, setModalDetectedFormat] = useState<ClientConfigFormat | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [adminAuth, setAdminAuth] = useState<{
    checked: boolean;
    requiresAdminKey: boolean;
    authorized: boolean;
  }>({
    checked: false,
    requiresAdminKey: true,
    authorized: false,
  });
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [adminKeyError, setAdminKeyError] = useState('');
  const [unlocking, setUnlocking] = useState(false);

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
      if (res.status === 401) {
        setStoredAdminKey('');
        setState(null);
        setAdminAuth({ checked: true, requiresAdminKey: true, authorized: false });
        setLoadError('');
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as WebServerState;
      setState(data);
      setSelectedServerId((prev) =>
        prev && data.servers.some((s) => s.id === prev)
          ? prev
          : data.activeServerId || data.servers[0]?.id
      );
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to WebServer');
    } finally {
      setLoading(false);
    }
  }, []);

  const verifyAuthAndLoad = useCallback(async () => {
    try {
      const res = await apiFetch('/api/auth/admin-status');
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        const data = (await res.json()) as {
          requiresAdminKey?: boolean;
          authorized?: boolean;
        };
        const requires = Boolean(data.requiresAdminKey ?? true);
        const isAuth = Boolean(data.authorized ?? !requires);
        setAdminAuth({
          checked: true,
          requiresAdminKey: requires,
          authorized: isAuth,
        });
        if (!requires || isAuth) {
          await fetchState();
          return;
        }
        setLoading(false);
        return;
      }
    } catch {
      // Fallback to fetchState when auth status probe is unavailable
    }
    setAdminAuth({ checked: true, requiresAdminKey: false, authorized: true });
    await fetchState();
  }, [fetchState]);

  useEffect(() => {
    void verifyAuthAndLoad();
  }, [verifyAuthAndLoad]);

  const handleUnlockAdminKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = adminKeyInput.trim();
    if (!candidate) {
      setAdminKeyError('Enter the WebServer password.');
      return;
    }
    setAdminKeyError('');
    setUnlocking(true);
    try {
      const loginRes = await apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: candidate }),
      });
      if (!loginRes.ok) {
        let errMsg = 'Invalid WebServer password.';
        try {
          const errBody = (await loginRes.json()) as { error?: string };
          if (errBody?.error) errMsg = errBody.error;
        } catch {
          // Non-JSON error response
        }
        setStoredAdminKey('');
        setAdminKeyError(errMsg);
        return;
      }
      setStoredAdminKey(candidate);
      setAdminKeyInput('');
      setAdminAuth({ checked: true, requiresAdminKey: true, authorized: true });
      setLoading(true);
      await fetchState();
    } catch {
      setAdminKeyError('Unable to verify WebServer password.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleLockWebServer = () => {
    setStoredAdminKey('');
    setAdminKeyInput('');
    setAdminKeyError('');
    setExportOpen(false);
    setOptionsOpen(false);
    setState(null);
    setAdminAuth({ checked: true, requiresAdminKey: true, authorized: false });
  };

  useEffect(() => {
    if (adminAuth.authorized && (activeTab === 'launcher' || activeTab === 'manifest')) {
      void fetchState();
    }
  }, [activeTab, adminAuth.authorized, fetchState]);

  useEffect(() => {
    if (!adminAuth.authorized) return;
    const onFocus = () => {
      void fetchState();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [adminAuth.authorized, fetchState]);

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

  const handleSaveConfigFormat = (serverId: string, fmt: ClientConfigFormat | null) => {
    setConfigFormatByServer((prev) => {
      const next = { ...prev };
      if (fmt === null) {
        delete next[serverId];
      } else {
        next[serverId] = fmt;
      }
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

  if (adminAuth.checked && adminAuth.requiresAdminKey && !adminAuth.authorized) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#111318] p-6 text-[#E3E2E6]">
        <div className="glow-border-sm w-full max-w-md rounded-2xl bg-[#1D2026] p-7">
          <div className="mb-5 flex flex-col items-center text-center">
            <img
              src="/assets/aistudio/Caballero_Alado_del_Emblema_ZENDA_MU_eceffcc0.png"
              alt="Zenda MU Emblem"
              className="mb-3 h-16 w-16 object-contain"
            />
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#44474F] bg-[#181B20] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#FDD663]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Protected WebServer Console
            </div>
            <h1 className="font-display text-xl font-bold tracking-wide text-[#E3E2E6]">
              WebServer Access Locked
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#C4C6D0]">
              Enter the WebServer administrator password to manage servers, AutoUpdate manifests, links, Castle Siege schedules, and launcher exports. Players using <span className="font-mono text-[#A8C7FA]">Launcher.exe</span> continue connecting normally without this password.
            </p>
          </div>

          <form onSubmit={handleUnlockAdminKey} className="space-y-4">
            <div>
              <label
                htmlFor="webserver-password-input"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#C4C6D0]"
              >
                WebServer Password
              </label>
              <div className="relative">
                <input
                  id="webserver-password-input"
                  type={showPassword ? 'text' : 'password'}
                  value={adminKeyInput}
                  onChange={(e) => setAdminKeyInput(e.target.value)}
                  placeholder="Enter WebServer password"
                  autoFocus
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-[#44474F] bg-[#111318] py-2.5 pl-3.5 pr-10 font-mono text-sm text-[#E3E2E6] placeholder:text-[#8E9199] focus:border-[#A8C7FA] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-[#8E9199] hover:text-[#E3E2E6]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {adminKeyError && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/40 bg-red-950/40 px-3.5 py-2 text-xs text-red-200"
              >
                {adminKeyError}
              </div>
            )}

            <button
              type="submit"
              disabled={unlocking}
              className="gaming-btn-gold inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-[#062E6F] disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {unlocking ? 'Verifying...' : 'Unlock WebServer'}
            </button>
          </form>
        </div>
      </div>
    );
  }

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
    modalDetectedFormat ??
    inferClientConfigFormatFromFiles({
      manualFormat: configFormatByServer[activeSrv.id],
      serverId: activeSrv.id,
      shortCode: activeSrv.shortCode,
      seasonLabel: activeSrv.config.seasonLabel,
    }).format;

  return (
    <div className="min-h-screen bg-[#111318] text-[#E3E2E6]">
      <TopBar
        networkName={state.networkName}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenExport={() => setExportOpen(true)}
        onLockWebServer={adminAuth.requiresAdminKey ? handleLockWebServer : undefined}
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
            onOpenOptions={(detectedFmt) => {
              setModalDetectedFormat(detectedFmt ?? null);
              setOptionsOpen(true);
            }}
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
