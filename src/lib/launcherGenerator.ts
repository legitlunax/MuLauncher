import { normalizeAssetsDir, resolveClientZipUrl, resolveWebServerOrigin } from './launcherIni';
import { getActiveServer } from './seedState';
import type { ServerProfile, WebServerState } from './types';

function escapeCSharpString(input: string): string {
  return input.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function getPrimaryServer(stateOrServer: WebServerState | ServerProfile): ServerProfile {
  return 'servers' in stateOrServer ? getActiveServer(stateOrServer) : stateOrServer;
}

export function generateAppManifest(stateOrServer: WebServerState | ServerProfile): string {
  const srv = getPrimaryServer(stateOrServer);
  const executionLevel = srv.mainExe.requireAdmin ? 'requireAdministrator' : 'asInvoker';
  const dpiAware = srv.mainExe.dpiAwareness === 'unaware' ? 'false' : 'true';
  const dpiAwareness =
    srv.mainExe.dpiAwareness === 'perMonitorV2'
      ? 'PerMonitorV2'
      : srv.mainExe.dpiAwareness === 'system'
        ? 'System'
        : 'unaware';

  return `<?xml version="1.0" encoding="utf-8"?>
<assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1">
  <assemblyIdentity version="1.0.0.0" name="MuOnline.Launcher.app"/>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v2">
    <security>
      <requestedPrivileges xmlns="urn:schemas-microsoft-com:asm.v3">
        <requestedExecutionLevel level="${executionLevel}" uiAccess="false" />
      </requestedPrivileges>
    </security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <!-- Windows 10 & Windows 11 -->
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}" />
      <!-- Windows 8.1 -->
      <supportedOS Id="{1f676c76-80e1-4239-95bb-83d0f6d0da78}" />
      <!-- Windows 8 -->
      <supportedOS Id="{4a2f28e3-53b9-4441-ba9c-d69d4a4a6e38}" />
      <!-- Windows 7 -->
      <supportedOS Id="{35138b9a-5d96-4fbd-8e2d-a2440225f93a}" />
    </application>
  </compatibility>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">${dpiAware}</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">${dpiAwareness}</dpiAwareness>
    </windowsSettings>
  </application>
</assembly>
`;
}

export function generateCsproj(stateOrServer: WebServerState | ServerProfile): string {
  const srv = getPrimaryServer(stateOrServer);
  const arch = srv.mainExe.targetArchitecture ?? 'x86-universal';

  if (arch === 'x86-universal') {
    return `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>WinExe</OutputType>
    <!-- .NET Framework 4.7.2 x86: Native compatibility from Windows 7 SP1 through Windows 11 (32-bit & 64-bit) -->
    <TargetFramework>net472</TargetFramework>
    <PlatformTarget>x86</PlatformTarget>
    <UseWindowsForms>true</UseWindowsForms>
    <LangVersion>7.3</LangVersion>
    <AssemblyName>Launcher</AssemblyName>
    <RootNamespace>MuOnlineLauncher</RootNamespace>
    <ApplicationManifest>app.manifest</ApplicationManifest>
    <Product>${escapeCSharpString(srv.config.serverName)} Launcher</Product>
    <Version>${escapeCSharpString(srv.config.minLauncherVersion)}</Version>
  </PropertyGroup>
  <ItemGroup>
    <Reference Include="System.IO.Compression" />
    <Reference Include="System.IO.Compression.FileSystem" />
    <Reference Include="System.Net.Http" />
    <Reference Include="System.Runtime.Serialization" />
    <Reference Include="System.Web.Extensions" />
  </ItemGroup>
</Project>
`;
  }

  const rid = arch === 'net8-x86' ? 'win-x86' : 'win-x64';
  return `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>WinExe</OutputType>
    <TargetFramework>net8.0-windows</TargetFramework>
    <UseWindowsForms>true</UseWindowsForms>
    <AssemblyName>Launcher</AssemblyName>
    <RootNamespace>MuOnlineLauncher</RootNamespace>
    <ApplicationManifest>app.manifest</ApplicationManifest>
    <PublishSingleFile>true</PublishSingleFile>
    <SelfContained>true</SelfContained>
    <RuntimeIdentifier>${rid}</RuntimeIdentifier>
    <IncludeNativeLibrariesForSelfExtract>true</IncludeNativeLibrariesForSelfExtract>
    <Product>${escapeCSharpString(srv.config.serverName)} Launcher</Product>
    <Version>${escapeCSharpString(srv.config.minLauncherVersion)}</Version>
  </PropertyGroup>
</Project>
`;
}

export function generateBuildBat(stateOrServer?: WebServerState | ServerProfile): string {
  const srv = stateOrServer ? getPrimaryServer(stateOrServer) : undefined;
  const arch = srv?.mainExe.targetArchitecture ?? 'x86-universal';
  if (arch === 'x86-universal') {
    return `@echo off
setlocal
cd /d "%~dp0"
echo ============================================================
echo   Building Multi-Server Hextech Launcher.exe (Win7 - Win11 x86)
echo ============================================================
if not exist dist mkdir dist
set "CSC=%SystemRoot%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"
if not exist "%CSC%" set "CSC=%SystemRoot%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"
if exist "%CSC%" (
  echo [INFO] Compiling natively with built-in Windows .NET 4.x csc.exe...
  "%CSC%" /nologo /target:winexe /platform:x86 /optimize+ /win32manifest:app.manifest /out:dist\\Launcher.exe ^
    /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Net.Http.dll /r:System.Web.Extensions.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll ^
    Launcher.cs
  if %ERRORLEVEL% EQU 0 (
    echo.
    echo [SUCCESS] Built dist\\Launcher.exe (Universal 32-bit, runs on Win7/8/10/11)
    echo Copy dist\\Launcher.exe and Data\\launcher\\ into your MuOnline launcher folder.
    pause
    exit /b 0
  )
  echo [WARN] Built-in csc.exe exited with code %ERRORLEVEL%. Trying dotnet SDK...
)
where dotnet >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Could not compile with csc.exe and dotnet SDK was not found.
  echo Check errors above or install .NET Framework 4.7.2+ / .NET 8 SDK.
  pause
  exit /b 1
)
dotnet build MuLauncher.csproj -c Release -o ./dist
pause
`;
  }

  const rid = arch === 'net8-x86' ? 'win-x86' : 'win-x64';
  return `@echo off
echo ============================================================
echo   Building Standalone .NET 8 Windows Launcher.exe (${rid})
echo ============================================================
where dotnet >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] .NET 8 SDK is required. Download from https://dotnet.microsoft.com/download
  pause
  exit /b 1
)
dotnet publish MuLauncher.csproj -c Release -r ${rid} --self-contained true -p:PublishSingleFile=true -o ./dist
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Build failed.
  pause
  exit /b 1
)
echo.
echo [SUCCESS] Built ./dist/Launcher.exe
pause
`;
}

export function generateLauncherCs(
  stateOrServer: WebServerState | ServerProfile,
  serverBaseUrl: string
): string {
  const isState = 'servers' in stateOrServer;
  const servers: ServerProfile[] = isState ? stateOrServer.servers : [stateOrServer];
  const primary = getPrimaryServer(stateOrServer);
  const networkName = isState ? stateOrServer.networkName : primary.config.serverName;

  const resolved = resolveWebServerOrigin(primary.config, serverBaseUrl);
  const assetsDirWin = normalizeAssetsDir(primary.config.launcherAssetsDir).replace(/\//g, '\\');
  const registrySubkey = primary.mainExe.registryPath
    .replace(/^HKEY_CURRENT_USER\\?/i, '')
    .replace(/^HKCU\\?/i, '');

  const layerParts: string[] = [];
  if (primary.mainExe.dpiAwareness !== 'unaware') layerParts.push('HIGHDPIAWARE');
  if (primary.mainExe.windowsCompatLayer && primary.mainExe.windowsCompatLayer !== 'none') {
    layerParts.push(primary.mainExe.windowsCompatLayer);
  }
  if (primary.mainExe.requireAdmin) layerParts.push('RUNASADMIN');
  const appCompatValue = layerParts.length > 0 ? `~ ${layerParts.join(' ')}` : '';

  const seedServersCode = servers
    .map((srv) => {
      const srvResolved = resolveWebServerOrigin(srv.config, serverBaseUrl);
      const zipUrl = resolveClientZipUrl(srv, srvResolved.baseUrl);
      const updateUrl =
        srv.config.updateBaseUrl.trim() || `${srvResolved.baseUrl}/api/servers/${srv.id}/updates`;
      return `                new ServerProfileEntry {
                    Id = "${escapeCSharpString(srv.id)}",
                    Name = "${escapeCSharpString(srv.config.serverName)}",
                    ShortCode = "${escapeCSharpString(srv.shortCode)}",
                    Season = "${escapeCSharpString(srv.config.seasonLabel)}",
                    InstallDir = "${escapeCSharpString(srv.defaultInstallDir)}",
                    ClientZipUrl = "${escapeCSharpString(zipUrl)}",
                    ClientZipName = "${escapeCSharpString(srv.fullClientZip.packageName)}",
                    ManifestUrl = "${escapeCSharpString(srvResolved.baseUrl + '/api/servers/' + srv.id + '/manifest')}",
                    HandshakeUrl = "${escapeCSharpString(srvResolved.baseUrl + '/api/servers/' + srv.id + '/launch-handshake')}",
                    ChatUrl = "${escapeCSharpString(srvResolved.baseUrl + '/api/servers/' + srv.id + '/chat')}",
                    UpdateBaseUrl = "${escapeCSharpString(updateUrl)}",
                    ExecutableName = "${escapeCSharpString(srv.mainExe.executableName)}",
                    ConnectServerHost = "${escapeCSharpString(srv.config.connectServerHost)}",
                    ConnectServerPort = ${srv.config.connectServerPort},
                    CliTemplate = "${escapeCSharpString(srv.mainExe.cliTemplate)}",
                    MutexName = "${escapeCSharpString(srv.mainExe.mutexName)}",
                    ClientVersion = "${escapeCSharpString(srv.config.clientVersion)}",
                    DiscordInvite = "${escapeCSharpString(srv.discord?.inviteUrl || srv.config.discordUrl)}"
                }`;
    })
    .join(',\n');

  return `// Compatible with C# 7.3 (.NET Framework 4.7.2+ Win7-Win11) and .NET 8
// Multi-Server Hextech Launcher with Full .zip Client Installer + CRC32 AutoUpdate
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace MuOnlineLauncher
{
    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            ${
              primary.mainExe.forceTls12Legacy
                ? 'ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072 | (SecurityProtocolType)768 | SecurityProtocolType.Tls;'
                : '// Legacy TLS 1.2 shim disabled'
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new HextechLauncherForm());
        }
    }

    public sealed class ServerProfileEntry
    {
        public string Id = "";
        public string Name = "";
        public string ShortCode = "";
        public string Season = "";
        public string InstallDir = "";
        public string ClientZipUrl = "";
        public string ClientZipName = "";
        public string ManifestUrl = "";
        public string HandshakeUrl = "";
        public string ChatUrl = "";
        public string UpdateBaseUrl = "";
        public string ExecutableName = "main.exe";
        public string ConnectServerHost = "";
        public int ConnectServerPort = 44405;
        public string CliTemplate = "connect /u{HOST} /p{PORT} /t{TOKEN}";
        public string MutexName = "";
        public string ClientVersion = "";
        public string DiscordInvite = "";

        public override string ToString()
        {
            return ShortCode + "  |  " + Name;
        }
    }

    public sealed class LauncherIniConfig
    {
        public string NetworkName = "${escapeCSharpString(networkName)}";
        public string WebServerHost = "${escapeCSharpString(resolved.host)}";
        public int WebServerPort = ${resolved.port};
        public string Protocol = "${escapeCSharpString(resolved.protocol)}";
        public string BasePath = "${escapeCSharpString(resolved.basePath)}";
        public string AssetsDir = "${escapeCSharpString(assetsDirWin)}";
        public string CacheDir = "${escapeCSharpString(assetsDirWin)}\\\\cache";
        public string RegistrySubkey = "${escapeCSharpString(registrySubkey)}";
        public string AppCompatLayer = "${escapeCSharpString(appCompatValue)}";
        public bool EnforceMutex = ${primary.mainExe.enforceMutex ? 'true' : 'false'};
        public bool RequireAdmin = ${primary.mainExe.requireAdmin ? 'true' : 'false'};
        public bool EnforceWorkingDir = ${primary.mainExe.enforceWorkingDir ? 'true' : 'false'};
        public bool WriteRegistryOnLaunch = ${primary.mainExe.writeRegistryOnLaunch ? 'true' : 'false'};
        public bool Registry32BitView = ${primary.mainExe.registry32BitView ? 'true' : 'false'};
        public int MaxMultiClient = ${primary.mainExe.maxMultiClient};

        public List<ServerProfileEntry> Servers = new List<ServerProfileEntry>
        {
${seedServersCode}
        };

        public static LauncherIniConfig LoadFromClientRoot(string rootDir)
        {
            var cfg = new LauncherIniConfig();
            string iniPath = Path.Combine(rootDir, cfg.AssetsDir, "launcher.ini");
            if (!File.Exists(iniPath)) return cfg;

            var parsedSections = new Dictionary<string, Dictionary<string, string>>(StringComparer.OrdinalIgnoreCase);
            string section = "";
            foreach (string raw in File.ReadAllLines(iniPath))
            {
                string line = raw.Trim();
                if (line.Length == 0 || line.StartsWith(";") || line.StartsWith("#")) continue;
                if (line.StartsWith("[") && line.EndsWith("]"))
                {
                    section = line.Substring(1, line.Length - 2).Trim();
                    if (!parsedSections.ContainsKey(section))
                        parsedSections[section] = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                    continue;
                }
                int eq = line.IndexOf('=');
                if (eq > 0 && section.Length > 0)
                {
                    parsedSections[section][line.Substring(0, eq).Trim()] = line.Substring(eq + 1).Trim();
                }
            }

            if (parsedSections.ContainsKey("Launcher"))
            {
                var l = parsedSections["Launcher"];
                if (l.ContainsKey("NetworkName")) cfg.NetworkName = l["NetworkName"];
                if (l.ContainsKey("AssetsDir")) cfg.AssetsDir = l["AssetsDir"];
                if (l.ContainsKey("CacheDir")) cfg.CacheDir = l["CacheDir"];
            }

            if (parsedSections.ContainsKey("ServerList"))
            {
                var listSec = parsedSections["ServerList"];
                int count;
                if (listSec.ContainsKey("Count") && int.TryParse(listSec["Count"], out count) && count > 0)
                {
                    var loaded = new List<ServerProfileEntry>();
                    for (int i = 0; i < count; i++)
                    {
                        string key = "Server" + i;
                        if (!listSec.ContainsKey(key)) continue;
                        string srvId = listSec[key];
                        string secName = "Server." + srvId;
                        if (!parsedSections.ContainsKey(secName)) continue;
                        var s = parsedSections[secName];
                        int cp = 44405;
                        if (s.ContainsKey("ConnectServerPort")) int.TryParse(s["ConnectServerPort"], out cp);
                        loaded.Add(new ServerProfileEntry {
                            Id = srvId,
                            Name = s.ContainsKey("Name") ? s["Name"] : srvId,
                            ShortCode = s.ContainsKey("ShortCode") ? s["ShortCode"] : srvId,
                            Season = s.ContainsKey("Season") ? s["Season"] : "",
                            InstallDir = s.ContainsKey("InstallDir") ? s["InstallDir"] : Path.Combine(rootDir, srvId),
                            ClientZipUrl = s.ContainsKey("ClientZipUrl") ? s["ClientZipUrl"] : "",
                            ClientZipName = s.ContainsKey("ClientZipName") ? s["ClientZipName"] : srvId + "-client.zip",
                            ManifestUrl = s.ContainsKey("ManifestUrl") ? s["ManifestUrl"] : "",
                            HandshakeUrl = s.ContainsKey("HandshakeUrl") ? s["HandshakeUrl"] : "",
                            ChatUrl = s.ContainsKey("ChatUrl") ? s["ChatUrl"] : "",
                            UpdateBaseUrl = s.ContainsKey("UpdateBaseUrl") ? s["UpdateBaseUrl"] : "",
                            ExecutableName = s.ContainsKey("Executable") ? s["Executable"] : "main.exe",
                            ConnectServerHost = s.ContainsKey("ConnectServerHost") ? s["ConnectServerHost"] : "",
                            ConnectServerPort = cp,
                            CliTemplate = s.ContainsKey("CliTemplate") ? s["CliTemplate"] : "connect /u{HOST} /p{PORT} /t{TOKEN}",
                            MutexName = s.ContainsKey("MutexName") ? s["MutexName"] : "",
                            ClientVersion = s.ContainsKey("ClientVersion") ? s["ClientVersion"] : "1.0.0",
                            DiscordInvite = s.ContainsKey("DiscordInvite") ? s["DiscordInvite"] : ""
                        });
                    }
                    if (loaded.Count > 0) cfg.Servers = loaded;
                }
            }
            return cfg;
        }
    }

    public static class Crc32Helper
    {
        private static readonly uint[] Table = BuildTable();

        private static uint[] BuildTable()
        {
            var table = new uint[256];
            for (uint i = 0; i < 256; i++)
            {
                uint c = i;
                for (int k = 0; k < 8; k++)
                    c = (c & 1) != 0 ? 0xEDB88320u ^ (c >> 1) : c >> 1;
                table[i] = c;
            }
            return table;
        }

        public static string ComputeFileHex(string path)
        {
            uint crc = 0xFFFFFFFFu;
            byte[] buffer = new byte[65536];
            using (var fs = File.OpenRead(path))
            {
                int read;
                while ((read = fs.Read(buffer, 0, buffer.Length)) > 0)
                {
                    for (int i = 0; i < read; i++)
                        crc = Table[(crc ^ buffer[i]) & 0xFF] ^ (crc >> 8);
                }
            }
            return (crc ^ 0xFFFFFFFFu).ToString("X8");
        }
    }

    public sealed class HextechLauncherForm : Form
    {
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromMinutes(30) };
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 16777216 };
        private readonly string _launcherRoot = AppDomain.CurrentDomain.BaseDirectory;
        private readonly LauncherIniConfig _cfg;
        private readonly List<Mutex> _heldMutexes = new List<Mutex>();

        private readonly Panel _topBar = new Panel();
        private readonly Panel _serverRail = new Panel();
        private readonly Panel _splashHeader = new Panel();
        private readonly Panel _overviewModule = new Panel();
        private readonly Panel _chatModule = new Panel();

        private readonly ListBox _serverListBox = new ListBox();
        private readonly Label _networkTitle = new Label();
        private readonly Label _serverHeader = new Label();
        private readonly Label _serverMetaLabel = new Label();
        private readonly Label _installPathLabel = new Label();
        private readonly Label _statusLabel = new Label();
        private readonly ProgressBar _progressBar = new ProgressBar();
        private readonly Button _overviewTabButton = new Button();
        private readonly Button _chatTabButton = new Button();
        private readonly Button _discordButton = new Button();
        private readonly Button _installZipButton = new Button();
        private readonly Button _updateButton = new Button();
        private readonly Button _playButton = new Button();
        private readonly CheckBox _windowModeBox = new CheckBox();
        private readonly ComboBox _resolutionBox = new ComboBox();
        private readonly ComboBox _presetBox = new ComboBox();
        private readonly TextBox _chatFeedBox = new TextBox();
        private readonly TextBox _chatInputBox = new TextBox();
        private readonly Button _chatSendButton = new Button();

        private ServerProfileEntry ActiveServer
        {
            get
            {
                var selected = _serverListBox.SelectedItem as ServerProfileEntry;
                return selected ?? _cfg.Servers[0];
            }
        }

        public HextechLauncherForm()
        {
            _cfg = LauncherIniConfig.LoadFromClientRoot(_launcherRoot);
            Directory.CreateDirectory(Path.Combine(_launcherRoot, _cfg.AssetsDir));
            Directory.CreateDirectory(Path.Combine(_launcherRoot, _cfg.CacheDir));

            Text = _cfg.NetworkName + " — Multi-Server Launcher (800x600)";
            AccessibleName = _cfg.NetworkName + " Multi-Server Launcher Window";
            AccessibleDescription = "League-style Hextech game launcher supporting full .zip installation, silent updates, 30-message Game Chat, Discord integration, and config.ini configuration.";
            ClientSize = new Size(800, 600);
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            KeyPreview = true;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(1, 10, 19);
            ForeColor = Color.FromArgb(240, 230, 210);

            BuildTopActionBar();
            BuildServerRail();
            BuildSplashHeader();
            BuildOverviewModule();
            BuildChatModule();

            KeyDown += async (sender, e) =>
            {
                if (e.KeyCode == Keys.F5 && _updateButton.Enabled)
                    await RunAutoUpdateAsync(ActiveServer);
                else if (e.Alt && e.KeyCode == Keys.D1)
                    SwitchModuleTab(true);
                else if (e.Alt && e.KeyCode == Keys.D2)
                {
                    SwitchModuleTab(false);
                    await LoadChatMessagesAsync(ActiveServer);
                }
            };

            Controls.AddRange(new Control[] {
                _topBar, _serverRail, _splashHeader, _overviewModule, _chatModule
            });

            SwitchModuleTab(true);
            RefreshServerStateUi();
        }

        private void BuildTopActionBar()
        {
            _topBar.SetBounds(0, 0, 800, 62);
            _topBar.BackColor = Color.FromArgb(9, 20, 40);

            _playButton.Text = "&PLAY";
            _playButton.AccessibleName = "Play Selected Server";
            _playButton.AccessibleDescription = "Verifies main.exe pre-flight requirements and launches the selected MuOnline server.";
            _playButton.FlatStyle = FlatStyle.Flat;
            _playButton.FlatAppearance.BorderColor = Color.FromArgb(200, 170, 110);
            _playButton.BackColor = Color.FromArgb(30, 35, 40);
            _playButton.ForeColor = Color.FromArgb(240, 230, 210);
            _playButton.Font = new Font("Segoe UI", 10.5f, FontStyle.Bold);
            _playButton.TabIndex = 0;
            _playButton.SetBounds(16, 12, 148, 38);
            _playButton.Click += async delegate { await LaunchMainExeAsync(ActiveServer); };

            _overviewTabButton.Text = "HOME (Alt+1)";
            _overviewTabButton.AccessibleName = "Home Overview Tab";
            _overviewTabButton.FlatStyle = FlatStyle.Flat;
            _overviewTabButton.FlatAppearance.BorderSize = 0;
            _overviewTabButton.BackColor = Color.FromArgb(9, 20, 40);
            _overviewTabButton.ForeColor = Color.FromArgb(200, 170, 110);
            _overviewTabButton.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            _overviewTabButton.TabIndex = 1;
            _overviewTabButton.SetBounds(182, 16, 120, 30);
            _overviewTabButton.Click += delegate { SwitchModuleTab(true); };

            _chatTabButton.Text = "CHAT (Alt+2)";
            _chatTabButton.AccessibleName = "Game Chat 30 Messages Tab";
            _chatTabButton.FlatStyle = FlatStyle.Flat;
            _chatTabButton.FlatAppearance.BorderSize = 0;
            _chatTabButton.BackColor = Color.FromArgb(9, 20, 40);
            _chatTabButton.ForeColor = Color.FromArgb(160, 155, 140);
            _chatTabButton.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            _chatTabButton.TabIndex = 2;
            _chatTabButton.SetBounds(308, 16, 120, 30);
            _chatTabButton.Click += async delegate { SwitchModuleTab(false); await LoadChatMessagesAsync(ActiveServer); };

            _discordButton.Text = "DISCORD";
            _discordButton.AccessibleName = "Join Server Discord";
            _discordButton.FlatStyle = FlatStyle.Flat;
            _discordButton.FlatAppearance.BorderColor = Color.FromArgb(88, 101, 242);
            _discordButton.BackColor = Color.FromArgb(22, 28, 48);
            _discordButton.ForeColor = Color.FromArgb(165, 180, 252);
            _discordButton.Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            _discordButton.TabIndex = 3;
            _discordButton.SetBounds(504, 15, 102, 32);
            _discordButton.Click += delegate {
                if (!string.IsNullOrWhiteSpace(ActiveServer.DiscordInvite))
                    Process.Start(new ProcessStartInfo(ActiveServer.DiscordInvite) { UseShellExecute = true });
            };

            _updateButton.Text = "&SYNC CLIENT (F5)";
            _updateButton.AccessibleName = "Verify and Sync Client";
            _updateButton.FlatStyle = FlatStyle.Flat;
            _updateButton.FlatAppearance.BorderColor = Color.FromArgb(70, 55, 20);
            _updateButton.BackColor = Color.FromArgb(1, 10, 19);
            _updateButton.ForeColor = Color.FromArgb(200, 170, 110);
            _updateButton.Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            _updateButton.TabIndex = 4;
            _updateButton.SetBounds(618, 15, 166, 32);
            _updateButton.Click += async delegate { await RunAutoUpdateAsync(ActiveServer); };

            _topBar.Controls.AddRange(new Control[] {
                _playButton, _overviewTabButton, _chatTabButton, _discordButton, _updateButton
            });
        }

        private void BuildServerRail()
        {
            _serverRail.SetBounds(0, 62, 212, 538);
            _serverRail.BackColor = Color.FromArgb(7, 16, 32);

            _networkTitle.Text = "GAME SERVERS (" + _cfg.Servers.Count + ")";
            _networkTitle.AccessibleName = "Game Servers Heading";
            _networkTitle.Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            _networkTitle.ForeColor = Color.FromArgb(160, 155, 140);
            _networkTitle.SetBounds(14, 14, 184, 22);

            _serverListBox.AccessibleName = "Game Server Selector List";
            _serverListBox.AccessibleDescription = "Use Up and Down arrows to switch between Season X, Classic 99b, and Season 6 realms.";
            _serverListBox.BackColor = Color.FromArgb(9, 20, 40);
            _serverListBox.ForeColor = Color.FromArgb(240, 230, 210);
            _serverListBox.BorderStyle = BorderStyle.FixedSingle;
            _serverListBox.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            _serverListBox.ItemHeight = 28;
            _serverListBox.TabIndex = 4;
            _serverListBox.SetBounds(14, 42, 184, 480);
            foreach (var srv in _cfg.Servers) _serverListBox.Items.Add(srv);
            _serverListBox.SelectedIndex = 0;
            _serverListBox.SelectedIndexChanged += delegate { RefreshServerStateUi(); };

            _serverRail.Controls.AddRange(new Control[] { _networkTitle, _serverListBox });
        }

        private void BuildSplashHeader()
        {
            _splashHeader.SetBounds(212, 62, 588, 132);
            _splashHeader.BackColor = Color.FromArgb(11, 24, 46);

            _serverHeader.Font = new Font("Georgia", 18, FontStyle.Bold);
            _serverHeader.ForeColor = Color.FromArgb(240, 230, 210);
            _serverHeader.SetBounds(20, 24, 548, 36);

            _serverMetaLabel.Font = new Font("Segoe UI", 9.5f);
            _serverMetaLabel.ForeColor = Color.FromArgb(200, 170, 110);
            _serverMetaLabel.SetBounds(20, 66, 548, 22);

            _installPathLabel.Font = new Font("Consolas", 8.5f);
            _installPathLabel.ForeColor = Color.FromArgb(160, 155, 140);
            _installPathLabel.SetBounds(20, 94, 548, 20);

            _splashHeader.Controls.AddRange(new Control[] {
                _serverHeader, _serverMetaLabel, _installPathLabel
            });
        }

        private void BuildOverviewModule()
        {
            _overviewModule.SetBounds(212, 194, 588, 406);
            _overviewModule.BackColor = Color.FromArgb(1, 10, 19);

            _statusLabel.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            _statusLabel.ForeColor = Color.FromArgb(10, 200, 185);
            _statusLabel.SetBounds(20, 24, 548, 34);

            _progressBar.AccessibleName = "Client Zip Installation and Update Progress";
            _progressBar.SetBounds(20, 68, 548, 22);

            _windowModeBox.Text = "&Windowed Mode (HKCU\\\\Software\\\\Webzen\\\\Mu\\\\Config)";
            _windowModeBox.AccessibleName = "Windowed Mode Option";
            _windowModeBox.Checked = true;
            _windowModeBox.TabIndex = 5;
            _windowModeBox.SetBounds(20, 118, 460, 24);

            _resolutionBox.AccessibleName = "Screen Resolution Preset";
            _resolutionBox.DropDownStyle = ComboBoxStyle.DropDownList;
            _resolutionBox.Items.AddRange(new object[] { "640x480", "800x600", "1024x768", "1280x1024", "1366x768", "1600x900", "1920x1080", "2560x1440" });
            _resolutionBox.SelectedIndex = 6;
            _resolutionBox.TabIndex = 6;
            _resolutionBox.SetBounds(20, 154, 260, 28);

            _presetBox.AccessibleName = "config.ini Graphics Preset";
            _presetBox.DropDownStyle = ComboBoxStyle.DropDownList;
            _presetBox.Items.AddRange(new object[] { "Low (Legacy PC)", "Medium", "High (Default)", "Ultra" });
            _presetBox.SelectedIndex = ${primary.rootConfigIni?.graphics.GraphicsPreset ?? 2};
            _presetBox.TabIndex = 7;
            _presetBox.SetBounds(296, 154, 272, 28);

            _installZipButton.Text = "&INSTALL .ZIP CLIENT";
            _installZipButton.AccessibleName = "Download and Install Full Client .zip";
            _installZipButton.FlatStyle = FlatStyle.Flat;
            _installZipButton.BackColor = Color.FromArgb(10, 200, 185);
            _installZipButton.ForeColor = Color.FromArgb(1, 10, 19);
            _installZipButton.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            _installZipButton.TabIndex = 8;
            _installZipButton.SetBounds(20, 326, 230, 42);
            _installZipButton.Click += async delegate { await InstallZipClientAsync(ActiveServer); };

            _overviewModule.Controls.AddRange(new Control[] {
                _statusLabel, _progressBar, _windowModeBox, _resolutionBox, _presetBox, _installZipButton
            });
        }

        private void BuildChatModule()
        {
            _chatModule.SetBounds(212, 194, 588, 406);
            _chatModule.BackColor = Color.FromArgb(1, 10, 19);

            _chatFeedBox.Multiline = true;
            _chatFeedBox.ReadOnly = true;
            _chatFeedBox.ScrollBars = ScrollBars.Vertical;
            _chatFeedBox.BorderStyle = BorderStyle.FixedSingle;
            _chatFeedBox.BackColor = Color.FromArgb(9, 20, 40);
            _chatFeedBox.ForeColor = Color.FromArgb(240, 230, 210);
            _chatFeedBox.Font = new Font("Segoe UI", 9.5f);
            _chatFeedBox.AccessibleName = "Game Chat Last 30 Messages";
            _chatFeedBox.SetBounds(20, 20, 548, 310);

            _chatInputBox.AccessibleName = "Send Game Chat Message";
            _chatInputBox.BackColor = Color.FromArgb(9, 20, 40);
            _chatInputBox.ForeColor = Color.FromArgb(240, 230, 210);
            _chatInputBox.BorderStyle = BorderStyle.FixedSingle;
            _chatInputBox.Font = new Font("Segoe UI", 9.5f);
            _chatInputBox.SetBounds(20, 342, 438, 30);

            _chatSendButton.Text = "SEND";
            _chatSendButton.AccessibleName = "Send Chat Message";
            _chatSendButton.FlatStyle = FlatStyle.Flat;
            _chatSendButton.BackColor = Color.FromArgb(200, 170, 110);
            _chatSendButton.ForeColor = Color.FromArgb(1, 10, 19);
            _chatSendButton.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            _chatSendButton.SetBounds(468, 342, 100, 30);
            _chatSendButton.Click += async delegate { await SendChatMessageAsync(ActiveServer); };

            _chatModule.Controls.AddRange(new Control[] { _chatFeedBox, _chatInputBox, _chatSendButton });
        }

        private void SwitchModuleTab(bool showOverview)
        {
            _overviewModule.Visible = showOverview;
            _chatModule.Visible = !showOverview;
            _overviewTabButton.ForeColor = showOverview ? Color.FromArgb(200, 170, 110) : Color.FromArgb(160, 155, 140);
            _chatTabButton.ForeColor = !showOverview ? Color.FromArgb(200, 170, 110) : Color.FromArgb(160, 155, 140);
        }

        private async Task LoadChatMessagesAsync(ServerProfileEntry srv)
        {
            if (string.IsNullOrWhiteSpace(srv.ChatUrl)) return;
            try
            {
                string raw = await Http.GetStringAsync(srv.ChatUrl);
                var dto = Json.Deserialize<Dictionary<string, object>>(raw);
                var list = dto != null && dto.ContainsKey("messages") ? dto["messages"] as ArrayList : null;
                var sb = new StringBuilder();
                if (list != null)
                {
                    foreach (Dictionary<string, object> m in list)
                    {
                        sb.AppendLine("[" + Convert.ToString(m["channel"]) + "] " + Convert.ToString(m["author"]) + ": " + Convert.ToString(m["text"]));
                    }
                }
                _chatFeedBox.Text = sb.Length > 0 ? sb.ToString() : "No chat messages yet.";
            }
            catch
            {
                _chatFeedBox.Text = "Unable to connect to Game Chat.";
            }
        }

        private async Task SendChatMessageAsync(ServerProfileEntry srv)
        {
            string txt = _chatInputBox.Text.Trim();
            if (txt.Length == 0 || string.IsNullOrWhiteSpace(srv.ChatUrl)) return;
            try
            {
                string payload = Json.Serialize(new Dictionary<string, string> {
                    { "author", Environment.UserName },
                    { "channel", "Global" },
                    { "text", txt }
                });
                await Http.PostAsync(srv.ChatUrl, new StringContent(payload, Encoding.UTF8, "application/json"));
                _chatInputBox.Text = "";
                await LoadChatMessagesAsync(srv);
            }
            catch { }
        }

        private void RefreshServerStateUi()
        {
            var srv = ActiveServer;
            _serverHeader.Text = srv.Name;
            _serverMetaLabel.Text = srv.ShortCode + "  ·  " + srv.Season + "  ·  v" + srv.ClientVersion;
            _installPathLabel.Text = "%root%: " + srv.InstallDir;

            bool isInstalled = File.Exists(Path.Combine(srv.InstallDir, srv.ExecutableName));
            _installZipButton.Visible = !isInstalled;
            _updateButton.Enabled = isInstalled;
            _playButton.Enabled = isInstalled;
            _statusLabel.Text = isInstalled
                ? "Ready to Play (" + srv.Name + " v" + srv.ClientVersion + ")"
                : "Not installed yet. Click INSTALL .ZIP CLIENT to get " + srv.Name;
        }

        // STAGE 1 (Distinct from AutoUpdates): Download .zip package and extract simultaneously
        private async Task InstallZipClientAsync(ServerProfileEntry srv)
        {
            _installZipButton.Enabled = false;
            _progressBar.Value = 0;
            try
            {
                Directory.CreateDirectory(srv.InstallDir);
                string cacheZipPath = Path.Combine(_launcherRoot, _cfg.CacheDir, srv.ClientZipName);
                Directory.CreateDirectory(Path.GetDirectoryName(cacheZipPath));

                _statusLabel.Text = "Downloading full client package " + srv.ClientZipName + "...";
                using (var resp = await Http.GetAsync(srv.ClientZipUrl, HttpCompletionOption.ResponseHeadersRead))
                {
                    resp.EnsureSuccessStatusCode();
                    long totalBytes = resp.Content.Headers.ContentLength ?? -1;
                    using (var netStream = await resp.Content.ReadAsStreamAsync())
                    using (var fileStream = File.Create(cacheZipPath))
                    {
                        byte[] buf = new byte[65536];
                        long received = 0;
                        int read;
                        while ((read = await netStream.ReadAsync(buf, 0, buf.Length)) > 0)
                        {
                            await fileStream.WriteAsync(buf, 0, read);
                            received += read;
                            if (totalBytes > 0)
                                _progressBar.Value = Math.Min(65, (int)(received * 65.0 / totalBytes));
                        }
                    }
                }

                _statusLabel.Text = "Extracting .zip client archive to " + srv.InstallDir + "...";
                await Task.Run(() =>
                {
                    using (var archive = ZipFile.OpenRead(cacheZipPath))
                    {
                        int count = Math.Max(1, archive.Entries.Count);
                        int done = 0;
                        string fullRoot = Path.GetFullPath(srv.InstallDir);
                        foreach (var entry in archive.Entries)
                        {
                            if (string.IsNullOrEmpty(entry.Name)) { done++; continue; }
                            string destPath = Path.GetFullPath(Path.Combine(fullRoot, entry.FullName));
                            if (!destPath.StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase)) continue;
                            Directory.CreateDirectory(Path.GetDirectoryName(destPath));
                            entry.ExtractToFile(destPath, true);
                            done++;
                            BeginInvoke((Action)(() => _progressBar.Value = 65 + Math.Min(35, (int)(done * 35.0 / count))));
                        }
                    }
                });

                RefreshServerStateUi();
                _statusLabel.Text = "Installed " + srv.Name + " from .zip archive. Running update check...";
                await RunAutoUpdateAsync(srv);
            }
            catch (Exception ex)
            {
                _statusLabel.Text = "Client .zip installation failed: " + ex.Message;
            }
            finally
            {
                _installZipButton.Enabled = true;
            }
        }

        // STAGE 2: Incremental CRC32 Delta AutoUpdate (only runs after client installation)
        private async Task RunAutoUpdateAsync(ServerProfileEntry srv)
        {
            _updateButton.Enabled = false;
            _playButton.Enabled = false;
            _progressBar.Value = 0;
            try
            {
                _statusLabel.Text = "Syncing client...";
                string rawJson = await Http.GetStringAsync(srv.ManifestUrl);
                var manifest = Json.Deserialize<Dictionary<string, object>>(rawJson);

                bool maint = manifest.ContainsKey("maintenanceMode") && Convert.ToBoolean(manifest["maintenanceMode"]);
                if (maint)
                {
                    _statusLabel.Text = "Maintenance: " + Convert.ToString(manifest["maintenanceMessage"]);
                    return;
                }

                string clientVersion = Convert.ToString(manifest["clientVersion"]);
                string updateBaseUrl = Convert.ToString(manifest["updateBaseUrl"]).TrimEnd('/');
                var files = manifest["files"] as ArrayList ?? new ArrayList();
                string cacheRoot = Path.Combine(_launcherRoot, _cfg.CacheDir, srv.Id);
                Directory.CreateDirectory(cacheRoot);

                int total = Math.Max(1, files.Count);
                int processed = 0;
                foreach (Dictionary<string, object> entry in files)
                {
                    string rel = Convert.ToString(entry["relativePath"]);
                    string expectedCrc = Convert.ToString(entry["crc32"]);
                    string safeRel = rel.Replace('/', Path.DirectorySeparatorChar);
                    string targetPath = Path.GetFullPath(Path.Combine(srv.InstallDir, safeRel));
                    if (!targetPath.StartsWith(Path.GetFullPath(srv.InstallDir), StringComparison.OrdinalIgnoreCase))
                        throw new InvalidOperationException("Unsafe manifest path: " + rel);

                    bool needsDownload = !File.Exists(targetPath) ||
                        !string.Equals(Crc32Helper.ComputeFileHex(targetPath), expectedCrc, StringComparison.OrdinalIgnoreCase);

                    if (needsDownload)
                    {
                        _statusLabel.Text = "Updating client (" + processed + "/" + total + ")...";
                        Directory.CreateDirectory(Path.GetDirectoryName(targetPath));
                        byte[] bytes = await Http.GetByteArrayAsync(updateBaseUrl + "/" + rel.TrimStart('/'));
                        File.WriteAllBytes(targetPath, bytes);
                    }
                    processed++;
                    _progressBar.Value = Math.Min(100, (int)(processed * 100.0 / total));
                }

                _statusLabel.Text = srv.Name + " v" + clientVersion + " — Ready to PLAY.";
                _playButton.Enabled = true;
            }
            catch (Exception ex)
            {
                _statusLabel.Text = "AutoUpdate failed: " + ex.Message;
            }
            finally
            {
                _updateButton.Enabled = true;
            }
        }

        private void ApplyMuRegistryAndConfigIni(ServerProfileEntry srv, string mainExeFullPath)
        {
            if (_cfg.WriteRegistryOnLaunch)
            {
                RegistryView view = _cfg.Registry32BitView ? RegistryView.Registry32 : RegistryView.Default;
                using (var baseKey = RegistryKey.OpenBaseKey(RegistryHive.CurrentUser, view))
                using (var key = baseKey.CreateSubKey(_cfg.RegistrySubkey))
                {
                    if (key != null)
                    {
                        key.SetValue("Resolution", _resolutionBox.SelectedIndex, RegistryValueKind.DWord);
                        key.SetValue("WindowMode", _windowModeBox.Checked ? 1 : 0, RegistryValueKind.DWord);
                        key.SetValue("ColorDepth", 1, RegistryValueKind.DWord);
                        key.SetValue("SoundOnOff", 1, RegistryValueKind.DWord);
                        key.SetValue("MusicOnOff", 1, RegistryValueKind.DWord);
                        key.SetValue("LangSelection", "Eng", RegistryValueKind.String);
                    }
                }
            }

            if (!string.IsNullOrEmpty(_cfg.AppCompatLayer))
            {
                using (var layersKey = Registry.CurrentUser.CreateSubKey(@"Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers"))
                {
                    if (layersKey != null) layersKey.SetValue(mainExeFullPath, _cfg.AppCompatLayer, RegistryValueKind.String);
                }
            }

            string rootConfigPath = Path.Combine(srv.InstallDir, "config.ini");
            if (File.Exists(rootConfigPath))
            {
                var lines = new List<string>(File.ReadAllLines(rootConfigPath));
                bool inGraphics = false;
                for (int i = 0; i < lines.Count; i++)
                {
                    string t = lines[i].Trim();
                    if (t.StartsWith("[")) inGraphics = string.Equals(t, "[Graphics]", StringComparison.OrdinalIgnoreCase);
                    else if (inGraphics && t.StartsWith("GraphicsPreset=", StringComparison.OrdinalIgnoreCase))
                        lines[i] = "GraphicsPreset=" + _presetBox.SelectedIndex;
                }
                File.WriteAllLines(rootConfigPath, lines);
            }
        }

        private async Task LaunchMainExeAsync(ServerProfileEntry srv)
        {
            try
            {
                string mainExePath = Path.Combine(srv.InstallDir, srv.ExecutableName);
                if (!File.Exists(mainExePath))
                {
                    MessageBox.Show("Client not installed at " + srv.InstallDir, srv.Name);
                    return;
                }

                ApplyMuRegistryAndConfigIni(srv, mainExePath);
                if (_cfg.EnforceMutex && !string.IsNullOrWhiteSpace(srv.MutexName))
                    _heldMutexes.Add(new Mutex(false, srv.MutexName));

                string token = "LOCAL_LAUNCH";
                try
                {
                    var body = new StringContent("{\\"launcherVersion\\":\\"${escapeCSharpString(primary.config.minLauncherVersion)}\\"}", Encoding.UTF8, "application/json");
                    var resp = await Http.PostAsync(srv.HandshakeUrl, body);
                    var dto = Json.Deserialize<Dictionary<string, object>>(await resp.Content.ReadAsStringAsync());
                    if (dto != null && dto.ContainsKey("allowed") && !Convert.ToBoolean(dto["allowed"]))
                    {
                        MessageBox.Show(dto.ContainsKey("reason") ? Convert.ToString(dto["reason"]) : "Launch blocked.", srv.Name);
                        return;
                    }
                    if (dto != null && dto.ContainsKey("launchToken") && dto["launchToken"] != null)
                        token = Convert.ToString(dto["launchToken"]);
                }
                catch { }

                string args = srv.CliTemplate
                    .Replace("{HOST}", srv.ConnectServerHost)
                    .Replace("{PORT}", srv.ConnectServerPort.ToString())
                    .Replace("{TOKEN}", token)
                    .Replace("{LANG}", "Eng")
                    .Replace("{ACCOUNT}", "");

                var psi = new ProcessStartInfo
                {
                    FileName = mainExePath,
                    Arguments = args,
                    WorkingDirectory = _cfg.EnforceWorkingDir ? srv.InstallDir : Environment.CurrentDirectory,
                    UseShellExecute = _cfg.RequireAdmin,
                    Verb = _cfg.RequireAdmin ? "runas" : string.Empty
                };
                Process.Start(psi);
                _statusLabel.Text = "Launched " + srv.Name + " (" + args + ")";
            }
            catch (Exception ex)
            {
                MessageBox.Show("Failed to launch " + srv.ExecutableName + ": " + ex.Message, srv.Name);
            }
        }
    }
}
`;
}

export function generateReadmeMd(stateOrServer: WebServerState | ServerProfile, serverBaseUrl: string): string {
  const srv = getPrimaryServer(stateOrServer);
  const resolved = resolveWebServerOrigin(srv.config, serverBaseUrl);
  const assetsDirWin = normalizeAssetsDir(srv.config.launcherAssetsDir).replace(/\//g, '\\');
  const servers = 'servers' in stateOrServer ? stateOrServer.servers : [stateOrServer];

  return `# ${srv.config.serverName} — Multi-Server Launcher.exe Windows Build Kit

Engineered in a **League of Legends Hextech-style multi-server shell** supporting **Win7 SP1 through Win11 (32-bit & 64-bit)**.

## Multi-Server Support & Full .zip Client Installation
${servers
  .map(
    (s) =>
      `- **${s.config.serverName} (${s.shortCode})** — Full Client Archive: \`${s.fullClientZip.packageName}\` -> \`${s.defaultInstallDir}\``
  )
  .join('\n')}

- **Stage 1 (Full Client Install)**: Downloads the selected server's \`.zip\` archive and extracts \`main.exe\`, \`config.ini\`, and base \`Data/\` into its dedicated server folder.
- **Stage 2 (AutoUpdate)**: Separate IEEE 802.3 CRC32 delta patch verification against \`/api/servers/<id>/manifest\`.

## Client Folder Layout (\`%root%\`)
\`\`\`
%root%\\
├── Launcher.exe
├── ${srv.mainExe.executableName}
├── config.ini                (Graphics, Presets, CEffect, Language)
└── ${assetsDirWin}\\
    ├── launcher.ini          (WebServer IP/Domain: ${resolved.origin} + [ServerList])
    ├── version.dat           (Current version: ${srv.config.clientVersion})
    ├── cache\\                (Downloaded .zip installers & delta patches)
    └── assets\\
\`\`\`
`;
}
