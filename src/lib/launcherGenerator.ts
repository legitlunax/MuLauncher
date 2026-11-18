import { normalizeCastleSiegeConfig } from './castleSiege';
import {
  EMBEDDED_CASTLES_BG_PNG_BASE64,
  EMBEDDED_LAUNCHER_ICON_ICO_BASE64,
  EMBEDDED_LAUNCHER_LOGO_PNG_BASE64,
} from './launcherBranding';
import {
  normalizeAssetsDir,
  resolveClientZipUrl,
  resolveServerLinks,
  resolveWebServerOrigin,
} from './launcherIni';
import {
  EMBEDDED_LEXEND_BOLD_TTF_BASE64,
  EMBEDDED_LEXEND_REGULAR_TTF_BASE64,
} from './lexendFontAsset';
import { getActiveServer } from './seedState';
import { normalizeServerCardColor } from './serverColors';
import type { ServerProfile, WebServerState } from './types';

function escapeCSharpString(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/[^\x00-\x7F]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function formatCSharpStringExpr(input: string, indent: string): string {
  const escaped = escapeCSharpString(input);
  if (escaped.length <= 900) return `"${escaped}"`;
  const parts: string[] = [];
  let idx = 0;
  while (idx < escaped.length) {
    let end = Math.min(idx + 900, escaped.length);
    if (end < escaped.length) {
      // Do not split inside an escape sequence (\n, \r, \", \\, \uXXXX)
      let backslashes = 0;
      for (let p = end - 1; p >= idx && escaped[p] === '\\'; p--) backslashes++;
      if (backslashes % 2 === 1) end--;
      const tail = escaped.slice(Math.max(idx, end - 5), end);
      const uMatch = tail.match(/\\u[0-9a-fA-F]{0,3}$/);
      if (uMatch && uMatch.index !== undefined) {
        const uStart = Math.max(idx, end - 5) + uMatch.index;
        if (uStart > idx) end = uStart;
      }
    }
    if (end <= idx) end = Math.min(idx + 900, escaped.length);
    parts.push(`${indent}    "${escaped.slice(idx, end)}"`);
    idx = end;
  }
  return `string.Concat(new string[] {\n${parts.join(',\n')}\n${indent}})`;
}

function escapeXmlText(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatCSharpChunkedBase64(modifier: string, fieldName: string, base64: string): string {
  const clean = (base64 || '').replace(/\s+/g, '');
  const chunks: string[] = [];
  for (let i = 0; i < clean.length; i += 2000) {
    chunks.push(`            "${clean.slice(i, i + 2000)}"`);
  }
  if (chunks.length === 0) chunks.push('            ""');
  return `        ${modifier} static readonly string ${fieldName} = string.Concat(new string[] {\n${chunks.join(',\n')}\n        });`;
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
    <ApplicationIcon Condition="Exists('app.ico')">app.ico</ApplicationIcon>
    <Product>${escapeXmlText(srv.config.serverName)} Launcher</Product>
    <Version>${escapeXmlText(srv.config.minLauncherVersion)}</Version>
  </PropertyGroup>
  <ItemGroup Condition="'$(TargetFramework)' == 'net472'">
    <Reference Include="System.IO.Compression" />
    <Reference Include="System.IO.Compression.FileSystem" />
    <Reference Include="System.Net.Http" />
    <PackageReference Include="Microsoft.NETFramework.ReferenceAssemblies" Version="1.0.3" PrivateAssets="all" />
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
    <Nullable>disable</Nullable>
    <ImplicitUsings>disable</ImplicitUsings>
    <AssemblyName>Launcher</AssemblyName>
    <RootNamespace>MuOnlineLauncher</RootNamespace>
    <ApplicationManifest>app.manifest</ApplicationManifest>
    <ApplicationIcon Condition="Exists('app.ico')">app.ico</ApplicationIcon>
    <PublishSingleFile>true</PublishSingleFile>
    <SelfContained>true</SelfContained>
    <RuntimeIdentifier>${rid}</RuntimeIdentifier>
    <IncludeNativeLibrariesForSelfExtract>true</IncludeNativeLibrariesForSelfExtract>
    <Product>${escapeXmlText(srv.config.serverName)} Launcher</Product>
    <Version>${escapeXmlText(srv.config.minLauncherVersion)}</Version>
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
set "CSC=%SystemRoot%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"
if not exist "%CSC%" set "CSC=%SystemRoot%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"
if not exist "%CSC%" goto :try_dotnet
echo [INFO] Compiling natively with built-in Windows .NET 4.x csc.exe...
set "ICON_ARG="
set "MANIFEST_ARG="
if exist app.manifest set "MANIFEST_ARG=/win32manifest:app.manifest"
if not exist app.ico if exist Data\\launcher\\assets\\app.ico copy /Y Data\\launcher\\assets\\app.ico app.ico >nul
if not exist app.ico (
  powershell -NoProfile -Command "$m = [regex]::Match([IO.File]::ReadAllText('Launcher.cs'), '(?s)EmbeddedAppIcoBase64\\s*=\\s*string\\.Concat\\(new string\\[\\]\\s*\\{(.*?)\\}\\);'); if($m.Success){ $b64 = ($m.Groups[1].Value -replace '[\\s\\x22,]', ''); [IO.File]::WriteAllBytes('app.ico',[Convert]::FromBase64String($b64)) }" >nul 2>nul
)
if exist app.ico set "ICON_ARG=/win32icon:app.ico"
"%CSC%" /nologo /codepage:65001 /target:winexe /platform:x86 /optimize+ %ICON_ARG% %MANIFEST_ARG% /out:dist\\Launcher.exe ^
  /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Net.Http.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll ^
  Launcher.cs
if %ERRORLEVEL% NEQ 0 (
  echo [WARN] Built-in csc.exe exited with code %ERRORLEVEL%. Trying dotnet SDK...
  goto :try_dotnet
)
if exist Data xcopy /E /I /Y /Q Data dist\\Data >nul
echo.
echo [SUCCESS] Built dist\\Launcher.exe [Universal 32-bit - Win7/8/10/11]
echo Single-EXE self-install enabled: dist\\Launcher.exe creates Data\\launcher\\ and downloads assets + configs from your WebServer automatically on first run.
pause
exit /b 0
:try_dotnet
where dotnet >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Could not compile with csc.exe and dotnet SDK was not found.
  echo Check errors above or install .NET Framework 4.7.2+ / .NET 8 SDK.
  pause
  exit /b 1
)
dotnet build MuLauncher.csproj -c Release -o ./dist
if %ERRORLEVEL% NEQ 0 (
  echo [WARN] net472 dotnet build failed; trying net8.0-windows fallback...
  dotnet restore MuLauncher.csproj --force -p:TargetFramework=net8.0-windows
  dotnet build MuLauncher.csproj -c Release --no-restore -p:TargetFramework=net8.0-windows -p:PlatformTarget=AnyCPU -p:Nullable=disable -p:ImplicitUsings=disable -p:PublishSingleFile=false -o ./dist
)
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] Build failed. Review compiler messages above.
  pause
  exit /b 1
)
if exist Data xcopy /E /I /Y /Q Data dist\\Data >nul
echo.
echo [SUCCESS] Built dist\\Launcher.exe
pause
`;
  }

  const rid = arch === 'net8-x86' ? 'win-x86' : 'win-x64';
  return `@echo off
setlocal
cd /d "%~dp0"
echo ============================================================
echo   Building Standalone .NET 8 Windows Launcher.exe (${rid})
echo ============================================================
where dotnet >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] .NET 8 SDK is required. Download from https://dotnet.microsoft.com/download
  pause
  exit /b 1
)
if not exist app.ico if exist Data\\launcher\\assets\\app.ico copy /Y Data\\launcher\\assets\\app.ico app.ico >nul
if not exist app.ico (
  powershell -NoProfile -Command "$m = [regex]::Match([IO.File]::ReadAllText('Launcher.cs'), '(?s)EmbeddedAppIcoBase64\\s*=\\s*string\\.Concat\\(new string\\[\\]\\s*\\{(.*?)\\}\\);'); if($m.Success){ $b64 = ($m.Groups[1].Value -replace '[\\s\\x22,]', ''); [IO.File]::WriteAllBytes('app.ico',[Convert]::FromBase64String($b64)) }" >nul 2>nul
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
    .map((srv, idx) => {
      const srvResolved = resolveWebServerOrigin(srv.config, serverBaseUrl);
      const zipUrl = resolveClientZipUrl(srv, srvResolved.baseUrl);
      const updateUrl =
        srv.config.updateBaseUrl.trim() || `${srvResolved.baseUrl}/api/servers/${srv.id}/updates`;
      const realmEntries = (srv.realms || [])
        .slice(0, 6)
        .map(
          (r) =>
            `                        new RealmEntry { Name = "${escapeCSharpString(r.name)}", Type = "${escapeCSharpString(r.type)}", PlayersOnline = ${r.playersOnline}, MaxPlayers = ${Math.max(1, r.maxPlayers)}, Online = ${r.online ? 'true' : 'false'} }`
        )
        .join(',\n');
      const newsEntries = (srv.news || [])
        .slice(0, 6)
        .map((n) => {
          const contentExpr = formatCSharpStringExpr(n.content || n.summary, '                            ');
          return `                        new NewsEntry {\n                            Title = "${escapeCSharpString(n.title)}",\n                            Category = "${escapeCSharpString(n.category)}",\n                            Summary = "${escapeCSharpString(n.summary)}",\n                            Content = ${contentExpr},\n                            PublishedAt = "${escapeCSharpString(n.publishedAt)}"\n                        }`;
        })
        .join(',\n');
      const csCfg = normalizeCastleSiegeConfig(srv.castleSiege);
      const lastMsg = srv.chatMessages && srv.chatMessages.length > 0 ? srv.chatMessages[srv.chatMessages.length - 1] : null;
      const latestChatSnippet = lastMsg ? `${lastMsg.author}: ${lastMsg.text}` : '';
      const srvLinks = resolveServerLinks(srv.config, srv.discord);
      const cardColor = normalizeServerCardColor(srv.cardColor, idx);

      return `                new ServerProfileEntry {
                    Id = "${escapeCSharpString(srv.id)}",
                    Name = "${escapeCSharpString(srv.config.serverName)}",
                    ShortCode = "${escapeCSharpString(srv.shortCode)}",
                    CardColor = "${escapeCSharpString(cardColor)}",
                    Season = "${escapeCSharpString(srv.config.seasonLabel)}",
                    ExpRate = "${escapeCSharpString(srv.config.expRate)}",
                    DropRate = "${escapeCSharpString(srv.config.dropRate)}",
                    HeroAssetName = "${escapeCSharpString(srv.heroAssetName || 'hero_seasonx.jpg')}",
                    WebBaseUrl = "${escapeCSharpString(srvResolved.baseUrl)}",
                    WebsiteUrl = "${escapeCSharpString(srvLinks.portalUrl)}",
                    RegisterUrl = "${escapeCSharpString(srvLinks.registerUrl)}",
                    StoreUrl = "${escapeCSharpString(srvLinks.storeUrl)}",
                    RankingsUrl = "${escapeCSharpString(srvLinks.rankingsUrl)}",
                    InstallDir = "${escapeCSharpString(srv.defaultInstallDir)}",
                    ClientZipUrl = "${escapeCSharpString(zipUrl)}",
                    ClientZipName = "${escapeCSharpString(srv.fullClientZip.packageName)}",
                    DisplayArchiveSize = "${escapeCSharpString(srv.fullClientZip.displayArchiveSize || '512 MB')}",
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
                    MaintenanceMode = ${srv.config.maintenanceMode ? 'true' : 'false'},
                    MaintenanceMessage = "${escapeCSharpString(srv.config.maintenanceMessage || 'Server maintenance active.')}",
                    DiscordEnabled = ${srv.discord?.enabled ? 'true' : 'false'},
                    DiscordInvite = "${escapeCSharpString(srvLinks.discordUrl)}",
                    DiscordChannel = "${escapeCSharpString(srv.discord?.channelName || '#global-chat')}",
                    InitialChatSnippet = "${escapeCSharpString(latestChatSnippet)}",
                    CastleSiegeEnabled = ${csCfg.enabled ? 'true' : 'false'},
                    CastleSiegeCycleStartYear = ${csCfg.CastleSiegeCycleStartYear},
                    CastleSiegeCycleStartMonth = ${csCfg.CastleSiegeCycleStartMonth},
                    CastleSiegeCycleStartDay = ${csCfg.CastleSiegeCycleStartDay},
                    CastleSiegeSpecificState = ${csCfg.CastleSiegeSpecificState},
                    CastleSiegeStateStartYear = ${csCfg.CastleSiegeStateStartYear},
                    CastleSiegeStateStartMonth = ${csCfg.CastleSiegeStateStartMonth},
                    CastleSiegeStateStartDay = ${csCfg.CastleSiegeStateStartDay},
                    CastleSiegeStateStartHour = ${csCfg.CastleSiegeStateStartHour},
                    CastleSiegeStateStartMinute = ${csCfg.CastleSiegeStateStartMinute},
                    CastleSiegeDurationMinutes = ${csCfg.siegeDurationMinutes},
                    CastleSiegeDefaultDayOfWeek = ${csCfg.defaultDayOfWeek},
                    CastleSiegeDefaultStartHour = ${csCfg.defaultStartHour},
                    CastleSiegeDefaultStartMinute = ${csCfg.defaultStartMinute},
                    Realms = new List<RealmEntry> {
${realmEntries}
                    },
                    News = new List<NewsEntry> {
${newsEntries}
                    }
                }`;
    })
    .join(',\n');

  return `// Compatible with C# 5 (.NET Framework 4.5-4.8 csc.exe) through .NET 8 (Win7 SP1 - Win11)
// Resizable Battle.net/Hextech Multi-Server Launcher (1000x640 min, 1280x800-1600x1000 default, Maximized) with Full .zip Client Installer + CRC32 AutoUpdate + News + Castle Siege Event.dat + Game Chat + Discord
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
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
                ? 'ServicePointManager.SecurityProtocol = (SecurityProtocolType)12288 | (SecurityProtocolType)3072 | (SecurityProtocolType)768 | SecurityProtocolType.Tls;\n            ServicePointManager.DefaultConnectionLimit = 12;'
                : 'ServicePointManager.DefaultConnectionLimit = 12; // Legacy TLS 1.2 shim disabled'
            }
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
            Application.ThreadException += (s, exArgs) =>
            {
                HextechLauncherForm.AppLog("UI thread error: " + (exArgs != null && exArgs.Exception != null ? exArgs.Exception.ToString() : "Unknown"));
            };
            AppDomain.CurrentDomain.UnhandledException += (s, exArgs) =>
            {
                HextechLauncherForm.AppLog("Fatal domain error: " + (exArgs != null && exArgs.ExceptionObject != null ? exArgs.ExceptionObject.ToString() : "Unknown"));
            };
            HextechFonts.EnsureInitialized();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new HextechLauncherForm());
        }
    }

    internal sealed class SimpleJsonCodec
    {
        public T Deserialize<T>(string json) where T : class
        {
            if (string.IsNullOrWhiteSpace(json)) return null;
            int idx = 0;
            object parsed = ParseValue(json, ref idx);
            return parsed as T;
        }

        public string Serialize(IDictionary<string, string> map)
        {
            var sb = new StringBuilder();
            sb.Append('{');
            if (map != null)
            {
                bool first = true;
                foreach (KeyValuePair<string, string> kv in map)
                {
                    if (!first) sb.Append(',');
                    first = false;
                    AppendEscapedString(sb, kv.Key ?? "");
                    sb.Append(':');
                    if (kv.Value == null) sb.Append("null");
                    else AppendEscapedString(sb, kv.Value);
                }
            }
            sb.Append('}');
            return sb.ToString();
        }

        private static void AppendEscapedString(StringBuilder sb, string value)
        {
            sb.Append('"');
            for (int i = 0; i < value.Length; i++)
            {
                char ch = value[i];
                switch (ch)
                {
                    case '"': sb.Append("\\\\\\""); break;
                    case '\\\\': sb.Append("\\\\\\\\"); break;
                    case '\\b': sb.Append("\\\\b"); break;
                    case '\\f': sb.Append("\\\\f"); break;
                    case '\\n': sb.Append("\\\\n"); break;
                    case '\\r': sb.Append("\\\\r"); break;
                    case '\\t': sb.Append("\\\\t"); break;
                    default:
                        if (ch < 32)
                            sb.Append("\\\\u").Append(((int)ch).ToString("x4"));
                        else
                            sb.Append(ch);
                        break;
                }
            }
            sb.Append('"');
        }

        private static void SkipWhitespace(string s, ref int idx)
        {
            while (idx < s.Length && char.IsWhiteSpace(s[idx])) idx++;
        }

        private static object ParseValue(string s, ref int idx)
        {
            SkipWhitespace(s, ref idx);
            if (idx >= s.Length) return null;
            char ch = s[idx];
            if (ch == '{') return ParseObject(s, ref idx);
            if (ch == '[') return ParseArray(s, ref idx);
            if (ch == '"') return ParseString(s, ref idx);
            if (ch == 't' && idx + 4 <= s.Length && s.Substring(idx, 4) == "true") { idx += 4; return true; }
            if (ch == 'f' && idx + 5 <= s.Length && s.Substring(idx, 5) == "false") { idx += 5; return false; }
            if (ch == 'n' && idx + 4 <= s.Length && s.Substring(idx, 4) == "null") { idx += 4; return null; }
            return ParseNumber(s, ref idx);
        }

        private static Dictionary<string, object> ParseObject(string s, ref int idx)
        {
            var dict = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            idx++; // '{'
            while (true)
            {
                SkipWhitespace(s, ref idx);
                if (idx >= s.Length) break;
                if (s[idx] == '}') { idx++; break; }
                string key = ParseString(s, ref idx);
                SkipWhitespace(s, ref idx);
                if (idx < s.Length && s[idx] == ':') idx++;
                object val = ParseValue(s, ref idx);
                if (key != null) dict[key] = val;
                SkipWhitespace(s, ref idx);
                if (idx < s.Length && s[idx] == ',') { idx++; continue; }
                if (idx < s.Length && s[idx] == '}') { idx++; break; }
                if (idx >= s.Length) break;
            }
            return dict;
        }

        private static ArrayList ParseArray(string s, ref int idx)
        {
            var list = new ArrayList();
            idx++; // '['
            while (true)
            {
                SkipWhitespace(s, ref idx);
                if (idx >= s.Length) break;
                if (s[idx] == ']') { idx++; break; }
                list.Add(ParseValue(s, ref idx));
                SkipWhitespace(s, ref idx);
                if (idx < s.Length && s[idx] == ',') { idx++; continue; }
                if (idx < s.Length && s[idx] == ']') { idx++; break; }
                if (idx >= s.Length) break;
            }
            return list;
        }

        private static string ParseString(string s, ref int idx)
        {
            if (idx >= s.Length || s[idx] != '"') return "";
            idx++;
            var sb = new StringBuilder();
            while (idx < s.Length)
            {
                char ch = s[idx++];
                if (ch == '"') return sb.ToString();
                if (ch == '\\\\' && idx < s.Length)
                {
                    char esc = s[idx++];
                    switch (esc)
                    {
                        case '"': sb.Append('"'); break;
                        case '\\\\': sb.Append('\\\\'); break;
                        case '/': sb.Append('/'); break;
                        case 'b': sb.Append('\\b'); break;
                        case 'f': sb.Append('\\f'); break;
                        case 'n': sb.Append('\\n'); break;
                        case 'r': sb.Append('\\r'); break;
                        case 't': sb.Append('\\t'); break;
                        case 'u':
                            if (idx + 4 <= s.Length)
                            {
                                int code;
                                if (int.TryParse(s.Substring(idx, 4), System.Globalization.NumberStyles.HexNumber, System.Globalization.CultureInfo.InvariantCulture, out code))
                                    sb.Append((char)code);
                                idx += 4;
                            }
                            break;
                        default: sb.Append(esc); break;
                    }
                }
                else
                {
                    sb.Append(ch);
                }
            }
            return sb.ToString();
        }

        private static object ParseNumber(string s, ref int idx)
        {
            int start = idx;
            bool isFloat = false;
            while (idx < s.Length)
            {
                char c = s[idx];
                if ((c >= '0' && c <= '9') || c == '-' || c == '+') { idx++; }
                else if (c == '.' || c == 'e' || c == 'E') { isFloat = true; idx++; }
                else break;
            }
            string numStr = s.Substring(start, idx - start);
            if (!isFloat)
            {
                long lv;
                if (long.TryParse(numStr, System.Globalization.NumberStyles.Integer, System.Globalization.CultureInfo.InvariantCulture, out lv))
                    return lv;
            }
            double dv;
            if (double.TryParse(numStr, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out dv))
                return dv;
            return 0;
        }
    }

    internal static class HextechFonts
    {
        [DllImport("gdi32.dll")]
        private static extern IntPtr AddFontMemResourceEx(IntPtr pbFont, uint cbFont, IntPtr pdv, [In] ref uint pcFonts);

        private static readonly PrivateFontCollection Collection = new PrivateFontCollection();
        private static readonly List<IntPtr> PinnedBuffers = new List<IntPtr>();
        private static FontFamily _lexendFamily;
        private static bool _initialized;

        public static void EnsureInitialized()
        {
            if (_initialized) return;
            _initialized = true;
            RegisterBase64Font(LauncherIniConfig.EmbeddedLexendRegularBase64);
            RegisterBase64Font(LauncherIniConfig.EmbeddedLexendBoldBase64);
            if (Collection.Families != null && Collection.Families.Length > 0)
                _lexendFamily = Collection.Families[0];
        }

        private static void RegisterBase64Font(string b64)
        {
            try
            {
                if (string.IsNullOrEmpty(b64)) return;
                byte[] fontBytes = Convert.FromBase64String(b64);
                if (fontBytes == null || fontBytes.Length == 0) return;
                IntPtr memPtr = Marshal.AllocCoTaskMem(fontBytes.Length);
                Marshal.Copy(fontBytes, 0, memPtr, fontBytes.Length);
                uint cFonts = 0;
                AddFontMemResourceEx(memPtr, (uint)fontBytes.Length, IntPtr.Zero, ref cFonts);
                Collection.AddMemoryFont(memPtr, fontBytes.Length);
                PinnedBuffers.Add(memPtr);
            }
            catch { }
        }

        public static Font Create(float sizeEm, FontStyle style)
        {
            EnsureInitialized();
            float px = Math.Max(8.5f, sizeEm * (96.0f / 72.0f));
            try
            {
                if (_lexendFamily != null)
                {
                    FontStyle safeStyle = _lexendFamily.IsStyleAvailable(style) ? style : FontStyle.Regular;
                    return new Font(_lexendFamily, px, safeStyle, GraphicsUnit.Pixel);
                }
            }
            catch { }
            return new Font("Segoe UI", px, style, GraphicsUnit.Pixel);
        }

        public static Font Create(float sizeEm)
        {
            return Create(sizeEm, FontStyle.Regular);
        }

        public static Font CreateMono(float sizeEm, FontStyle style)
        {
            float px = Math.Max(8.5f, sizeEm * (96.0f / 72.0f));
            return new Font("Consolas", px, style, GraphicsUnit.Pixel);
        }

        public static Font CreateMono(float sizeEm)
        {
            return CreateMono(sizeEm, FontStyle.Regular);
        }
    }

    internal static class HextechColors
    {
        // Google Material Color Design (Material 3 Dark Theme) Palette
        public static readonly Color BgVoid = Color.FromArgb(17, 19, 24);
        public static readonly Color BgShell = Color.FromArgb(9, 11, 17);
        public static readonly Color BgTop = Color.FromArgb(24, 27, 32);
        public static readonly Color BgTopBot = Color.FromArgb(24, 27, 32);
        public static readonly Color BgRail = Color.FromArgb(24, 27, 32);
        public static readonly Color BgRailHead = Color.FromArgb(29, 32, 38);
        public static readonly Color BgCard = Color.FromArgb(29, 32, 38);
        public static readonly Color BgSelectedRow = Color.FromArgb(32, 39, 51);
        public static readonly Color BgChatFeed = Color.FromArgb(19, 22, 28);
        public static readonly Color MaterialSurfaceHigh = Color.FromArgb(39, 43, 51);
        public static readonly Color MaterialSurfaceHighest = Color.FromArgb(50, 54, 63);
        public static readonly Color MaterialOutline = Color.FromArgb(142, 144, 153);
        public static readonly Color MaterialOutlineVariant = Color.FromArgb(68, 71, 79);
        public static readonly Color MaterialOutlineSubtle = Color.FromArgb(47, 51, 60);
        public static readonly Color MaterialBlue = Color.FromArgb(168, 199, 250);
        public static readonly Color MaterialPrimaryContainer = Color.FromArgb(8, 66, 160);
        public static readonly Color MaterialOnPrimaryContainer = Color.FromArgb(211, 227, 253);

        public static readonly Color GoldBright = Color.FromArgb(227, 226, 230);
        public static readonly Color GoldPrimary = Color.FromArgb(253, 214, 99);
        public static readonly Color GoldDark = Color.FromArgb(140, 103, 38);
        public static readonly Color GoldBorderMuted = Color.FromArgb(68, 71, 79);
        public static readonly Color CyanAccent = Color.FromArgb(168, 199, 250);
        public static readonly Color CyanDark = Color.FromArgb(8, 66, 160);
        public static readonly Color EmeraldOnline = Color.FromArgb(129, 201, 149);
        public static readonly Color RedAlert = Color.FromArgb(242, 139, 130);
        public static readonly Color DiscordBlue = Color.FromArgb(35, 43, 69);
        public static readonly Color DiscordText = Color.FromArgb(210, 220, 255);
        public static readonly Color TextMuted = Color.FromArgb(196, 198, 208);
        public static readonly Color GoldBevel = Color.FromArgb(166, 131, 62);
        public static readonly Color GoldFiligree = Color.FromArgb(245, 226, 172);
        public static readonly Color BorderSlate = Color.FromArgb(47, 51, 60);
        public static readonly Color CyanGlow = Color.FromArgb(34, 228, 236);
        public static readonly Color GoldGlow = Color.FromArgb(245, 226, 172);

        public static GraphicsPath MakeRoundedRectPath(Rectangle bounds, int radius)
        {
            var gp = new GraphicsPath();
            if (radius <= 0 || bounds.Width <= 2 || bounds.Height <= 2)
            {
                gp.AddRectangle(bounds);
                return gp;
            }
            int d = Math.Min(radius * 2, Math.Min(bounds.Width, bounds.Height));
            if (d <= 2)
            {
                gp.AddRectangle(bounds);
                return gp;
            }
            Rectangle arc = new Rectangle(bounds.X, bounds.Y, d, d);
            gp.AddArc(arc, 180, 90);
            arc.X = bounds.Right - d;
            gp.AddArc(arc, 270, 90);
            arc.Y = bounds.Bottom - d;
            gp.AddArc(arc, 0, 90);
            arc.X = bounds.X;
            gp.AddArc(arc, 90, 90);
            gp.CloseFigure();
            return gp;
        }

        public static GraphicsPath MakeHexagonPath(Rectangle bounds)
        {
            var gp = new GraphicsPath();
            float qx = bounds.Width * 0.25f;
            float cy = bounds.Y + bounds.Height / 2f;
            PointF[] pts = new PointF[] {
                new PointF(bounds.X + qx, bounds.Y),
                new PointF(bounds.Right - qx, bounds.Y),
                new PointF(bounds.Right, cy),
                new PointF(bounds.Right - qx, bounds.Bottom),
                new PointF(bounds.X + qx, bounds.Bottom),
                new PointF(bounds.X, cy)
            };
            gp.AddPolygon(pts);
            return gp;
        }

        public static GraphicsPath MakeChamferedPath(Rectangle bounds, int cut)
        {
            var gp = new GraphicsPath();
            int maxCut = Math.Min(bounds.Width / 2 - 1, bounds.Height / 2 - 1);
            int c = Math.Max(0, Math.Min(cut, maxCut));
            if (c <= 0 || bounds.Width <= 4 || bounds.Height <= 4)
            {
                gp.AddRectangle(bounds);
                return gp;
            }
            Point[] pts = new Point[] {
                new Point(bounds.X + c, bounds.Y),
                new Point(bounds.Right - c, bounds.Y),
                new Point(bounds.Right, bounds.Y + c),
                new Point(bounds.Right, bounds.Bottom - c),
                new Point(bounds.Right - c, bounds.Bottom),
                new Point(bounds.X + c, bounds.Bottom),
                new Point(bounds.X, bounds.Bottom - c),
                new Point(bounds.X, bounds.Y + c)
            };
            gp.AddPolygon(pts);
            return gp;
        }

        public static void DrawTwoToneChamferBorder(Graphics g, Rectangle bounds, int cut, bool intense, float strokeWidth)
        {
            if (bounds.Width < 4 || bounds.Height < 4) return;
            Rectangle r = new Rectangle(bounds.X, bounds.Y, bounds.Width - 1, bounds.Height - 1);
            Rectangle brushRect = new Rectangle(bounds.X, bounds.Y, Math.Max(4, bounds.Width), Math.Max(4, bounds.Height));
            using (var gp = MakeChamferedPath(r, cut))
            {
                int aOuter = intense ? 56 : 30;
                int aMid = intense ? 122 : 74;
                using (var haloOuter = new LinearGradientBrush(brushRect, Color.FromArgb(aOuter, CyanGlow.R, CyanGlow.G, CyanGlow.B), Color.FromArgb(aOuter, GoldGlow.R, GoldGlow.G, GoldGlow.B), LinearGradientMode.ForwardDiagonal))
                using (var pOuter = new Pen(haloOuter, strokeWidth + 3.0f))
                    g.DrawPath(pOuter, gp);

                using (var haloMid = new LinearGradientBrush(brushRect, Color.FromArgb(aMid, CyanGlow.R, CyanGlow.G, CyanGlow.B), Color.FromArgb(aMid, GoldGlow.R, GoldGlow.G, GoldGlow.B), LinearGradientMode.ForwardDiagonal))
                using (var pMid = new Pen(haloMid, strokeWidth + 1.3f))
                    g.DrawPath(pMid, gp);

                int aCore = intense ? 248 : 185;
                using (var coreGrad = new LinearGradientBrush(brushRect, Color.FromArgb(aCore, CyanGlow.R, CyanGlow.G, CyanGlow.B), Color.FromArgb(aCore, GoldGlow.R, GoldGlow.G, GoldGlow.B), LinearGradientMode.ForwardDiagonal))
                using (var pCore = new Pen(coreGrad, strokeWidth))
                    g.DrawPath(pCore, gp);
            }
        }

        public static void DrawDiamondGem(Graphics g, float cx, float cy, float radius, Color fill)
        {
            PointF[] pts = new PointF[] {
                new PointF(cx, cy - radius),
                new PointF(cx + radius, cy),
                new PointF(cx, cy + radius),
                new PointF(cx - radius, cy)
            };
            using (var br = new SolidBrush(fill))
                g.FillPolygon(br, pts);
            float ir = radius * 0.45f;
            PointF[] inner = new PointF[] {
                new PointF(cx, cy - ir),
                new PointF(cx + ir, cy),
                new PointF(cx, cy + ir),
                new PointF(cx - ir, cy)
            };
            using (var shine = new SolidBrush(Color.FromArgb(120, 255, 255, 255)))
                g.FillPolygon(shine, inner);
        }

        public static void DrawHexGem(Graphics g, float cx, float cy, float radius, Color fill)
        {
            PointF[] outerPts = new PointF[6];
            PointF[] innerPts = new PointF[6];
            float ir = radius * 0.58f;
            for (int i = 0; i < 6; i++)
            {
                double ang = (i * 60.0) * Math.PI / 180.0;
                float cos = (float)Math.Cos(ang);
                float sin = (float)Math.Sin(ang);
                outerPts[i] = new PointF(cx + radius * cos, cy + radius * sin);
                innerPts[i] = new PointF(cx + ir * cos, cy + ir * sin);
            }
            using (var pen = new Pen(fill, 1.5f))
                g.DrawPolygon(pen, outerPts);
            using (var br = new SolidBrush(Color.FromArgb(215, fill.R, fill.G, fill.B)))
                g.FillPolygon(br, innerPts);
        }

        public static void DrawTwoToneGlowBorder(Graphics g, Rectangle bounds, int radius, bool intense, float strokeWidth)
        {
            if (bounds.Width < 4 || bounds.Height < 4) return;
            Rectangle r = new Rectangle(bounds.X, bounds.Y, bounds.Width - 1, bounds.Height - 1);
            Rectangle brushRect = new Rectangle(bounds.X, bounds.Y, Math.Max(4, bounds.Width), Math.Max(4, bounds.Height));
            using (var gp = MakeRoundedRectPath(r, radius))
            {
                int aOuter = intense ? 52 : 28;
                int aMid = intense ? 115 : 68;
                using (var haloOuter = new LinearGradientBrush(brushRect, Color.FromArgb(aOuter, CyanGlow.R, CyanGlow.G, CyanGlow.B), Color.FromArgb(aOuter, GoldGlow.R, GoldGlow.G, GoldGlow.B), LinearGradientMode.ForwardDiagonal))
                using (var pOuter = new Pen(haloOuter, strokeWidth + 3.2f))
                    g.DrawPath(pOuter, gp);

                using (var haloMid = new LinearGradientBrush(brushRect, Color.FromArgb(aMid, CyanGlow.R, CyanGlow.G, CyanGlow.B), Color.FromArgb(aMid, GoldGlow.R, GoldGlow.G, GoldGlow.B), LinearGradientMode.ForwardDiagonal))
                using (var pMid = new Pen(haloMid, strokeWidth + 1.4f))
                    g.DrawPath(pMid, gp);

                int aCore = intense ? 245 : 175;
                using (var coreGrad = new LinearGradientBrush(brushRect, Color.FromArgb(aCore, CyanGlow.R, CyanGlow.G, CyanGlow.B), Color.FromArgb(aCore, GoldGlow.R, GoldGlow.G, GoldGlow.B), LinearGradientMode.ForwardDiagonal))
                using (var pCore = new Pen(coreGrad, strokeWidth))
                    g.DrawPath(pCore, gp);
            }
        }

        public static void DrawTwoToneGlowLine(Graphics g, int x1, int y1, int x2, int y2, float strokeWidth)
        {
            int minX = Math.Min(x1, x2);
            int minY = Math.Min(y1, y2);
            int w = Math.Max(4, Math.Abs(x2 - x1));
            int h = Math.Max(4, Math.Abs(y2 - y1));
            Rectangle rect = new Rectangle(minX, minY, w, h);
            LinearGradientMode mode = Math.Abs(x2 - x1) >= Math.Abs(y2 - y1) ? LinearGradientMode.Horizontal : LinearGradientMode.Vertical;

            using (var halo = new LinearGradientBrush(rect, Color.FromArgb(72, CyanGlow.R, CyanGlow.G, CyanGlow.B), Color.FromArgb(72, GoldGlow.R, GoldGlow.G, GoldGlow.B), mode))
            using (var pHalo = new Pen(halo, strokeWidth + 2.2f))
                g.DrawLine(pHalo, x1, y1, x2, y2);

            using (var line = new LinearGradientBrush(rect, CyanGlow, GoldGlow, mode))
            using (var pLine = new Pen(line, strokeWidth))
                g.DrawLine(pLine, x1, y1, x2, y2);
        }

        public static void DrawTwoToneHexRing(Graphics g, Rectangle bounds, bool active)
        {
            if (bounds.Width < 6 || bounds.Height < 6) return;
            Rectangle brushRect = new Rectangle(bounds.X, bounds.Y, Math.Max(4, bounds.Width), Math.Max(4, bounds.Height));
            using (var hex = MakeHexagonPath(bounds))
            {
                int aHalo = active ? 88 : 34;
                int aCore = active ? 245 : 135;
                using (var haloGrad = new LinearGradientBrush(brushRect, Color.FromArgb(aHalo, CyanGlow.R, CyanGlow.G, CyanGlow.B), Color.FromArgb(aHalo, GoldGlow.R, GoldGlow.G, GoldGlow.B), LinearGradientMode.ForwardDiagonal))
                using (var pHalo = new Pen(haloGrad, active ? 3.8f : 2.6f))
                    g.DrawPath(pHalo, hex);

                using (var coreGrad = new LinearGradientBrush(brushRect, Color.FromArgb(aCore, CyanGlow.R, CyanGlow.G, CyanGlow.B), Color.FromArgb(aCore, GoldGlow.R, GoldGlow.G, GoldGlow.B), LinearGradientMode.ForwardDiagonal))
                using (var pCore = new Pen(coreGrad, active ? 1.9f : 1.4f))
                    g.DrawPath(pCore, hex);
            }
        }

        public static void DrawMaterialBorder(Graphics g, Rectangle bounds, int radius, Color stroke, float strokeWidth)
        {
            if (bounds.Width < 4 || bounds.Height < 4) return;
            Rectangle r = new Rectangle(bounds.X, bounds.Y, bounds.Width - 1, bounds.Height - 1);
            using (var gp = MakeRoundedRectPath(r, radius))
            using (var pen = new Pen(stroke, strokeWidth))
                g.DrawPath(pen, gp);
        }

        public static void DrawMaterialLine(Graphics g, int x1, int y1, int x2, int y2, Color stroke, float strokeWidth)
        {
            using (var pen = new Pen(stroke, strokeWidth))
                g.DrawLine(pen, x1, y1, x2, y2);
        }

        public static void DrawMaterialHexRing(Graphics g, Rectangle bounds, bool active)
        {
            if (bounds.Width < 6 || bounds.Height < 6) return;
            using (var hex = MakeHexagonPath(bounds))
            using (var pen = new Pen(active ? MaterialBlue : MaterialOutlineVariant, active ? 1.6f : 1.0f))
                g.DrawPath(pen, hex);
        }

        public static void DrawMaterialCircleRing(Graphics g, Rectangle bounds, bool active)
        {
            if (bounds.Width < 6 || bounds.Height < 6) return;
            Rectangle r = new Rectangle(bounds.X, bounds.Y, bounds.Width - 1, bounds.Height - 1);
            using (var pen = new Pen(active ? MaterialBlue : MaterialOutlineVariant, active ? 1.6f : 1.0f))
                g.DrawEllipse(pen, r);
        }

        public static void DrawDiscordGlyph(Graphics g, float cx, float cy, float size, Color fill)
        {
            float u = size / 24.0f;
            float ox = cx - 12.0f * u;
            float oy = cy - 12.0f * u;
            using (var gp = new GraphicsPath(FillMode.Alternate))
            {
                PointF[] hull = new PointF[] {
                    new PointF(ox + 20.32f * u, oy + 4.37f * u),
                    new PointF(ox + 15.43f * u, oy + 2.86f * u),
                    new PointF(ox + 14.74f * u, oy + 4.14f * u),
                    new PointF(ox + 9.26f * u, oy + 4.14f * u),
                    new PointF(ox + 8.57f * u, oy + 2.86f * u),
                    new PointF(ox + 3.68f * u, oy + 4.37f * u),
                    new PointF(ox + 0.65f * u, oy + 11.20f * u),
                    new PointF(ox + 0.10f * u, oy + 18.06f * u),
                    new PointF(ox + 6.12f * u, oy + 21.14f * u),
                    new PointF(ox + 7.39f * u, oy + 19.04f * u),
                    new PointF(ox + 5.51f * u, oy + 18.14f * u),
                    new PointF(ox + 5.95f * u, oy + 17.84f * u),
                    new PointF(ox + 12.00f * u, oy + 19.22f * u),
                    new PointF(ox + 18.05f * u, oy + 17.84f * u),
                    new PointF(ox + 18.49f * u, oy + 18.14f * u),
                    new PointF(ox + 16.61f * u, oy + 19.04f * u),
                    new PointF(ox + 17.88f * u, oy + 21.14f * u),
                    new PointF(ox + 23.90f * u, oy + 18.06f * u),
                    new PointF(ox + 23.35f * u, oy + 11.20f * u)
                };
                gp.AddClosedCurve(hull, 0.25f);
                gp.AddEllipse(ox + 5.86f * u, oy + 10.49f * u, 4.31f * u, 4.84f * u);
                gp.AddEllipse(ox + 13.84f * u, oy + 10.49f * u, 4.31f * u, 4.84f * u);
                using (var br = new SolidBrush(fill))
                    g.FillPath(br, gp);
            }
        }

        public static void DrawExternalArrow(Graphics g, float x, float y, Color color)
        {
            using (var p = new Pen(color, 1.2f))
            {
                g.DrawLine(p, x, y + 6, x + 6, y);
                g.DrawLine(p, x + 2, y, x + 6, y);
                g.DrawLine(p, x + 6, y, x + 6, y + 4);
                g.DrawLine(p, x, y + 2, x, y + 6);
                g.DrawLine(p, x, y + 6, x + 4, y + 6);
            }
        }

        public static void DrawClampedLines(Graphics g, string text, Font font, Rectangle rect, Color color, int maxLines)
        {
            if (string.IsNullOrEmpty(text) || rect.Width <= 8 || rect.Height <= 4 || maxLines <= 0) return;
            TextFormatFlags measureFlags = TextFormatFlags.Left | TextFormatFlags.Top | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
            string[] words = text.Replace('\\r', ' ').Replace('\\n', ' ').Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
            if (words.Length == 0) return;
            var lines = new List<string>();
            int idx = 0;
            while (idx < words.Length && lines.Count < maxLines)
            {
                string line = words[idx];
                idx++;
                while (idx < words.Length)
                {
                    string cand = line + " " + words[idx];
                    Size sz = TextRenderer.MeasureText(g, cand, font, new Size(int.MaxValue, int.MaxValue), measureFlags);
                    if (sz.Width <= rect.Width)
                    {
                        line = cand;
                        idx++;
                    }
                    else break;
                }
                lines.Add(line);
            }
            if (idx < words.Length && lines.Count > 0)
            {
                string last = lines[lines.Count - 1];
                while (last.Length > 0)
                {
                    string ell = last.TrimEnd('.', ',', ';', ':', '-', ' ') + "...";
                    Size sz = TextRenderer.MeasureText(g, ell, font, new Size(int.MaxValue, int.MaxValue), measureFlags);
                    if (sz.Width <= rect.Width) { last = ell; break; }
                    int sp = last.LastIndexOf(' ');
                    if (sp > 0) last = last.Substring(0, sp);
                    else last = last.Substring(0, last.Length - 1);
                }
                if (last.Length == 0) last = "...";
                lines[lines.Count - 1] = last;
            }
            int lineH = Math.Max(font.Height + 1, 13);
            int y = rect.Y;
            for (int i = 0; i < lines.Count; i++)
            {
                if (y + font.Height > rect.Bottom + 3) break;
                TextRenderer.DrawText(g, lines[i], font, new Rectangle(rect.X, y, rect.Width, lineH + 2), color, measureFlags | TextFormatFlags.EndEllipsis);
                y += lineH;
            }
        }

        [DllImport("uxtheme.dll", ExactSpelling = true, CharSet = CharSet.Unicode)]
        private static extern int SetWindowTheme(IntPtr hwnd, string pszSubAppName, string pszSubIdList);

        public static void ApplyDarkScrollbars(Control ctrl)
        {
            if (ctrl == null) return;
            EventHandler apply = delegate
            {
                try
                {
                    if (ctrl.IsHandleCreated)
                        SetWindowTheme(ctrl.Handle, "DarkMode_Explorer", null);
                }
                catch { }
            };
            if (ctrl.IsHandleCreated) apply(ctrl, EventArgs.Empty);
            ctrl.HandleCreated += apply;
        }
    }

    public sealed class DoubleBufferedPanel : Panel
    {
        public DoubleBufferedPanel()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
            UpdateStyles();
        }
    }

    public enum HextechButtonStyle
    {
        GoldOutline,
        TealOutline,
        PlayGold,
        Discord,
        NavTab,
        DarkSolid,
        WindowPresetChip
    }

    public sealed class HextechButton : Control
    {
        private bool _hover;
        private bool _down;
        private HextechButtonStyle _style = HextechButtonStyle.GoldOutline;
        private bool _selectedTab;
        private bool _showChevron;
        private bool _showMaximizeGlyph;

        public HextechButtonStyle Style
        {
            get { return _style; }
            set { _style = value; Invalidate(); }
        }

        public bool SelectedTab
        {
            get { return _selectedTab; }
            set { _selectedTab = value; Invalidate(); }
        }

        public bool ShowChevron
        {
            get { return _showChevron; }
            set { _showChevron = value; Invalidate(); }
        }

        public bool ShowMaximizeGlyph
        {
            get { return _showMaximizeGlyph; }
            set { _showMaximizeGlyph = value; Invalidate(); }
        }

        public HextechButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Selectable | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
            SetStyle(ControlStyles.StandardDoubleClick, false);
            BackColor = Color.Transparent;
            Cursor = Cursors.Hand;
            Font = HextechFonts.Create(8.5f, FontStyle.Bold);
            Size = new Size(100, 30);
        }

        protected override void OnEnabledChanged(EventArgs e)
        {
            base.OnEnabledChanged(e);
            Cursor = Enabled ? Cursors.Hand : Cursors.Default;
            Invalidate();
        }

        protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hover = false; _down = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnMouseDown(MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left && Enabled) { _down = true; Focus(); Invalidate(); }
            base.OnMouseDown(e);
        }
        protected override void OnMouseUp(MouseEventArgs e)
        {
            _down = false;
            Invalidate();
            base.OnMouseUp(e);
        }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            if (Enabled && (e.KeyCode == Keys.Enter || e.KeyCode == Keys.Space))
            {
                e.Handled = true;
                OnClick(EventArgs.Empty);
            }
            base.OnKeyDown(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            if (_style == HextechButtonStyle.NavTab)
            {
                if (_selectedTab || _hover)
                {
                    Rectangle pillRect = new Rectangle(2, 4, Math.Max(8, Width - 5), Math.Max(8, Height - 8));
                    Color pillFill = _selectedTab ? Color.FromArgb(205, 39, 43, 51) : Color.FromArgb(165, 34, 38, 46);
                    using (var gp = HextechColors.MakeRoundedRectPath(pillRect, 7))
                    using (var pBg = new SolidBrush(pillFill))
                        g.FillPath(pBg, gp);
                }
                if (_selectedTab)
                {
                    Rectangle barRect = new Rectangle(10, Math.Max(4, Height - 6), Math.Max(10, Width - 20), 2);
                    using (var ind = new SolidBrush(HextechColors.MaterialBlue))
                        g.FillRectangle(ind, barRect);
                }
                Color tc = _selectedTab ? HextechColors.MaterialBlue : (_hover ? HextechColors.GoldBright : HextechColors.TextMuted);
                TextRenderer.DrawText(g, Text, Font, ClientRectangle, tc, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
                return;
            }

            if (_style == HextechButtonStyle.WindowPresetChip)
            {
                Rectangle chipR = new Rectangle(0, 0, Width - 1, Height - 1);
                Color chipFill = _selectedTab
                    ? Color.FromArgb(228, 8, 66, 160)
                    : (_hover ? Color.FromArgb(215, 36, 42, 54) : Color.FromArgb(195, 22, 26, 36));
                Color chipBorder = _selectedTab
                    ? HextechColors.MaterialBlue
                    : (_hover ? HextechColors.MaterialOutline : Color.FromArgb(68, 71, 79));
                Color chipText = _selectedTab
                    ? HextechColors.MaterialOnPrimaryContainer
                    : (_hover ? Color.FromArgb(227, 226, 230) : HextechColors.TextMuted);
                using (var gp = HextechColors.MakeRoundedRectPath(chipR, 9))
                using (var fillBr = new SolidBrush(chipFill))
                    g.FillPath(fillBr, gp);
                HextechColors.DrawMaterialBorder(g, ClientRectangle, 9, chipBorder, 1.0f);
                if (_showMaximizeGlyph)
                {
                    int gx = 12;
                    int gy = Height / 2;
                    using (var gp = new Pen(chipText, 1.25f))
                    {
                        g.DrawLine(gp, gx + 1, gy - 1, gx + 4, gy - 4);
                        g.DrawLine(gp, gx + 2, gy - 4, gx + 4, gy - 4);
                        g.DrawLine(gp, gx + 4, gy - 4, gx + 4, gy - 2);
                        g.DrawLine(gp, gx - 1, gy + 1, gx - 4, gy + 4);
                        g.DrawLine(gp, gx - 4, gy + 2, gx - 4, gy + 4);
                        g.DrawLine(gp, gx - 4, gy + 4, gx - 2, gy + 4);
                    }
                    TextRenderer.DrawText(g, Text, Font, new Rectangle(16, 0, Math.Max(20, Width - 20), Height), chipText, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
                }
                else
                {
                    TextRenderer.DrawText(g, Text, Font, ClientRectangle, chipText, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
                }
                return;
            }

            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            if (_style == HextechButtonStyle.PlayGold && Enabled)
            {
                Color mdFill = _down ? Color.FromArgb(138, 180, 248) : (_hover ? Color.FromArgb(187, 211, 252) : HextechColors.MaterialBlue);
                using (var gp = HextechColors.MakeRoundedRectPath(r, 8))
                using (var brush = new SolidBrush(mdFill))
                    g.FillPath(brush, gp);
                HextechColors.DrawMaterialBorder(g, ClientRectangle, 8, HextechColors.MaterialOnPrimaryContainer, 1.0f);
                Rectangle trGold = _down ? new Rectangle(0, 1, Width, Height) : ClientRectangle;
                string capGold = _showChevron ? Text + "  >" : Text;
                TextRenderer.DrawText(g, capGold, Font, trGold, Color.FromArgb(6, 46, 111), TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
                return;
            }

            Color fillColor = Color.FromArgb(205, 39, 43, 51);
            Color strokeColor = HextechColors.MaterialOutlineVariant;
            Color textColor = HextechColors.GoldBright;

            if (!Enabled)
            {
                fillColor = Color.FromArgb(170, 24, 27, 32);
                strokeColor = HextechColors.MaterialOutlineSubtle;
                textColor = Color.FromArgb(118, 125, 138);
            }
            else if (_style == HextechButtonStyle.GoldOutline || _style == HextechButtonStyle.TealOutline)
            {
                fillColor = _hover ? Color.FromArgb(228, 14, 79, 184) : Color.FromArgb(215, 8, 66, 160);
                strokeColor = HextechColors.MaterialBlue;
                textColor = HextechColors.MaterialOnPrimaryContainer;
            }
            else if (_style == HextechButtonStyle.Discord)
            {
                fillColor = _hover ? Color.FromArgb(228, 45, 56, 89) : Color.FromArgb(210, 35, 43, 69);
                strokeColor = _hover ? Color.FromArgb(168, 183, 245) : Color.FromArgb(95, 110, 168);
                textColor = HextechColors.DiscordText;
            }
            else if (_style == HextechButtonStyle.DarkSolid)
            {
                fillColor = _hover ? Color.FromArgb(224, 50, 54, 63) : Color.FromArgb(202, 39, 43, 51);
                strokeColor = _hover ? HextechColors.MaterialOutline : HextechColors.MaterialOutlineVariant;
                textColor = _hover ? Color.White : HextechColors.TextMuted;
            }
            else
            {
                fillColor = _hover ? Color.FromArgb(224, 50, 54, 63) : Color.FromArgb(202, 39, 43, 51);
                strokeColor = _hover ? HextechColors.MaterialOutline : HextechColors.MaterialOutlineVariant;
            }

            using (var gp = HextechColors.MakeRoundedRectPath(r, 8))
            using (var fillBr = new SolidBrush(fillColor))
                g.FillPath(fillBr, gp);
            HextechColors.DrawMaterialBorder(g, ClientRectangle, 8, strokeColor, 1.0f);

            Rectangle tr = _down ? new Rectangle(0, 1, Width, Height) : ClientRectangle;
            string caption = _showChevron ? Text + "  >" : Text;
            TextRenderer.DrawText(g, caption, Font, tr, textColor, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
        }
    }

    public enum PlayBevelTone
    {
        GoldPlay,
        CyanInstall,
        AmberSync
    }

    public sealed class HextechPlayBevelButton : Control
    {
        private bool _hover;
        private bool _down;
        private PlayBevelTone _tone = PlayBevelTone.GoldPlay;

        public PlayBevelTone Tone
        {
            get { return _tone; }
            set { _tone = value; Invalidate(); }
        }

        public HextechPlayBevelButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Selectable | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
            SetStyle(ControlStyles.StandardDoubleClick, false);
            BackColor = Color.Transparent;
            Cursor = Cursors.Hand;
            Font = HextechFonts.Create(11.5f, FontStyle.Bold);
            Size = new Size(212, 40);
        }

        protected override void OnEnabledChanged(EventArgs e)
        {
            base.OnEnabledChanged(e);
            Cursor = Enabled ? Cursors.Hand : Cursors.Default;
            Invalidate();
        }

        protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hover = false; _down = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnMouseDown(MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left && Enabled) { _down = true; Focus(); Invalidate(); }
            base.OnMouseDown(e);
        }
        protected override void OnMouseUp(MouseEventArgs e)
        {
            _down = false;
            Invalidate();
            base.OnMouseUp(e);
        }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            if (Enabled && (e.KeyCode == Keys.Enter || e.KeyCode == Keys.Space))
            {
                e.Handled = true;
                OnClick(EventArgs.Empty);
            }
            base.OnKeyDown(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            int cy = Height / 2 + (_down ? 1 : 0);
            Rectangle btnRect = new Rectangle(2, 3, Math.Max(12, Width - 5), Math.Max(12, Height - 7));

            Color rimClr = Enabled ? Color.FromArgb(46, 89, 158) : Color.FromArgb(53, 57, 66);
            if (Enabled && _hover) rimClr = Color.FromArgb(92, 143, 230);
            Color fillTop = _hover ? Color.FromArgb(19, 61, 130) : Color.FromArgb(14, 47, 102);
            Color fillBot = _down ? Color.FromArgb(6, 21, 48) : Color.FromArgb(8, 28, 64);
            Color fg = Color.FromArgb(232, 240, 254);
            Color iconClr = HextechColors.MaterialBlue;

            if (!Enabled)
            {
                fillTop = Color.FromArgb(26, 29, 35);
                fillBot = Color.FromArgb(26, 29, 35);
                fg = Color.FromArgb(116, 119, 127);
                iconClr = fg;
            }
            else if (_tone == PlayBevelTone.CyanInstall)
            {
                rimClr = _hover ? Color.FromArgb(78, 166, 111) : Color.FromArgb(34, 107, 63);
                fillTop = _hover ? Color.FromArgb(15, 77, 39) : Color.FromArgb(11, 59, 30);
                fillBot = _down ? Color.FromArgb(4, 26, 12) : Color.FromArgb(6, 36, 18);
                fg = Color.FromArgb(230, 244, 234);
                iconClr = HextechColors.EmeraldOnline;
            }
            else if (_tone == PlayBevelTone.AmberSync)
            {
                rimClr = _hover ? Color.FromArgb(201, 142, 29) : Color.FromArgb(140, 91, 0);
                fillTop = _hover ? Color.FromArgb(84, 49, 0) : Color.FromArgb(66, 38, 0);
                fillBot = _down ? Color.FromArgb(31, 17, 0) : Color.FromArgb(41, 23, 0);
                fg = Color.FromArgb(254, 247, 224);
                iconClr = HextechColors.GoldPrimary;
            }

            using (var gp = HextechColors.MakeRoundedRectPath(btnRect, 8))
            {
                using (var fillBrush = new LinearGradientBrush(ClientRectangle, fillTop, fillBot, LinearGradientMode.Vertical))
                    g.FillPath(fillBrush, gp);
                using (var pRim = new Pen(rimClr, 1.3f))
                    g.DrawPath(pRim, gp);
            }

            int textLeftOffset = 15;
            Size sz = TextRenderer.MeasureText(g, Text, Font, new Size(Width, Height), TextFormatFlags.NoPrefix);
            int totalW = sz.Width + 16;
            int iconX = Math.Max(12, (Width - totalW) / 2);

            if (_tone == PlayBevelTone.CyanInstall)
            {
                using (var p = new Pen(iconClr, 1.7f))
                {
                    g.DrawLine(p, iconX + 5, cy - 5, iconX + 5, cy + 3);
                    g.DrawLine(p, iconX + 2, cy, iconX + 5, cy + 3);
                    g.DrawLine(p, iconX + 8, cy, iconX + 5, cy + 3);
                    g.DrawLine(p, iconX + 1, cy + 5, iconX + 9, cy + 5);
                }
            }
            else
            {
                using (var br = new SolidBrush(iconClr))
                {
                    g.FillPolygon(br, new Point[] {
                        new Point(iconX + 1, cy - 5),
                        new Point(iconX + 10, cy),
                        new Point(iconX + 1, cy + 5)
                    });
                }
            }

            Rectangle textRect = new Rectangle(iconX + textLeftOffset, _down ? 1 : 0, Math.Max(40, Width - (iconX + textLeftOffset) - 8), Height);
            TextRenderer.DrawText(g, Text, Font, textRect, fg, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
        }
    }

    public enum HextechGlyphKind
    {
        Discord,
        Gear,
        Sync,
        Minimize,
        Maximize,
        Close,
        Notes,
        Chat,
        Register,
        Store,
        Rankings,
        ExpandRail,
        CollapseRail,
        News,
        Globe
    }

    public sealed class HextechIconButton : Control
    {
        private bool _hover;
        private bool _down;
        private bool _active;
        private HextechGlyphKind _glyph = HextechGlyphKind.Gear;

        public HextechGlyphKind Glyph
        {
            get { return _glyph; }
            set { _glyph = value; Invalidate(); }
        }

        public bool Active
        {
            get { return _active; }
            set { _active = value; Invalidate(); }
        }

        public HextechIconButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Selectable | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
            SetStyle(ControlStyles.StandardDoubleClick, false);
            BackColor = Color.Transparent;
            Cursor = Cursors.Hand;
            Size = new Size(28, 28);
        }

        protected override void OnEnabledChanged(EventArgs e)
        {
            base.OnEnabledChanged(e);
            Cursor = Enabled ? Cursors.Hand : Cursors.Default;
            Invalidate();
        }

        protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hover = false; _down = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnMouseDown(MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left && Enabled) { _down = true; Focus(); Invalidate(); }
            base.OnMouseDown(e);
        }
        protected override void OnMouseUp(MouseEventArgs e)
        {
            _down = false;
            Invalidate();
            base.OnMouseUp(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;

            bool isCaption = _glyph == HextechGlyphKind.Minimize || _glyph == HextechGlyphKind.Maximize || _glyph == HextechGlyphKind.Close;
            if (isCaption)
            {
                if (_hover)
                {
                    Color capBg = _glyph == HextechGlyphKind.Close ? Color.FromArgb(200, 156, 38, 52) : Color.FromArgb(190, 26, 48, 82);
                    using (var gp = HextechColors.MakeRoundedRectPath(new Rectangle(0, 0, Width - 1, Height - 1), 6))
                    using (var bg = new SolidBrush(capBg))
                        g.FillPath(bg, gp);
                }
                Color fg = _hover ? Color.White : HextechColors.TextMuted;
                int cx = Width / 2;
                int cy = Height / 2;
                using (var pen = new Pen(fg, 1.5f))
                {
                    if (_glyph == HextechGlyphKind.Minimize)
                    {
                        g.DrawLine(pen, cx - 4, cy + 2, cx + 4, cy + 2);
                    }
                    else if (_glyph == HextechGlyphKind.Maximize)
                    {
                        g.DrawRectangle(pen, cx - 4, cy - 4, 8, 8);
                    }
                    else
                    {
                        g.DrawLine(pen, cx - 4, cy - 4, cx + 4, cy + 4);
                        g.DrawLine(pen, cx + 4, cy - 4, cx - 4, cy + 4);
                    }
                }
                return;
            }

            if (_glyph == HextechGlyphKind.Notes
                || _glyph == HextechGlyphKind.Chat
                || _glyph == HextechGlyphKind.Register
                || _glyph == HextechGlyphKind.Store
                || _glyph == HextechGlyphKind.Rankings)
            {
                if (Height >= 38)
                {
                    Rectangle tileRect = new Rectangle(0, 0, Width - 1, Height - 1);
                    bool warmGoldTile = _glyph == HextechGlyphKind.Store || _glyph == HextechGlyphKind.Rankings;
                    Color tileBg = warmGoldTile
                        ? (_hover ? Color.FromArgb(175, 45, 34, 16) : Color.FromArgb(142, 35, 27, 14))
                        : (_hover ? Color.FromArgb(182, 28, 35, 50) : Color.FromArgb(146, 16, 20, 30));
                    Color tileEdge = warmGoldTile
                        ? (_hover ? Color.FromArgb(253, 214, 99) : Color.FromArgb(196, 152, 64))
                        : (_hover ? HextechColors.MaterialOutline : HextechColors.MaterialOutlineVariant);
                    using (var gp = HextechColors.MakeRoundedRectPath(tileRect, 8))
                    using (var bg = new SolidBrush(tileBg))
                        g.FillPath(bg, gp);
                    HextechColors.DrawMaterialBorder(g, ClientRectangle, 8, tileEdge, 1.0f);
                    Color iconClr = HextechColors.MaterialBlue;
                    if (_glyph == HextechGlyphKind.Notes || _glyph == HextechGlyphKind.Store) iconClr = HextechColors.GoldPrimary;
                    else if (_glyph == HextechGlyphKind.Chat) iconClr = Color.FromArgb(168, 183, 245);
                    else if (_glyph == HextechGlyphKind.Register) iconClr = HextechColors.EmeraldOnline;
                    int mx = Width / 2;
                    using (var p = new Pen(iconClr, 1.45f))
                    {
                        p.StartCap = LineCap.Round;
                        p.EndCap = LineCap.Round;
                        p.LineJoin = LineJoin.Round;
                        if (_glyph == HextechGlyphKind.Notes)
                        {
                            Point[] docPts = new Point[] {
                                new Point(mx - 5, 4), new Point(mx + 2, 4), new Point(mx + 5, 7),
                                new Point(mx + 5, 16), new Point(mx - 5, 16)
                            };
                            g.DrawPolygon(p, docPts);
                            g.DrawLine(p, mx + 2, 4, mx + 2, 7);
                            g.DrawLine(p, mx + 2, 7, mx + 5, 7);
                            g.DrawLine(p, mx - 3, 10, mx + 3, 10);
                            g.DrawLine(p, mx - 3, 13, mx + 2, 13);
                        }
                        else if (_glyph == HextechGlyphKind.Chat)
                        {
                            PointF[] msgPts = new PointF[] {
                                new PointF(mx - 5.5f, 5f),
                                new PointF(mx + 5.5f, 5f),
                                new PointF(mx + 5.5f, 13.0f),
                                new PointF(mx - 1.5f, 13.0f),
                                new PointF(mx - 5.5f, 16.5f)
                            };
                            g.DrawPolygon(p, msgPts);
                        }
                        else if (_glyph == HextechGlyphKind.Register)
                        {
                            g.DrawEllipse(p, mx - 6.5f, 5.0f, 5.5f, 5.5f);
                            g.DrawArc(p, mx - 8.5f, 11.5f, 9.5f, 5.5f, 180, 180);
                            g.DrawLine(p, mx + 5, 7, mx + 5, 13);
                            g.DrawLine(p, mx + 2, 10, mx + 8, 10);
                        }
                        else if (_glyph == HextechGlyphKind.Store)
                        {
                            using (var bagPath = HextechColors.MakeRoundedRectPath(new Rectangle(mx - 5, 8, 10, 8), 2))
                                g.DrawPath(p, bagPath);
                            g.DrawArc(p, mx - 3, 4, 6, 7, 180, 180);
                            g.DrawLine(p, mx - 4, 11, mx + 4, 11);
                        }
                        else
                        {
                            g.DrawArc(p, mx - 4, 5, 8, 8, 0, 180);
                            g.DrawLine(p, mx - 4, 5, mx + 4, 5);
                            g.DrawLine(p, mx - 4, 6, mx - 6, 6);
                            g.DrawLine(p, mx - 6, 6, mx - 6, 9);
                            g.DrawLine(p, mx - 6, 9, mx - 4, 10);
                            g.DrawLine(p, mx + 4, 6, mx + 6, 6);
                            g.DrawLine(p, mx + 6, 6, mx + 6, 9);
                            g.DrawLine(p, mx + 6, 9, mx + 4, 10);
                            g.DrawLine(p, mx, 13, mx, 16);
                            g.DrawLine(p, mx - 3, 17, mx + 3, 17);
                        }
                    }
                    using (var f = HextechFonts.Create(6.5f, FontStyle.Bold))
                    {
                        TextRenderer.DrawText(g, Text.ToUpperInvariant(), f, new Rectangle(2, 22, Width - 4, Math.Max(16, Height - 24)), _hover ? Color.White : HextechColors.TextMuted, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                    }
                    return;
                }
            }

            Rectangle box = new Rectangle(0, 0, Width - 1, Height - 1);
            Color bgFill = _glyph == HextechGlyphKind.Discord
                ? (_hover ? Color.FromArgb(228, 45, 56, 89) : Color.FromArgb(210, 35, 43, 69))
                : (_active ? Color.FromArgb(220, 8, 66, 160) : (_hover ? Color.FromArgb(224, 50, 54, 63) : Color.FromArgb(202, 39, 43, 51)));
            Color borderStroke = _glyph == HextechGlyphKind.Discord
                ? (_hover ? Color.FromArgb(168, 183, 245) : Color.FromArgb(95, 110, 168))
                : (_active ? HextechColors.MaterialBlue : (_hover ? HextechColors.MaterialOutline : HextechColors.MaterialOutlineVariant));
            Color stroke = !Enabled
                ? Color.FromArgb(90, 96, 108)
                : (_glyph == HextechGlyphKind.Discord ? (_hover ? Color.White : HextechColors.DiscordText) : (_active ? HextechColors.MaterialOnPrimaryContainer : (_hover ? Color.White : HextechColors.TextMuted)));

            using (var gp = HextechColors.MakeRoundedRectPath(box, 8))
            using (var bg = new SolidBrush(bgFill))
                g.FillPath(bg, gp);
            HextechColors.DrawMaterialBorder(g, ClientRectangle, 8, borderStroke, 1.0f);

            int x = Width / 2;
            int y = Height / 2 + (_down ? 1 : 0);
            if (_glyph == HextechGlyphKind.Discord)
            {
                HextechColors.DrawDiscordGlyph(g, x, y, 16.0f, stroke);
                return;
            }

            using (var p = new Pen(stroke, 1.45f))
            {
                p.StartCap = LineCap.Round;
                p.EndCap = LineCap.Round;
                p.LineJoin = LineJoin.Round;
                if (_glyph == HextechGlyphKind.Chat)
                {
                    PointF[] msgPts = new PointF[] {
                        new PointF(x - 5.5f, y - 5.0f),
                        new PointF(x + 5.5f, y - 5.0f),
                        new PointF(x + 5.5f, y + 3.0f),
                        new PointF(x - 1.5f, y + 3.0f),
                        new PointF(x - 5.5f, y + 6.0f)
                    };
                    g.DrawPolygon(p, msgPts);
                }
                else if (_glyph == HextechGlyphKind.Gear)
                {
                    // Continuous 8-tooth Lucide Settings cogwheel outline + clean inner bore
                    var cogPoints = new List<PointF>();
                    int teeth = 8;
                    float rOuter = 6.8f;
                    float rRoot = 4.7f;
                    float halfToothRad = 0.185f;
                    for (int t = 0; t < teeth; t++)
                    {
                        double centerAngle = t * (Math.PI * 2.0 / teeth);
                        double a0 = centerAngle - halfToothRad * 1.65;
                        double a1 = centerAngle - halfToothRad;
                        double a2 = centerAngle + halfToothRad;
                        double a3 = centerAngle + halfToothRad * 1.65;
                        cogPoints.Add(new PointF(x + (float)(rRoot * Math.Cos(a0)), y + (float)(rRoot * Math.Sin(a0))));
                        cogPoints.Add(new PointF(x + (float)(rOuter * Math.Cos(a1)), y + (float)(rOuter * Math.Sin(a1))));
                        cogPoints.Add(new PointF(x + (float)(rOuter * Math.Cos(a2)), y + (float)(rOuter * Math.Sin(a2))));
                        cogPoints.Add(new PointF(x + (float)(rRoot * Math.Cos(a3)), y + (float)(rRoot * Math.Sin(a3))));
                    }
                    using (var gearPath = new GraphicsPath())
                    {
                        gearPath.AddPolygon(cogPoints.ToArray());
                        g.DrawPath(p, gearPath);
                    }
                    g.DrawEllipse(p, x - 2.2f, y - 2.2f, 4.4f, 4.4f);
                }
                else if (_glyph == HextechGlyphKind.News || _glyph == HextechGlyphKind.Notes)
                {
                    g.DrawRectangle(p, x - 5, y - 6, 10, 12);
                    g.DrawLine(p, x - 3, y - 3, x + 3, y - 3);
                    g.DrawLine(p, x - 3, y, x + 3, y);
                    g.DrawLine(p, x - 3, y + 3, x + 1, y + 3);
                }
                else if (_glyph == HextechGlyphKind.ExpandRail)
                {
                    // Lucide Maximize2 diagonal outward arrows
                    g.DrawLine(p, x + 1, y - 1, x + 5, y - 5);
                    g.DrawLine(p, x + 2, y - 5, x + 5, y - 5);
                    g.DrawLine(p, x + 5, y - 5, x + 5, y - 2);
                    g.DrawLine(p, x - 1, y + 1, x - 5, y + 5);
                    g.DrawLine(p, x - 5, y + 2, x - 5, y + 5);
                    g.DrawLine(p, x - 5, y + 5, x - 2, y + 5);
                }
                else if (_glyph == HextechGlyphKind.CollapseRail)
                {
                    // ChevronRight collapse sidebar arrow
                    g.DrawLine(p, x - 2, y - 4, x + 2, y);
                    g.DrawLine(p, x + 2, y, x - 2, y + 4);
                }
                else if (_glyph == HextechGlyphKind.Globe)
                {
                    g.DrawEllipse(p, x - 6, y - 6, 12, 12);
                    g.DrawEllipse(p, x - 3, y - 6, 6, 12);
                    g.DrawLine(p, x - 6, y, x + 6, y);
                }
                else
                {
                    // Lucide RotateCcw crisp circular arrow with 2-stroke chevron head
                    g.DrawArc(p, x - 5.2f, y - 5.2f, 10.4f, 10.4f, 145, -285);
                    g.DrawLine(p, x - 5.2f, y - 4.8f, x - 5.2f, y - 1.2f);
                    g.DrawLine(p, x - 5.2f, y - 1.2f, x - 1.6f, y - 1.2f);
                }
            }
        }
    }

    public enum PromoCardBadge
    {
        None,
        Rates,
        Siege,
        Chat
    }

    public sealed class HextechPromoCard : Control
    {
        private bool _hover;
        private Image _bgImage;
        private Image _avatarImage;
        private string _kicker = "";
        private Color _kickerColor = HextechColors.CyanAccent;
        private PromoCardBadge _badge = PromoCardBadge.None;

        public Image BackgroundArt
        {
            get { return _bgImage; }
            set { _bgImage = value; Invalidate(); }
        }

        public Image AvatarArt
        {
            get { return _avatarImage; }
            set { _avatarImage = value; Invalidate(); }
        }

        public string Kicker
        {
            get { return _kicker; }
            set { _kicker = value ?? ""; Invalidate(); }
        }

        public Color KickerColor
        {
            get { return _kickerColor; }
            set { _kickerColor = value; Invalidate(); }
        }

        public PromoCardBadge Badge
        {
            get { return _badge; }
            set { _badge = value; Invalidate(); }
        }

        public HextechPromoCard()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Selectable | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
            SetStyle(ControlStyles.StandardDoubleClick, false);
            BackColor = Color.Transparent;
            Cursor = Cursors.Hand;
            Font = HextechFonts.Create(8.2f, FontStyle.Bold);
            Size = new Size(228, 54);
        }

        protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hover = false; Invalidate(); base.OnMouseLeave(e); }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            Rectangle full = ClientRectangle;
            Rectangle cardBounds = new Rectangle(0, 0, full.Width - 1, full.Height - 1);

            using (var cardPath = HextechColors.MakeRoundedRectPath(cardBounds, 10))
            {
                Region prevClip = g.Clip;
                g.SetClip(cardPath);
                using (var baseBg = new SolidBrush(_badge == PromoCardBadge.Chat && _hover ? Color.FromArgb(208, 39, 43, 51) : Color.FromArgb(180, 29, 32, 38)))
                    g.FillRectangle(baseBg, full);

                if (_bgImage != null && _badge != PromoCardBadge.Chat)
                {
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    float scale = Math.Max((float)full.Width / _bgImage.Width, (float)full.Height / _bgImage.Height);
                    int w = (int)(_bgImage.Width * scale);
                    int h = (int)(_bgImage.Height * scale);
                    g.DrawImage(_bgImage, (full.Width - w) / 2, (full.Height - h) / 2, w, h);
                    using (var dim = new SolidBrush(Color.FromArgb(_hover ? 140 : 175, 17, 19, 24)))
                        g.FillRectangle(dim, full);
                    using (var sideFade = new LinearGradientBrush(full, Color.FromArgb(242, 17, 19, 24), Color.FromArgb(140, 17, 19, 24), LinearGradientMode.Horizontal))
                        g.FillRectangle(sideFade, full);
                }

                g.Clip = prevClip;
            }

            HextechColors.DrawMaterialBorder(g, full, 10, _hover ? HextechColors.MaterialOutline : HextechColors.MaterialOutlineSubtle, 1.0f);

            int contentX = 11;
            if (_badge == PromoCardBadge.Chat && _avatarImage != null)
            {
                int avY = (full.Height - 24) / 2;
                Rectangle avRect = new Rectangle(11, avY, 24, 24);
                g.DrawImage(_avatarImage, avRect);
                using (var avPen = new Pen(HextechColors.MaterialOutlineVariant, 1.0f))
                    g.DrawEllipse(avPen, avRect);
                contentX = 42;
            }

            Color titleClr = _badge == PromoCardBadge.Chat ? Color.FromArgb(168, 183, 245) : HextechColors.GoldBright;
            Color glyphClr = _badge == PromoCardBadge.Chat ? Color.FromArgb(168, 183, 245) : HextechColors.GoldPrimary;
            int titleIconOffset = 0;
            if (_badge == PromoCardBadge.Siege || _badge == PromoCardBadge.Chat)
            {
                titleIconOffset = 15;
                using (var p = new Pen(glyphClr, 1.35f))
                {
                    p.StartCap = LineCap.Round;
                    p.EndCap = LineCap.Round;
                    if (_badge == PromoCardBadge.Siege)
                    {
                        // Crossed swords matching Lucide Swords icon
                        g.DrawLine(p, contentX + 1, 21, contentX + 10, 12);
                        g.DrawLine(p, contentX + 2, 17, contentX + 5, 20);
                        g.DrawLine(p, contentX + 10, 21, contentX + 1, 12);
                        g.DrawLine(p, contentX + 9, 17, contentX + 6, 20);
                    }
                    else
                    {
                        PointF[] msgPts = new PointF[] {
                            new PointF(contentX, 13f),
                            new PointF(contentX + 10f, 13f),
                            new PointF(contentX + 10f, 19.5f),
                            new PointF(contentX + 3.5f, 19.5f),
                            new PointF(contentX, 22f)
                        };
                        g.DrawPolygon(p, msgPts);
                    }
                }
            }

            int rightPad = 20;
            Rectangle tRect = new Rectangle(contentX + titleIconOffset, 9, Math.Max(40, full.Width - contentX - titleIconOffset - rightPad), 17);
            TextRenderer.DrawText(g, Text.ToUpperInvariant(), Font, tRect, titleClr, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);

            Rectangle kRect = new Rectangle(contentX, 28, Math.Max(40, full.Width - contentX - rightPad), 16);
            using (var kFont = HextechFonts.Create(7.5f, FontStyle.Bold))
                TextRenderer.DrawText(g, _kicker, kFont, kRect, _kickerColor, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);

            int chX = full.Width - 13;
            int chY = full.Height / 2;
            using (var chPen = new Pen(_hover ? Color.White : HextechColors.TextMuted, 1.4f))
            {
                g.DrawLine(chPen, chX - 3, chY - 4, chX + 1, chY);
                g.DrawLine(chPen, chX + 1, chY, chX - 3, chY + 4);
            }
        }
    }

    public sealed class HextechProgressBar : Control
    {
        private int _val;
        private Color _fillColor = HextechColors.CyanAccent;

        public int Value
        {
            get { return _val; }
            set { _val = Math.Max(0, Math.Min(100, value)); Invalidate(); }
        }

        public Color FillColor
        {
            get { return _fillColor; }
            set { _fillColor = value; Invalidate(); }
        }

        public HextechProgressBar()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
            BackColor = Color.Transparent;
            Size = new Size(214, 8);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            int rad = Math.Max(2, Height / 2);
            using (var trackPath = HextechColors.MakeRoundedRectPath(r, rad))
            using (var bg = new SolidBrush(Color.FromArgb(196, 17, 19, 24)))
            using (var bdr = new Pen(HextechColors.BorderSlate, 1f))
            {
                g.FillPath(bg, trackPath);
                g.DrawPath(bdr, trackPath);
            }
            if (_val > 0)
            {
                int fillW = Math.Max(4, (int)((Width - 2) * (_val / 100.0)));
                Rectangle fr = new Rectangle(1, 1, fillW, Math.Max(2, Height - 2));
                using (var fillPath = HextechColors.MakeRoundedRectPath(fr, Math.Max(1, rad - 1)))
                using (var fill = new SolidBrush(_fillColor))
                {
                    g.FillPath(fill, fillPath);
                }
            }
        }
    }

    public sealed class HextechVolumeSlider : Control
    {
        private int _min;
        private int _max = 10;
        private int _val = 8;
        private bool _dragging;
        private bool _hover;

        public event EventHandler ValueChanged;

        public int Minimum
        {
            get { return _min; }
            set { _min = value; if (_max < _min) _max = _min; Value = _val; Invalidate(); }
        }

        public int Maximum
        {
            get { return _max; }
            set { _max = Math.Max(_min, value); Value = _val; Invalidate(); }
        }

        public int Value
        {
            get { return _val; }
            set
            {
                int clamped = Math.Max(_min, Math.Min(_max, value));
                if (clamped == _val) return;
                _val = clamped;
                Invalidate();
                var h = ValueChanged;
                if (h != null) h(this, EventArgs.Empty);
            }
        }

        public HextechVolumeSlider()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Selectable | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
            BackColor = Color.Transparent;
            Cursor = Cursors.Hand;
            Size = new Size(120, 28);
        }

        private void UpdateFromMouseX(int mx)
        {
            int pad = 8;
            int trackW = Math.Max(1, Width - pad * 2);
            double ratio = Math.Max(0.0, Math.Min(1.0, (mx - pad) / (double)trackW));
            Value = _min + (int)Math.Round(ratio * (_max - _min));
        }

        protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hover = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnMouseDown(MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left) { _dragging = true; Focus(); UpdateFromMouseX(e.X); }
            base.OnMouseDown(e);
        }
        protected override void OnMouseMove(MouseEventArgs e)
        {
            if (_dragging) UpdateFromMouseX(e.X);
            base.OnMouseMove(e);
        }
        protected override void OnMouseUp(MouseEventArgs e)
        {
            _dragging = false;
            base.OnMouseUp(e);
        }
        protected override void OnKeyDown(KeyEventArgs e)
        {
            if (e.KeyCode == Keys.Left || e.KeyCode == Keys.Down) { Value = _val - 1; e.Handled = true; }
            else if (e.KeyCode == Keys.Right || e.KeyCode == Keys.Up) { Value = _val + 1; e.Handled = true; }
            base.OnKeyDown(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            int pad = 8;
            int cy = Height / 2;
            int trackW = Math.Max(16, Width - pad * 2);
            Rectangle trackRect = new Rectangle(pad, cy - 3, trackW, 6);
            using (var tp = HextechColors.MakeRoundedRectPath(trackRect, 3))
            using (var tbg = new SolidBrush(Color.FromArgb(210, 18, 23, 34)))
            using (var tbdr = new Pen(HextechColors.MaterialOutlineVariant, 1.0f))
            {
                g.FillPath(tbg, tp);
                g.DrawPath(tbdr, tp);
            }

            double frac = (_max > _min) ? ((double)(_val - _min) / (_max - _min)) : 0.0;
            int knobX = pad + (int)Math.Round(frac * trackW);
            int fillW = Math.Max(4, knobX - pad);
            if (_val > _min)
            {
                Rectangle fillRect = new Rectangle(pad, cy - 3, fillW, 6);
                using (var fp = HextechColors.MakeRoundedRectPath(fillRect, 3))
                using (var fbr = new SolidBrush(HextechColors.MaterialBlue))
                    g.FillPath(fbr, fp);
            }

            int r = _hover || _dragging ? 7 : 6;
            Rectangle knobRect = new Rectangle(knobX - r, cy - r, r * 2, r * 2);
            using (var kbr = new SolidBrush(_hover || _dragging ? Color.White : HextechColors.MaterialOnPrimaryContainer))
            using (var kpen = new Pen(HextechColors.MaterialBlue, 1.8f))
            {
                g.FillEllipse(kbr, knobRect);
                g.DrawEllipse(kpen, knobRect);
            }
        }
    }

    public sealed class RealmEntry
    {
        public string Name = "";
        public string Type = "";
        public int PlayersOnline;
        public int MaxPlayers = 400;
        public bool Online = true;
    }

    public sealed class NewsEntry
    {
        public string Title = "";
        public string Category = "Update";
        public string Summary = "";
        public string Content = "";
        public string PublishedAt = "";
    }

    public sealed class ServerProfileEntry
    {
        public string Id = "";
        public string Name = "";
        public string ShortCode = "";
        public string CardColor = "blue";
        public string Season = "";
        public string ExpRate = "150x";
        public string DropRate = "40%";
        public string HeroAssetName = "hero_seasonx.jpg";
        public string WebBaseUrl = "";
        public string WebsiteUrl = "";
        public string RegisterUrl = "";
        public string StoreUrl = "";
        public string RankingsUrl = "";
        public string InstallDir = "";
        public string ClientZipUrl = "";
        public string ClientZipName = "";
        public string DisplayArchiveSize = "512 MB";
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
        public bool MaintenanceMode;
        public string MaintenanceMessage = "";
        public bool DiscordEnabled = true;
        public string DiscordInvite = "";
        public string DiscordChannel = "#global-chat";
        public string InitialChatSnippet = "";
        public bool CastleSiegeEnabled = true;
        public int CastleSiegeCycleStartYear;
        public int CastleSiegeCycleStartMonth;
        public int CastleSiegeCycleStartDay;
        public int CastleSiegeSpecificState;
        public int CastleSiegeStateStartYear;
        public int CastleSiegeStateStartMonth;
        public int CastleSiegeStateStartDay;
        public int CastleSiegeStateStartHour;
        public int CastleSiegeStateStartMinute;
        public int CastleSiegeDurationMinutes = 120;
        public int CastleSiegeDefaultDayOfWeek = 0;
        public int CastleSiegeDefaultStartHour = 20;
        public int CastleSiegeDefaultStartMinute = 0;
        public List<RealmEntry> Realms = new List<RealmEntry>();
        public List<NewsEntry> News = new List<NewsEntry>();

        public string GetOriginBase()
        {
            if (!string.IsNullOrWhiteSpace(WebBaseUrl)) return WebBaseUrl.TrimEnd('/');
            if (!string.IsNullOrWhiteSpace(ChatUrl))
            {
                int idx = ChatUrl.IndexOf("/api/", StringComparison.OrdinalIgnoreCase);
                if (idx > 0) return ChatUrl.Substring(0, idx).TrimEnd('/');
            }
            return "http://localhost";
        }

        public string GetPhpRouteUrl(string routeName)
        {
            return GetOriginBase() + "/api.php?route=" + Uri.EscapeDataString(routeName) + "&serverId=" + Uri.EscapeDataString(Id);
        }

        public override string ToString()
        {
            return ShortCode + " \\u00b7 " + ExpRate.Split(' ')[0];
        }
    }

    public sealed class ChatEntry
    {
        public string Id = "";
        public string ClientMessageId = "";
        public string Channel = "Global";
        public string Author = "";
        public string Role = "player";
        public string CharacterClassId = "dark-knight";
        public string CharacterClass = "Dark Knight";
        public string Text = "";
        public string TimeLabel = "";
        public string DeliveryStatus = "verified";
        public bool VerifiedByServer = true;
    }

    public sealed class LauncherIniConfig
    {
${formatCSharpChunkedBase64('public', 'EmbeddedLexendRegularBase64', EMBEDDED_LEXEND_REGULAR_TTF_BASE64)}
${formatCSharpChunkedBase64('public', 'EmbeddedLexendBoldBase64', EMBEDDED_LEXEND_BOLD_TTF_BASE64)}
${formatCSharpChunkedBase64('public', 'EmbeddedAppIcoBase64', EMBEDDED_LAUNCHER_ICON_ICO_BASE64)}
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

        public string GetOriginBase()
        {
            string proto = string.IsNullOrWhiteSpace(Protocol) ? "http" : Protocol.Trim();
            string host = string.IsNullOrWhiteSpace(WebServerHost) ? "localhost" : WebServerHost.Trim();
            bool omit = (proto == "http" && WebServerPort == 80) || (proto == "https" && WebServerPort == 443);
            string bp = string.IsNullOrWhiteSpace(BasePath) ? "" : "/" + BasePath.Trim('/');
            return proto + "://" + host + (omit ? "" : ":" + WebServerPort) + bp;
        }

        public static bool IsDirectoryWritable(string dirPath)
        {
            try
            {
                Directory.CreateDirectory(dirPath);
                string probe = Path.Combine(dirPath, ".write_test_" + Guid.NewGuid().ToString("N") + ".tmp");
                File.WriteAllText(probe, "ok");
                File.Delete(probe);
                return true;
            }
            catch
            {
                return false;
            }
        }

        public static string ResolveWritableRoot(string exeBaseDir)
        {
            string cleanBase = string.IsNullOrWhiteSpace(exeBaseDir) ? Environment.CurrentDirectory : exeBaseDir;
            if (IsDirectoryWritable(cleanBase)) return cleanBase;
            LauncherIniConfig tmp = new LauncherIniConfig();
            string slug = new string(Array.FindAll((tmp.NetworkName ?? "MuOnline").ToCharArray(), c => char.IsLetterOrDigit(c)));
            if (string.IsNullOrEmpty(slug)) slug = "MuOnline";
            string fallback = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), slug + "Launcher");
            Directory.CreateDirectory(fallback);
            return fallback;
        }

        public static string ResolveLauncherRoot(string baseDir)
        {
            LauncherIniConfig probe = new LauncherIniConfig();
            string direct = Path.Combine(baseDir, probe.AssetsDir);
            if (Directory.Exists(direct)) return baseDir;
            DirectoryInfo parent = Directory.GetParent(baseDir.TrimEnd('\\\\', '/'));
            if (parent != null && Directory.Exists(Path.Combine(parent.FullName, probe.AssetsDir)))
                return parent.FullName;
            return baseDir;
        }

        public string GetIniPath(string rootDir)
        {
            return Path.Combine(ResolveLauncherRoot(rootDir), AssetsDir, "launcher.ini");
        }

        public string BuildDefaultIniText()
        {
            var sb = new StringBuilder();
            sb.AppendLine("[WebServer]");
            sb.AppendLine("Host=" + WebServerHost);
            sb.AppendLine("Port=" + WebServerPort);
            sb.AppendLine("Protocol=" + Protocol);
            sb.AppendLine("BasePath=" + BasePath);
            sb.AppendLine();
            sb.AppendLine("[Launcher]");
            sb.AppendLine("NetworkName=" + NetworkName);
            sb.AppendLine("AssetsDir=" + AssetsDir);
            sb.AppendLine("CacheDir=" + CacheDir);
            sb.AppendLine();
            sb.AppendLine("[ServerList]");
            sb.AppendLine("Count=" + Servers.Count);
            for (int i = 0; i < Servers.Count; i++)
            {
                sb.AppendLine("Server" + i + "=" + Servers[i].Id);
            }
            foreach (var s in Servers)
            {
                sb.AppendLine();
                sb.AppendLine("[Server." + s.Id + "]");
                sb.AppendLine("Name=" + s.Name);
                sb.AppendLine("ShortCode=" + s.ShortCode);
                sb.AppendLine("CardColor=" + s.CardColor);
                sb.AppendLine("Season=" + s.Season);
                sb.AppendLine("InstallDir=" + s.InstallDir);
                sb.AppendLine("ClientZipUrl=" + s.ClientZipUrl);
                sb.AppendLine("ClientZipName=" + s.ClientZipName);
                sb.AppendLine("ManifestUrl=" + s.ManifestUrl);
                sb.AppendLine("HandshakeUrl=" + s.HandshakeUrl);
                sb.AppendLine("ChatUrl=" + s.ChatUrl);
                sb.AppendLine("UpdateBaseUrl=" + s.UpdateBaseUrl);
                sb.AppendLine("Executable=" + s.ExecutableName);
                sb.AppendLine("ConnectServerHost=" + s.ConnectServerHost);
                sb.AppendLine("ConnectServerPort=" + s.ConnectServerPort);
                sb.AppendLine("CliTemplate=" + s.CliTemplate);
                sb.AppendLine("MutexName=" + s.MutexName);
                sb.AppendLine("ClientVersion=" + s.ClientVersion);
                sb.AppendLine("WebsiteUrl=" + s.WebsiteUrl);
                sb.AppendLine("RegisterUrl=" + s.RegisterUrl);
                sb.AppendLine("StoreUrl=" + s.StoreUrl);
                sb.AppendLine("RankingsUrl=" + s.RankingsUrl);
                sb.AppendLine("DiscordInvite=" + s.DiscordInvite);
                sb.AppendLine("CastleSiegeEnabled=" + (s.CastleSiegeEnabled ? "1" : "0"));
                sb.AppendLine("CastleSiegeCycleStartYear=" + s.CastleSiegeCycleStartYear);
                sb.AppendLine("CastleSiegeCycleStartMonth=" + s.CastleSiegeCycleStartMonth);
                sb.AppendLine("CastleSiegeCycleStartDay=" + s.CastleSiegeCycleStartDay);
                sb.AppendLine("CastleSiegeSpecificState=" + s.CastleSiegeSpecificState);
                sb.AppendLine("CastleSiegeStateStartYear=" + s.CastleSiegeStateStartYear);
                sb.AppendLine("CastleSiegeStateStartMonth=" + s.CastleSiegeStateStartMonth);
                sb.AppendLine("CastleSiegeStateStartDay=" + s.CastleSiegeStateStartDay);
                sb.AppendLine("CastleSiegeStateStartHour=" + s.CastleSiegeStateStartHour);
                sb.AppendLine("CastleSiegeStateStartMinute=" + s.CastleSiegeStateStartMinute);
                sb.AppendLine("CastleSiegeDurationMinutes=" + s.CastleSiegeDurationMinutes);
                sb.AppendLine("CastleSiegeDefaultDayOfWeek=" + s.CastleSiegeDefaultDayOfWeek);
                sb.AppendLine("CastleSiegeDefaultStartHour=" + s.CastleSiegeDefaultStartHour);
                sb.AppendLine("CastleSiegeDefaultStartMinute=" + s.CastleSiegeDefaultStartMinute);
            }
            return sb.ToString();
        }

        public void EnsureFirstRunSetup(string rootDir)
        {
            string launcherBase = Path.Combine(ResolveLauncherRoot(rootDir), AssetsDir);
            string assetsSubdir = Path.Combine(launcherBase, "assets");
            Directory.CreateDirectory(launcherBase);
            Directory.CreateDirectory(assetsSubdir);
            Directory.CreateDirectory(Path.Combine(ResolveLauncherRoot(rootDir), CacheDir));
            try
            {
                string regTtf = Path.Combine(assetsSubdir, "Lexend-Regular.ttf");
                if (!File.Exists(regTtf) && !string.IsNullOrEmpty(EmbeddedLexendRegularBase64))
                    File.WriteAllBytes(regTtf, Convert.FromBase64String(EmbeddedLexendRegularBase64));
                string boldTtf = Path.Combine(assetsSubdir, "Lexend-Bold.ttf");
                if (!File.Exists(boldTtf) && !string.IsNullOrEmpty(EmbeddedLexendBoldBase64))
                    File.WriteAllBytes(boldTtf, Convert.FromBase64String(EmbeddedLexendBoldBase64));
                string icoAsset = Path.Combine(assetsSubdir, "app.ico");
                if (!File.Exists(icoAsset) && !string.IsNullOrEmpty(EmbeddedAppIcoBase64))
                    File.WriteAllBytes(icoAsset, Convert.FromBase64String(EmbeddedAppIcoBase64));
            }
            catch { }
            string iniPath = Path.Combine(launcherBase, "launcher.ini");
            if (!File.Exists(iniPath))
            {
                try { File.WriteAllText(iniPath, BuildDefaultIniText(), new UTF8Encoding(false)); } catch { }
            }
            string verPath = Path.Combine(launcherBase, "version.dat");
            if (!File.Exists(verPath) && Servers.Count > 0)
            {
                try { File.WriteAllText(verPath, "Version=" + Servers[0].ClientVersion + Environment.NewLine + "ServerId=" + Servers[0].Id + Environment.NewLine, new UTF8Encoding(false)); } catch { }
            }
        }

        public static LauncherIniConfig LoadFromClientRoot(string rootDir)
        {
            var cfg = new LauncherIniConfig();
            cfg.EnsureFirstRunSetup(rootDir);
            string iniPath = cfg.GetIniPath(rootDir);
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

            string iniBaseUrl = "";
            if (parsedSections.ContainsKey("WebServer"))
            {
                var w = parsedSections["WebServer"];
                string h = w.ContainsKey("Host") ? w["Host"] : cfg.WebServerHost;
                string p = w.ContainsKey("Protocol") ? w["Protocol"] : cfg.Protocol;
                string portStr = w.ContainsKey("Port") ? w["Port"] : cfg.WebServerPort.ToString();
                string bp = w.ContainsKey("BasePath") ? w["BasePath"] : cfg.BasePath;
                cfg.WebServerHost = h;
                cfg.Protocol = p;
                int wp;
                if (int.TryParse(portStr, out wp) && wp > 0) cfg.WebServerPort = wp;
                cfg.BasePath = bp;
                if (!string.IsNullOrWhiteSpace(h))
                {
                    bool omit = (p == "http" && portStr == "80") || (p == "https" && portStr == "443");
                    iniBaseUrl = p + "://" + h + (omit ? "" : ":" + portStr) + (string.IsNullOrWhiteSpace(bp) ? "" : "/" + bp.Trim('/'));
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
                        ServerProfileEntry existing = null;
                        foreach (var seed in cfg.Servers) { if (seed.Id == srvId) { existing = seed; break; } }

                        int csTmp;
                        bool csEnabled = existing == null || existing.CastleSiegeEnabled;
                        if (s.ContainsKey("CastleSiegeEnabled"))
                            csEnabled = s["CastleSiegeEnabled"] != "0" && !string.Equals(s["CastleSiegeEnabled"], "false", StringComparison.OrdinalIgnoreCase);

                        loaded.Add(new ServerProfileEntry {
                            Id = srvId,
                            Name = s.ContainsKey("Name") ? s["Name"] : (existing != null ? existing.Name : srvId),
                            ShortCode = s.ContainsKey("ShortCode") ? s["ShortCode"] : (existing != null ? existing.ShortCode : srvId),
                            CardColor = s.ContainsKey("CardColor") ? s["CardColor"] : (existing != null ? existing.CardColor : (i % 3 == 0 ? "blue" : (i % 3 == 1 ? "indigo" : "gold"))),
                            Season = s.ContainsKey("Season") ? s["Season"] : (existing != null ? existing.Season : ""),
                            ExpRate = existing != null ? existing.ExpRate : "150x",
                            DropRate = existing != null ? existing.DropRate : "40%",
                            HeroAssetName = existing != null ? existing.HeroAssetName : "hero_seasonx.jpg",
                            WebBaseUrl = !string.IsNullOrWhiteSpace(iniBaseUrl) ? iniBaseUrl : (existing != null ? existing.WebBaseUrl : ""),
                            WebsiteUrl = s.ContainsKey("WebsiteUrl") ? s["WebsiteUrl"] : (existing != null ? existing.WebsiteUrl : ""),
                            RegisterUrl = s.ContainsKey("RegisterUrl") ? s["RegisterUrl"] : (existing != null ? existing.RegisterUrl : ""),
                            StoreUrl = s.ContainsKey("StoreUrl") ? s["StoreUrl"] : (existing != null ? existing.StoreUrl : ""),
                            RankingsUrl = s.ContainsKey("RankingsUrl") ? s["RankingsUrl"] : (existing != null ? existing.RankingsUrl : ""),
                            InstallDir = s.ContainsKey("InstallDir") ? s["InstallDir"] : (existing != null ? existing.InstallDir : Path.Combine(rootDir, srvId)),
                            ClientZipUrl = s.ContainsKey("ClientZipUrl") ? s["ClientZipUrl"] : (existing != null ? existing.ClientZipUrl : ""),
                            ClientZipName = s.ContainsKey("ClientZipName") ? s["ClientZipName"] : (existing != null ? existing.ClientZipName : srvId + "-client.zip"),
                            DisplayArchiveSize = existing != null ? existing.DisplayArchiveSize : "512 MB",
                            ManifestUrl = s.ContainsKey("ManifestUrl") ? s["ManifestUrl"] : (existing != null ? existing.ManifestUrl : ""),
                            HandshakeUrl = s.ContainsKey("HandshakeUrl") ? s["HandshakeUrl"] : (existing != null ? existing.HandshakeUrl : ""),
                            ChatUrl = s.ContainsKey("ChatUrl") ? s["ChatUrl"] : (existing != null ? existing.ChatUrl : ""),
                            UpdateBaseUrl = s.ContainsKey("UpdateBaseUrl") ? s["UpdateBaseUrl"] : (existing != null ? existing.UpdateBaseUrl : ""),
                            ExecutableName = s.ContainsKey("Executable") ? s["Executable"] : (existing != null ? existing.ExecutableName : "main.exe"),
                            ConnectServerHost = s.ContainsKey("ConnectServerHost") ? s["ConnectServerHost"] : (existing != null ? existing.ConnectServerHost : ""),
                            ConnectServerPort = cp,
                            CliTemplate = s.ContainsKey("CliTemplate") ? s["CliTemplate"] : (existing != null ? existing.CliTemplate : "connect /u{HOST} /p{PORT} /t{TOKEN}"),
                            MutexName = s.ContainsKey("MutexName") ? s["MutexName"] : (existing != null ? existing.MutexName : ""),
                            ClientVersion = s.ContainsKey("ClientVersion") ? s["ClientVersion"] : (existing != null ? existing.ClientVersion : "1.0.0"),
                            MaintenanceMode = existing != null && existing.MaintenanceMode,
                            MaintenanceMessage = existing != null ? existing.MaintenanceMessage : "",
                            DiscordEnabled = existing == null || existing.DiscordEnabled,
                            DiscordInvite = s.ContainsKey("DiscordInvite") ? s["DiscordInvite"] : (existing != null ? existing.DiscordInvite : ""),
                            DiscordChannel = existing != null ? existing.DiscordChannel : "#global-chat",
                            CastleSiegeEnabled = csEnabled,
                            CastleSiegeCycleStartYear = s.ContainsKey("CastleSiegeCycleStartYear") && int.TryParse(s["CastleSiegeCycleStartYear"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeCycleStartYear : 0),
                            CastleSiegeCycleStartMonth = s.ContainsKey("CastleSiegeCycleStartMonth") && int.TryParse(s["CastleSiegeCycleStartMonth"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeCycleStartMonth : 0),
                            CastleSiegeCycleStartDay = s.ContainsKey("CastleSiegeCycleStartDay") && int.TryParse(s["CastleSiegeCycleStartDay"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeCycleStartDay : 0),
                            CastleSiegeSpecificState = s.ContainsKey("CastleSiegeSpecificState") && int.TryParse(s["CastleSiegeSpecificState"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeSpecificState : 0),
                            CastleSiegeStateStartYear = s.ContainsKey("CastleSiegeStateStartYear") && int.TryParse(s["CastleSiegeStateStartYear"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeStateStartYear : 0),
                            CastleSiegeStateStartMonth = s.ContainsKey("CastleSiegeStateStartMonth") && int.TryParse(s["CastleSiegeStateStartMonth"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeStateStartMonth : 0),
                            CastleSiegeStateStartDay = s.ContainsKey("CastleSiegeStateStartDay") && int.TryParse(s["CastleSiegeStateStartDay"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeStateStartDay : 0),
                            CastleSiegeStateStartHour = s.ContainsKey("CastleSiegeStateStartHour") && int.TryParse(s["CastleSiegeStateStartHour"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeStateStartHour : 0),
                            CastleSiegeStateStartMinute = s.ContainsKey("CastleSiegeStateStartMinute") && int.TryParse(s["CastleSiegeStateStartMinute"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeStateStartMinute : 0),
                            CastleSiegeDurationMinutes = s.ContainsKey("CastleSiegeDurationMinutes") && int.TryParse(s["CastleSiegeDurationMinutes"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeDurationMinutes : 120),
                            CastleSiegeDefaultDayOfWeek = s.ContainsKey("CastleSiegeDefaultDayOfWeek") && int.TryParse(s["CastleSiegeDefaultDayOfWeek"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeDefaultDayOfWeek : 0),
                            CastleSiegeDefaultStartHour = s.ContainsKey("CastleSiegeDefaultStartHour") && int.TryParse(s["CastleSiegeDefaultStartHour"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeDefaultStartHour : 20),
                            CastleSiegeDefaultStartMinute = s.ContainsKey("CastleSiegeDefaultStartMinute") && int.TryParse(s["CastleSiegeDefaultStartMinute"], out csTmp) ? csTmp : (existing != null ? existing.CastleSiegeDefaultStartMinute : 0),
                            Realms = existing != null ? existing.Realms : new List<RealmEntry>(),
                            News = existing != null ? existing.News : new List<NewsEntry>()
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

        public static string ComputeBytesHex(byte[] data)
        {
            uint crc = 0xFFFFFFFFu;
            if (data != null)
            {
                for (int i = 0; i < data.Length; i++)
                    crc = Table[(crc ^ data[i]) & 0xFF] ^ (crc >> 8);
            }
            return (crc ^ 0xFFFFFFFFu).ToString("X8");
        }
    }

    public sealed class HextechLauncherForm : Form
    {
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
        private static readonly HttpClient DownloadHttp = new HttpClient { Timeout = TimeSpan.FromMinutes(30) };
        private static readonly Encoding Utf8NoBom = new UTF8Encoding(false);
        private static readonly object LogLock = new object();
        private static string _logAssetsSubdir = "${escapeCSharpString(assetsDirWin)}";
        private static readonly SimpleJsonCodec Json = new SimpleJsonCodec();
        private readonly string _launcherRoot = LauncherIniConfig.ResolveWritableRoot(AppDomain.CurrentDomain.BaseDirectory);
        private readonly LauncherIniConfig _cfg;
        private readonly List<Mutex> _heldMutexes = new List<Mutex>();

        static HextechLauncherForm()
        {
            try { Http.DefaultRequestHeaders.UserAgent.ParseAdd("ZendaMuLauncher/2.4"); } catch { }
            try { DownloadHttp.DefaultRequestHeaders.UserAgent.ParseAdd("ZendaMuLauncher/2.4"); } catch { }
        }

        public static void AppLog(string message)
        {
            try
            {
                string root = LauncherIniConfig.ResolveLauncherRoot(LauncherIniConfig.ResolveWritableRoot(AppDomain.CurrentDomain.BaseDirectory));
                string dir = Path.Combine(root, _logAssetsSubdir);
                Directory.CreateDirectory(dir);
                string logPath = Path.Combine(dir, "launcher.log");
                lock (LogLock)
                {
                    if (File.Exists(logPath) && new FileInfo(logPath).Length > 262144)
                    {
                        string bak = logPath + ".1";
                        if (File.Exists(bak)) File.Delete(bak);
                        File.Move(logPath, bak);
                    }
                    File.AppendAllText(logPath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " | " + (message ?? "") + Environment.NewLine, Utf8NoBom);
                }
            }
            catch { }
        }

        private static bool IsPathInsideRoot(string candidatePath, string rootDir)
        {
            try
            {
                string fullCandidate = Path.GetFullPath(candidatePath);
                string fullRoot = Path.GetFullPath(rootDir).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
                if (string.Equals(fullCandidate, fullRoot, StringComparison.OrdinalIgnoreCase)) return true;
                string normPrefix = fullRoot + Path.DirectorySeparatorChar;
                return fullCandidate.StartsWith(normPrefix, StringComparison.OrdinalIgnoreCase);
            }
            catch { return false; }
        }
${formatCSharpChunkedBase64('private', 'EmbeddedLogoPngBase64', EMBEDDED_LAUNCHER_LOGO_PNG_BASE64)}
${formatCSharpChunkedBase64('private', 'EmbeddedCastlesBgPngBase64', EMBEDDED_CASTLES_BG_PNG_BASE64)}
        private readonly Dictionary<string, Image> _imageCache = new Dictionary<string, Image>(StringComparer.OrdinalIgnoreCase);
        private Image _embeddedLogoImage;
        private Image _embeddedCastlesBgImage;
        private readonly Dictionary<string, Image> _circularCache = new Dictionary<string, Image>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, string> _installPathOverrides = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, int> _pendingUpdateCounts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, long> _pendingUpdateBytes = new Dictionary<string, long>(StringComparer.OrdinalIgnoreCase);
        private readonly List<ChatEntry> _cachedChat = new List<ChatEntry>();
        private readonly List<ChatEntry> _pendingLocalChat = new List<ChatEntry>();
        private readonly System.Windows.Forms.Timer _countdownTimer = new System.Windows.Forms.Timer { Interval = 1000 };
        private readonly ToolTip _toolTip = new ToolTip { AutoPopDelay = 4500, InitialDelay = 320, ReshowDelay = 120, BackColor = Color.FromArgb(29, 32, 38), ForeColor = Color.FromArgb(227, 226, 230) };

        private string _currentExePath = Application.ExecutablePath;
        private string _remoteLauncherVersion = "";
        private string _remoteLauncherUrl = "";
        private string _remoteLauncherPhpUrl = "";
        private string _remoteLauncherCrc = "";
        private long _remoteLauncherBytes;
        private bool _launcherUpdateAvailable;
        private bool _dragging;
        private Point _dragMouseStart;
        private Point _dragFormStart;
        private string _activeTab = "home";
        private string _chatFilter = "All";
        private string _lastRenderedChatSig = "";
        private int _activeServerIndex;
        private bool _isBusy;
        private bool _loadingChat;
        private bool _sendingChat;
        private bool _chatSyncOnline;
        private int _webServerPollTicks;
        private bool _webServerChecked;
        private bool _webServerOnline;
        private long _webServerLatencyMs;
        private string _webServerLastError = "";
        private bool _connectServerChecked;
        private bool _connectServerOnline;
        private long _connectServerPingMs;
        private bool _syncingAssets;
        private Size _savedRestoreSize = new Size(1280, 800);
        private bool _uiReady;
        private bool _railExpanded;
        private bool _profileHover;
        private bool _portalFooterHover;
        private bool _discordFooterHover;
        private bool _chatClassHover;
        private int _railNewsHoverIndex = -1;
        private int _selectedNewsIndex = -1;
        private int _lastNewsLayoutW;

        // Top Window Frame Bar (28px): Status dot + Launcher title + Size readout + Size Presets + Min/Max/Close
        private readonly DoubleBufferedPanel _windowFrameBar = new DoubleBufferedPanel();
        private readonly HextechButton _preset1000Btn = new HextechButton();
        private readonly HextechButton _preset1280Btn = new HextechButton();
        private readonly HextechButton _preset1600Btn = new HextechButton();
        private readonly HextechButton _presetMaxBtn = new HextechButton();

        // Top Bar & Optional Maintenance Strip
        private readonly DoubleBufferedPanel _topBar = new DoubleBufferedPanel();
        private readonly HextechButton _homeTabButton = new HextechButton();
        private readonly HextechButton _newsTabButton = new HextechButton();
        private readonly HextechButton _chatTabButton = new HextechButton();
        private readonly HextechIconButton _discordTopButton = new HextechIconButton();
        private readonly HextechIconButton _optionsTopButton = new HextechIconButton();
        private readonly HextechIconButton _syncTopButton = new HextechIconButton();
        private readonly DoubleBufferedPanel _maintenanceBanner = new DoubleBufferedPanel();
        private readonly Label _maintenanceBannerLabel = new Label();

        // Right Sidebar Rail (defaults to 64px compact strip at all resolutions; expands on demand to 246-292px News drawer)
        private readonly DoubleBufferedPanel _serverRail = new DoubleBufferedPanel();
        private readonly HextechIconButton _minButton = new HextechIconButton();
        private readonly HextechIconButton _maxButton = new HextechIconButton();
        private readonly HextechIconButton _closeButton = new HextechIconButton();
        private readonly DoubleBufferedPanel _profileAvatarBtn = new DoubleBufferedPanel();
        private readonly Label _profileNameLabel = new Label();
        private readonly Label _profileMetaLabel = new Label();
        private string _playerName = "DARK_KNIGHT_99";
        private string _playerClassId = "dark-knight";
        private static readonly string[] MuClassIds = new string[] {
            "dark-wizard", "dark-knight", "fairy-elf", "magic-gladiator",
            "dark-lord", "summoner", "rage-fighter", "grow-lancer",
            "rune-wizard", "slayer", "gun-crusher", "white-wizard",
            "lemuria-mage", "illusion-knight", "alchemist", "crusader"
        };
        private static readonly string[] MuClassNames = new string[] {
            "Dark Wizard", "Dark Knight", "Fairy Elf", "Magic Gladiator",
            "Dark Lord", "Summoner", "Rage Fighter", "Grow Lancer",
            "Rune Wizard", "Slayer", "Gun Crusher", "White Wizard",
            "Lemuria Mage", "Illusion Knight", "Alchemist", "Crusader"
        };
        private static readonly string[] MuClassTags = new string[] {
            "DW", "DK", "ELF", "MG", "DL", "SUM", "RF", "GL",
            "RW", "SLR", "GC", "WW", "LEM", "IK", "ALC", "CRD"
        };
        private static readonly string[] MuClassSeasons = new string[] {
            "Season 1", "Season 1", "Season 1", "Season 1",
            "Season 2", "Season 3", "Season 6", "Season 10",
            "Season 13", "Season 15", "Season 16", "Season 17",
            "Season 17", "Season 18", "Season 20", "Season 21-22"
        };
        private readonly DoubleBufferedPanel _profileEditBadge = new DoubleBufferedPanel();
        private readonly HextechIconButton _railCollapseBtn = new HextechIconButton();
        private readonly DoubleBufferedPanel _railScrollBody = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _railSectionHead = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _heroBanner = new DoubleBufferedPanel();
        private readonly HextechButton _heroReadMoreButton = new HextechButton();
        private readonly DoubleBufferedPanel _railNewsPanel = new DoubleBufferedPanel();
        private readonly HextechPromoCard _siegePromoCard = new HextechPromoCard();
        private readonly HextechPromoCard _chatPromoCard = new HextechPromoCard();
        private readonly DoubleBufferedPanel _railFooter = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _portalFooterBtn = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _discordFooterBtn = new DoubleBufferedPanel();
        private readonly HextechIconButton _compactExpandBtn = new HextechIconButton();
        private readonly HextechIconButton _compactNewsBtn = new HextechIconButton();
        private readonly HextechIconButton _compactChatBtn = new HextechIconButton();
        private readonly HextechIconButton _compactPortalBtn = new HextechIconButton();
        private readonly HextechIconButton _compactDiscordBtn = new HextechIconButton();

        // Center Stage Modules
        private readonly DoubleBufferedPanel _homeModule = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _homeHeaderBar = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _homeServersContainer = new DoubleBufferedPanel();
        private readonly List<DoubleBufferedPanel> _mergedServerCards = new List<DoubleBufferedPanel>();
        private readonly DoubleBufferedPanel _homeTelemetryBar = new DoubleBufferedPanel();

        private readonly DoubleBufferedPanel _newsModule = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _newsListContainer = new DoubleBufferedPanel();

        private readonly DoubleBufferedPanel _chatModule = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _chatFeedFrame = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _chatAuthorWrap = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _chatInputWrap = new DoubleBufferedPanel();
        private readonly HextechButton _filterAllBtn = new HextechButton();
        private readonly HextechButton _filterGlobalBtn = new HextechButton();
        private readonly HextechButton _filterTradeBtn = new HextechButton();
        private readonly HextechButton _filterGuildBtn = new HextechButton();
        private readonly HextechButton _filterDiscordBtn = new HextechButton();
        private readonly Label _chatSyncStatusLabel = new Label();
        private readonly Label _chatCountLabel = new Label();
        private readonly LinkLabel _chatDiscordLink = new LinkLabel();
        private readonly RichTextBox _chatFeedBox = new RichTextBox();
        private readonly Label _chatNoticeLabel = new Label();
        private readonly DoubleBufferedPanel _chatClassBtn = new DoubleBufferedPanel();
        private readonly ComboBox _chatChannelCombo = new ComboBox();
        private readonly TextBox _chatAuthorBox = new TextBox();
        private readonly TextBox _chatInputBox = new TextBox();
        private readonly HextechButton _chatSendButton = new HextechButton();

        private readonly DoubleBufferedPanel _settingsModule = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _settingsDisplayCard = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _settingsFpsCard = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _settingsS6GfxCard = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _settingsS6AntiLagCard = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _settingsAudioCard = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _settingsRawFrame = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _settingsAccountWrap = new DoubleBufferedPanel();
        private readonly Label _settingsHeaderLabel = new Label();
        private readonly Label _settingsProfileHead = new Label();
        private readonly Label _settingsResLabel = new Label();
        private readonly Label _settingsLangLabel = new Label();
        private readonly Label _settingsAccountLabel = new Label();
        private readonly DoubleBufferedPanel[] _presetCards = new DoubleBufferedPanel[4];
        private int _hoveredPresetIdx = -1;
        private int _selectedPreset = ${primary.rootConfigIni?.graphics.GraphicsPreset ?? 2};
        private string _displayMode = "${primary.rootConfigIni?.graphics.Borderless === 1 ? 'Borderless' : 'Windowed'}";
        private int _fpsTarget = ${primary.rootConfigIni?.graphics.FpsTarget ?? 60};
        private bool _glowEnabled = ${(primary.rootConfigIni?.graphics.GlowEnabled ?? 1) === 1 ? 'true' : 'false'};
        private bool _chromeEnabled = ${(primary.rootConfigIni?.graphics.ChromeEnabled ?? 1) === 1 ? 'true' : 'false'};
        private bool _fxaaEnabled = ${(primary.rootConfigIni?.graphics.FXAAEnabled ?? 1) === 1 ? 'true' : 'false'};
        private bool _fogEnabled = ${(primary.rootConfigIni?.graphics.FogEnabled ?? 1) === 1 ? 'true' : 'false'};
        private bool _sfxEnabled = true;
        private bool _musicEnabled = true;
        private int _s6CustomInterface = 6;
        private int _s6Anisotropy = 1;
        private int _s6MaxAnisotropy = 16;
        private int _s6TronEffects = 1;
        private int _s6WideScreenMode = 1;
        private int _s6SkyBox;
        private int _s6DayNight;
        private int _s6NoGlow;
        private int _s6NoStatic;
        private int _s6NoDyn;
        private int _s6NoSkill;
        private int _s6NoWings;
        private int _s6NoShadow = 1;
        private int _s6NoBlur = 1;
        private int _s6ReduceMem = 1;
        private int _s6HpPlayer = 1;
        private int _s6HpMonster = 1;
        private int _s6DiscordPresence = 1;
        private bool _showingRawConfigIni;
        private string _configFormatMode = "auto";
        private readonly Dictionary<string, string> _detectedIniPathByServer = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private readonly Label _configFormatSubLabel = new Label();
        private readonly HextechButton _browseClientDirBtn = new HextechButton();
        private readonly HextechButton _detectIniBtn = new HextechButton();
        private readonly HextechButton _configFormatBtn = new HextechButton();
        private readonly HextechButton _exportRegBtn = new HextechButton();
        private readonly HextechButton _modeWindowedBtn = new HextechButton();
        private readonly HextechButton _modeBorderlessBtn = new HextechButton();
        private readonly HextechButton _modeFullBtn = new HextechButton();
        private readonly ComboBox _resolutionBox = new ComboBox();
        private readonly ComboBox _languageBox = new ComboBox();
        private readonly HextechButton _fps60Btn = new HextechButton();
        private readonly HextechButton _fps120Btn = new HextechButton();
        private readonly HextechButton _fps144Btn = new HextechButton();
        private readonly HextechButton _fpsMaxBtn = new HextechButton();
        private readonly HextechButton _shaderGlowBtn = new HextechButton();
        private readonly HextechButton _shaderChromeBtn = new HextechButton();
        private readonly HextechButton _shaderFxaaBtn = new HextechButton();
        private readonly HextechButton _shaderFogBtn = new HextechButton();
        private readonly Label _s6IfaceLabel = new Label();
        private readonly ComboBox _s6CustomIfaceBox = new ComboBox();
        private readonly Label _s6ResLabel = new Label();
        private readonly ComboBox _s6ResBox = new ComboBox();
        private readonly HextechButton _s6MaxAnisoBtn = new HextechButton();
        private readonly HextechButton _s6AnisoBtn = new HextechButton();
        private readonly HextechButton _s6FogBtn = new HextechButton();
        private readonly HextechButton _s6TronBtn = new HextechButton();
        private readonly HextechButton _s6WideBtn = new HextechButton();
        private readonly HextechButton _s6SkyBoxBtn = new HextechButton();
        private readonly HextechButton _s6DayNightBtn = new HextechButton();
        private readonly HextechButton _s6NoGlowBtn = new HextechButton();
        private readonly HextechButton _s6NoDynBtn = new HextechButton();
        private readonly HextechButton _s6NoSkillBtn = new HextechButton();
        private readonly HextechButton _s6NoWingsBtn = new HextechButton();
        private readonly HextechButton _s6NoShadowBtn = new HextechButton();
        private readonly HextechButton _s6NoBlurBtn = new HextechButton();
        private readonly HextechButton _s6NoStaticBtn = new HextechButton();
        private readonly HextechButton _s6ReduceMemBtn = new HextechButton();
        private readonly HextechButton _s6HpPlayerBtn = new HextechButton();
        private readonly HextechButton _s6HpMobBtn = new HextechButton();
        private readonly HextechButton _s6DiscordBtn = new HextechButton();
        private readonly HextechButton _sfxToggleBtn = new HextechButton();
        private readonly HextechButton _musicToggleBtn = new HextechButton();
        private readonly HextechVolumeSlider _volumeTrack = new HextechVolumeSlider();
        private readonly Label _volumeValueLabel = new Label();
        private readonly TextBox _accountIdBox = new TextBox();
        private readonly HextechButton _rawConfigToggleBtn = new HextechButton();
        private readonly TextBox _rawConfigPreviewBox = new TextBox();
        private readonly Label _settingsFeedbackLabel = new Label();
        private readonly Label _installPathLabel = new Label();
        private readonly HextechButton _settingsResetButton = new HextechButton();
        private readonly HextechButton _settingsBackHomeButton = new HextechButton();
        private readonly HextechButton _settingsBackButton = new HextechButton();

        // Bottom Dock (Bottom-left anchored PLAY crest + Register/Store/Rankings links)
        private readonly DoubleBufferedPanel _bottomDock = new DoubleBufferedPanel();
        private readonly HextechPlayBevelButton _playButton = new HextechPlayBevelButton();
        private readonly HextechIconButton _dockRegisterButton = new HextechIconButton();
        private readonly HextechIconButton _dockStoreButton = new HextechIconButton();
        private readonly HextechIconButton _dockRankingsButton = new HextechIconButton();
        private readonly Label _statusLabel = new Label();
        private readonly Label _progressPctLabel = new Label();
        private readonly HextechProgressBar _progressBar = new HextechProgressBar();
        private readonly HextechIconButton _dockNotesButton = new HextechIconButton();
        private readonly HextechIconButton _dockChatButton = new HextechIconButton();
        private readonly DoubleBufferedPanel _dockOnlineLabel = new DoubleBufferedPanel();
        private string _dockOnlineText = "CHECKING";
        private Color _dockOnlineColor = HextechColors.MaterialBlue;

        private ServerProfileEntry ActiveServer
        {
            get
            {
                if (_cfg.Servers == null || _cfg.Servers.Count == 0) return new ServerProfileEntry();
                int idx = Math.Max(0, Math.Min(_cfg.Servers.Count - 1, _activeServerIndex));
                return _cfg.Servers[idx];
            }
        }

        private static string GetBrowserWindowConfigPath()
        {
            string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            return Path.Combine(appData, "ZendaMU", "launcher.config");
        }

        private static int ResolveMuClassIndex(string id, string label, string author)
        {
            if (!string.IsNullOrWhiteSpace(id))
            {
                for (int i = 0; i < MuClassIds.Length; i++)
                {
                    if (string.Equals(MuClassIds[i], id.Trim(), StringComparison.OrdinalIgnoreCase)) return i;
                }
            }
            string combined = ((label ?? "") + " " + (author ?? "")).ToLowerInvariant();
            for (int i = 0; i < MuClassNames.Length; i++)
            {
                if (combined.Contains(MuClassNames[i].ToLowerInvariant()) || combined.Contains(MuClassIds[i])) return i;
            }
            if (combined.Contains("soul master") || combined.Contains("morgathsm")) return 0;
            if (combined.Contains("muse elf") || combined.Contains("high elf") || combined.Contains("noriaelf")) return 2;
            if (combined.Contains("guild leader") || combined.Contains("valkyrie")) return 4;
            if (combined.Contains("game master") || combined.Contains("gm_")) return 11;
            if (combined.Contains("crusader") || combined.Contains("templar")) return 15;
            if (combined.Contains("alchemist")) return 14;
            return 1;
        }

        private string GetCurrentClassAssetName()
        {
            int idx = ResolveMuClassIndex(_playerClassId, "", "");
            return "class_" + MuClassIds[idx] + ".jpg";
        }

        private static void LoadBrowserWindowConfig(out int winW, out int winH, out bool maximized, out string playerName, out string playerClassId)
        {
            Rectangle wa = Screen.PrimaryScreen != null ? Screen.PrimaryScreen.WorkingArea : new Rectangle(0, 0, 1280, 800);
            winW = (wa.Width >= 1900 && wa.Height >= 1040) ? 1600 : 1280;
            winH = (wa.Width >= 1900 && wa.Height >= 1040) ? 1000 : 800;
            winW = Math.Max(1000, Math.Min(wa.Width, winW));
            winH = Math.Max(640, Math.Min(wa.Height, winH));
            maximized = false;
            playerName = "DARK_KNIGHT_99";
            playerClassId = "dark-knight";

            try
            {
                string cfgPath = GetBrowserWindowConfigPath();
                if (!File.Exists(cfgPath)) return;
                string curSec = "";
                foreach (string raw in File.ReadAllLines(cfgPath))
                {
                    string line = raw.Trim();
                    if (line.Length == 0 || line.StartsWith(";")) continue;
                    if (line.StartsWith("[") && line.EndsWith("]"))
                    {
                        curSec = line.ToLowerInvariant();
                        continue;
                    }
                    int eq = line.IndexOf('=');
                    if (eq <= 0) continue;
                    string k = line.Substring(0, eq).Trim();
                    string v = line.Substring(eq + 1).Trim();
                    if (curSec == "[browsermainwindow]")
                    {
                        if (string.Equals(k, "WindowSize", StringComparison.OrdinalIgnoreCase))
                        {
                            string[] parts = v.ToLowerInvariant().Split('x');
                            int pw;
                            int ph;
                            if (parts.Length == 2 && int.TryParse(parts[0], out pw) && int.TryParse(parts[1], out ph))
                            {
                                winW = Math.Max(1000, Math.Min(wa.Width, pw));
                                winH = Math.Max(640, Math.Min(wa.Height, ph));
                            }
                        }
                        else if (string.Equals(k, "Maximized", StringComparison.OrdinalIgnoreCase))
                        {
                            maximized = string.Equals(v, "true", StringComparison.OrdinalIgnoreCase) || v == "1";
                        }
                    }
                    else if (curSec == "[playerprofile]")
                    {
                        if (string.Equals(k, "Name", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(v))
                            playerName = v.Length > 24 ? v.Substring(0, 24) : v;
                        else if (string.Equals(k, "ClassId", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(v))
                            playerClassId = MuClassIds[ResolveMuClassIndex(v, "", "")];
                    }
                }
            }
            catch { }
        }

        private void SaveBrowserWindowConfig()
        {
            try
            {
                string cfgPath = GetBrowserWindowConfigPath();
                Directory.CreateDirectory(Path.GetDirectoryName(cfgPath));
                Size sz = WindowState == FormWindowState.Normal ? Size : _savedRestoreSize;
                int w = Math.Max(1000, sz.Width);
                int h = Math.Max(640, sz.Height);
                string content = "[BrowserMainWindow]" + Environment.NewLine
                    + "WindowSize=" + w + "x" + h + Environment.NewLine
                    + "Maximized=" + (WindowState == FormWindowState.Maximized ? "true" : "false") + Environment.NewLine
                    + Environment.NewLine
                    + "[PlayerProfile]" + Environment.NewLine
                    + "Name=" + _playerName + Environment.NewLine
                    + "ClassId=" + _playerClassId + Environment.NewLine;
                File.WriteAllText(cfgPath, content, Utf8NoBom);
            }
            catch { }
        }

        public HextechLauncherForm()
        {
            _cfg = LauncherIniConfig.LoadFromClientRoot(_launcherRoot);
            _logAssetsSubdir = string.IsNullOrWhiteSpace(_cfg.AssetsDir) ? _logAssetsSubdir : _cfg.AssetsDir;
            _cfg.EnsureFirstRunSetup(_launcherRoot);
            LoadInstallPathOverrides();

            int initW;
            int initH;
            bool initMax;
            string initPlayerName;
            string initClassId;
            LoadBrowserWindowConfig(out initW, out initH, out initMax, out initPlayerName, out initClassId);
            _playerName = initPlayerName;
            _playerClassId = initClassId;
            _savedRestoreSize = new Size(initW, initH);

            HextechFonts.EnsureInitialized();
            Font = HextechFonts.Create(9.0f);
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
            AutoScaleMode = AutoScaleMode.None;
            FormBorderStyle = FormBorderStyle.None;
            AllowTransparency = true;
            Text = _cfg.NetworkName + " - Multi-Server Launcher (1000x640 - 1600x1000)";
            AccessibleName = _cfg.NetworkName + " Multi-Server Launcher Window";
            AccessibleDescription = "Resizable Battle.net-proportion Hextech game launcher supporting full .zip installation, silent updates, News, Castle Siege Event.dat telemetry, 30-message Game Chat, Discord integration, and config.ini configuration.";
            MinimumSize = new Size(1000, 640);
            Size = new Size(initW, initH);
            ClientSize = new Size(initW, initH);
            MaximizedBounds = Screen.FromControl(this).WorkingArea;
            if (initMax) WindowState = FormWindowState.Maximized;
            KeyPreview = true;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = HextechColors.BgShell;
            ForeColor = HextechColors.GoldBright;

            ApplySmoothWindowRegion();
            PreloadBundledAssets();
            ApplyLauncherWindowIcon();
            BuildWindowFrameBar();
            BuildTopActionBar();
            BuildMaintenanceBanner();
            BuildServerRail();
            BuildHomeModule();
            BuildNewsModule();
            BuildChatModule();
            BuildSettingsModule();
            BuildBottomDock();

            Paint += (s, e) =>
            {
                DrawTransparentCastleBackdrop(e.Graphics, this, 32);
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                if (WindowState != FormWindowState.Maximized)
                    HextechColors.DrawMaterialBorder(e.Graphics, ClientRectangle, 15, HextechColors.MaterialOutlineVariant, 1.2f);
            };

            KeyDown += async (sender, e) =>
            {
                if (e.KeyCode == Keys.F5 && _syncTopButton.Enabled)
                    await RunAutoUpdateAsync(ActiveServer);
                else if (e.Alt && e.KeyCode == Keys.D1)
                    SwitchModuleTab("home");
                else if (e.Alt && e.KeyCode == Keys.D2)
                {
                    SwitchModuleTab("chat");
                    await LoadChatMessagesAsync(ActiveServer);
                }
                else if (e.Alt && e.KeyCode == Keys.D3)
                    SwitchModuleTab("news");
            };

            Controls.AddRange(new Control[] {
                _windowFrameBar, _topBar, _maintenanceBanner, _serverRail, _homeModule, _newsModule, _chatModule, _settingsModule, _bottomDock
            });

            ScrollEventHandler scrollRedraw = delegate(object sender, ScrollEventArgs se)
            {
                var ctrl = sender as Control;
                if (ctrl != null) ctrl.Invalidate(true);
            };
            _homeServersContainer.Scroll += scrollRedraw;
            _newsListContainer.Scroll += scrollRedraw;
            _railScrollBody.Scroll += scrollRedraw;
            _settingsModule.Scroll += scrollRedraw;

            HextechColors.ApplyDarkScrollbars(_homeServersContainer);
            HextechColors.ApplyDarkScrollbars(_newsListContainer);
            HextechColors.ApplyDarkScrollbars(_railScrollBody);
            HextechColors.ApplyDarkScrollbars(_chatFeedBox);
            HextechColors.ApplyDarkScrollbars(_rawConfigPreviewBox);
            HextechColors.ApplyDarkScrollbars(_settingsModule);

            _toolTip.SetToolTip(_discordTopButton, "Join Discord Community");
            _toolTip.SetToolTip(_optionsTopButton, "Game & Engine Configuration (config.ini / Settings.ini)");
            _toolTip.SetToolTip(_syncTopButton, "Sync Client Files (F5)");
            _toolTip.SetToolTip(_preset1000Btn, "Switch Window to Compact 1000x640");
            _toolTip.SetToolTip(_preset1280Btn, "Switch Window to Standard 1280x800");
            _toolTip.SetToolTip(_preset1600Btn, "Switch Window to Wide 1600x1000");
            _toolTip.SetToolTip(_presetMaxBtn, "Maximize / Restore Launcher Window");
            _toolTip.SetToolTip(_minButton, "Minimize Window");
            _toolTip.SetToolTip(_maxButton, "Maximize / Restore Window");
            _toolTip.SetToolTip(_closeButton, "Close Launcher");
            _toolTip.SetToolTip(_profileAvatarBtn, "Edit Player Name & Class Icon");
            _toolTip.SetToolTip(_profileEditBadge, "Edit Player Profile");
            _toolTip.SetToolTip(_compactExpandBtn, "Show Featured News Sidebar");
            _toolTip.SetToolTip(_railCollapseBtn, "Hide News Sidebar (Compact Strip)");
            _toolTip.SetToolTip(_compactNewsBtn, "Patch Notes & News");
            _toolTip.SetToolTip(_compactChatBtn, "Game Chat");
            _toolTip.SetToolTip(_compactPortalBtn, "Open Web Portal");
            _toolTip.SetToolTip(_compactDiscordBtn, "Join Discord");
            _toolTip.SetToolTip(_dockRegisterButton, "Create Account (/register)");
            _toolTip.SetToolTip(_dockStoreButton, "Web Store (/store)");
            _toolTip.SetToolTip(_dockRankingsButton, "Hall of Fame (/rankings)");
            _toolTip.SetToolTip(_dockNotesButton, "Patch Notes & News");
            _toolTip.SetToolTip(_dockChatButton, "Live Game Chat (Alt+2)");
            _toolTip.SetToolTip(_browseClientDirBtn, "Select an existing client folder on this PC");
            _toolTip.SetToolTip(_detectIniBtn, "Inspect a local config.ini or Settings.ini file");
            _toolTip.SetToolTip(_configFormatBtn, "Switch between Auto, config.ini (v4), and Settings.ini (S6)");
            _toolTip.SetToolTip(_exportRegBtn, "Save Windows Registry script (HKCU Webzen Mu & Mu2)");

            _uiReady = true;
            ApplyResponsiveLayout();

            _countdownTimer.Tick += async delegate
            {
                UpdateSiegePromoText();
                if (_activeTab == "home") _homeTelemetryBar.Invalidate();
                if (_activeTab == "chat" && !_isBusy && !_loadingChat)
                {
                    await LoadChatMessagesAsync(ActiveServer);
                }
                _webServerPollTicks++;
                if (_webServerPollTicks >= 15)
                {
                    _webServerPollTicks = 0;
                    if (!_isBusy)
                        await RefreshLiveServerStateAsync();
                }
            };
            _countdownTimer.Start();

            SwitchModuleTab("home");
            LoadWebzenRegistryIntoControls();
            LoadClientIniIntoControls(ActiveServer);
            RefreshServerStateUi();
            Shown += async delegate
            {
                await BootstrapFromWebServerAsync();
                await LoadChatMessagesAsync(ActiveServer);
            };
        }

        private void ApplySmoothWindowRegion()
        {
            if (Width <= 4 || Height <= 4) return;
            if (WindowState == FormWindowState.Maximized)
            {
                Region prev = Region;
                Region = null;
                if (prev != null) prev.Dispose();
                return;
            }
            using (var gp = HextechColors.MakeRoundedRectPath(new Rectangle(0, 0, Width, Height), 16))
            {
                Region old = Region;
                Region = new Region(gp);
                if (old != null) old.Dispose();
            }
        }

        protected override void WndProc(ref Message m)
        {
            const int WM_NCHITTEST = 0x84;
            if (m.Msg == WM_NCHITTEST && WindowState == FormWindowState.Normal)
            {
                base.WndProc(ref m);
                int lp = m.LParam.ToInt32();
                int sx = (short)(lp & 0xFFFF);
                int sy = (short)((lp >> 16) & 0xFFFF);
                Point pt = PointToClient(new Point(sx, sy));
                int grip = 8;
                bool left = pt.X <= grip;
                bool right = pt.X >= ClientSize.Width - grip;
                bool top = pt.Y <= grip;
                bool bottom = pt.Y >= ClientSize.Height - grip;
                if (top && left) { m.Result = (IntPtr)13; return; }
                if (top && right) { m.Result = (IntPtr)14; return; }
                if (bottom && left) { m.Result = (IntPtr)16; return; }
                if (bottom && right) { m.Result = (IntPtr)17; return; }
                if (left) { m.Result = (IntPtr)10; return; }
                if (right) { m.Result = (IntPtr)11; return; }
                if (top) { m.Result = (IntPtr)12; return; }
                if (bottom) { m.Result = (IntPtr)15; return; }
                return;
            }
            base.WndProc(ref m);
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            if (WindowState == FormWindowState.Normal && Width >= 1000 && Height >= 640)
                _savedRestoreSize = Size;
            ApplySmoothWindowRegion();
            if (_uiReady) ApplyResponsiveLayout();
        }

        protected override void OnResizeEnd(EventArgs e)
        {
            base.OnResizeEnd(e);
            SaveBrowserWindowConfig();
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            SaveBrowserWindowConfig();
            base.OnFormClosing(e);
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            _countdownTimer.Stop();
            _countdownTimer.Dispose();
            _toolTip.Dispose();
            foreach (var img in _imageCache.Values) img.Dispose();
            foreach (var img in _circularCache.Values) img.Dispose();
            if (_embeddedLogoImage != null) { _embeddedLogoImage.Dispose(); _embeddedLogoImage = null; }
            if (_embeddedCastlesBgImage != null) { _embeddedCastlesBgImage.Dispose(); _embeddedCastlesBgImage = null; }
            _imageCache.Clear();
            _circularCache.Clear();
            foreach (var mtx in _heldMutexes)
            {
                try { mtx.Dispose(); } catch { }
            }
            _heldMutexes.Clear();
            base.OnFormClosed(e);
        }

        private static Image LoadEmbeddedLogoImage()
        {
            try
            {
                if (string.IsNullOrEmpty(EmbeddedLogoPngBase64)) return null;
                byte[] raw = Convert.FromBase64String(EmbeddedLogoPngBase64);
                using (var ms = new MemoryStream(raw))
                using (var tmp = Image.FromStream(ms))
                {
                    var bmp = new Bitmap(tmp.Width, tmp.Height, PixelFormat.Format32bppArgb);
                    using (var cg = Graphics.FromImage(bmp))
                    {
                        cg.CompositingMode = CompositingMode.SourceCopy;
                        cg.DrawImage(tmp, 0, 0, tmp.Width, tmp.Height);
                    }
                    return bmp;
                }
            }
            catch { return null; }
        }

        private static Image LoadEmbeddedCastlesBgImage()
        {
            try
            {
                if (string.IsNullOrEmpty(EmbeddedCastlesBgPngBase64)) return null;
                byte[] raw = Convert.FromBase64String(EmbeddedCastlesBgPngBase64);
                using (var ms = new MemoryStream(raw))
                using (var tmp = Image.FromStream(ms))
                {
                    var bmp = new Bitmap(tmp.Width, tmp.Height, PixelFormat.Format32bppArgb);
                    using (var cg = Graphics.FromImage(bmp))
                    {
                        cg.CompositingMode = CompositingMode.SourceCopy;
                        cg.DrawImage(tmp, 0, 0, tmp.Width, tmp.Height);
                    }
                    return bmp;
                }
            }
            catch { return null; }
        }

        private static Icon LoadEmbeddedWindowIcon()
        {
            try
            {
                if (string.IsNullOrEmpty(LauncherIniConfig.EmbeddedAppIcoBase64)) return null;
                byte[] raw = Convert.FromBase64String(LauncherIniConfig.EmbeddedAppIcoBase64);
                using (var ms = new MemoryStream(raw))
                    return new Icon(ms);
            }
            catch { return null; }
        }

        private void ApplyLauncherWindowIcon()
        {
            ShowIcon = true;
            try
            {
                string baseIco = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app.ico");
                if (File.Exists(baseIco))
                {
                    using (var fs = File.OpenRead(baseIco))
                        Icon = new Icon(fs);
                    return;
                }
                string assetBase = LauncherIniConfig.ResolveLauncherRoot(_launcherRoot);
                string cachedIco = Path.Combine(assetBase, _cfg.AssetsDir, "assets", "app.ico");
                if (File.Exists(cachedIco))
                {
                    using (var fs = File.OpenRead(cachedIco))
                        Icon = new Icon(fs);
                    return;
                }
                Icon embedded = LoadEmbeddedWindowIcon();
                if (embedded != null)
                {
                    Icon = embedded;
                    return;
                }
                Icon exeIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                if (exeIcon != null) Icon = exeIcon;
            }
            catch { }
        }

        private void PreloadBundledAssets()
        {
            if (_embeddedLogoImage == null) _embeddedLogoImage = LoadEmbeddedLogoImage();
            if (_embeddedCastlesBgImage == null) _embeddedCastlesBgImage = LoadEmbeddedCastlesBgImage();
            string assetBase = LauncherIniConfig.ResolveLauncherRoot(_launcherRoot);
            string assetsFolder = Path.Combine(assetBase, _cfg.AssetsDir, "assets");
            if (!Directory.Exists(assetsFolder)) return;
            var assetFiles = new List<string>();
            assetFiles.AddRange(Directory.GetFiles(assetsFolder, "*.jpg"));
            assetFiles.AddRange(Directory.GetFiles(assetsFolder, "*.png"));
            foreach (string file in assetFiles)
            {
                try
                {
                    byte[] raw = File.ReadAllBytes(file);
                    using (var ms = new MemoryStream(raw))
                    using (var img = Image.FromStream(ms))
                    {
                        string name = Path.GetFileName(file);
                        Image oldImg;
                        if (_imageCache.TryGetValue(name, out oldImg) && oldImg != null) oldImg.Dispose();
                        Bitmap bmp;
                        if (name.EndsWith(".png", StringComparison.OrdinalIgnoreCase))
                        {
                            bmp = new Bitmap(img.Width, img.Height, PixelFormat.Format32bppArgb);
                            using (var cg = Graphics.FromImage(bmp))
                            {
                                cg.CompositingMode = CompositingMode.SourceCopy;
                                cg.DrawImage(img, 0, 0, img.Width, img.Height);
                            }
                        }
                        else
                        {
                            bmp = new Bitmap(img);
                        }
                        _imageCache[name] = bmp;
                        if (!string.Equals(name, "bg_castles.png", StringComparison.OrdinalIgnoreCase))
                        {
                            SetCircularCacheEntry(name + "_40", CreateCircularBitmap(bmp, 40));
                            SetCircularCacheEntry(name + "_38", CreateCircularBitmap(bmp, 38));
                            SetCircularCacheEntry(name + "_34", CreateCircularBitmap(bmp, 34));
                            SetCircularCacheEntry(name + "_30", CreateCircularBitmap(bmp, 30));
                            SetCircularCacheEntry(name + "_hex40", CreateHexBitmap(bmp, 40));
                            SetCircularCacheEntry(name + "_hex34", CreateHexBitmap(bmp, 34));
                            SetCircularCacheEntry(name + "_hex30", CreateHexBitmap(bmp, 30));
                        }
                    }
                }
                catch { }
            }
            if (_siegePromoCard != null) _siegePromoCard.BackgroundArt = GetAssetImage("siege.jpg");
        }

        private void SetCircularCacheEntry(string key, Bitmap bmp)
        {
            Image old;
            if (_circularCache.TryGetValue(key, out old) && old != null) old.Dispose();
            _circularCache[key] = bmp;
        }

        private static Bitmap CreateCircularBitmap(Image source, int size)
        {
            Bitmap target = new Bitmap(size, size);
            using (Graphics g = Graphics.FromImage(target))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                using (var gp = new GraphicsPath())
                {
                    gp.AddEllipse(0, 0, size - 1, size - 1);
                    g.SetClip(gp);
                    float scale = Math.Max((float)size / source.Width, (float)size / source.Height);
                    int w = (int)(source.Width * scale);
                    int h = (int)(source.Height * scale);
                    g.DrawImage(source, (size - w) / 2, (size - h) / 2, w, h);
                }
            }
            return target;
        }

        private static Bitmap CreateHexBitmap(Image source, int size)
        {
            Bitmap target = new Bitmap(size, size);
            using (Graphics g = Graphics.FromImage(target))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                using (var gp = HextechColors.MakeHexagonPath(new Rectangle(1, 1, size - 2, size - 2)))
                {
                    g.SetClip(gp);
                    float scale = Math.Max((float)size / source.Width, (float)size / source.Height);
                    int w = (int)(source.Width * scale);
                    int h = (int)(source.Height * scale);
                    g.DrawImage(source, (size - w) / 2, (size - h) / 2, w, h);
                }
            }
            return target;
        }

        private Image GetAssetImage(string assetName)
        {
            if (string.Equals(assetName, "logo_zendamu.png", StringComparison.OrdinalIgnoreCase))
            {
                Image cachedLogo;
                if (_imageCache.TryGetValue("logo_zendamu.png", out cachedLogo) && cachedLogo != null)
                    return cachedLogo;
                return _embeddedLogoImage;
            }
            if (string.Equals(assetName, "bg_castles.png", StringComparison.OrdinalIgnoreCase))
            {
                Image cachedBg;
                if (_imageCache.TryGetValue("bg_castles.png", out cachedBg) && cachedBg != null)
                    return cachedBg;
                return _embeddedCastlesBgImage;
            }
            if (!string.IsNullOrEmpty(assetName) && _imageCache.ContainsKey(assetName))
                return _imageCache[assetName];
            return _imageCache.ContainsKey("hero_seasonx.jpg") ? _imageCache["hero_seasonx.jpg"] : null;
        }

        private void DrawTransparentCastleBackdrop(Graphics g, Control target, int scrimAlpha)
        {
            if (g == null || target == null) return;
            Rectangle client = target.ClientRectangle;
            using (var baseBr = new SolidBrush(HextechColors.BgShell))
                g.FillRectangle(baseBr, client);

            Image castleBg = GetAssetImage("bg_castles.png");
            if (castleBg != null && ClientSize.Width > 0 && ClientSize.Height > 0)
            {
                Point offset = Point.Empty;
                if (target != this)
                {
                    try
                    {
                        Point sp = target.PointToScreen(Point.Empty);
                        offset = PointToClient(sp);
                    }
                    catch
                    {
                        offset = Point.Empty;
                    }
                }

                int stageW = (_railExpanded && _serverRail.Width > 80) ? Math.Max(400, ClientSize.Width - _serverRail.Width - 2) : ClientSize.Width;
                float scale = Math.Max((float)stageW / Math.Max(1, castleBg.Width), (float)ClientSize.Height / Math.Max(1, castleBg.Height));
                int drawW = Math.Max(1, (int)Math.Ceiling(castleBg.Width * scale));
                int drawH = Math.Max(1, (int)Math.Ceiling(castleBg.Height * scale));
                int destX = ((stageW - drawW) / 2) - offset.X;
                int destY = ((ClientSize.Height - drawH) / 2) - offset.Y;
                Rectangle destRect = new Rectangle(destX, destY, drawW, drawH);

                Region prevClip = g.Clip;
                if (_railExpanded && target == this && _serverRail.Width > 80)
                    g.SetClip(new Rectangle(0, 0, stageW, ClientSize.Height));

                InterpolationMode oldInterp = g.InterpolationMode;
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                using (var ia = new ImageAttributes())
                {
                    var cm = new ColorMatrix();
                    cm.Matrix33 = 0.90f;
                    ia.SetColorMatrix(cm, ColorMatrixFlag.Default, ColorAdjustType.Bitmap);
                    g.DrawImage(castleBg, destRect, 0, 0, castleBg.Width, castleBg.Height, GraphicsUnit.Pixel, ia);
                }
                g.InterpolationMode = oldInterp;
                g.Clip = prevClip;
            }

            int clampedScrim = Math.Max(0, Math.Min(245, scrimAlpha));
            if (clampedScrim > 0)
            {
                using (var scrim = new SolidBrush(Color.FromArgb(clampedScrim, 17, 19, 24)))
                    g.FillRectangle(scrim, client);
            }
        }

        private Image GetCircularImage(string assetName, int size)
        {
            string key = (assetName ?? "hero_seasonx.jpg") + "_" + size;
            if (_circularCache.ContainsKey(key)) return _circularCache[key];
            string fb = "hero_seasonx.jpg_" + size;
            return _circularCache.ContainsKey(fb) ? _circularCache[fb] : null;
        }

        private Image GetHexImage(string assetName, int size)
        {
            string key = (assetName ?? "hero_seasonx.jpg") + "_hex" + size;
            if (_circularCache.ContainsKey(key)) return _circularCache[key];
            string fb = "hero_seasonx.jpg_hex" + size;
            return _circularCache.ContainsKey(fb) ? _circularCache[fb] : null;
        }

        private void AttachDragHandlers(Control ctrl)
        {
            ctrl.MouseDown += (s, e) =>
            {
                if (e.Button == MouseButtons.Left)
                {
                    _dragging = true;
                    _dragMouseStart = Control.MousePosition;
                    _dragFormStart = Location;
                }
            };
            ctrl.MouseMove += (s, e) =>
            {
                if (_dragging)
                {
                    Point cur = Control.MousePosition;
                    Location = new Point(_dragFormStart.X + (cur.X - _dragMouseStart.X), _dragFormStart.Y + (cur.Y - _dragMouseStart.Y));
                }
            };
            ctrl.MouseUp += (s, e) => { _dragging = false; };
        }

        private static void AttachDarkComboRenderer(ComboBox cb)
        {
            cb.DrawMode = DrawMode.OwnerDrawFixed;
            cb.ItemHeight = 20;
            cb.DrawItem += (s, e) =>
            {
                if (e.Index < 0 || e.Index >= cb.Items.Count) return;
                bool sel = (e.State & DrawItemState.Selected) == DrawItemState.Selected;
                using (var bg = new SolidBrush(sel ? HextechColors.BgSelectedRow : HextechColors.BgCard))
                    e.Graphics.FillRectangle(bg, e.Bounds);
                string txt = Convert.ToString(cb.Items[e.Index]);
                TextRenderer.DrawText(e.Graphics, txt, cb.Font, e.Bounds, sel ? HextechColors.GoldBright : HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            };
        }

        private void BuildMaintenanceBanner()
        {
            _maintenanceBanner.SetBounds(1, 55, 582, 24);
            _maintenanceBanner.BackColor = Color.Transparent;
            _maintenanceBanner.Visible = false;
            _maintenanceBanner.Paint += (s, e) =>
            {
                DrawTransparentCastleBackdrop(e.Graphics, _maintenanceBanner, 36);
                using (var tint = new SolidBrush(Color.FromArgb(202, 68, 16, 22)))
                    e.Graphics.FillRectangle(tint, _maintenanceBanner.ClientRectangle);
                using (var pen = new Pen(Color.FromArgb(140, 185, 28, 28), 1f))
                    e.Graphics.DrawLine(pen, 0, _maintenanceBanner.Height - 1, _maintenanceBanner.Width, _maintenanceBanner.Height - 1);
            };
            _maintenanceBannerLabel.Font = HextechFonts.Create(8.0f, FontStyle.Bold);
            _maintenanceBannerLabel.ForeColor = Color.FromArgb(254, 202, 202);
            _maintenanceBannerLabel.BackColor = Color.Transparent;
            _maintenanceBannerLabel.UseMnemonic = false;
            _maintenanceBannerLabel.AutoEllipsis = true;
            _maintenanceBannerLabel.SetBounds(12, 4, 558, 16);
            _maintenanceBanner.Controls.Add(_maintenanceBannerLabel);
        }

        private static string FormatSiegeCountdown(TimeSpan ts)
        {
            if (ts < TimeSpan.Zero) ts = TimeSpan.Zero;
            int days = (int)ts.TotalDays;
            if (days > 0)
                return days + "d " + ts.Hours.ToString("00") + "h " + ts.Minutes.ToString("00") + "m " + ts.Seconds.ToString("00") + "s";
            return ts.Hours.ToString("00") + ":" + ts.Minutes.ToString("00") + ":" + ts.Seconds.ToString("00");
        }

        private static string GetCastleSiegeStateName(int code)
        {
            switch (code)
            {
                case 1: return "Registration Period";
                case 2: return "Idle (Post-Reg)";
                case 3: return "Mark of Lord Reg";
                case 4: return "Notification Phase";
                case 5: return "Siege Preparation";
                case 6: return "War Ready";
                case 7: return "Siege Battle Live";
                case 8: return "Siege End / Peace";
                case 9: return "Cycle Complete";
                default: return "Idle / Pre-Cycle";
            }
        }

        private static void ComputeCastleSiegeSummary(ServerProfileEntry srv, out string stateLabel, out string countdownText, out string scheduleText, out bool isLive)
        {
            int unusedCode;
            ComputeCastleSiegeSummary(srv, out stateLabel, out countdownText, out scheduleText, out isLive, out unusedCode);
        }

        private static void ComputeCastleSiegeSummary(ServerProfileEntry srv, out string stateLabel, out string countdownText, out string scheduleText, out bool isLive, out int stateCode)
        {
            isLive = false;
            stateCode = 0;
            if (srv == null || !srv.CastleSiegeEnabled)
            {
                stateLabel = "Disabled";
                countdownText = "Disabled";
                scheduleText = "Castle Siege Disabled";
                return;
            }

            DateTime now = DateTime.Now;
            TimeSpan duration = TimeSpan.FromMinutes(Math.Max(15, Math.Min(360, srv.CastleSiegeDurationMinutes)));
            TimeSpan week = TimeSpan.FromDays(7);
            bool hasCycle = srv.CastleSiegeCycleStartYear > 0 && srv.CastleSiegeCycleStartMonth > 0 && srv.CastleSiegeCycleStartDay > 0;
            bool hasState = srv.CastleSiegeStateStartYear > 0 && srv.CastleSiegeStateStartMonth > 0 && srv.CastleSiegeStateStartDay > 0;
            int specState = Math.Max(0, Math.Min(9, srv.CastleSiegeSpecificState));
            int defHour = Math.Max(0, Math.Min(23, srv.CastleSiegeDefaultStartHour));
            int defMin = Math.Max(0, Math.Min(59, srv.CastleSiegeDefaultStartMinute));
            int stHour = Math.Max(0, Math.Min(23, srv.CastleSiegeStateStartHour));
            int stMin = Math.Max(0, Math.Min(59, srv.CastleSiegeStateStartMinute));

            DateTime battleStart;
            int activeState = 1;

            try
            {
                if (specState == 7 && hasState)
                {
                    battleStart = new DateTime(srv.CastleSiegeStateStartYear, srv.CastleSiegeStateStartMonth, srv.CastleSiegeStateStartDay, stHour, stMin, 0);
                    while (now >= battleStart + duration) battleStart = battleStart + week;
                    isLive = now >= battleStart && now < battleStart + duration;
                    activeState = 7;
                    stateCode = activeState;
                    stateLabel = isLive ? "Siege Battle Live" : "Siege State 7";
                    TimeSpan rem = isLive ? (battleStart + duration - now) : (battleStart - now);
                    countdownText = isLive ? ("LIVE (" + FormatSiegeCountdown(rem) + " left)") : FormatSiegeCountdown(rem);
                    scheduleText = battleStart.ToString("ddd yyyy-MM-dd HH:mm");
                    return;
                }

                if (hasCycle)
                {
                    bool useStateHm = specState > 0 || stHour > 0 || stMin > 0;
                    int h = useStateHm ? stHour : defHour;
                    int m = useStateHm ? stMin : defMin;
                    DateTime cycleBase = new DateTime(srv.CastleSiegeCycleStartYear, srv.CastleSiegeCycleStartMonth, srv.CastleSiegeCycleStartDay, 0, 0, 0);
                    battleStart = cycleBase.AddDays(6).AddHours(h).AddMinutes(m);
                    while (now >= battleStart + duration) battleStart = battleStart + week;
                    isLive = now >= battleStart && now < battleStart + duration;
                    TimeSpan rem = isLive ? (battleStart + duration - now) : (battleStart - now);
                    bool stateOverride = specState > 0 && (!hasState || now >= new DateTime(srv.CastleSiegeStateStartYear, srv.CastleSiegeStateStartMonth, srv.CastleSiegeStateStartDay, stHour, stMin, 0));
                    int autoCode = isLive ? 7 : (rem.TotalHours <= 1 ? 6 : (rem.TotalHours <= 24 ? 5 : (rem.TotalDays <= 3 ? 3 : 1)));
                    activeState = isLive ? 7 : (stateOverride ? specState : autoCode);
                    stateCode = activeState;
                    stateLabel = GetCastleSiegeStateName(activeState);
                    countdownText = isLive ? ("LIVE (" + FormatSiegeCountdown(rem) + " left)") : FormatSiegeCountdown(rem);
                    scheduleText = battleStart.ToString("ddd yyyy-MM-dd HH:mm");
                    return;
                }
            }
            catch { }

            int targetDow = Math.Max(0, Math.Min(6, srv.CastleSiegeDefaultDayOfWeek));
            int deltaDays = targetDow - (int)now.DayOfWeek;
            battleStart = new DateTime(now.Year, now.Month, now.Day, defHour, defMin, 0).AddDays(deltaDays);
            if (now >= battleStart + duration) battleStart = battleStart + week;
            isLive = now >= battleStart && now < battleStart + duration;
            TimeSpan remAuto = isLive ? (battleStart + duration - now) : (battleStart - now);
            int codeAuto = isLive ? 7 : (specState > 0 ? specState : (remAuto.TotalHours <= 1 ? 6 : (remAuto.TotalHours <= 24 ? 5 : (remAuto.TotalDays <= 3 ? 3 : 1))));
            stateCode = codeAuto;
            stateLabel = GetCastleSiegeStateName(codeAuto);
            countdownText = isLive ? ("LIVE (" + FormatSiegeCountdown(remAuto) + " left)") : FormatSiegeCountdown(remAuto);
            scheduleText = battleStart.ToString("ddd yyyy-MM-dd HH:mm");
        }

        private static string ResolveConfiguredUrl(string rawOrPath, string websiteBase, string fallbackPath)
        {
            string baseRaw = string.IsNullOrWhiteSpace(websiteBase) ? "https://aethelgardmu.net" : websiteBase.Trim();
            if (!baseRaw.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
                && !baseRaw.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                baseRaw = "https://" + baseRaw;
            }
            string cleanBase = baseRaw.TrimEnd('/');
            string candidate = string.IsNullOrWhiteSpace(rawOrPath) ? "" : rawOrPath.Trim();
            if (candidate.Length == 0)
            {
                if (string.IsNullOrWhiteSpace(fallbackPath)) return cleanBase;
                return cleanBase + (fallbackPath.StartsWith("/") ? fallbackPath : ("/" + fallbackPath));
            }
            if (candidate.StartsWith("javascript:", StringComparison.OrdinalIgnoreCase)
                || candidate.StartsWith("vbscript:", StringComparison.OrdinalIgnoreCase)
                || candidate.StartsWith("data:", StringComparison.OrdinalIgnoreCase))
            {
                return "";
            }
            if (candidate.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
                || candidate.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                return candidate;
            }
            if (candidate.StartsWith("/")) return cleanBase + candidate;
            int slash = candidate.IndexOf('/');
            string head = slash >= 0 ? candidate.Substring(0, slash) : candidate;
            if (head.IndexOf('.') >= 0 && head.IndexOf(' ') < 0)
            {
                return "https://" + candidate;
            }
            return cleanBase + "/" + candidate;
        }

        private void OpenExternalUrl(string url)
        {
            string clean = string.IsNullOrWhiteSpace(url) ? "" : url.Trim();
            if (clean.Length == 0) return;
            if (!clean.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
                && !clean.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                clean = ResolveConfiguredUrl(clean, ActiveServer != null ? ActiveServer.WebsiteUrl : "", "");
            }
            if (string.IsNullOrWhiteSpace(clean)) return;
            try { Process.Start(new ProcessStartInfo(clean) { UseShellExecute = true }); }
            catch { }
        }

        private void UpdateWindowPresetButtons()
        {
            bool isMax = (WindowState == FormWindowState.Maximized);
            _preset1000Btn.SelectedTab = (!isMax && ClientSize.Width <= 1060);
            _preset1280Btn.SelectedTab = (!isMax && ClientSize.Width > 1060 && ClientSize.Width < 1500);
            _preset1600Btn.SelectedTab = (!isMax && ClientSize.Width >= 1500);
            _presetMaxBtn.SelectedTab = isMax;
            _presetMaxBtn.Text = isMax ? "Restore" : "Max";
            _windowFrameBar.Invalidate();
        }

        private void ApplyWindowPreset(int targetW, int targetH, bool maximize)
        {
            Rectangle wa = Screen.FromControl(this).WorkingArea;
            if (maximize)
            {
                MaximizedBounds = wa;
                WindowState = FormWindowState.Maximized;
            }
            else
            {
                if (WindowState == FormWindowState.Maximized) WindowState = FormWindowState.Normal;
                int w = Math.Max(1000, Math.Min(targetW, Math.Max(1000, wa.Width)));
                int h = Math.Max(640, Math.Min(targetH, Math.Max(640, wa.Height)));
                _savedRestoreSize = new Size(w, h);
                Size = new Size(w, h);
                ClientSize = new Size(w, h);
                Left = wa.Left + Math.Max(0, (wa.Width - w) / 2);
                Top = wa.Top + Math.Max(0, (wa.Height - h) / 2);
            }
            ApplySmoothWindowRegion();
            ApplyResponsiveLayout();
            SaveBrowserWindowConfig();
        }

        private void BuildWindowFrameBar()
        {
            _windowFrameBar.SetBounds(1, 1, 1278, 28);
            _windowFrameBar.BackColor = Color.Transparent;
            _windowFrameBar.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                DrawTransparentCastleBackdrop(g, _windowFrameBar, 24);
                using (var bg = new SolidBrush(Color.FromArgb(165, 10, 13, 20)))
                    g.FillRectangle(bg, _windowFrameBar.ClientRectangle);
                HextechColors.DrawMaterialLine(g, 0, _windowFrameBar.Height - 1, _windowFrameBar.Width, _windowFrameBar.Height - 1, HextechColors.MaterialOutlineSubtle, 1.0f);

                using (var dotBr = new SolidBrush(HextechColors.EmeraldOnline))
                    g.FillEllipse(dotBr, 12, 10, 8, 8);

                string titleTxt = "ZENDA MU LAUNCHER";
                string sizeTxt = (WindowState == FormWindowState.Maximized)
                    ? ("Maximized (" + ClientSize.Width + "\\u00d7" + ClientSize.Height + ")")
                    : (ClientSize.Width + "\\u00d7" + ClientSize.Height);

                using (var fFrame = HextechFonts.Create(7.5f, FontStyle.Bold))
                using (var fSize = HextechFonts.Create(7.5f))
                {
                    TextFormatFlags tf = TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
                    Size tSz = TextRenderer.MeasureText(g, titleTxt, fFrame, new Size(320, 20), tf);
                    TextRenderer.DrawText(g, titleTxt, fFrame, new Rectangle(26, 0, tSz.Width + 4, _windowFrameBar.Height), Color.FromArgb(227, 226, 230), tf);

                    int pipeX = 26 + tSz.Width + 6;
                    TextRenderer.DrawText(g, "|", fSize, new Rectangle(pipeX, 0, 10, _windowFrameBar.Height), Color.FromArgb(90, 96, 110), tf);
                    TextRenderer.DrawText(g, sizeTxt, fSize, new Rectangle(pipeX + 10, 0, 190, _windowFrameBar.Height), HextechColors.MaterialBlue, tf);
                }
            };
            _windowFrameBar.DoubleClick += delegate
            {
                ApplyWindowPreset(0, 0, WindowState != FormWindowState.Maximized);
            };
            AttachDragHandlers(_windowFrameBar);

            Font chipFont = HextechFonts.Create(7.2f, FontStyle.Bold);
            _preset1000Btn.Text = "1000\\u00d7640";
            _preset1000Btn.AccessibleName = "Window Size 1000x640 Preset";
            _preset1000Btn.Style = HextechButtonStyle.WindowPresetChip;
            _preset1000Btn.Font = chipFont;
            _preset1000Btn.Click += delegate { ApplyWindowPreset(1000, 640, false); };

            _preset1280Btn.Text = "1280\\u00d7800";
            _preset1280Btn.AccessibleName = "Window Size 1280x800 Preset";
            _preset1280Btn.Style = HextechButtonStyle.WindowPresetChip;
            _preset1280Btn.Font = chipFont;
            _preset1280Btn.Click += delegate { ApplyWindowPreset(1280, 800, false); };

            _preset1600Btn.Text = "1600\\u00d71000";
            _preset1600Btn.AccessibleName = "Window Size 1600x1000 Preset";
            _preset1600Btn.Style = HextechButtonStyle.WindowPresetChip;
            _preset1600Btn.Font = chipFont;
            _preset1600Btn.Click += delegate { ApplyWindowPreset(1600, 1000, false); };

            _presetMaxBtn.Text = "Max";
            _presetMaxBtn.ShowMaximizeGlyph = true;
            _presetMaxBtn.AccessibleName = "Maximize or Restore Window Preset";
            _presetMaxBtn.Style = HextechButtonStyle.WindowPresetChip;
            _presetMaxBtn.Font = chipFont;
            _presetMaxBtn.Click += delegate { ApplyWindowPreset(0, 0, WindowState != FormWindowState.Maximized); };

            _minButton.Glyph = HextechGlyphKind.Minimize;
            _minButton.AccessibleName = "Minimize Launcher Window";
            _minButton.Click += delegate { WindowState = FormWindowState.Minimized; };

            _maxButton.Glyph = HextechGlyphKind.Maximize;
            _maxButton.AccessibleName = "Maximize or Restore Launcher Window";
            _maxButton.Click += delegate { ApplyWindowPreset(0, 0, WindowState != FormWindowState.Maximized); };

            _closeButton.Glyph = HextechGlyphKind.Close;
            _closeButton.AccessibleName = "Close Launcher Window";
            _closeButton.Click += delegate { Close(); };

            _windowFrameBar.Controls.AddRange(new Control[] {
                _preset1000Btn, _preset1280Btn, _preset1600Btn, _presetMaxBtn,
                _minButton, _maxButton, _closeButton
            });
        }

        private void BuildTopActionBar()
        {
            _topBar.SetBounds(1, 29, 1000, 54);
            _topBar.BackColor = Color.Transparent;
            _topBar.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                DrawTransparentCastleBackdrop(g, _topBar, 24);
                using (var bg = new SolidBrush(Color.FromArgb(132, 10, 13, 20)))
                    g.FillRectangle(bg, _topBar.ClientRectangle);
                HextechColors.DrawMaterialLine(g, 0, _topBar.Height - 1, _topBar.Width, _topBar.Height - 1, HextechColors.MaterialOutlineSubtle, 1.0f);

                Image logoImg = GetAssetImage("logo_zendamu.png");
                if (logoImg != null)
                {
                    int boxSize = 42;
                    int boxX = 10;
                    int boxY = 6;
                    float scale = Math.Min((float)boxSize / Math.Max(1, logoImg.Width), (float)boxSize / Math.Max(1, logoImg.Height));
                    int dw = Math.Max(1, (int)Math.Round(logoImg.Width * scale));
                    int dh = Math.Max(1, (int)Math.Round(logoImg.Height * scale));
                    g.DrawImage(logoImg, new Rectangle(boxX + (boxSize - dw) / 2, boxY + (boxSize - dh) / 2, dw, dh));
                }
                else
                {
                    Rectangle emblemRect = new Rectangle(14, 13, 28, 28);
                    using (var embBg = new SolidBrush(HextechColors.BgCard))
                        g.FillEllipse(embBg, emblemRect);
                    HextechColors.DrawMaterialCircleRing(g, emblemRect, true);
                }

                using (var fMu = HextechFonts.Create(9.0f, FontStyle.Bold))
                {
                    TextFormatFlags brandFlags = TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
                    Size zSz = TextRenderer.MeasureText(g, "ZENDA", fMu, new Size(120, 20), brandFlags);
                    TextRenderer.DrawText(g, "ZENDA", fMu, new Rectangle(58, 8, zSz.Width + 4, 20), HextechColors.GoldBright, brandFlags);
                    TextRenderer.DrawText(g, "MU", fMu, new Rectangle(58 + zSz.Width + 5, 8, 38, 20), HextechColors.GoldPrimary, brandFlags);
                }
                using (var fSub = HextechFonts.Create(7.2f, FontStyle.Bold))
                {
                    string wsText = !_webServerChecked ? "CONNECTING" : (_webServerOnline ? "WEB ONLINE" : "WEB OFFLINE");
                    Color wsClr = !_webServerChecked ? HextechColors.MaterialBlue : (_webServerOnline ? HextechColors.EmeraldOnline : HextechColors.RedAlert);
                    TextRenderer.DrawText(g, wsText, fSub, new Rectangle(58, 29, 132, 16), wsClr, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                }
            };
            AttachDragHandlers(_topBar);

            _homeTabButton.Text = "HOME";
            _homeTabButton.AccessibleName = "Home Overview Tab";
            _homeTabButton.Style = HextechButtonStyle.NavTab;
            _homeTabButton.Font = HextechFonts.Create(8.5f, FontStyle.Bold);
            _homeTabButton.SetBounds(196, 8, 64, 40);
            _homeTabButton.Click += delegate { SwitchModuleTab("home"); };

            _newsTabButton.Text = "NEWS";
            _newsTabButton.AccessibleName = "Patch Notes and News Tab";
            _newsTabButton.Style = HextechButtonStyle.NavTab;
            _newsTabButton.Font = HextechFonts.Create(8.5f, FontStyle.Bold);
            _newsTabButton.SetBounds(264, 8, 64, 40);
            _newsTabButton.Click += delegate { _selectedNewsIndex = -1; SwitchModuleTab("news"); };

            _chatTabButton.Text = "CHAT";
            _chatTabButton.AccessibleName = "Game Chat 30 Messages Tab";
            _chatTabButton.AccessibleDescription = "CHAT (Alt+2) live 30-message feed and Discord bridge";
            _chatTabButton.Style = HextechButtonStyle.NavTab;
            _chatTabButton.Font = HextechFonts.Create(8.5f, FontStyle.Bold);
            _chatTabButton.SetBounds(332, 8, 64, 40);
            _chatTabButton.Click += async delegate { SwitchModuleTab("chat"); await LoadChatMessagesAsync(ActiveServer); };

            _discordTopButton.Glyph = HextechGlyphKind.Discord;
            _discordTopButton.AccessibleName = "Join Discord Community";
            _discordTopButton.SetBounds(892, 12, 30, 30);
            _discordTopButton.Click += delegate
            {
                OpenExternalUrl(ResolveConfiguredUrl(ActiveServer.DiscordInvite, ActiveServer.WebsiteUrl, ""));
            };

            _optionsTopButton.Glyph = HextechGlyphKind.Gear;
            _optionsTopButton.AccessibleName = "Client Options and config.ini";
            _optionsTopButton.SetBounds(926, 12, 30, 30);
            _optionsTopButton.Click += delegate { SwitchModuleTab(_activeTab == "settings" ? "home" : "settings"); };

            _syncTopButton.Glyph = HextechGlyphKind.Sync;
            _syncTopButton.AccessibleName = "Sync Client Files (F5)";
            _syncTopButton.SetBounds(960, 12, 30, 30);
            _syncTopButton.Click += async delegate
            {
                await BootstrapFromWebServerAsync();
                if (_launcherUpdateAvailable)
                {
                    await SelfUpdateLauncherAsync(null);
                    return;
                }
                await RunAutoUpdateAsync(ActiveServer);
            };

            _topBar.Controls.AddRange(new Control[] {
                _homeTabButton, _newsTabButton, _chatTabButton,
                _discordTopButton, _optionsTopButton, _syncTopButton
            });
        }

        private void BuildServerRail()
        {
            _serverRail.SetBounds(1002, 1, 276, 798);
            _serverRail.BackColor = Color.Transparent;
            _serverRail.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                bool compact = _serverRail.Width <= 80;
                if (compact)
                {
                    DrawTransparentCastleBackdrop(g, _serverRail, 28);
                    using (var railGlass = new SolidBrush(Color.FromArgb(136, 10, 13, 20)))
                        g.FillRectangle(railGlass, _serverRail.ClientRectangle);
                }
                else
                {
                    using (var railSolid = new SolidBrush(Color.FromArgb(255, 11, 15, 25)))
                        g.FillRectangle(railSolid, _serverRail.ClientRectangle);
                }
                HextechColors.DrawMaterialLine(g, 0, 0, 0, _serverRail.Height, HextechColors.MaterialOutlineSubtle, 1.0f);

                int headH = 54;
                Rectangle headRect = new Rectangle(1, 0, _serverRail.Width - 1, headH);
                using (var hBg = new SolidBrush(compact ? Color.FromArgb(138, 15, 20, 32) : Color.FromArgb(255, 16, 21, 34)))
                    g.FillRectangle(hBg, headRect);
                HextechColors.DrawMaterialLine(g, 1, headH, _serverRail.Width, headH, HextechColors.MaterialOutlineSubtle, 1.0f);

                if (!compact && WindowState == FormWindowState.Normal)
                {
                    int gx = _serverRail.Width - 10;
                    int gy = _serverRail.Height - 10;
                    using (var gp = new Pen(Color.FromArgb(110, 142, 144, 153), 1.2f))
                    {
                        g.DrawLine(gp, gx + 1, gy + 7, gx + 7, gy + 1);
                        g.DrawLine(gp, gx + 4, gy + 7, gx + 7, gy + 4);
                    }
                }
            };
            AttachDragHandlers(_serverRail);

            Action<bool> setProfileHover = (on) =>
            {
                if (_profileHover == on) return;
                _profileHover = on;
                _profileAvatarBtn.Invalidate();
                _profileEditBadge.Invalidate();
            };

            _profileAvatarBtn.SetBounds(11, 7, 40, 40);
            _profileAvatarBtn.BackColor = Color.Transparent;
            _profileAvatarBtn.Cursor = Cursors.Hand;
            _profileAvatarBtn.AccessibleName = "Edit Player Name and Character Class Icon";
            _profileAvatarBtn.MouseEnter += delegate { setProfileHover(true); };
            _profileAvatarBtn.MouseLeave += delegate { setProfileHover(false); };
            _profileAvatarBtn.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle avatarRect = new Rectangle(2, 2, Math.Max(20, _profileAvatarBtn.Width - 5), Math.Max(20, _profileAvatarBtn.Height - 5));
                Image clsImg = GetHexImage(GetCurrentClassAssetName(), 40) ?? GetHexImage("crest.jpg", 40);
                if (clsImg != null) g.DrawImage(clsImg, avatarRect);
                else
                {
                    using (var hex = HextechColors.MakeHexagonPath(avatarRect))
                    using (var fill = new SolidBrush(HextechColors.BgCard))
                        g.FillPath(fill, hex);
                }
                HextechColors.DrawMaterialHexRing(g, avatarRect, true);
                if (_profileHover)
                {
                    using (var hex = HextechColors.MakeHexagonPath(avatarRect))
                    using (var hp = new Pen(HextechColors.MaterialOnPrimaryContainer, 1.4f))
                        g.DrawPath(hp, hex);
                }
            };
            _profileAvatarBtn.Click += delegate { OpenPlayerProfileDialog(); };

            _profileNameLabel.Text = _playerName;
            _profileNameLabel.Font = HextechFonts.Create(8.4f, FontStyle.Bold);
            _profileNameLabel.ForeColor = HextechColors.GoldBright;
            _profileNameLabel.BackColor = Color.Transparent;
            _profileNameLabel.UseMnemonic = false;
            _profileNameLabel.AutoEllipsis = true;
            _profileNameLabel.Cursor = Cursors.Hand;
            _profileNameLabel.SetBounds(56, 10, 152, 18);
            _profileNameLabel.MouseEnter += delegate { setProfileHover(true); };
            _profileNameLabel.MouseLeave += delegate { setProfileHover(false); };
            _profileNameLabel.Click += delegate { OpenPlayerProfileDialog(); };

            _profileMetaLabel.Text = "Dark Knight \\u00b7 Season X \\u00b7 High";
            _profileMetaLabel.Font = HextechFonts.Create(7.0f);
            _profileMetaLabel.ForeColor = HextechColors.MaterialBlue;
            _profileMetaLabel.BackColor = Color.Transparent;
            _profileMetaLabel.UseMnemonic = false;
            _profileMetaLabel.AutoEllipsis = true;
            _profileMetaLabel.Cursor = Cursors.Hand;
            _profileMetaLabel.SetBounds(56, 30, 186, 16);
            _profileMetaLabel.MouseEnter += delegate { setProfileHover(true); };
            _profileMetaLabel.MouseLeave += delegate { setProfileHover(false); };
            _profileMetaLabel.Click += delegate { OpenPlayerProfileDialog(); };

            _profileEditBadge.SetBounds(246, 27, 22, 22);
            _profileEditBadge.BackColor = Color.Transparent;
            _profileEditBadge.Cursor = Cursors.Hand;
            _profileEditBadge.AccessibleName = "Edit Player Profile";
            _profileEditBadge.MouseEnter += delegate { setProfileHover(true); };
            _profileEditBadge.MouseLeave += delegate { setProfileHover(false); };
            _profileEditBadge.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle cr = new Rectangle(1, 1, _profileEditBadge.Width - 3, _profileEditBadge.Height - 3);
                using (var bg = new SolidBrush(_profileHover ? HextechColors.MaterialPrimaryContainer : HextechColors.BgShell))
                    g.FillEllipse(bg, cr);
                using (var pen = new Pen(_profileHover ? HextechColors.MaterialBlue : HextechColors.MaterialOutlineVariant, 1.0f))
                    g.DrawEllipse(pen, cr);
                int cx = _profileEditBadge.Width / 2;
                int cy = _profileEditBadge.Height / 2;
                using (var pp = new Pen(_profileHover ? HextechColors.MaterialOnPrimaryContainer : HextechColors.TextMuted, 1.3f))
                {
                    g.DrawLine(pp, cx - 3, cy + 3, cx + 3, cy - 3);
                    g.DrawLine(pp, cx + 1, cy - 3, cx + 3, cy - 1);
                    g.DrawLine(pp, cx - 3, cy + 3, cx - 4, cy + 4);
                }
            };
            _profileEditBadge.Click += delegate { OpenPlayerProfileDialog(); };

            _railCollapseBtn.Glyph = HextechGlyphKind.CollapseRail;
            _railCollapseBtn.AccessibleName = "Hide News Sidebar (Compact Strip)";
            _railCollapseBtn.SetBounds(218, 27, 22, 22);
            _railCollapseBtn.Click += delegate
            {
                _railExpanded = false;
                ApplyResponsiveLayout();
            };

            _compactExpandBtn.Glyph = HextechGlyphKind.ExpandRail;
            _compactExpandBtn.AccessibleName = "Show Featured News Sidebar";
            _compactExpandBtn.Click += delegate
            {
                _railExpanded = true;
                ApplyResponsiveLayout();
            };

            _compactNewsBtn.Glyph = HextechGlyphKind.News;
            _compactNewsBtn.AccessibleName = "Compact Strip: Open Patch Notes";
            _compactNewsBtn.Click += delegate { _selectedNewsIndex = -1; SwitchModuleTab("news"); };

            _compactChatBtn.Glyph = HextechGlyphKind.Chat;
            _compactChatBtn.AccessibleName = "Compact Strip: Lobby Chat";
            _compactChatBtn.Click += async delegate { SwitchModuleTab("chat"); await LoadChatMessagesAsync(ActiveServer); };

            _compactPortalBtn.Glyph = HextechGlyphKind.Globe;
            _compactPortalBtn.AccessibleName = "Compact Strip: Open Web Portal";
            _compactPortalBtn.Click += delegate
            {
                OpenExternalUrl(ResolveConfiguredUrl(ActiveServer.WebsiteUrl, "https://aethelgardmu.net", ""));
            };

            _compactDiscordBtn.Glyph = HextechGlyphKind.Discord;
            _compactDiscordBtn.AccessibleName = "Compact Strip: Join Discord";
            _compactDiscordBtn.Click += delegate
            {
                OpenExternalUrl(ResolveConfiguredUrl(ActiveServer.DiscordInvite, ActiveServer.WebsiteUrl, ""));
            };

            _railScrollBody.SetBounds(1, 55, 274, 706);
            _railScrollBody.BackColor = Color.Transparent;
            _railScrollBody.AutoScroll = true;
            _railScrollBody.Paint += (s, e) =>
            {
                using (var bodySolid = new SolidBrush(Color.FromArgb(255, 11, 15, 25)))
                    e.Graphics.FillRectangle(bodySolid, _railScrollBody.ClientRectangle);
            };

            _railSectionHead.SetBounds(10, 6, 254, 22);
            _railSectionHead.BackColor = Color.Transparent;
            _railSectionHead.AccessibleName = "Featured News Heading";
            _railSectionHead.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                using (var headSolid = new SolidBrush(Color.FromArgb(255, 11, 15, 25)))
                    g.FillRectangle(headSolid, _railSectionHead.ClientRectangle);
                int w = _railSectionHead.Width;
                using (var np = new Pen(HextechColors.MaterialBlue, 1.3f))
                {
                    g.DrawRectangle(np, 2, 5, 10, 11);
                    g.DrawLine(np, 4, 8, 9, 8);
                    g.DrawLine(np, 4, 11, 9, 11);
                    g.DrawLine(np, 4, 14, 7, 14);
                }
                using (var fHead = HextechFonts.Create(7.8f, FontStyle.Bold))
                    TextRenderer.DrawText(g, "FEATURED & NEWS", fHead, new Rectangle(16, 3, Math.Max(80, w - 88), 16), HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                using (var fCode = HextechFonts.Create(7.8f, FontStyle.Bold))
                    TextRenderer.DrawText(g, ActiveServer.ShortCode, fCode, new Rectangle(w - 72, 3, 70, 16), HextechColors.MaterialBlue, TextFormatFlags.Right | TextFormatFlags.NoPrefix);
            };

            // Hero Artwork Spotlight Card inside Right Sidebar (h=146)
            _heroBanner.SetBounds(10, 32, 254, 146);
            _heroBanner.BackColor = Color.Transparent;
            _heroBanner.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                var srv = ActiveServer;
                Rectangle full = _heroBanner.ClientRectangle;
                Rectangle cardRect = new Rectangle(0, 0, full.Width - 1, full.Height - 1);
                using (var railSolid = new SolidBrush(Color.FromArgb(255, 11, 15, 25)))
                    g.FillRectangle(railSolid, full);

                using (var heroPath = HextechColors.MakeRoundedRectPath(cardRect, 11))
                {
                    Region prevClip = g.Clip;
                    g.SetClip(heroPath);

                    Image art = GetAssetImage(srv.HeroAssetName);
                    if (art != null)
                    {
                        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                        float scale = Math.Max((float)full.Width / art.Width, (float)full.Height / art.Height);
                        int w = (int)(art.Width * scale);
                        int h = (int)(art.Height * scale);
                        g.DrawImage(art, (full.Width - w) / 2, (full.Height - h) / 2, w, h);
                    }
                    else
                    {
                        using (var fallback = new LinearGradientBrush(full, Color.FromArgb(200, 29, 32, 38), Color.FromArgb(220, 17, 19, 24), LinearGradientMode.ForwardDiagonal))
                            g.FillRectangle(fallback, full);
                    }

                    using (var botFade = new LinearGradientBrush(full, Color.Transparent, HextechColors.BgVoid, LinearGradientMode.Vertical))
                    {
                        ColorBlend blend = new ColorBlend();
                        blend.Colors = new Color[] { Color.FromArgb(28, 17, 19, 24), Color.FromArgb(140, 17, 19, 24), Color.FromArgb(224, 17, 19, 24), Color.FromArgb(240, 17, 19, 24) };
                        blend.Positions = new float[] { 0f, 0.40f, 0.76f, 1f };
                        botFade.InterpolationColors = blend;
                        g.FillRectangle(botFade, full);
                    }

                    g.Clip = prevClip;
                }

                HextechColors.DrawMaterialBorder(g, full, 11, HextechColors.MaterialOutlineVariant, 1.0f);

                int hbW = Math.Max(140, full.Width - 22);
                int hbBottom = Math.Max(100, full.Height);
                string seasonUpper = (srv.Season ?? "").ToUpperInvariant();
                using (var fSeason = HextechFonts.Create(7.2f, FontStyle.Bold))
                    TextRenderer.DrawText(g, seasonUpper, fSeason, new Rectangle(11, hbBottom - 76, hbW, 15), HextechColors.GoldPrimary, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);

                using (var fTitle = HextechFonts.Create(9.0f, FontStyle.Bold))
                    TextRenderer.DrawText(g, srv.Name.ToUpperInvariant(), fTitle, new Rectangle(11, hbBottom - 60, hbW, 19), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            };

            _heroReadMoreButton.Text = "READ MORE";
            _heroReadMoreButton.AccessibleName = "Read Patch Notes";
            _heroReadMoreButton.Style = HextechButtonStyle.DarkSolid;
            _heroReadMoreButton.ShowChevron = true;
            _heroReadMoreButton.Font = HextechFonts.Create(7.2f, FontStyle.Bold);
            _heroReadMoreButton.SetBounds(11, 108, 104, 26);
            _heroReadMoreButton.Click += delegate { _selectedNewsIndex = -1; SwitchModuleTab("news"); };
            _heroBanner.Controls.Add(_heroReadMoreButton);

            // Latest News List inside Scrollable Right Sidebar Body
            _railNewsPanel.SetBounds(10, 186, 254, 306);
            _railNewsPanel.BackColor = Color.Transparent;
            _railNewsPanel.Cursor = Cursors.Hand;
            _railNewsPanel.AccessibleName = "Latest Server News List";
            _railNewsPanel.MouseMove += (s, e) =>
            {
                int idx = e.Y / 106;
                int localY = e.Y % 106;
                int nextHover = (localY <= 98 && idx >= 0 && idx < 3) ? idx : -1;
                if (nextHover != _railNewsHoverIndex)
                {
                    _railNewsHoverIndex = nextHover;
                    _railNewsPanel.Invalidate();
                }
            };
            _railNewsPanel.MouseLeave += delegate
            {
                if (_railNewsHoverIndex != -1)
                {
                    _railNewsHoverIndex = -1;
                    _railNewsPanel.Invalidate();
                }
            };
            _railNewsPanel.Click += delegate
            {
                _selectedNewsIndex = (_railNewsHoverIndex >= 0 && _railNewsHoverIndex < ActiveServer.News.Count)
                    ? _railNewsHoverIndex
                    : -1;
                SwitchModuleTab("news");
            };
            _railNewsPanel.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                var srv = ActiveServer;
                using (var railBg = new SolidBrush(Color.FromArgb(255, 11, 15, 25)))
                    g.FillRectangle(railBg, _railNewsPanel.ClientRectangle);

                int rw = Math.Max(160, _railNewsPanel.Width);
                int innerW = Math.Max(120, rw - 20);
                int y = 0;
                int limit = (srv.News != null && srv.News.Count > 0) ? Math.Min(3, srv.News.Count) : 0;
                int cardH = 98;
                using (var fCat = HextechFonts.Create(7.0f, FontStyle.Bold))
                using (var fTitle = HextechFonts.Create(7.8f, FontStyle.Bold))
                using (var fSum = HextechFonts.Create(7.2f))
                {
                    if (limit == 0)
                    {
                        TextRenderer.DrawText(g, "No announcements yet.", fSum, new Rectangle(6, 12, innerW, 24), HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.NoPrefix);
                        return;
                    }
                    for (int i = 0; i < limit; i++)
                    {
                        var item = srv.News[i];
                        bool isHov = (_railNewsHoverIndex == i);
                        Rectangle cr = new Rectangle(0, y, rw - 1, cardH - 1);
                        using (var gp = HextechColors.MakeRoundedRectPath(cr, 8))
                        using (var bg = new SolidBrush(isHov ? Color.FromArgb(168, 24, 33, 54) : Color.FromArgb(124, 15, 20, 32)))
                            g.FillPath(bg, gp);
                        HextechColors.DrawMaterialBorder(g, new Rectangle(0, y, rw, cardH), 8, isHov ? HextechColors.MaterialOutline : HextechColors.MaterialOutlineSubtle, 1.0f);

                        TextRenderer.DrawText(g, item.Category.ToUpperInvariant(), fCat, new Rectangle(10, y + 6, Math.Max(60, innerW - 76), 14), HextechColors.GoldPrimary, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                        TextRenderer.DrawText(g, item.PublishedAt, fCat, new Rectangle(rw - 84, y + 6, 74, 14), HextechColors.TextMuted, TextFormatFlags.Right | TextFormatFlags.NoPrefix);
                        HextechColors.DrawClampedLines(g, item.Title, fTitle, new Rectangle(10, y + 21, innerW, 32), isHov ? Color.White : HextechColors.GoldBright, 2);
                        HextechColors.DrawClampedLines(g, item.Summary, fSum, new Rectangle(10, y + 54, innerW, 34), HextechColors.TextMuted, 2);
                        y += cardH + 8;
                    }
                }
            };

            // Quick Highlights inside Scrollable Rail Body
            _siegePromoCard.SetBounds(10, 502, 254, 54);
            _siegePromoCard.Text = "CASTLE SIEGE";
            _siegePromoCard.AccessibleName = "Castle Siege Countdown Card";
            _siegePromoCard.Font = HextechFonts.Create(8.0f, FontStyle.Bold);
            _siegePromoCard.Badge = PromoCardBadge.Siege;
            _siegePromoCard.KickerColor = HextechColors.GoldPrimary;
            _siegePromoCard.BackgroundArt = GetAssetImage("siege.jpg");
            _siegePromoCard.Click += delegate { SwitchModuleTab("home"); };

            _chatPromoCard.SetBounds(10, 564, 254, 54);
            _chatPromoCard.Text = "LOBBY CHAT";
            _chatPromoCard.AccessibleName = "Open Game Chat Tab Card";
            _chatPromoCard.Font = HextechFonts.Create(8.0f, FontStyle.Bold);
            _chatPromoCard.Badge = PromoCardBadge.Chat;
            _chatPromoCard.KickerColor = HextechColors.TextMuted;
            _chatPromoCard.BackgroundArt = null;
            _chatPromoCard.Click += async delegate { SwitchModuleTab("chat"); await LoadChatMessagesAsync(ActiveServer); };

            _railScrollBody.Controls.AddRange(new Control[] {
                _railSectionHead, _heroBanner, _railNewsPanel, _siegePromoCard, _chatPromoCard
            });

            _railFooter.SetBounds(1, 761, 274, 36);
            _railFooter.BackColor = Color.Transparent;
            _railFooter.Paint += (s, e) =>
            {
                using (var bg = new SolidBrush(Color.FromArgb(255, 11, 15, 25)))
                    e.Graphics.FillRectangle(bg, _railFooter.ClientRectangle);
                using (var p = new Pen(HextechColors.BorderSlate, 1f))
                    e.Graphics.DrawLine(p, 0, 0, _railFooter.Width, 0);
            };

            _portalFooterBtn.SetBounds(10, 6, 122, 24);
            _portalFooterBtn.BackColor = Color.Transparent;
            _portalFooterBtn.Cursor = Cursors.Hand;
            _portalFooterBtn.AccessibleName = "Open Server Web Portal";
            _portalFooterBtn.MouseEnter += delegate { _portalFooterHover = true; _portalFooterBtn.Invalidate(); };
            _portalFooterBtn.MouseLeave += delegate { _portalFooterHover = false; _portalFooterBtn.Invalidate(); };
            _portalFooterBtn.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                Rectangle br = new Rectangle(0, 0, _portalFooterBtn.Width - 1, _portalFooterBtn.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(br, 6))
                using (var bg = new SolidBrush(_portalFooterHover ? Color.FromArgb(224, 50, 54, 63) : Color.FromArgb(198, 39, 43, 51)))
                    g.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(g, _portalFooterBtn.ClientRectangle, 6, _portalFooterHover ? HextechColors.MaterialOutline : HextechColors.MaterialOutlineSubtle, 1.0f);
                Color pClr = _portalFooterHover ? Color.White : HextechColors.TextMuted;
                using (var f = HextechFonts.Create(7.4f, FontStyle.Bold))
                {
                    TextFormatFlags tf = TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
                    Size sz = TextRenderer.MeasureText(g, "PORTAL", f, new Size(_portalFooterBtn.Width, 20), tf);
                    int groupW = sz.Width + 5 + 7;
                    int sx = Math.Max(6, (_portalFooterBtn.Width - groupW) / 2);
                    TextRenderer.DrawText(g, "PORTAL", f, new Rectangle(sx, 0, sz.Width + 2, _portalFooterBtn.Height), pClr, tf);
                    HextechColors.DrawExternalArrow(g, sx + sz.Width + 5, (_portalFooterBtn.Height - 6) / 2f, pClr);
                }
            };
            _portalFooterBtn.Click += delegate
            {
                OpenExternalUrl(ResolveConfiguredUrl(ActiveServer.WebsiteUrl, "https://aethelgardmu.net", ""));
            };

            _discordFooterBtn.SetBounds(140, 6, 122, 24);
            _discordFooterBtn.BackColor = Color.Transparent;
            _discordFooterBtn.Cursor = Cursors.Hand;
            _discordFooterBtn.AccessibleName = "Join Server Discord";
            _discordFooterBtn.MouseEnter += delegate { _discordFooterHover = true; _discordFooterBtn.Invalidate(); };
            _discordFooterBtn.MouseLeave += delegate { _discordFooterHover = false; _discordFooterBtn.Invalidate(); };
            _discordFooterBtn.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                Rectangle br = new Rectangle(0, 0, _discordFooterBtn.Width - 1, _discordFooterBtn.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(br, 6))
                using (var bg = new SolidBrush(_discordFooterHover ? Color.FromArgb(228, 45, 56, 89) : Color.FromArgb(198, 39, 43, 51)))
                    g.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(g, _discordFooterBtn.ClientRectangle, 6, _discordFooterHover ? Color.FromArgb(168, 183, 245) : HextechColors.MaterialOutlineSubtle, 1.0f);
                Color dClr = _discordFooterHover ? Color.White : Color.FromArgb(168, 183, 245);
                using (var f = HextechFonts.Create(7.4f, FontStyle.Bold))
                {
                    TextFormatFlags tf = TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
                    Size sz = TextRenderer.MeasureText(g, "DISCORD", f, new Size(_discordFooterBtn.Width, 20), tf);
                    int groupW = 13 + 5 + sz.Width + 5 + 7;
                    int sx = Math.Max(6, (_discordFooterBtn.Width - groupW) / 2);
                    HextechColors.DrawDiscordGlyph(g, sx + 6.5f, _discordFooterBtn.Height / 2f, 12.5f, dClr);
                    TextRenderer.DrawText(g, "DISCORD", f, new Rectangle(sx + 18, 0, sz.Width + 2, _discordFooterBtn.Height), dClr, tf);
                    HextechColors.DrawExternalArrow(g, sx + 18 + sz.Width + 5, (_discordFooterBtn.Height - 6) / 2f, dClr);
                }
            };
            _discordFooterBtn.Click += delegate
            {
                OpenExternalUrl(ResolveConfiguredUrl(ActiveServer.DiscordInvite, ActiveServer.WebsiteUrl, ""));
            };

            _railFooter.Controls.AddRange(new Control[] { _portalFooterBtn, _discordFooterBtn });

            _serverRail.Controls.AddRange(new Control[] {
                _profileAvatarBtn, _profileNameLabel, _profileMetaLabel, _profileEditBadge, _railCollapseBtn,
                _railScrollBody, _railFooter,
                _compactExpandBtn, _compactNewsBtn, _compactChatBtn, _compactPortalBtn, _compactDiscordBtn
            });
        }

        private void BuildHomeModule()
        {
            _homeModule.SetBounds(1, 55, 582, 453);
            _homeModule.BackColor = Color.Transparent;
            _homeModule.Paint += (s, e) =>
            {
                DrawTransparentCastleBackdrop(e.Graphics, _homeModule, 22);
            };

            // Header Bar: GAME SERVERS & ACTIVE REALMS
            _homeHeaderBar.SetBounds(14, 8, 554, 24);
            _homeHeaderBar.BackColor = Color.Transparent;
            _homeHeaderBar.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                DrawTransparentCastleBackdrop(g, _homeHeaderBar, 22);
                int netOnline = 0;
                foreach (var srv in _cfg.Servers)
                {
                    if (srv.MaintenanceMode) continue;
                    foreach (var r in srv.Realms) if (r.Online) netOnline += r.PlayersOnline;
                }
                using (var p = new Pen(HextechColors.CyanAccent, 1.5f))
                {
                    g.DrawEllipse(p, new Rectangle(3, 8, 12, 12));
                    using (var dot = new SolidBrush(HextechColors.CyanAccent))
                        g.FillEllipse(dot, new Rectangle(7, 12, 4, 4));
                }
                int hw = Math.Max(300, _homeHeaderBar.Width);
                int hh = _homeHeaderBar.Height;
                using (var fHead = HextechFonts.Create(8.8f, FontStyle.Bold))
                    TextRenderer.DrawText(g, "GAME SERVERS & ACTIVE REALMS", fHead, new Rectangle(22, 0, Math.Max(180, hw - 260), hh), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                using (var fRight = HextechFonts.Create(8.0f, FontStyle.Bold))
                {
                    TextFormatFlags rFlags = TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
                    string srvCountStr = _cfg.Servers.Count + " Servers";
                    string onlineStr = netOnline.ToString("N0") + " Online";
                    Size srvSz = TextRenderer.MeasureText(g, srvCountStr, fRight, new Size(140, hh), rFlags);
                    Size onSz = TextRenderer.MeasureText(g, onlineStr, fRight, new Size(160, hh), rFlags);
                    int onX = hw - onSz.Width - 6;
                    int divX = onX - 18;
                    int srvX = divX - srvSz.Width - 8;
                    int iconCy = hh / 2;
                    using (var lp = new Pen(HextechColors.MaterialBlue, 1.2f))
                    {
                        int lx = srvX - 15;
                        g.DrawLine(lp, lx + 5, iconCy - 5, lx + 10, iconCy - 2);
                        g.DrawLine(lp, lx + 10, iconCy - 2, lx + 5, iconCy + 1);
                        g.DrawLine(lp, lx + 5, iconCy + 1, lx, iconCy - 2);
                        g.DrawLine(lp, lx, iconCy - 2, lx + 5, iconCy - 5);
                        g.DrawLine(lp, lx + 1, iconCy + 2, lx + 5, iconCy + 4);
                        g.DrawLine(lp, lx + 5, iconCy + 4, lx + 9, iconCy + 2);
                    }
                    TextRenderer.DrawText(g, srvCountStr, fRight, new Rectangle(srvX, 0, srvSz.Width + 6, hh), HextechColors.MaterialBlue, rFlags);
                    TextRenderer.DrawText(g, "|", fRight, new Rectangle(divX - 4, 0, 10, hh), HextechColors.MaterialOutlineVariant, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                    using (var up = new Pen(HextechColors.EmeraldOnline, 1.2f))
                    {
                        int ux = onX - 14;
                        g.DrawEllipse(up, ux + 2, iconCy - 5, 4, 4);
                        g.DrawArc(up, ux, iconCy, 8, 5, 180, 180);
                    }
                    TextRenderer.DrawText(g, onlineStr, fRight, new Rectangle(onX, 0, onSz.Width + 6, hh), HextechColors.EmeraldOnline, rFlags);
                }
            };

            // Scrollable Container for Merged Game Server + Realms Cards
            _homeServersContainer.SetBounds(14, 40, 554, 310);
            _homeServersContainer.BackColor = Color.Transparent;
            _homeServersContainer.AutoScroll = true;
            _homeServersContainer.Paint += (s, e) =>
            {
                DrawTransparentCastleBackdrop(e.Graphics, _homeServersContainer, 22);
            };
            RebuildMergedServerCards();

            // Bottom Row: 4-Column Live Realm, Castle Siege Event.dat & Client Summary Strip
            _homeTelemetryBar.SetBounds(14, 356, 554, 64);
            _homeTelemetryBar.BackColor = Color.Transparent;
            _homeTelemetryBar.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                DrawTransparentCastleBackdrop(g, _homeTelemetryBar, 24);
                var srv = ActiveServer;
                Rectangle full = _homeTelemetryBar.ClientRectangle;
                Rectangle card = new Rectangle(0, 0, full.Width - 1, full.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(card, 10))
                using (var bg = new SolidBrush(Color.FromArgb(142, 10, 13, 20)))
                    g.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(g, full, 10, HextechColors.MaterialOutlineSubtle, 1.0f);

                int c1 = (int)(full.Width * 0.19);
                int c2 = (int)(full.Width * 0.37);
                int c3 = (int)(full.Width * 0.67);
                using (var div = new Pen(HextechColors.BorderSlate, 1f))
                {
                    g.DrawLine(div, c1, 10, c1, full.Height - 10);
                    g.DrawLine(div, c2, 10, c2, full.Height - 10);
                    g.DrawLine(div, c3, 10, c3, full.Height - 10);
                }

                int totalOnline = 0;
                int totalCap = 0;
                foreach (var r in srv.Realms)
                {
                    totalCap += r.MaxPlayers;
                    if (r.Online && !srv.MaintenanceMode) totalOnline += r.PlayersOnline;
                }

                string csState;
                string csCountdown;
                string csSchedule;
                bool csLive;
                int csStateCode;
                ComputeCastleSiegeSummary(srv, out csState, out csCountdown, out csSchedule, out csLive, out csStateCode);

                using (var fLbl = HextechFonts.Create(7.0f, FontStyle.Bold))
                using (var fVal = HextechFonts.Create(8.0f, FontStyle.Bold))
                using (var fSub = HextechFonts.Create(7.0f))
                {
                    TextFormatFlags tfLeft = TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
                    TextRenderer.DrawText(g, "ACTIVE PLAYERS", fLbl, new Rectangle(12, 8, Math.Max(60, c1 - 18), 16), HextechColors.TextMuted, tfLeft);
                    string popText = srv.MaintenanceMode ? "Maintenance" : (totalOnline.ToString("N0") + " / " + totalCap.ToString("N0"));
                    TextRenderer.DrawText(g, popText, fVal, new Rectangle(12, 26, Math.Max(60, c1 - 18), 20), srv.MaintenanceMode ? HextechColors.RedAlert : HextechColors.EmeraldOnline, tfLeft);

                    TextRenderer.DrawText(g, "CLIENT BUILD", fLbl, new Rectangle(c1 + 10, 8, Math.Max(60, c2 - c1 - 18), 16), HextechColors.TextMuted, tfLeft);
                    string verTxt = "v" + srv.ClientVersion + " \\u00b7 " + srv.ShortCode;
                    TextRenderer.DrawText(g, verTxt, fVal, new Rectangle(c1 + 10, 26, Math.Max(60, c2 - c1 - 18), 20), HextechColors.GoldBright, tfLeft);

                    string csStatusTxt = srv.MaintenanceMode ? "Maint" : (!_connectServerChecked ? "Checking" : (_connectServerOnline ? ("Online " + _connectServerPingMs + "ms") : "Offline"));
                    Color csStatusClr = srv.MaintenanceMode ? HextechColors.GoldPrimary : (!_connectServerChecked ? HextechColors.MaterialBlue : (_connectServerOnline ? HextechColors.EmeraldOnline : HextechColors.RedAlert));
                    Size csStatSz = TextRenderer.MeasureText(g, csStatusTxt, fSub, new Size(120, 16), TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                    int csStatW = csStatSz.Width + 6;
                    int csStatX = c3 - csStatW - 10;
                    int csDotX = csStatX - 8;
                    TextRenderer.DrawText(g, "CONNECTSERVER", fLbl, new Rectangle(c2 + 10, 8, Math.Max(90, csDotX - (c2 + 14)), 16), HextechColors.TextMuted, tfLeft);
                    TextRenderer.DrawText(g, csStatusTxt, fSub, new Rectangle(csStatX, 8, csStatW, 16), csStatusClr, TextFormatFlags.Right | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                    if (csDotX > c2 + 100)
                    {
                        using (var csDotBr = new SolidBrush(csStatusClr))
                            g.FillEllipse(csDotBr, csDotX, 13, 5, 5);
                    }
                    string csHostText = srv.ConnectServerHost + ":" + srv.ConnectServerPort;
                    Color csHostClr = !_connectServerChecked ? HextechColors.CyanAccent : (_connectServerOnline ? HextechColors.EmeraldOnline : HextechColors.RedAlert);
                    TextRenderer.DrawText(g, csHostText, fVal, new Rectangle(c2 + 10, 26, Math.Max(60, c3 - c2 - 18), 20), csHostClr, tfLeft);

                    string siegeHdr = csLive ? ("CASTLE SIEGE \\u00b7 S" + csStateCode + " LIVE") : ("CASTLE SIEGE \\u00b7 S" + csStateCode);
                    int col4W = Math.Max(90, full.Width - c3 - 18);
                    TextRenderer.DrawText(g, siegeHdr, fLbl, new Rectangle(c3 + 10, 7, col4W, 16), csLive ? HextechColors.EmeraldOnline : HextechColors.GoldPrimary, tfLeft);
                    TextRenderer.DrawText(g, csCountdown, fVal, new Rectangle(c3 + 10, 23, col4W, 18), csLive ? HextechColors.EmeraldOnline : HextechColors.GoldBright, tfLeft);
                    TextRenderer.DrawText(g, csState + " \\u00b7 " + csSchedule, fSub, new Rectangle(c3 + 10, 42, col4W, 16), HextechColors.TextMuted, tfLeft);
                }
            };

            _homeModule.Controls.AddRange(new Control[] {
                _homeHeaderBar, _homeServersContainer, _homeTelemetryBar
            });
        }

        private void RebuildMergedServerCards()
        {
            _homeServersContainer.Controls.Clear();
            _mergedServerCards.Clear();
            int availW = Math.Max(460, _homeServersContainer.ClientSize.Width);
            int cardH = 122;
            int stepY = 129;
            bool needsScroll = (_cfg.Servers.Count * stepY) > _homeServersContainer.Height;
            int cardW = availW - (needsScroll ? 20 : 2);
            int y = 0;

            for (int i = 0; i < _cfg.Servers.Count; i++)
            {
                int idx = i;
                ServerProfileEntry srv = _cfg.Servers[i];
                var card = new DoubleBufferedPanel();
                card.SetBounds(0, y, cardW, cardH);
                card.BackColor = Color.Transparent;
                card.Cursor = Cursors.Hand;
                card.AccessibleName = srv.Name + " Game Server and Active Realms Card";
                bool cardHovered = false;
                int hoveredRealmIdx = -1;
                card.MouseEnter += delegate { cardHovered = true; card.Invalidate(); };
                card.MouseLeave += delegate { cardHovered = false; hoveredRealmIdx = -1; card.Invalidate(); };
                card.MouseMove += (s, me) =>
                {
                    int nextR = -1;
                    int rc = Math.Min(3, srv.Realms.Count);
                    if (rc > 0 && me.Y >= 56 && me.Y <= 112)
                    {
                        int gap = 6;
                        int tw = (card.Width - 22 - gap * (rc - 1)) / rc;
                        for (int ri = 0; ri < rc; ri++)
                        {
                            int rx0 = 11 + ri * (tw + gap);
                            if (me.X >= rx0 && me.X <= rx0 + tw) { nextR = ri; break; }
                        }
                    }
                    if (nextR != hoveredRealmIdx)
                    {
                        hoveredRealmIdx = nextR;
                        card.Invalidate();
                    }
                };
                card.Click += async delegate
                {
                    if (_activeServerIndex == idx) return;
                    _activeServerIndex = idx;
                    _selectedNewsIndex = -1;
                    _cachedChat.Clear();
                    _configFormatMode = "auto";
                    LoadClientIniIntoControls(ActiveServer);
                    RefreshServerStateUi();
                    await CheckServerPendingUpdatesAsync(ActiveServer);
                    await ProbeConnectServerAsync(ActiveServer);
                    RefreshServerStateUi();
                    await LoadChatMessagesAsync(ActiveServer);
                };
                card.Paint += (s, e) =>
                {
                    Graphics g = e.Graphics;
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                    bool selected = ActiveServer.Id == srv.Id;
                    bool installed = IsClientInstalled(srv);

                    DrawTransparentCastleBackdrop(g, card, 22);

                    Color cardFill;
                    Color cardBorder;
                    ResolveCardColorPalette(srv.CardColor, idx, selected, cardHovered, out cardFill, out cardBorder);

                    Rectangle cardBounds = new Rectangle(0, 0, card.Width - 1, card.Height - 1);
                    using (var gp = HextechColors.MakeRoundedRectPath(cardBounds, 11))
                    using (var bg = new SolidBrush(cardFill))
                        g.FillPath(bg, gp);
                    HextechColors.DrawMaterialBorder(g, card.ClientRectangle, 11, cardBorder, selected ? 1.5f : 1.0f);

                    Rectangle thumbRect = new Rectangle(11, 10, 34, 34);
                    Image thumb = GetHexImage(srv.HeroAssetName, 34) ?? GetHexImage("hero_seasonx.jpg", 34);
                    if (thumb != null) g.DrawImage(thumb, thumbRect);
                    else
                    {
                        using (var hex = HextechColors.MakeHexagonPath(thumbRect))
                        using (var fb = new SolidBrush(HextechColors.MaterialSurfaceHigh))
                            g.FillPath(fb, hex);
                    }
                    HextechColors.DrawMaterialHexRing(g, thumbRect, selected);

                    int cardPending = _pendingUpdateCounts.ContainsKey(srv.Id) ? _pendingUpdateCounts[srv.Id] : 0;
                    string statusText = srv.MaintenanceMode ? "Maint" : (!installed ? srv.DisplayArchiveSize : (cardPending > 0 ? ("Update (" + cardPending + ")") : ("Ready v" + srv.ClientVersion)));
                    Color statusClr = srv.MaintenanceMode ? HextechColors.RedAlert : (!installed ? HextechColors.CyanAccent : (cardPending > 0 ? HextechColors.GoldPrimary : HextechColors.EmeraldOnline));
                    int statusBoxW = 160;

                    using (var fStat = HextechFonts.Create(8.0f, FontStyle.Bold))
                    {
                        TextFormatFlags statFlags = TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
                        Size stSz = TextRenderer.MeasureText(g, statusText, fStat, new Size(200, 20), statFlags);
                        statusBoxW = Math.Max(100, stSz.Width + 28);
                        int stX = card.Width - 14 - stSz.Width;
                        int icoX = stX - 15;
                        using (var sp = new Pen(statusClr, 1.3f))
                        {
                            if (srv.MaintenanceMode)
                            {
                                g.DrawRectangle(sp, icoX + 1, 13, 8, 8);
                                g.DrawLine(sp, icoX + 5, 15, icoX + 5, 18);
                            }
                            else if (installed)
                            {
                                g.DrawEllipse(sp, icoX, 12, 10, 10);
                                g.DrawLine(sp, icoX + 3, 17, icoX + 5, 19);
                                g.DrawLine(sp, icoX + 5, 19, icoX + 8, 15);
                            }
                            else
                            {
                                g.DrawEllipse(sp, icoX, 12, 10, 8);
                                g.DrawLine(sp, icoX + 5, 14, icoX + 5, 20);
                                g.DrawLine(sp, icoX + 3, 18, icoX + 5, 20);
                                g.DrawLine(sp, icoX + 7, 18, icoX + 5, 20);
                            }
                        }
                        TextRenderer.DrawText(g, statusText, fStat, new Rectangle(stX - 2, 8, stSz.Width + 6, 20), statusClr, TextFormatFlags.Right | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                    }

                    int srvOnline = 0;
                    int srvCap = 0;
                    foreach (var r in srv.Realms)
                    {
                        srvCap += r.MaxPlayers;
                        if (r.Online && !srv.MaintenanceMode) srvOnline += r.PlayersOnline;
                    }
                    string capLine = srv.MaintenanceMode ? "Offline" : (srvOnline.ToString("N0") + " / " + srvCap.ToString("N0") + " players");
                    int rightColW = Math.Max(statusBoxW, 178);
                    using (var fCap = HextechFonts.Create(7.6f))
                        TextRenderer.DrawText(g, capLine, fCap, new Rectangle(card.Width - rightColW - 14, 30, rightColW + 2, 19), HextechColors.GoldPrimary, TextFormatFlags.Right | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);

                    string shortTag = "[" + srv.ShortCode + "]";
                    int leftInfoW = Math.Max(140, card.Width - rightColW - 76);
                    using (var fName = HextechFonts.Create(9.5f, FontStyle.Bold))
                    using (var fTag = HextechFonts.Create(7.8f, FontStyle.Bold))
                    {
                        Size tagSz = TextRenderer.MeasureText(g, shortTag, fTag, new Size(110, 20), TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                        int maxNameW = Math.Max(80, leftInfoW - tagSz.Width - 8);
                        Size nameSz = TextRenderer.MeasureText(g, srv.Name, fName, new Size(maxNameW, 22), TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                        int drawNameW = Math.Min(maxNameW, nameSz.Width + 6);
                        TextRenderer.DrawText(g, srv.Name, fName, new Rectangle(54, 8, drawNameW, 21), selected ? HextechColors.MaterialOnPrimaryContainer : HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                        TextRenderer.DrawText(g, shortTag, fTag, new Rectangle(54 + drawNameW + 4, 10, tagSz.Width + 6, 18), HextechColors.CyanAccent, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                    }
                    using (var fMeta = HextechFonts.Create(7.6f))
                        TextRenderer.DrawText(g, srv.Season + " \\u00b7 EXP " + srv.ExpRate + " \\u00b7 Drop " + srv.DropRate, fMeta, new Rectangle(54, 30, Math.Max(140, card.Width - rightColW - 70), 19), HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);

                    // Embedded Active Realms Row (up to 3 side-by-side tiles inside each server card)
                    int realmCount = Math.Min(3, srv.Realms.Count);
                    if (realmCount > 0)
                    {
                        int gap = 6;
                        int tileW = (card.Width - 22 - gap * (realmCount - 1)) / realmCount;
                        int rx = 11;
                        int ry = 56;
                        int rh = 52;
                        using (var fRName = HextechFonts.Create(7.8f, FontStyle.Bold))
                        using (var fRType = HextechFonts.Create(6.8f))
                        using (var fRPop = HextechFonts.Create(7.2f, FontStyle.Bold))
                        {
                            for (int rIdx = 0; rIdx < realmCount; rIdx++)
                            {
                                var r = srv.Realms[rIdx];
                                bool online = r.Online && !srv.MaintenanceMode;
                                bool rHov = (hoveredRealmIdx == rIdx);
                                Rectangle rRect = new Rectangle(rx, ry, tileW, rh);
                                Color tileFill = rHov ? Color.FromArgb(156, 20, 26, 38) : (selected ? Color.FromArgb(134, 8, 11, 18) : Color.FromArgb(120, 8, 11, 18));
                                Color tileBorder = rHov ? HextechColors.MaterialBlue : Color.FromArgb(46, 56, 74);
                                using (var rPath = HextechColors.MakeRoundedRectPath(rRect, 7))
                                using (var rBg = new SolidBrush(tileFill))
                                    g.FillPath(rBg, rPath);
                                using (var rPen = new Pen(tileBorder, 1f))
                                using (var rBorder = HextechColors.MakeRoundedRectPath(rRect, 7))
                                    g.DrawPath(rPen, rBorder);

                                using (var dotBrush = new SolidBrush(online ? HextechColors.EmeraldOnline : HextechColors.RedAlert))
                                    g.FillEllipse(dotBrush, rx + 7, ry + 12, 5, 5);

                                string popTxt = online ? (r.PlayersOnline + "/" + r.MaxPlayers) : "Off";
                                Size popSz = TextRenderer.MeasureText(g, popTxt, fRPop, new Size(72, 20), TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                                int popW = Math.Max(36, popSz.Width + 6);
                                TextRenderer.DrawText(g, r.Name, fRName, new Rectangle(rx + 16, ry + 5, Math.Max(40, tileW - popW - 22), 20), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                                TextRenderer.DrawText(g, popTxt, fRPop, new Rectangle(rx + tileW - popW - 6, ry + 5, popW, 20), online ? HextechColors.EmeraldOnline : HextechColors.RedAlert, TextFormatFlags.Right | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);

                                string typeTxt = (r.Type ?? "").ToUpperInvariant();
                                Size typeSz = TextRenderer.MeasureText(g, typeTxt, fRType, new Size(tileW - 20, 18), TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                                int typeW = Math.Min(Math.Max(28, tileW - 44), typeSz.Width + 4);
                                TextRenderer.DrawText(g, typeTxt, fRType, new Rectangle(rx + 7, ry + 29, typeW, 18), HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);

                                int barX = rx + 7 + typeW + 6;
                                int barY = ry + 36;
                                int barW = Math.Max(14, (rx + tileW - 7) - barX);
                                using (var trackPath = HextechColors.MakeRoundedRectPath(new Rectangle(barX, barY, barW, 4), 2))
                                using (var trackBg = new SolidBrush(Color.FromArgb(43, 48, 58)))
                                    g.FillPath(trackBg, trackPath);
                                if (online && r.MaxPlayers > 0)
                                {
                                    int fillW = Math.Max(4, Math.Min(barW, (int)(barW * ((double)r.PlayersOnline / r.MaxPlayers))));
                                    using (var fillPath = HextechColors.MakeRoundedRectPath(new Rectangle(barX, barY, fillW, 4), 2))
                                    using (var fillBr = new SolidBrush(HextechColors.MaterialBlue))
                                        g.FillPath(fillBr, fillPath);
                                }
                                rx += tileW + gap;
                            }
                        }
                    }
                };

                _mergedServerCards.Add(card);
                _homeServersContainer.Controls.Add(card);
                y += stepY;
            }
        }

        private static void ResolveCardColorPalette(string rawColor, int fallbackIdx, bool selected, bool hovered, out Color cardFill, out Color cardBorder)
        {
            string key = (rawColor ?? "").Trim().ToLowerInvariant();
            if (string.IsNullOrEmpty(key))
            {
                int slot = Math.Abs(fallbackIdx) % 3;
                key = slot == 0 ? "blue" : (slot == 1 ? "indigo" : "gold");
            }

            if (key == "blue")
            {
                cardFill = selected ? Color.FromArgb(128, 15, 27, 51) : (hovered ? Color.FromArgb(124, 19, 34, 64) : Color.FromArgb(100, 15, 27, 51));
                cardBorder = selected ? Color.FromArgb(93, 149, 255) : (hovered ? Color.FromArgb(110, 162, 255) : Color.FromArgb(71, 103, 178));
                return;
            }
            if (key == "indigo")
            {
                cardFill = selected ? Color.FromArgb(128, 20, 26, 51) : (hovered ? Color.FromArgb(124, 25, 32, 64) : Color.FromArgb(100, 20, 25, 50));
                cardBorder = selected ? Color.FromArgb(130, 155, 255) : (hovered ? Color.FromArgb(123, 142, 212) : Color.FromArgb(76, 92, 150));
                return;
            }
            if (key == "gold")
            {
                cardFill = selected ? Color.FromArgb(132, 38, 27, 14) : (hovered ? Color.FromArgb(128, 44, 32, 18) : Color.FromArgb(106, 35, 25, 14));
                cardBorder = selected ? Color.FromArgb(224, 177, 90) : (hovered ? Color.FromArgb(201, 155, 84) : Color.FromArgb(154, 116, 59));
                return;
            }
            if (key == "crimson")
            {
                cardFill = selected ? Color.FromArgb(132, 46, 17, 23) : (hovered ? Color.FromArgb(128, 54, 20, 26) : Color.FromArgb(106, 42, 15, 20));
                cardBorder = selected ? Color.FromArgb(240, 106, 120) : (hovered ? Color.FromArgb(229, 102, 118) : Color.FromArgb(168, 66, 78));
                return;
            }
            if (key == "emerald")
            {
                cardFill = selected ? Color.FromArgb(132, 14, 40, 31) : (hovered ? Color.FromArgb(128, 16, 48, 37) : Color.FromArgb(106, 12, 36, 28));
                cardBorder = selected ? Color.FromArgb(76, 212, 154) : (hovered ? Color.FromArgb(84, 204, 152) : Color.FromArgb(52, 142, 104));
                return;
            }
            if (key == "violet")
            {
                cardFill = selected ? Color.FromArgb(132, 31, 20, 54) : (hovered ? Color.FromArgb(128, 37, 24, 64) : Color.FromArgb(106, 28, 18, 48));
                cardBorder = selected ? Color.FromArgb(182, 142, 255) : (hovered ? Color.FromArgb(168, 132, 238) : Color.FromArgb(116, 84, 182));
                return;
            }
            if (key == "cyan")
            {
                cardFill = selected ? Color.FromArgb(132, 14, 38, 48) : (hovered ? Color.FromArgb(128, 17, 44, 56) : Color.FromArgb(106, 12, 33, 42));
                cardBorder = selected ? Color.FromArgb(63, 216, 223) : (hovered ? Color.FromArgb(72, 208, 218) : Color.FromArgb(48, 146, 156));
                return;
            }

            string hex = key.StartsWith("#") ? key.Substring(1) : key;
            int r, g, b;
            if (hex.Length == 6 &&
                int.TryParse(hex.Substring(0, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out r) &&
                int.TryParse(hex.Substring(2, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out g) &&
                int.TryParse(hex.Substring(4, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out b))
            {
                int fr = Math.Max(8, (int)Math.Round(r * 0.16));
                int fg = Math.Max(10, (int)Math.Round(g * 0.16));
                int fb = Math.Max(14, (int)Math.Round(b * 0.16));
                int hfr = Math.Max(12, (int)Math.Round(r * 0.22));
                int hfg = Math.Max(14, (int)Math.Round(g * 0.22));
                int hfb = Math.Max(18, (int)Math.Round(b * 0.22));
                cardFill = selected ? Color.FromArgb(132, fr, fg, fb) : (hovered ? Color.FromArgb(128, hfr, hfg, hfb) : Color.FromArgb(106, fr, fg, fb));
                cardBorder = selected
                    ? Color.FromArgb(r, g, b)
                    : (hovered
                        ? Color.FromArgb(Math.Min(255, (int)Math.Round(r * 0.88 + 20)), Math.Min(255, (int)Math.Round(g * 0.88 + 20)), Math.Min(255, (int)Math.Round(b * 0.88 + 20)))
                        : Color.FromArgb((int)Math.Round(r * 0.68), (int)Math.Round(g * 0.68), (int)Math.Round(b * 0.68)));
                return;
            }

            cardFill = selected ? Color.FromArgb(128, 15, 27, 51) : (hovered ? Color.FromArgb(124, 19, 34, 64) : Color.FromArgb(100, 15, 27, 51));
            cardBorder = selected ? Color.FromArgb(93, 149, 255) : (hovered ? Color.FromArgb(110, 162, 255) : Color.FromArgb(71, 103, 178));
        }

        private void BuildNewsModule()
        {
            _newsModule.SetBounds(1, 55, 582, 453);
            _newsModule.BackColor = Color.Transparent;
            _newsModule.Paint += (s, e) => { DrawTransparentCastleBackdrop(e.Graphics, _newsModule, 24); };

            Label title = new Label();
            title.UseMnemonic = false;
            title.Text = "PATCH NOTES & NETWORK ANNOUNCEMENTS";
            title.Font = HextechFonts.Create(11.0f, FontStyle.Bold);
            title.ForeColor = HextechColors.GoldBright;
            title.BackColor = Color.Transparent;
            title.SetBounds(18, 14, 540, 24);

            _newsListContainer.SetBounds(14, 44, 554, 395);
            _newsListContainer.BackColor = Color.Transparent;
            _newsListContainer.AutoScroll = true;
            _newsListContainer.Paint += (s, e) => { DrawTransparentCastleBackdrop(e.Graphics, _newsListContainer, 24); };

            _newsModule.Controls.AddRange(new Control[] { title, _newsListContainer });
        }

        private void RebuildNewsCards()
        {
            _newsListContainer.Controls.Clear();
            var srv = ActiveServer;
            if (srv.News == null || srv.News.Count == 0)
            {
                Label empty = new Label();
                empty.UseMnemonic = false;
                empty.Text = "No announcements published for " + srv.Name + " yet.";
                empty.Font = HextechFonts.Create(8.8f);
                empty.ForeColor = HextechColors.TextMuted;
                empty.BackColor = Color.Transparent;
                empty.SetBounds(6, 12, 520, 24);
                _newsListContainer.Controls.Add(empty);
                return;
            }

            if (_selectedNewsIndex >= 0 && _selectedNewsIndex < srv.News.Count)
            {
                RebuildFullNewsReader(srv, srv.News[_selectedNewsIndex]);
                return;
            }

            int y = 4;
            int cardW = Math.Max(420, _newsListContainer.ClientSize.Width - ((srv.News.Count * 110) > _newsListContainer.Height ? 22 : 6));
            _lastNewsLayoutW = _newsListContainer.ClientSize.Width;
            for (int idx = 0; idx < srv.News.Count; idx++)
            {
                int localIdx = idx;
                var localItem = srv.News[idx];
                var card = new DoubleBufferedPanel();
                card.SetBounds(2, y, cardW, 102);
                card.BackColor = Color.Transparent;
                card.Cursor = Cursors.Hand;
                card.AccessibleName = localItem.Title + " (Click to read full article)";
                bool newsHovered = false;
                card.MouseEnter += delegate { newsHovered = true; card.Invalidate(); };
                card.MouseLeave += delegate { newsHovered = false; card.Invalidate(); };
                card.Click += delegate
                {
                    _selectedNewsIndex = localIdx;
                    RebuildNewsCards();
                };
                card.Paint += (s, e) =>
                {
                    Graphics g = e.Graphics;
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                    DrawTransparentCastleBackdrop(g, card, 24);
                    Rectangle cr = new Rectangle(0, 0, card.Width - 1, card.Height - 1);
                    using (var gp = HextechColors.MakeRoundedRectPath(cr, 11))
                    using (var bg = new SolidBrush(newsHovered ? Color.FromArgb(166, 22, 30, 50) : Color.FromArgb(128, 14, 19, 32)))
                        g.FillPath(bg, gp);
                    HextechColors.DrawMaterialBorder(g, card.ClientRectangle, 11, newsHovered ? HextechColors.MaterialOutline : HextechColors.MaterialOutlineVariant, 1.0f);
                    int innerW = Math.Max(200, card.Width - 28);
                    using (var fMeta = HextechFonts.Create(8.0f, FontStyle.Bold))
                    {
                        TextRenderer.DrawText(g, localItem.Category.ToUpperInvariant() + "  \\u00b7  " + localItem.PublishedAt, fMeta, new Rectangle(14, 10, Math.Max(120, innerW - 120), 16), HextechColors.GoldPrimary, TextFormatFlags.Left | TextFormatFlags.NoPrefix);
                        TextRenderer.DrawText(g, "READ FULL  >", fMeta, new Rectangle(card.Width - 134, 10, 120, 16), newsHovered ? Color.White : HextechColors.MaterialBlue, TextFormatFlags.Right | TextFormatFlags.NoPrefix);
                    }
                    using (var fHead = HextechFonts.Create(9.4f, FontStyle.Bold))
                        HextechColors.DrawClampedLines(g, localItem.Title, fHead, new Rectangle(14, 28, innerW, 24), newsHovered ? Color.White : HextechColors.GoldBright, 1);
                    using (var fSum = HextechFonts.Create(8.4f))
                        HextechColors.DrawClampedLines(g, localItem.Summary, fSum, new Rectangle(14, 52, innerW, 40), HextechColors.TextMuted, 2);
                };
                _newsListContainer.Controls.Add(card);
                y += 110;
            }
        }

        private void RebuildFullNewsReader(ServerProfileEntry srv, NewsEntry article)
        {
            _lastNewsLayoutW = _newsListContainer.ClientSize.Width;
            int panelW = Math.Max(420, _newsListContainer.ClientSize.Width - 22);

            var backBtn = new HextechButton();
            backBtn.Text = "< BACK TO ALL NEWS";
            backBtn.AccessibleName = "Return to All News List";
            backBtn.Style = HextechButtonStyle.DarkSolid;
            backBtn.Font = HextechFonts.Create(7.8f, FontStyle.Bold);
            backBtn.SetBounds(2, 4, 168, 28);
            backBtn.Click += delegate
            {
                _selectedNewsIndex = -1;
                RebuildNewsCards();
            };

            var prevBtn = new HextechButton();
            prevBtn.Text = "< NEWER";
            prevBtn.AccessibleName = "Previous Article";
            prevBtn.Style = HextechButtonStyle.DarkSolid;
            prevBtn.Font = HextechFonts.Create(7.6f, FontStyle.Bold);
            prevBtn.Enabled = (_selectedNewsIndex > 0);
            prevBtn.SetBounds(Math.Max(180, panelW - 180), 4, 86, 28);
            prevBtn.Click += delegate
            {
                if (_selectedNewsIndex > 0)
                {
                    _selectedNewsIndex--;
                    RebuildNewsCards();
                }
            };

            var nextBtn = new HextechButton();
            nextBtn.Text = "OLDER >";
            nextBtn.AccessibleName = "Next Article";
            nextBtn.Style = HextechButtonStyle.DarkSolid;
            nextBtn.Font = HextechFonts.Create(7.6f, FontStyle.Bold);
            nextBtn.Enabled = (_selectedNewsIndex >= 0 && _selectedNewsIndex < srv.News.Count - 1);
            nextBtn.SetBounds(Math.Max(272, panelW - 88), 4, 86, 28);
            nextBtn.Click += delegate
            {
                if (_selectedNewsIndex >= 0 && _selectedNewsIndex < srv.News.Count - 1)
                {
                    _selectedNewsIndex++;
                    RebuildNewsCards();
                }
            };

            _newsListContainer.Controls.AddRange(new Control[] { backBtn, prevBtn, nextBtn });

            string bodyRaw = !string.IsNullOrWhiteSpace(article.Content) ? article.Content : article.Summary;
            string bodyFormatted = (bodyRaw ?? "").Replace("\\r\\n", "\\n").Replace("\\n", Environment.NewLine);
            int innerW = Math.Max(260, panelW - 40);

            int headlineH = 30;
            int leadH = 34;
            int bodyH = 120;
            using (var fTitle = HextechFonts.Create(12.2f, FontStyle.Bold))
            using (var fLead = HextechFonts.Create(9.2f, FontStyle.Bold))
            using (var fBody = HextechFonts.Create(8.8f))
            {
                TextFormatFlags mFlags = TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix | TextFormatFlags.TextBoxControl;
                headlineH = Math.Max(26, TextRenderer.MeasureText(article.Title ?? "", fTitle, new Size(innerW, 400), mFlags).Height + 6);
                leadH = Math.Max(24, TextRenderer.MeasureText(article.Summary ?? "", fLead, new Size(innerW - 16, 400), mFlags).Height + 14);
                bodyH = Math.Max(40, TextRenderer.MeasureText(bodyFormatted, fBody, new Size(innerW, 4000), mFlags).Height + 16);
            }

            int totalH = Math.Max(280, 18 + 20 + 10 + headlineH + 10 + leadH + 18 + bodyH + 24);
            var readerCard = new DoubleBufferedPanel();
            readerCard.SetBounds(2, 40, panelW, totalH);
            readerCard.BackColor = Color.Transparent;
            readerCard.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                DrawTransparentCastleBackdrop(g, readerCard, 26);

                Rectangle cr = new Rectangle(0, 0, readerCard.Width - 1, readerCard.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(cr, 12))
                using (var bg = new SolidBrush(Color.FromArgb(182, 13, 19, 32)))
                    g.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(g, readerCard.ClientRectangle, 12, HextechColors.MaterialOutlineVariant, 1.0f);

                int cy = 18;
                using (var fMeta = HextechFonts.Create(8.0f, FontStyle.Bold))
                {
                    string meta = article.Category.ToUpperInvariant() + "  \\u00b7  " + article.PublishedAt + "  \\u00b7  " + srv.Name;
                    TextRenderer.DrawText(g, meta, fMeta, new Rectangle(20, cy, innerW, 20), HextechColors.GoldPrimary, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                }
                cy += 24;

                TextFormatFlags drawFlags = TextFormatFlags.Left | TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix | TextFormatFlags.TextBoxControl;
                using (var fTitle = HextechFonts.Create(12.2f, FontStyle.Bold))
                    TextRenderer.DrawText(g, article.Title ?? "", fTitle, new Rectangle(20, cy, innerW, headlineH), HextechColors.GoldBright, drawFlags);
                cy += headlineH + 10;

                Rectangle leadBox = new Rectangle(20, cy, innerW, leadH);
                using (var lbg = new SolidBrush(Color.FromArgb(148, 19, 27, 46)))
                    g.FillRectangle(lbg, leadBox);
                using (var bar = new SolidBrush(HextechColors.GoldPrimary))
                    g.FillRectangle(bar, new Rectangle(20, cy, 3, leadH));
                using (var fLead = HextechFonts.Create(9.2f, FontStyle.Bold))
                    TextRenderer.DrawText(g, article.Summary ?? "", fLead, new Rectangle(32, cy + 7, Math.Max(120, innerW - 20), leadH - 12), Color.White, drawFlags);
                cy += leadH + 12;

                HextechColors.DrawMaterialLine(g, 20, cy, 20 + innerW, cy, HextechColors.MaterialOutlineSubtle, 1.0f);
                cy += 12;

                using (var fBody = HextechFonts.Create(8.8f))
                    TextRenderer.DrawText(g, bodyFormatted, fBody, new Rectangle(20, cy, innerW, bodyH), Color.FromArgb(216, 218, 227), drawFlags);
            };

            _newsListContainer.Controls.Add(readerCard);
        }

        private void BuildChatModule()
        {
            _chatModule.SetBounds(1, 55, 582, 453);
            _chatModule.BackColor = Color.Transparent;
            _chatModule.Paint += (s, e) => { DrawTransparentCastleBackdrop(e.Graphics, _chatModule, 24); };

            SetupFilterButton(_filterAllBtn, "All", 14, 52);
            SetupFilterButton(_filterGlobalBtn, "Global", 70, 62);
            SetupFilterButton(_filterTradeBtn, "Trade", 136, 58);
            SetupFilterButton(_filterGuildBtn, "Guild", 198, 56);
            SetupFilterButton(_filterDiscordBtn, "Discord", 258, 66);

            _chatSyncStatusLabel.UseMnemonic = false;
            _chatSyncStatusLabel.Text = "LIVE 1s SYNC";
            _chatSyncStatusLabel.AccessibleName = "WebServer Chat Auto Sync Status";
            _chatSyncStatusLabel.Font = HextechFonts.Create(7.8f, FontStyle.Bold);
            _chatSyncStatusLabel.ForeColor = HextechColors.EmeraldOnline;
            _chatSyncStatusLabel.BackColor = Color.Transparent;
            _chatSyncStatusLabel.TextAlign = ContentAlignment.MiddleRight;
            _chatSyncStatusLabel.SetBounds(330, 14, 118, 24);

            _chatCountLabel.UseMnemonic = false;
            _chatCountLabel.Text = "Last 0/30";
            _chatCountLabel.Font = HextechFonts.Create(8.5f);
            _chatCountLabel.ForeColor = HextechColors.TextMuted;
            _chatCountLabel.BackColor = Color.Transparent;
            _chatCountLabel.TextAlign = ContentAlignment.MiddleRight;
            _chatCountLabel.SetBounds(454, 14, 88, 24);

            _chatDiscordLink.UseMnemonic = false;
            _chatDiscordLink.AutoEllipsis = true;
            _chatDiscordLink.Text = "Discord #global";
            _chatDiscordLink.LinkColor = HextechColors.DiscordText;
            _chatDiscordLink.ActiveLinkColor = Color.White;
            _chatDiscordLink.LinkBehavior = LinkBehavior.HoverUnderline;
            _chatDiscordLink.Font = HextechFonts.Create(8.5f, FontStyle.Bold);
            _chatDiscordLink.BackColor = Color.Transparent;
            _chatDiscordLink.TextAlign = ContentAlignment.MiddleRight;
            _chatDiscordLink.SetBounds(546, 14, 190, 24);
            _chatDiscordLink.LinkClicked += delegate
            {
                OpenExternalUrl(ResolveConfiguredUrl(ActiveServer.DiscordInvite, ActiveServer.WebsiteUrl, ""));
            };

            _chatFeedFrame.SetBounds(14, 44, 554, 324);
            _chatFeedFrame.BackColor = Color.Transparent;
            _chatFeedFrame.Padding = new Padding(10);
            _chatFeedFrame.Paint += (s, e) =>
            {
                DrawTransparentCastleBackdrop(e.Graphics, _chatFeedFrame, 24);
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle fr = new Rectangle(0, 0, _chatFeedFrame.Width - 1, _chatFeedFrame.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(fr, 11))
                using (var bg = new SolidBrush(Color.FromArgb(136, 11, 15, 24)))
                    e.Graphics.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(e.Graphics, _chatFeedFrame.ClientRectangle, 11, HextechColors.MaterialOutlineVariant, 1.0f);
            };

            _chatFeedBox.Dock = DockStyle.Fill;
            _chatFeedBox.ReadOnly = true;
            _chatFeedBox.WordWrap = true;
            _chatFeedBox.BorderStyle = BorderStyle.None;
            _chatFeedBox.ScrollBars = RichTextBoxScrollBars.Vertical;
            _chatFeedBox.BackColor = HextechColors.BgChatFeed;
            _chatFeedBox.ForeColor = HextechColors.GoldBright;
            _chatFeedBox.Font = HextechFonts.Create(9.2f);
            _chatFeedBox.AccessibleName = "Game Chat Last 30 Messages";
            _chatFeedFrame.Controls.Add(_chatFeedBox);

            _chatNoticeLabel.UseMnemonic = false;
            _chatNoticeLabel.Font = HextechFonts.Create(8.0f);
            _chatNoticeLabel.ForeColor = HextechColors.DiscordText;
            _chatNoticeLabel.BackColor = Color.Transparent;
            _chatNoticeLabel.SetBounds(14, 374, 554, 18);

            _chatClassBtn.SetBounds(14, 396, 64, 30);
            _chatClassBtn.BackColor = Color.Transparent;
            _chatClassBtn.Cursor = Cursors.Hand;
            _chatClassBtn.AccessibleName = "Choose Character Class Icon";
            _chatClassBtn.MouseEnter += delegate { _chatClassHover = true; _chatClassBtn.Invalidate(); };
            _chatClassBtn.MouseLeave += delegate { _chatClassHover = false; _chatClassBtn.Invalidate(); };
            _chatClassBtn.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                Rectangle br = new Rectangle(0, 0, _chatClassBtn.Width - 1, _chatClassBtn.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(br, 15))
                using (var bg = new SolidBrush(_chatClassHover ? Color.FromArgb(224, 39, 43, 51) : Color.FromArgb(198, 29, 32, 38)))
                    g.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(g, _chatClassBtn.ClientRectangle, 15, _chatClassHover ? HextechColors.MaterialBlue : HextechColors.MaterialOutlineVariant, 1.0f);
                Image clsImg = GetCircularImage(GetCurrentClassAssetName(), 30) ?? GetCircularImage("crest.jpg", 30);
                Rectangle ir = new Rectangle(3, 3, 24, 24);
                if (clsImg != null) g.DrawImage(clsImg, ir);
                int cIdx = ResolveMuClassIndex(_playerClassId, "", "");
                using (var fTag = HextechFonts.Create(7.8f, FontStyle.Bold))
                    TextRenderer.DrawText(g, MuClassTags[cIdx], fTag, new Rectangle(28, 0, 31, 30), HextechColors.MaterialOnPrimaryContainer, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
            };
            _chatClassBtn.Click += delegate { OpenPlayerProfileDialog(); };

            _chatChannelCombo.AccessibleName = "Chat Message Channel";
            _chatChannelCombo.DropDownStyle = ComboBoxStyle.DropDownList;
            _chatChannelCombo.Font = HextechFonts.Create(8.5f);
            _chatChannelCombo.BackColor = HextechColors.BgCard;
            _chatChannelCombo.ForeColor = HextechColors.GoldBright;
            _chatChannelCombo.FlatStyle = FlatStyle.Flat;
            _chatChannelCombo.ItemHeight = 22;
            _chatChannelCombo.Items.AddRange(new object[] { "Global", "Trade", "Guild" });
            _chatChannelCombo.SelectedIndex = 0;
            AttachDarkComboRenderer(_chatChannelCombo);
            _chatChannelCombo.SetBounds(84, 396, 96, 30);

            _chatAuthorWrap.SetBounds(186, 396, 156, 30);
            _chatAuthorWrap.BackColor = Color.Transparent;
            _chatAuthorWrap.Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle ar = new Rectangle(0, 0, _chatAuthorWrap.Width - 1, _chatAuthorWrap.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(ar, 9))
                using (var bg = new SolidBrush(HextechColors.BgTop))
                    e.Graphics.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(e.Graphics, _chatAuthorWrap.ClientRectangle, 9, _chatAuthorBox.Focused ? HextechColors.MaterialBlue : HextechColors.MaterialOutlineVariant, _chatAuthorBox.Focused ? 1.5f : 1.0f);
            };
            _chatAuthorBox.AccessibleName = "Character Name";
            _chatAuthorBox.BackColor = HextechColors.BgTop;
            _chatAuthorBox.ForeColor = HextechColors.GoldBright;
            _chatAuthorBox.BorderStyle = BorderStyle.None;
            _chatAuthorBox.Font = HextechFonts.Create(9.0f);
            _chatAuthorBox.Text = _playerName;
            _chatAuthorBox.MaxLength = 24;
            _chatAuthorBox.SetBounds(8, 6, 140, 20);
            _chatAuthorBox.GotFocus += delegate { _chatAuthorWrap.Invalidate(); };
            _chatAuthorBox.LostFocus += delegate { _chatAuthorWrap.Invalidate(); };
            _chatAuthorWrap.Controls.Add(_chatAuthorBox);

            _chatInputWrap.SetBounds(348, 396, 196, 30);
            _chatInputWrap.BackColor = Color.Transparent;
            _chatInputWrap.Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle ir = new Rectangle(0, 0, _chatInputWrap.Width - 1, _chatInputWrap.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(ir, 9))
                using (var bg = new SolidBrush(HextechColors.BgTop))
                    e.Graphics.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(e.Graphics, _chatInputWrap.ClientRectangle, 9, _chatInputBox.Focused ? HextechColors.MaterialBlue : HextechColors.MaterialOutlineVariant, _chatInputBox.Focused ? 1.5f : 1.0f);
            };
            _chatInputBox.AccessibleName = "Send Game Chat Message";
            _chatInputBox.BackColor = HextechColors.BgTop;
            _chatInputBox.ForeColor = HextechColors.GoldBright;
            _chatInputBox.BorderStyle = BorderStyle.None;
            _chatInputBox.Font = HextechFonts.Create(9.0f);
            _chatInputBox.MaxLength = 240;
            _chatInputBox.SetBounds(8, 6, 180, 20);
            _chatInputBox.GotFocus += delegate { _chatInputWrap.Invalidate(); };
            _chatInputBox.LostFocus += delegate { _chatInputWrap.Invalidate(); };
            _chatInputBox.KeyDown += async (s, e) =>
            {
                if (e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; await SendChatMessageAsync(ActiveServer); }
            };
            _chatInputWrap.Controls.Add(_chatInputBox);

            _chatSendButton.Text = "SEND";
            _chatSendButton.AccessibleName = "Send Chat Message";
            _chatSendButton.Style = HextechButtonStyle.PlayGold;
            _chatSendButton.SetBounds(550, 396, 86, 30);
            _chatSendButton.Click += async delegate { await SendChatMessageAsync(ActiveServer); };

            _chatModule.Controls.AddRange(new Control[] {
                _filterAllBtn, _filterGlobalBtn, _filterTradeBtn, _filterGuildBtn, _filterDiscordBtn,
                _chatSyncStatusLabel, _chatCountLabel, _chatDiscordLink, _chatFeedFrame, _chatNoticeLabel,
                _chatClassBtn, _chatChannelCombo, _chatAuthorWrap, _chatInputWrap, _chatSendButton
            });
        }

        private void SetupFilterButton(HextechButton btn, string label, int x, int w)
        {
            btn.Text = label;
            btn.Style = HextechButtonStyle.DarkSolid;
            btn.SetBounds(x, 12, w, 26);
            btn.Click += delegate
            {
                _chatFilter = label;
                RenderFilteredChat(true);
            };
        }

        private void BuildSettingsModule()
        {
            _settingsModule.SetBounds(1, 55, 582, 453);
            _settingsModule.BackColor = Color.Transparent;
            _settingsModule.AutoScroll = true;
            _settingsModule.Paint += (s, e) => { DrawTransparentCastleBackdrop(e.Graphics, _settingsModule, 24); };

            _settingsHeaderLabel.UseMnemonic = false;
            _settingsHeaderLabel.Text = "GAME & ENGINE CONFIGURATION";
            _settingsHeaderLabel.Font = HextechFonts.Create(11.0f, FontStyle.Bold);
            _settingsHeaderLabel.ForeColor = HextechColors.GoldBright;
            _settingsHeaderLabel.BackColor = Color.Transparent;
            _settingsHeaderLabel.AutoEllipsis = true;
            _settingsHeaderLabel.SetBounds(16, 10, 414, 22);

            _configFormatSubLabel.UseMnemonic = false;
            _configFormatSubLabel.Text = "Detected: Auto (config.ini v4 / Settings.ini S6)";
            _configFormatSubLabel.Font = HextechFonts.Create(7.8f);
            _configFormatSubLabel.ForeColor = HextechColors.TextMuted;
            _configFormatSubLabel.BackColor = Color.Transparent;
            _configFormatSubLabel.AutoEllipsis = true;
            _configFormatSubLabel.SetBounds(16, 33, 414, 18);

            _browseClientDirBtn.Text = "FOLDER...";
            _browseClientDirBtn.AccessibleName = "Select Existing Client Install Folder";
            _browseClientDirBtn.Style = HextechButtonStyle.DarkSolid;
            _browseClientDirBtn.Font = HextechFonts.Create(7.4f, FontStyle.Bold);
            _browseClientDirBtn.SetBounds(142, 14, 78, 28);
            _browseClientDirBtn.Click += delegate { RunBrowseClientFolderDialog(); };

            _detectIniBtn.Text = "DETECT .INI";
            _detectIniBtn.AccessibleName = "Detect Client Config Version from File";
            _detectIniBtn.Style = HextechButtonStyle.DarkSolid;
            _detectIniBtn.Font = HextechFonts.Create(7.4f, FontStyle.Bold);
            _detectIniBtn.SetBounds(226, 14, 92, 28);
            _detectIniBtn.Click += delegate { RunDetectIniFileDialog(); };

            _configFormatBtn.Text = "FMT: AUTO";
            _configFormatBtn.AccessibleName = "Switch Client Config Format";
            _configFormatBtn.Style = HextechButtonStyle.TealOutline;
            _configFormatBtn.Font = HextechFonts.Create(7.6f, FontStyle.Bold);
            _configFormatBtn.SetBounds(326, 14, 110, 28);
            _configFormatBtn.Click += delegate
            {
                if (_configFormatMode == "auto") _configFormatMode = "settings_ini_s6";
                else if (_configFormatMode == "settings_ini_s6") _configFormatMode = "config_ini_v4";
                else _configFormatMode = "auto";
                LoadClientIniIntoControls(ActiveServer);
                if (_showingRawConfigIni) _rawConfigPreviewBox.Text = BuildConfigIniSummaryText();
                RefreshServerStateUi();
            };

            _exportRegBtn.Text = ".REG";
            _exportRegBtn.AccessibleName = "Export Windows Registry Webzen Mu and Mu2 Script";
            _exportRegBtn.Style = HextechButtonStyle.DarkSolid;
            _exportRegBtn.Font = HextechFonts.Create(7.4f, FontStyle.Bold);
            _exportRegBtn.SetBounds(388, 14, 50, 28);
            _exportRegBtn.Click += delegate { ExportWebzenRegScript(); };

            _rawConfigToggleBtn.Text = "RAW CONFIG.INI";
            _rawConfigToggleBtn.AccessibleName = "Toggle Raw Client INI Preview";
            _rawConfigToggleBtn.Style = HextechButtonStyle.DarkSolid;
            _rawConfigToggleBtn.Font = HextechFonts.Create(7.6f, FontStyle.Bold);
            _rawConfigToggleBtn.SetBounds(444, 14, 122, 28);
            _rawConfigToggleBtn.Click += delegate
            {
                _showingRawConfigIni = !_showingRawConfigIni;
                _settingsRawFrame.Visible = _showingRawConfigIni;
                if (_showingRawConfigIni)
                {
                    _rawConfigPreviewBox.Text = BuildConfigIniSummaryText();
                    _settingsRawFrame.BringToFront();
                }
                string det;
                string fmt = DetectClientConfigFormat(ActiveServer, out det);
                _rawConfigToggleBtn.Text = _showingRawConfigIni ? "CONFIG VIEW" : (fmt == "settings_ini_s6" ? "RAW SETTINGS" : "RAW CONFIG.INI");
                SyncGamingConfigButtons();
            };

            _settingsProfileHead.UseMnemonic = false;
            _settingsProfileHead.Text = "HARDWARE RENDER PROFILE";
            _settingsProfileHead.Font = HextechFonts.Create(7.8f, FontStyle.Bold);
            _settingsProfileHead.ForeColor = HextechColors.GoldPrimary;
            _settingsProfileHead.BackColor = Color.Transparent;
            _settingsProfileHead.SetBounds(16, 58, 280, 18);

            string[] presetTitles = new string[] { "LOW", "MEDIUM", "HIGH", "ULTRA" };
            string[] presetSpecs = new string[] { "Max FPS \\u00b7 0x", "Balanced \\u00b7 2x", "Sharp \\u00b7 4x", "Extreme \\u00b7 8x" };
            string[] s6Titles = new string[] { "ANTI-LAG LOW", "BALANCED", "HIGH FX", "ULTRA MAX" };
            string[] s6Specs = new string[] { "FX Off \\u00b7 Mem=1", "Blur Off \\u00b7 8x", "TronFX \\u00b7 16x", "All FX \\u00b7 32x" };
            for (int i = 0; i < 4; i++)
            {
                int presetIdx = i;
                var card = new DoubleBufferedPanel();
                card.SetBounds(16 + i * 140, 74, 132, 48);
                card.Cursor = Cursors.Hand;
                card.BackColor = Color.Transparent;
                card.MouseEnter += delegate { _hoveredPresetIdx = presetIdx; card.Invalidate(); };
                card.MouseLeave += delegate { if (_hoveredPresetIdx == presetIdx) _hoveredPresetIdx = -1; card.Invalidate(); };
                card.Paint += (s, e) =>
                {
                    Graphics g = e.Graphics;
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                    DrawTransparentCastleBackdrop(g, card, 24);
                    bool active = _selectedPreset == presetIdx;
                    bool hovered = _hoveredPresetIdx == presetIdx;
                    string det;
                    bool isS6 = DetectClientConfigFormat(ActiveServer, out det) == "settings_ini_s6";
                    Rectangle cr = new Rectangle(0, 0, card.Width - 1, card.Height - 1);
                    Color pFill = active ? Color.FromArgb(196, 8, 66, 160) : (hovered ? Color.FromArgb(166, 22, 30, 50) : Color.FromArgb(132, 14, 19, 32));
                    Color pStroke = active ? HextechColors.MaterialBlue : (hovered ? HextechColors.MaterialOutline : HextechColors.MaterialOutlineVariant);
                    using (var gp = HextechColors.MakeRoundedRectPath(cr, 10))
                    using (var bg = new SolidBrush(pFill))
                        g.FillPath(bg, gp);
                    HextechColors.DrawMaterialBorder(g, card.ClientRectangle, 10, pStroke, active ? 1.5f : 1.0f);
                    string tTxt = isS6 ? s6Titles[presetIdx] : presetTitles[presetIdx];
                    string sTxt = isS6 ? s6Specs[presetIdx] : presetSpecs[presetIdx];
                    using (var ft = HextechFonts.Create(8.2f, FontStyle.Bold))
                        TextRenderer.DrawText(g, tTxt, ft, new Rectangle(10, 6, Math.Max(60, card.Width - 42), 18), active ? HextechColors.MaterialOnPrimaryContainer : HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                    if (active)
                    {
                        using (var fc = HextechFonts.Create(8.2f, FontStyle.Bold))
                            TextRenderer.DrawText(g, "ON", fc, new Rectangle(card.Width - 36, 6, 26, 16), HextechColors.MaterialBlue, TextFormatFlags.Right | TextFormatFlags.NoPrefix);
                    }
                    using (var fs = HextechFonts.Create(7.6f))
                        TextRenderer.DrawText(g, sTxt, fs, new Rectangle(10, 25, Math.Max(60, card.Width - 18), 16), active ? HextechColors.MaterialOnPrimaryContainer : HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                };
                card.Click += delegate
                {
                    _selectedPreset = presetIdx;
                    _glowEnabled = presetIdx >= 1;
                    _chromeEnabled = presetIdx >= 1;
                    _fxaaEnabled = presetIdx >= 2;
                    _fogEnabled = presetIdx >= 1;
                    _s6NoGlow = presetIdx == 0 ? 1 : 0;
                    _s6NoStatic = presetIdx == 0 ? 1 : 0;
                    _s6NoDyn = presetIdx <= 1 ? 1 : 0;
                    _s6NoSkill = presetIdx == 0 ? 1 : 0;
                    _s6NoWings = presetIdx == 0 ? 1 : 0;
                    _s6NoShadow = presetIdx <= 1 ? 1 : 0;
                    _s6NoBlur = presetIdx <= 2 ? 1 : 0;
                    _s6ReduceMem = presetIdx < 3 ? 1 : 0;
                    _s6Anisotropy = presetIdx >= 1 ? 1 : 0;
                    _s6MaxAnisotropy = presetIdx == 0 ? 1 : (presetIdx == 1 ? 8 : (presetIdx == 2 ? 16 : 32));
                    _s6TronEffects = presetIdx >= 2 ? 1 : 0;
                    SyncGamingConfigButtons();
                };
                _presetCards[i] = card;
                _settingsModule.Controls.Add(card);
            }

            // Left Card: Display & Resolution
            _settingsDisplayCard.SetBounds(16, 130, 270, 128);
            _settingsDisplayCard.BackColor = Color.Transparent;
            _settingsDisplayCard.Paint += (s, e) =>
            {
                DrawTransparentCastleBackdrop(e.Graphics, _settingsDisplayCard, 24);
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle dr = new Rectangle(0, 0, _settingsDisplayCard.Width - 1, _settingsDisplayCard.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(dr, 12))
                using (var bg = new SolidBrush(Color.FromArgb(132, 14, 19, 32)))
                    e.Graphics.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(e.Graphics, _settingsDisplayCard.ClientRectangle, 12, HextechColors.MaterialOutlineVariant, 1.0f);
            };

            Label dispHead = new Label { UseMnemonic = false, Text = "DISPLAY & RESOLUTION", Font = HextechFonts.Create(8.0f, FontStyle.Bold), ForeColor = HextechColors.GoldBright, BackColor = Color.Transparent };
            dispHead.SetBounds(14, 10, 250, 18);

            _modeWindowedBtn.Text = "Window";
            _modeWindowedBtn.Font = HextechFonts.Create(7.6f, FontStyle.Bold);
            _modeWindowedBtn.SetBounds(12, 35, 80, 28);
            _modeWindowedBtn.Click += delegate { _displayMode = "Windowed"; SyncGamingConfigButtons(); };

            _modeBorderlessBtn.Text = "Borderless";
            _modeBorderlessBtn.Font = HextechFonts.Create(7.6f, FontStyle.Bold);
            _modeBorderlessBtn.SetBounds(95, 35, 82, 28);
            _modeBorderlessBtn.Click += delegate { _displayMode = "Borderless"; SyncGamingConfigButtons(); };

            _modeFullBtn.Text = "Full";
            _modeFullBtn.Font = HextechFonts.Create(7.6f, FontStyle.Bold);
            _modeFullBtn.SetBounds(180, 35, 78, 28);
            _modeFullBtn.Click += delegate { _displayMode = "Fullscreen"; SyncGamingConfigButtons(); };

            _settingsResLabel.UseMnemonic = false;
            _settingsResLabel.Text = "Resolution";
            _settingsResLabel.Font = HextechFonts.Create(7.5f);
            _settingsResLabel.ForeColor = HextechColors.TextMuted;
            _settingsResLabel.BackColor = Color.Transparent;
            _settingsResLabel.SetBounds(12, 71, 120, 18);
            _resolutionBox.AccessibleName = "Screen Resolution Preset";
            _resolutionBox.DropDownStyle = ComboBoxStyle.DropDownList;
            _resolutionBox.Font = HextechFonts.Create(8.2f);
            _resolutionBox.BackColor = HextechColors.BgCard;
            _resolutionBox.ForeColor = HextechColors.GoldBright;
            _resolutionBox.FlatStyle = FlatStyle.Flat;
            _resolutionBox.Items.AddRange(new object[] { "640x480", "800x600", "1024x768", "1280x1024", "1366x768", "1600x900", "1920x1080", "2560x1440", "3840x2160" });
            _resolutionBox.SelectedIndex = 6;
            AttachDarkComboRenderer(_resolutionBox);
            _resolutionBox.SetBounds(12, 91, 120, 26);

            _settingsLangLabel.UseMnemonic = false;
            _settingsLangLabel.Text = "Language";
            _settingsLangLabel.Font = HextechFonts.Create(7.5f);
            _settingsLangLabel.ForeColor = HextechColors.TextMuted;
            _settingsLangLabel.BackColor = Color.Transparent;
            _settingsLangLabel.SetBounds(140, 71, 118, 18);
            _languageBox.AccessibleName = "Client Language";
            _languageBox.DropDownStyle = ComboBoxStyle.DropDownList;
            _languageBox.Font = HextechFonts.Create(8.2f);
            _languageBox.BackColor = HextechColors.BgCard;
            _languageBox.ForeColor = HextechColors.GoldBright;
            _languageBox.FlatStyle = FlatStyle.Flat;
            _languageBox.Items.AddRange(new object[] { "Eng", "Por", "Spn", "Chs", "Kor", "Vtm" });
            _languageBox.SelectedIndex = 0;
            AttachDarkComboRenderer(_languageBox);
            _languageBox.SetBounds(140, 91, 118, 26);

            _settingsDisplayCard.Controls.AddRange(new Control[] {
                dispHead, _modeWindowedBtn, _modeBorderlessBtn, _modeFullBtn, _settingsResLabel, _resolutionBox, _settingsLangLabel, _languageBox
            });

            // Right Card: Frame Cap & Shaders
            _settingsFpsCard.SetBounds(296, 134, 270, 148);
            _settingsFpsCard.BackColor = Color.Transparent;
            _settingsFpsCard.Paint += (s, e) =>
            {
                DrawTransparentCastleBackdrop(e.Graphics, _settingsFpsCard, 24);
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle fr = new Rectangle(0, 0, _settingsFpsCard.Width - 1, _settingsFpsCard.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(fr, 12))
                using (var bg = new SolidBrush(Color.FromArgb(132, 14, 19, 32)))
                    e.Graphics.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(e.Graphics, _settingsFpsCard.ClientRectangle, 12, HextechColors.MaterialOutlineVariant, 1.0f);
            };

            Label fpsHead = new Label { UseMnemonic = false, Text = "FRAME CAP & SHADERS", Font = HextechFonts.Create(8.0f, FontStyle.Bold), ForeColor = HextechColors.GoldBright, BackColor = Color.Transparent };
            fpsHead.SetBounds(14, 10, 250, 18);

            _fps60Btn.Text = "60 FPS";
            _fps60Btn.Font = HextechFonts.Create(7.5f, FontStyle.Bold);
            _fps60Btn.SetBounds(12, 30, 58, 26);
            _fps60Btn.Click += delegate { _fpsTarget = 60; SyncGamingConfigButtons(); };

            _fps120Btn.Text = "120";
            _fps120Btn.Font = HextechFonts.Create(7.5f, FontStyle.Bold);
            _fps120Btn.SetBounds(73, 30, 58, 26);
            _fps120Btn.Click += delegate { _fpsTarget = 120; SyncGamingConfigButtons(); };

            _fps144Btn.Text = "144";
            _fps144Btn.Font = HextechFonts.Create(7.5f, FontStyle.Bold);
            _fps144Btn.SetBounds(134, 30, 58, 26);
            _fps144Btn.Click += delegate { _fpsTarget = 144; SyncGamingConfigButtons(); };

            _fpsMaxBtn.Text = "Max";
            _fpsMaxBtn.Font = HextechFonts.Create(7.5f, FontStyle.Bold);
            _fpsMaxBtn.SetBounds(195, 30, 63, 26);
            _fpsMaxBtn.Click += delegate { _fpsTarget = 0; SyncGamingConfigButtons(); };

            _shaderGlowBtn.Font = HextechFonts.Create(7.5f, FontStyle.Bold);
            _shaderGlowBtn.SetBounds(12, 64, 120, 24);
            _shaderGlowBtn.Click += delegate { _glowEnabled = !_glowEnabled; SyncGamingConfigButtons(); };

            _shaderChromeBtn.Font = HextechFonts.Create(7.5f, FontStyle.Bold);
            _shaderChromeBtn.SetBounds(138, 64, 120, 24);
            _shaderChromeBtn.Click += delegate { _chromeEnabled = !_chromeEnabled; SyncGamingConfigButtons(); };

            _shaderFxaaBtn.Font = HextechFonts.Create(7.5f, FontStyle.Bold);
            _shaderFxaaBtn.SetBounds(12, 93, 120, 24);
            _shaderFxaaBtn.Click += delegate { _fxaaEnabled = !_fxaaEnabled; SyncGamingConfigButtons(); };

            _shaderFogBtn.Font = HextechFonts.Create(7.5f, FontStyle.Bold);
            _shaderFogBtn.SetBounds(138, 93, 120, 24);
            _shaderFogBtn.Click += delegate { _fogEnabled = !_fogEnabled; SyncGamingConfigButtons(); };

            _settingsFpsCard.Controls.AddRange(new Control[] {
                fpsHead, _fps60Btn, _fps120Btn, _fps144Btn, _fpsMaxBtn,
                _shaderGlowBtn, _shaderChromeBtn, _shaderFxaaBtn, _shaderFogBtn
            });

            // S6 Left Card: [Other] UI & [Graphics]
            _settingsS6GfxCard.SetBounds(16, 130, 270, 144);
            _settingsS6GfxCard.BackColor = Color.Transparent;
            _settingsS6GfxCard.Visible = false;
            _settingsS6GfxCard.Paint += (s, e) =>
            {
                DrawTransparentCastleBackdrop(e.Graphics, _settingsS6GfxCard, 24);
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle dr = new Rectangle(0, 0, _settingsS6GfxCard.Width - 1, _settingsS6GfxCard.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(dr, 12))
                using (var bg = new SolidBrush(Color.FromArgb(132, 14, 19, 32)))
                    e.Graphics.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(e.Graphics, _settingsS6GfxCard.ClientRectangle, 12, HextechColors.MaterialOutlineVariant, 1.0f);
            };
            Label s6GfxHead = new Label { UseMnemonic = false, Text = "[OTHER] UI & [GRAPHICS]", Font = HextechFonts.Create(8.0f, FontStyle.Bold), ForeColor = HextechColors.GoldBright, BackColor = Color.Transparent };
            s6GfxHead.SetBounds(12, 10, 180, 18);
            _s6MaxAnisoBtn.Font = HextechFonts.Create(7.2f, FontStyle.Bold);
            _s6MaxAnisoBtn.Style = HextechButtonStyle.DarkSolid;
            _s6MaxAnisoBtn.SetBounds(184, 7, 74, 22);
            _s6MaxAnisoBtn.Click += delegate
            {
                int[] levels = new int[] { 1, 2, 4, 8, 16, 32 };
                int cur = Array.IndexOf(levels, _s6MaxAnisotropy);
                _s6MaxAnisotropy = levels[(cur + 1) % levels.Length];
                SyncGamingConfigButtons();
            };

            _s6IfaceLabel.UseMnemonic = false;
            _s6IfaceLabel.Text = "CustomInterface";
            _s6IfaceLabel.Font = HextechFonts.Create(7.3f);
            _s6IfaceLabel.ForeColor = HextechColors.TextMuted;
            _s6IfaceLabel.BackColor = Color.Transparent;
            _s6IfaceLabel.SetBounds(12, 34, 120, 17);
            _s6CustomIfaceBox.AccessibleName = "Season 6 Custom Interface Theme";
            _s6CustomIfaceBox.DropDownStyle = ComboBoxStyle.DropDownList;
            _s6CustomIfaceBox.Font = HextechFonts.Create(8.0f);
            _s6CustomIfaceBox.BackColor = HextechColors.BgCard;
            _s6CustomIfaceBox.ForeColor = HextechColors.GoldBright;
            _s6CustomIfaceBox.FlatStyle = FlatStyle.Flat;
            _s6CustomIfaceBox.Items.AddRange(new object[] {
                "0: Season 6 Default", "1: Season 1", "2: Season 2",
                "3: Season 3", "4: Season 8", "5: Navi Blue", "6: Mu Legend"
            });
            _s6CustomIfaceBox.SelectedIndex = 6;
            AttachDarkComboRenderer(_s6CustomIfaceBox);
            _s6CustomIfaceBox.SelectedIndexChanged += delegate
            {
                if (_s6CustomIfaceBox.SelectedIndex >= 0) _s6CustomInterface = _s6CustomIfaceBox.SelectedIndex;
            };
            _s6CustomIfaceBox.SetBounds(12, 52, 120, 24);

            _s6ResLabel.UseMnemonic = false;
            _s6ResLabel.Text = "Resolution";
            _s6ResLabel.Font = HextechFonts.Create(7.3f);
            _s6ResLabel.ForeColor = HextechColors.TextMuted;
            _s6ResLabel.BackColor = Color.Transparent;
            _s6ResLabel.SetBounds(140, 34, 118, 17);
            _s6ResBox.AccessibleName = "S6 Screen Resolution";
            _s6ResBox.DropDownStyle = ComboBoxStyle.DropDownList;
            _s6ResBox.Font = HextechFonts.Create(8.0f);
            _s6ResBox.BackColor = HextechColors.BgCard;
            _s6ResBox.ForeColor = HextechColors.GoldBright;
            _s6ResBox.FlatStyle = FlatStyle.Flat;
            _s6ResBox.Items.AddRange(new object[] { "640x480", "800x600", "1024x768", "1280x1024", "1366x768", "1600x900", "1920x1080", "2560x1440", "3840x2160" });
            _s6ResBox.SelectedIndex = 6;
            AttachDarkComboRenderer(_s6ResBox);
            _s6ResBox.SelectedIndexChanged += delegate
            {
                if (_s6ResBox.SelectedIndex >= 0 && _s6ResBox.SelectedIndex < _resolutionBox.Items.Count && _resolutionBox.SelectedIndex != _s6ResBox.SelectedIndex)
                    _resolutionBox.SelectedIndex = _s6ResBox.SelectedIndex;
            };
            _resolutionBox.SelectedIndexChanged += delegate
            {
                if (_resolutionBox.SelectedIndex >= 0 && _resolutionBox.SelectedIndex < _s6ResBox.Items.Count && _s6ResBox.SelectedIndex != _resolutionBox.SelectedIndex)
                    _s6ResBox.SelectedIndex = _resolutionBox.SelectedIndex;
            };
            _s6ResBox.SetBounds(140, 48, 118, 24);

            _s6AnisoBtn.Font = HextechFonts.Create(7.2f, FontStyle.Bold);
            _s6AnisoBtn.Click += delegate { _s6Anisotropy = _s6Anisotropy == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6FogBtn.Font = HextechFonts.Create(7.2f, FontStyle.Bold);
            _s6FogBtn.Click += delegate { _fogEnabled = !_fogEnabled; SyncGamingConfigButtons(); };
            _s6TronBtn.Font = HextechFonts.Create(7.2f, FontStyle.Bold);
            _s6TronBtn.Click += delegate { _s6TronEffects = _s6TronEffects == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6WideBtn.Font = HextechFonts.Create(7.2f, FontStyle.Bold);
            _s6WideBtn.Click += delegate { _s6WideScreenMode = _s6WideScreenMode == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6SkyBoxBtn.Font = HextechFonts.Create(7.2f, FontStyle.Bold);
            _s6SkyBoxBtn.Click += delegate { _s6SkyBox = _s6SkyBox == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6DayNightBtn.Font = HextechFonts.Create(7.2f, FontStyle.Bold);
            _s6DayNightBtn.Click += delegate { _s6DayNight = _s6DayNight == 1 ? 0 : 1; SyncGamingConfigButtons(); };

            _settingsS6GfxCard.Controls.AddRange(new Control[] {
                s6GfxHead, _s6MaxAnisoBtn, _s6IfaceLabel, _s6CustomIfaceBox, _s6ResLabel, _s6ResBox,
                _s6AnisoBtn, _s6FogBtn, _s6TronBtn, _s6WideBtn, _s6SkyBoxBtn, _s6DayNightBtn
            });

            // S6 Right Card: [AntiLag] & [Options]/[Discord]
            _settingsS6AntiLagCard.SetBounds(296, 130, 270, 144);
            _settingsS6AntiLagCard.BackColor = Color.Transparent;
            _settingsS6AntiLagCard.Visible = false;
            _settingsS6AntiLagCard.Paint += (s, e) =>
            {
                DrawTransparentCastleBackdrop(e.Graphics, _settingsS6AntiLagCard, 24);
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle fr = new Rectangle(0, 0, _settingsS6AntiLagCard.Width - 1, _settingsS6AntiLagCard.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(fr, 12))
                using (var bg = new SolidBrush(Color.FromArgb(132, 14, 19, 32)))
                    e.Graphics.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(e.Graphics, _settingsS6AntiLagCard.ClientRectangle, 12, HextechColors.MaterialOutlineVariant, 1.0f);
            };
            Label s6AntiHead = new Label { UseMnemonic = false, Text = "[ANTILAG] & [OPTIONS] FLAGS", Font = HextechFonts.Create(8.0f, FontStyle.Bold), ForeColor = HextechColors.GoldBright, BackColor = Color.Transparent };
            s6AntiHead.SetBounds(12, 10, 250, 18);

            _s6NoGlowBtn.Font = HextechFonts.Create(7.0f, FontStyle.Bold);
            _s6NoGlowBtn.Click += delegate { _s6NoGlow = _s6NoGlow == 1 ? 0 : 1; _glowEnabled = _s6NoGlow == 0; SyncGamingConfigButtons(); };
            _s6NoDynBtn.Font = HextechFonts.Create(7.0f, FontStyle.Bold);
            _s6NoDynBtn.Click += delegate { _s6NoDyn = _s6NoDyn == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6NoSkillBtn.Font = HextechFonts.Create(7.0f, FontStyle.Bold);
            _s6NoSkillBtn.Click += delegate { _s6NoSkill = _s6NoSkill == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6NoWingsBtn.Font = HextechFonts.Create(7.0f, FontStyle.Bold);
            _s6NoWingsBtn.Click += delegate { _s6NoWings = _s6NoWings == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6NoShadowBtn.Font = HextechFonts.Create(7.0f, FontStyle.Bold);
            _s6NoShadowBtn.Click += delegate { _s6NoShadow = _s6NoShadow == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6NoBlurBtn.Font = HextechFonts.Create(7.0f, FontStyle.Bold);
            _s6NoBlurBtn.Click += delegate { _s6NoBlur = _s6NoBlur == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6NoStaticBtn.Font = HextechFonts.Create(7.0f, FontStyle.Bold);
            _s6NoStaticBtn.Click += delegate { _s6NoStatic = _s6NoStatic == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6ReduceMemBtn.Font = HextechFonts.Create(7.0f, FontStyle.Bold);
            _s6ReduceMemBtn.Click += delegate { _s6ReduceMem = _s6ReduceMem == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6HpPlayerBtn.Font = HextechFonts.Create(7.0f, FontStyle.Bold);
            _s6HpPlayerBtn.Click += delegate { _s6HpPlayer = _s6HpPlayer == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6HpMobBtn.Font = HextechFonts.Create(7.0f, FontStyle.Bold);
            _s6HpMobBtn.Click += delegate { _s6HpMonster = _s6HpMonster == 1 ? 0 : 1; SyncGamingConfigButtons(); };
            _s6DiscordBtn.Font = HextechFonts.Create(7.0f, FontStyle.Bold);
            _s6DiscordBtn.Click += delegate { _s6DiscordPresence = _s6DiscordPresence == 1 ? 0 : 1; SyncGamingConfigButtons(); };

            _settingsS6AntiLagCard.Controls.AddRange(new Control[] {
                s6AntiHead, _s6NoGlowBtn, _s6NoDynBtn, _s6NoSkillBtn, _s6NoWingsBtn,
                _s6NoShadowBtn, _s6NoBlurBtn, _s6NoStaticBtn, _s6ReduceMemBtn,
                _s6HpPlayerBtn, _s6HpMobBtn, _s6DiscordBtn
            });

            // Bottom Strip Card: Audio & Commander ID
            _settingsAudioCard.SetBounds(16, 290, 550, 102);
            _settingsAudioCard.BackColor = Color.Transparent;
            _settingsAudioCard.Paint += (s, e) =>
            {
                DrawTransparentCastleBackdrop(e.Graphics, _settingsAudioCard, 24);
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle ar = new Rectangle(0, 0, _settingsAudioCard.Width - 1, _settingsAudioCard.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(ar, 12))
                using (var bg = new SolidBrush(Color.FromArgb(132, 14, 19, 32)))
                    e.Graphics.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(e.Graphics, _settingsAudioCard.ClientRectangle, 12, HextechColors.MaterialOutlineVariant, 1.0f);
            };

            _sfxToggleBtn.Font = HextechFonts.Create(7.8f, FontStyle.Bold);
            _sfxToggleBtn.SetBounds(12, 14, 72, 28);
            _sfxToggleBtn.Click += delegate { _sfxEnabled = !_sfxEnabled; SyncGamingConfigButtons(); };

            _musicToggleBtn.Font = HextechFonts.Create(7.8f, FontStyle.Bold);
            _musicToggleBtn.SetBounds(90, 14, 78, 28);
            _musicToggleBtn.Click += delegate { _musicEnabled = !_musicEnabled; SyncGamingConfigButtons(); };

            _volumeTrack.Minimum = 0;
            _volumeTrack.Maximum = 10;
            _volumeTrack.Value = 8;
            _volumeTrack.SetBounds(174, 14, 114, 28);
            _volumeTrack.ValueChanged += delegate { _volumeValueLabel.Text = "VOL " + _volumeTrack.Value; };

            _volumeValueLabel.UseMnemonic = false;
            _volumeValueLabel.Text = "VOL 8";
            _volumeValueLabel.Font = HextechFonts.Create(8.0f, FontStyle.Bold);
            _volumeValueLabel.ForeColor = HextechColors.MaterialBlue;
            _volumeValueLabel.BackColor = Color.Transparent;
            _volumeValueLabel.TextAlign = ContentAlignment.MiddleCenter;
            _volumeValueLabel.SetBounds(290, 19, 52, 20);

            _settingsAccountLabel.UseMnemonic = false;
            _settingsAccountLabel.Text = "Commander ID";
            _settingsAccountLabel.Font = HextechFonts.Create(7.8f);
            _settingsAccountLabel.ForeColor = HextechColors.TextMuted;
            _settingsAccountLabel.BackColor = Color.Transparent;
            _settingsAccountLabel.TextAlign = ContentAlignment.MiddleRight;
            _settingsAccountLabel.SetBounds(344, 19, 104, 20);

            _settingsAccountWrap.SetBounds(452, 14, 134, 28);
            _settingsAccountWrap.BackColor = Color.Transparent;
            _settingsAccountWrap.Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle rr = new Rectangle(0, 0, _settingsAccountWrap.Width - 1, _settingsAccountWrap.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(rr, 8))
                using (var bg = new SolidBrush(HextechColors.BgChatFeed))
                    e.Graphics.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(e.Graphics, _settingsAccountWrap.ClientRectangle, 8, _accountIdBox.Focused ? HextechColors.MaterialBlue : HextechColors.MaterialOutlineVariant, _accountIdBox.Focused ? 1.5f : 1.0f);
            };
            _accountIdBox.AccessibleName = "Commander Account ID";
            _accountIdBox.BackColor = HextechColors.BgChatFeed;
            _accountIdBox.ForeColor = HextechColors.GoldBright;
            _accountIdBox.BorderStyle = BorderStyle.None;
            _accountIdBox.Font = HextechFonts.Create(8.5f);
            _accountIdBox.MaxLength = 24;
            _accountIdBox.Text = _playerName;
            _accountIdBox.SetBounds(8, 5, 118, 20);
            _accountIdBox.GotFocus += delegate { _settingsAccountWrap.Invalidate(); };
            _accountIdBox.LostFocus += delegate { _settingsAccountWrap.Invalidate(); };
            _accountIdBox.TextChanged += delegate
            {
                string val = _accountIdBox.Text.Trim();
                _playerName = string.IsNullOrEmpty(val) ? "DARK_KNIGHT_99" : val;
                _profileNameLabel.Text = _playerName;
                if (!_chatAuthorBox.Focused) _chatAuthorBox.Text = _playerName;
            };
            _settingsAccountWrap.Controls.Add(_accountIdBox);

            _installPathLabel.UseMnemonic = false;
            _installPathLabel.Font = HextechFonts.Create(7.8f);
            _installPathLabel.ForeColor = HextechColors.CyanAccent;
            _installPathLabel.BackColor = Color.Transparent;
            _installPathLabel.AutoEllipsis = true;
            _installPathLabel.SetBounds(12, 48, 526, 46);

            _settingsAudioCard.Controls.AddRange(new Control[] {
                _sfxToggleBtn, _musicToggleBtn, _volumeTrack, _volumeValueLabel, _settingsAccountLabel, _settingsAccountWrap, _installPathLabel
            });

            _settingsRawFrame.SetBounds(16, 58, 550, 320);
            _settingsRawFrame.BackColor = Color.Transparent;
            _settingsRawFrame.Padding = new Padding(10);
            _settingsRawFrame.Visible = false;
            _settingsRawFrame.Paint += (s, e) =>
            {
                DrawTransparentCastleBackdrop(e.Graphics, _settingsRawFrame, 24);
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle rr = new Rectangle(0, 0, _settingsRawFrame.Width - 1, _settingsRawFrame.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(rr, 11))
                using (var bg = new SolidBrush(Color.FromArgb(148, 11, 15, 24)))
                    e.Graphics.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(e.Graphics, _settingsRawFrame.ClientRectangle, 11, HextechColors.MaterialOutlineVariant, 1.0f);
            };
            _rawConfigPreviewBox.Dock = DockStyle.Fill;
            _rawConfigPreviewBox.Multiline = true;
            _rawConfigPreviewBox.ReadOnly = true;
            _rawConfigPreviewBox.ScrollBars = ScrollBars.Vertical;
            _rawConfigPreviewBox.BackColor = HextechColors.BgChatFeed;
            _rawConfigPreviewBox.ForeColor = HextechColors.GoldBright;
            _rawConfigPreviewBox.BorderStyle = BorderStyle.None;
            _rawConfigPreviewBox.Font = HextechFonts.CreateMono(8.5f, FontStyle.Regular);
            _settingsRawFrame.Controls.Add(_rawConfigPreviewBox);

            _settingsResetButton.Text = "RESET DEFAULTS";
            _settingsResetButton.Style = HextechButtonStyle.DarkSolid;
            _settingsResetButton.Font = HextechFonts.Create(8.0f, FontStyle.Bold);
            _settingsResetButton.SetBounds(16, 400, 140, 32);
            _settingsResetButton.Click += delegate
            {
                _selectedPreset = 2;
                _displayMode = "Windowed";
                _fpsTarget = 60;
                _glowEnabled = true;
                _chromeEnabled = true;
                _fxaaEnabled = true;
                _fogEnabled = true;
                _sfxEnabled = true;
                _musicEnabled = true;
                _s6CustomInterface = 6;
                if (_s6CustomIfaceBox.Items.Count > 6) _s6CustomIfaceBox.SelectedIndex = 6;
                _s6Anisotropy = 1;
                _s6MaxAnisotropy = 16;
                _s6TronEffects = 1;
                _s6WideScreenMode = 1;
                _s6SkyBox = 0;
                _s6DayNight = 0;
                _s6NoGlow = 0;
                _s6NoStatic = 0;
                _s6NoDyn = 0;
                _s6NoSkill = 0;
                _s6NoWings = 0;
                _s6NoShadow = 1;
                _s6NoBlur = 1;
                _s6ReduceMem = 1;
                _s6HpPlayer = 1;
                _s6HpMonster = 1;
                _s6DiscordPresence = 1;
                _volumeTrack.Value = 8;
                _resolutionBox.SelectedIndex = 6;
                _languageBox.SelectedIndex = 0;
                _settingsFeedbackLabel.ForeColor = HextechColors.MaterialBlue;
                _settingsFeedbackLabel.Text = "Defaults restored";
                SyncGamingConfigButtons();
            };

            _settingsFeedbackLabel.UseMnemonic = false;
            _settingsFeedbackLabel.Font = HextechFonts.Create(8.0f, FontStyle.Bold);
            _settingsFeedbackLabel.ForeColor = HextechColors.EmeraldOnline;
            _settingsFeedbackLabel.BackColor = Color.Transparent;
            _settingsFeedbackLabel.TextAlign = ContentAlignment.MiddleRight;
            _settingsFeedbackLabel.AutoEllipsis = true;
            _settingsFeedbackLabel.SetBounds(162, 406, 174, 20);

            _settingsBackHomeButton.Text = "BACK";
            _settingsBackHomeButton.Style = HextechButtonStyle.DarkSolid;
            _settingsBackHomeButton.Font = HextechFonts.Create(8.0f, FontStyle.Bold);
            _settingsBackHomeButton.SetBounds(328, 386, 86, 32);
            _settingsBackHomeButton.Click += delegate { SwitchModuleTab("home"); };

            _settingsBackButton.Text = "SAVE & APPLY";
            _settingsBackButton.Style = HextechButtonStyle.PlayGold;
            _settingsBackButton.Font = HextechFonts.Create(8.5f, FontStyle.Bold);
            _settingsBackButton.SetBounds(422, 386, 144, 32);
            _settingsBackButton.Click += delegate
            {
                string clientDir = ResolveEffectiveClientDir(ActiveServer);
                string mainPath = Path.Combine(clientDir, ActiveServer.ExecutableName);
                bool iniSaved = false;
                try { iniSaved = ApplyMuRegistryAndConfigIni(ActiveServer, mainPath); } catch { }
                string det;
                string fmt = DetectClientConfigFormat(ActiveServer, out det);
                if (iniSaved)
                {
                    _settingsFeedbackLabel.ForeColor = HextechColors.EmeraldOnline;
                    _settingsFeedbackLabel.Text = fmt == "settings_ini_s6" ? "Mu+Mu2 Reg & Settings.ini" : "Mu+Mu2 Reg & config.ini";
                }
                else
                {
                    _settingsFeedbackLabel.ForeColor = HextechColors.EmeraldOnline;
                    _settingsFeedbackLabel.Text = "Mu+Mu2 Reg saved (no INI)";
                }
                if (_showingRawConfigIni) _rawConfigPreviewBox.Text = BuildConfigIniSummaryText();
                RefreshServerStateUi();
            };

            _settingsModule.Controls.AddRange(new Control[] {
                hdr, _configFormatSubLabel, _browseClientDirBtn, _detectIniBtn, _configFormatBtn, _exportRegBtn, _rawConfigToggleBtn, profileHead,
                _settingsDisplayCard, _settingsFpsCard, _settingsS6GfxCard, _settingsS6AntiLagCard, _settingsAudioCard, _settingsRawFrame,
                _settingsResetButton, _settingsFeedbackLabel, _settingsBackHomeButton, _settingsBackButton
            });
            SyncGamingConfigButtons();
        }

        private void RunBrowseClientFolderDialog()
        {
            using (var fbd = new FolderBrowserDialog())
            {
                fbd.Description = "Select the folder containing " + ActiveServer.ExecutableName + " for " + ActiveServer.Name;
                string curDir = ResolveEffectiveClientDir(ActiveServer);
                if (Directory.Exists(curDir)) fbd.SelectedPath = curDir;
                if (fbd.ShowDialog(this) != DialogResult.OK || string.IsNullOrWhiteSpace(fbd.SelectedPath)) return;

                string foundDir = FindExecutableDirectory(fbd.SelectedPath, ActiveServer.ExecutableName) ?? fbd.SelectedPath;
                ActiveServer.InstallDir = foundDir;
                _installPathOverrides[ActiveServer.Id] = foundDir;
                SaveInstallPathOverrides();
                _detectedIniPathByServer.Remove(ActiveServer.Id);
                _configFormatMode = "auto";
                LoadClientIniIntoControls(ActiveServer);

                bool installed = IsClientInstalled(ActiveServer);
                _settingsFeedbackLabel.ForeColor = installed ? HextechColors.EmeraldOnline : HextechColors.GoldPrimary;
                _settingsFeedbackLabel.Text = installed ? ("Linked client: " + ActiveServer.ExecutableName) : "Client folder updated";
                if (_showingRawConfigIni) _rawConfigPreviewBox.Text = BuildConfigIniSummaryText();
                RefreshServerStateUi();
            }
        }

        private void RunDetectIniFileDialog()
        {
            using (var ofd = new OpenFileDialog())
            {
                ofd.Title = "Select MU Online Client config.ini or Settings.ini";
                ofd.Filter = "Client INI Files (*.ini;*.txt)|*.ini;*.txt|All Files (*.*)|*.*";
                string curDir = ResolveEffectiveClientDir(ActiveServer);
                if (Directory.Exists(curDir)) ofd.InitialDirectory = curDir;
                if (ofd.ShowDialog(this) != DialogResult.OK) return;
                try
                {
                    string txt = File.ReadAllText(ofd.FileName);
                    string det;
                    string schema = DetectIniSchemaFromText(txt, out det);
                    string lowerName = Path.GetFileName(ofd.FileName).ToLowerInvariant();
                    if (schema == "unknown")
                    {
                        if (lowerName == "settings.ini" || lowerName.Contains("settings")) schema = "settings_ini_s6";
                        else if (lowerName == "config.ini" || lowerName.Contains("config")) schema = "config_ini_v4";
                    }
                    if (schema == "settings_ini_s6")
                    {
                        _detectedIniPathByServer[ActiveServer.Id] = ofd.FileName;
                        _configFormatMode = "auto";
                        LoadClientIniTextIntoControls(txt, schema);
                        _settingsFeedbackLabel.ForeColor = HextechColors.EmeraldOnline;
                        _settingsFeedbackLabel.Text = "Detected S6 Settings.ini";
                    }
                    else if (schema == "config_ini_v4")
                    {
                        _detectedIniPathByServer[ActiveServer.Id] = ofd.FileName;
                        _configFormatMode = "auto";
                        LoadClientIniTextIntoControls(txt, schema);
                        _settingsFeedbackLabel.ForeColor = HextechColors.EmeraldOnline;
                        _settingsFeedbackLabel.Text = "Detected v4 config.ini";
                    }
                    else
                    {
                        _settingsFeedbackLabel.ForeColor = HextechColors.RedAlert;
                        _settingsFeedbackLabel.Text = "Unknown INI schema";
                    }
                    if (_showingRawConfigIni) _rawConfigPreviewBox.Text = txt;
                    SyncGamingConfigButtons();
                }
                catch (Exception ex)
                {
                    _settingsFeedbackLabel.ForeColor = HextechColors.RedAlert;
                    _settingsFeedbackLabel.Text = "Read error: " + ex.Message;
                }
            }
        }

        private void SyncGamingConfigButtons()
        {
            string det;
            bool isS6 = DetectClientConfigFormat(ActiveServer, out det) == "settings_ini_s6";
            bool showCards = !_showingRawConfigIni;
            _settingsDisplayCard.Visible = showCards && !isS6;
            _settingsFpsCard.Visible = showCards && !isS6;
            _settingsS6GfxCard.Visible = showCards && isS6;
            _settingsS6AntiLagCard.Visible = showCards && isS6;

            for (int i = 0; i < _presetCards.Length; i++)
            {
                if (_presetCards[i] != null) _presetCards[i].Invalidate();
            }
            _modeWindowedBtn.Style = _displayMode == "Windowed" ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _modeBorderlessBtn.Style = _displayMode == "Borderless" ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _modeFullBtn.Style = _displayMode == "Fullscreen" ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;

            _fps60Btn.Style = _fpsTarget == 60 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _fps120Btn.Style = _fpsTarget == 120 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _fps144Btn.Style = _fpsTarget == 144 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _fpsMaxBtn.Style = _fpsTarget == 0 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;

            _shaderGlowBtn.Text = "Item Glow: " + (_glowEnabled ? "ON" : "OFF");
            _shaderGlowBtn.Style = _glowEnabled ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _shaderChromeBtn.Text = "Chrome: " + (_chromeEnabled ? "ON" : "OFF");
            _shaderChromeBtn.Style = _chromeEnabled ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _shaderFxaaBtn.Text = "FXAA: " + (_fxaaEnabled ? "ON" : "OFF");
            _shaderFxaaBtn.Style = _fxaaEnabled ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _shaderFogBtn.Text = "Fog: " + (_fogEnabled ? "ON" : "OFF");
            _shaderFogBtn.Style = _fogEnabled ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;

            _s6MaxAnisoBtn.Text = "MaxAniso:" + _s6MaxAnisotropy + "x";
            _s6AnisoBtn.Text = "Aniso: " + _s6Anisotropy;
            _s6AnisoBtn.Style = _s6Anisotropy == 1 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _s6FogBtn.Text = "Fog: " + (_fogEnabled ? "1" : "0");
            _s6FogBtn.Style = _fogEnabled ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _s6TronBtn.Text = "TronFX: " + _s6TronEffects;
            _s6TronBtn.Style = _s6TronEffects == 1 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _s6WideBtn.Text = "Wide16:9: " + _s6WideScreenMode;
            _s6WideBtn.Style = _s6WideScreenMode == 1 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _s6SkyBoxBtn.Text = "SkyBox: " + _s6SkyBox;
            _s6SkyBoxBtn.Style = _s6SkyBox == 1 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _s6DayNightBtn.Text = "DayNight: " + _s6DayNight;
            _s6DayNightBtn.Style = _s6DayNight == 1 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;

            _s6NoGlowBtn.Text = "No Glow: " + _s6NoGlow;
            _s6NoGlowBtn.Style = _s6NoGlow == 1 ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _s6NoDynBtn.Text = "No DynFX: " + _s6NoDyn;
            _s6NoDynBtn.Style = _s6NoDyn == 1 ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _s6NoSkillBtn.Text = "No Skill: " + _s6NoSkill;
            _s6NoSkillBtn.Style = _s6NoSkill == 1 ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _s6NoWingsBtn.Text = "No Wings: " + _s6NoWings;
            _s6NoWingsBtn.Style = _s6NoWings == 1 ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _s6NoShadowBtn.Text = "No Shad: " + _s6NoShadow;
            _s6NoShadowBtn.Style = _s6NoShadow == 1 ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _s6NoBlurBtn.Text = "No Blur: " + _s6NoBlur;
            _s6NoBlurBtn.Style = _s6NoBlur == 1 ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _s6NoStaticBtn.Text = "No Stat: " + _s6NoStatic;
            _s6NoStaticBtn.Style = _s6NoStatic == 1 ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _s6ReduceMemBtn.Text = "RedMem: " + _s6ReduceMem;
            _s6ReduceMemBtn.Style = _s6ReduceMem == 1 ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _s6HpPlayerBtn.Text = "HP Plyr: " + _s6HpPlayer;
            _s6HpPlayerBtn.Style = _s6HpPlayer == 1 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _s6HpMobBtn.Text = "HP Mob: " + _s6HpMonster;
            _s6HpMobBtn.Style = _s6HpMonster == 1 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _s6DiscordBtn.Text = "Discord: " + _s6DiscordPresence;
            _s6DiscordBtn.Style = _s6DiscordPresence == 1 ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;

            _sfxToggleBtn.Text = "SFX: " + (_sfxEnabled ? "ON" : "OFF");
            _sfxToggleBtn.Style = _sfxEnabled ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _musicToggleBtn.Text = "Music: " + (_musicEnabled ? "ON" : "OFF");
            _musicToggleBtn.Style = _musicEnabled ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;

            RefreshServerStateUi();
        }

        private static string FindExistingIniFile(string clientDir, string targetName)
        {
            if (string.IsNullOrWhiteSpace(clientDir) || !Directory.Exists(clientDir)) return null;
            string exact = Path.Combine(clientDir, targetName);
            if (File.Exists(exact)) return exact;
            try
            {
                string[] files = Directory.GetFiles(clientDir, "*.ini");
                for (int i = 0; i < files.Length; i++)
                {
                    if (string.Equals(Path.GetFileName(files[i]), targetName, StringComparison.OrdinalIgnoreCase))
                        return files[i];
                }
            }
            catch { }
            return null;
        }

        private static string DetectIniSchemaFromText(string iniText, out string detail)
        {
            string lower = (iniText ?? "").ToLowerInvariant();
            bool hasAntiLag = lower.Contains("[antilag]");
            bool hasOther = lower.Contains("[other]") || lower.Contains("custominterface");
            bool hasConfiguracion = lower.Contains("[configuracion]");
            bool hasAutoLogin = lower.Contains("[autologin]");
            bool hasTronOrAniso = lower.Contains("troneffects") || lower.Contains("maxanisotropy");
            bool hasCEffect = lower.Contains("[ceffect]");
            bool hasCfgVer = lower.Contains("configversion=");
            bool hasGfxPreset = lower.Contains("graphicspreset=");
            if (hasAntiLag || hasOther || hasConfiguracion || hasAutoLogin || hasTronOrAniso)
            {
                detail = "Settings.ini \\u00b7 S6 Custom / AntiLag";
                return "settings_ini_s6";
            }
            if (hasCEffect || hasCfgVer || hasGfxPreset)
            {
                detail = "config.ini \\u00b7 ConfigVersion v4 (CEffect)";
                return "config_ini_v4";
            }
            detail = "Unknown";
            return "unknown";
        }

        private string ResolveClientIniTarget(ServerProfileEntry srv, out string detail, out string targetPath)
        {
            targetPath = null;
            if (srv == null)
            {
                detail = "config.ini \\u00b7 Client v4";
                return "config_ini_v4";
            }

            string clientDir = ResolveEffectiveClientDir(srv);
            string settingsPath = FindExistingIniFile(clientDir, "Settings.ini");
            string rootCfgPath = FindExistingIniFile(clientDir, "config.ini");
            bool s6Hint = (srv.ShortCode ?? "").ToUpperInvariant().Contains("S6")
                || (srv.Season ?? "").ToUpperInvariant().Contains("SEASON 6");

            if (_configFormatMode == "settings_ini_s6")
            {
                targetPath = settingsPath ?? rootCfgPath;
                detail = "Settings.ini \\u00b7 S6 Custom / AntiLag (Manual)";
                return "settings_ini_s6";
            }
            if (_configFormatMode == "config_ini_v4")
            {
                targetPath = rootCfgPath ?? settingsPath;
                detail = "config.ini \\u00b7 ConfigVersion v4 (Manual)";
                return "config_ini_v4";
            }

            string pickedPath;
            if (_detectedIniPathByServer.TryGetValue(srv.Id, out pickedPath) && !string.IsNullOrWhiteSpace(pickedPath) && File.Exists(pickedPath))
            {
                try
                {
                    string pickedTxt = File.ReadAllText(pickedPath);
                    string pickedDet;
                    string pickedSchema = DetectIniSchemaFromText(pickedTxt, out pickedDet);
                    if (pickedSchema == "unknown")
                    {
                        pickedSchema = Path.GetFileName(pickedPath).Equals("Settings.ini", StringComparison.OrdinalIgnoreCase)
                            ? "settings_ini_s6"
                            : "config_ini_v4";
                        pickedDet = pickedSchema == "settings_ini_s6"
                            ? "Settings.ini \\u00b7 S6 Custom / AntiLag"
                            : "config.ini \\u00b7 ConfigVersion v4";
                    }
                    targetPath = pickedPath;
                    detail = pickedDet + " (Auto)";
                    return pickedSchema;
                }
                catch { }
            }

            if (settingsPath != null && rootCfgPath != null)
            {
                bool useSettingsFirst = s6Hint;
                try
                {
                    if (!useSettingsFirst && File.GetLastWriteTimeUtc(settingsPath) > File.GetLastWriteTimeUtc(rootCfgPath))
                        useSettingsFirst = true;
                }
                catch { }

                string chosen = useSettingsFirst ? settingsPath : rootCfgPath;
                try
                {
                    string txt = File.ReadAllText(chosen);
                    string schemaDet;
                    string schema = DetectIniSchemaFromText(txt, out schemaDet);
                    if (schema == "unknown")
                    {
                        schema = useSettingsFirst ? "settings_ini_s6" : "config_ini_v4";
                        schemaDet = useSettingsFirst ? "Settings.ini \\u00b7 S6 Custom / AntiLag" : "config.ini \\u00b7 ConfigVersion v4";
                    }
                    targetPath = chosen;
                    detail = schemaDet + " (Auto)";
                    return schema;
                }
                catch { }
            }

            if (settingsPath != null)
            {
                targetPath = settingsPath;
                try
                {
                    string txt = File.ReadAllText(settingsPath);
                    string schemaDet;
                    string schema = DetectIniSchemaFromText(txt, out schemaDet);
                    if (schema == "config_ini_v4")
                    {
                        detail = "Settings.ini \\u00b7 v4 Schema (Auto)";
                        return "config_ini_v4";
                    }
                }
                catch { }
                detail = "Settings.ini \\u00b7 S6 Custom / AntiLag (Auto)";
                return "settings_ini_s6";
            }

            if (rootCfgPath != null)
            {
                targetPath = rootCfgPath;
                try
                {
                    string txt = File.ReadAllText(rootCfgPath);
                    string schemaDet;
                    string schema = DetectIniSchemaFromText(txt, out schemaDet);
                    if (schema == "settings_ini_s6")
                    {
                        detail = "config.ini \\u00b7 S6 AntiLag Schema (Auto)";
                        return "settings_ini_s6";
                    }
                }
                catch { }
                detail = "config.ini \\u00b7 ConfigVersion v4 (Auto)";
                return "config_ini_v4";
            }

            if (s6Hint)
            {
                detail = "Settings.ini \\u00b7 Client S6 Schema (Not Yet Found)";
                return "settings_ini_s6";
            }
            detail = "config.ini \\u00b7 Client v4 Schema (Not Yet Found)";
            return "config_ini_v4";
        }

        private string DetectClientConfigFormat(ServerProfileEntry srv, out string detail)
        {
            string unusedPath;
            return ResolveClientIniTarget(srv, out detail, out unusedPath);
        }

        private void LoadClientIniIntoControls(ServerProfileEntry srv)
        {
            if (srv == null) return;
            string det;
            string targetPath;
            string fmt = ResolveClientIniTarget(srv, out det, out targetPath);
            if (string.IsNullOrEmpty(targetPath) || !File.Exists(targetPath)) return;
            try
            {
                string txt = File.ReadAllText(targetPath);
                string schemaDetail;
                string schema = DetectIniSchemaFromText(txt, out schemaDetail);
                if (schema == "unknown") schema = fmt;
                LoadClientIniTextIntoControls(txt, schema);
                SyncGamingConfigButtons();
            }
            catch { }
        }

        private void LoadClientIniTextIntoControls(string iniText, string schema)
        {
            if (string.IsNullOrWhiteSpace(iniText)) return;
            string[] lines = iniText.Split(new string[] { "\\r\\n", "\\n" }, StringSplitOptions.None);
            string sec = "";
            bool hasStaticDisable = false;
            bool hasDynDisable = false;
            bool hasReduceMem = false;
            for (int i = 0; i < lines.Length; i++)
            {
                string t = lines[i].Trim();
                if (t.Length == 0 || t.StartsWith(";") || t.StartsWith("#")) continue;
                if (t.StartsWith("[") && t.EndsWith("]"))
                {
                    sec = t.ToLowerInvariant();
                    continue;
                }
                int eq = t.IndexOf('=');
                if (eq <= 0) continue;
                string k = t.Substring(0, eq).Trim().ToLowerInvariant();
                string rawVal = t.Substring(eq + 1);
                int semi = rawVal.IndexOf(';');
                if (semi >= 0) rawVal = rawVal.Substring(0, semi);
                string v = rawVal.Trim().Trim('"');
                int numVal;
                bool isNum = int.TryParse(v, out numVal);

                if (schema == "settings_ini_s6")
                {
                    if (sec == "[antilag]" && isNum)
                    {
                        if (k == "disablegloweffect") { _s6NoGlow = numVal == 1 ? 1 : 0; _glowEnabled = _s6NoGlow == 0; }
                        else if (k == "disablestaticeffect") { _s6NoStatic = numVal == 1 ? 1 : 0; hasStaticDisable = numVal == 1; }
                        else if (k == "disabledynamiceffect") { _s6NoDyn = numVal == 1 ? 1 : 0; hasDynDisable = numVal == 1; }
                        else if (k == "disableskilleffect") _s6NoSkill = numVal == 1 ? 1 : 0;
                        else if (k == "disablewings") _s6NoWings = numVal == 1 ? 1 : 0;
                        else if (k == "disableshadow") _s6NoShadow = numVal == 1 ? 1 : 0;
                        else if (k == "disableblur") _s6NoBlur = numVal == 1 ? 1 : 0;
                        else if (k == "reducememory") { _s6ReduceMem = numVal == 1 ? 1 : 0; hasReduceMem = numVal == 1; }
                    }
                    else if (sec == "[graphics]" && isNum)
                    {
                        if (k == "fog") _fogEnabled = numVal == 1;
                        else if (k == "anisotropy") _s6Anisotropy = numVal == 1 ? 1 : 0;
                        else if (k == "maxanisotropy") _s6MaxAnisotropy = Math.Max(1, Math.Min(32, numVal));
                        else if (k == "troneffects") _s6TronEffects = numVal == 1 ? 1 : 0;
                    }
                    else if (sec == "[other]" && isNum)
                    {
                        if (k == "custominterface")
                        {
                            _s6CustomInterface = Math.Max(0, Math.Min(6, numVal));
                            if (_s6CustomInterface >= 0 && _s6CustomInterface < _s6CustomIfaceBox.Items.Count)
                                _s6CustomIfaceBox.SelectedIndex = _s6CustomInterface;
                        }
                        else if (k == "widescreenmode") _s6WideScreenMode = numVal == 1 ? 1 : 0;
                    }
                    else if (sec == "[configuracion]" && isNum)
                    {
                        if (k == "skybox") _s6SkyBox = numVal == 1 ? 1 : 0;
                        else if (k == "daynight") _s6DayNight = numVal == 1 ? 1 : 0;
                    }
                    else if (sec == "[options]" && isNum)
                    {
                        if (k == "healthbarplayer") _s6HpPlayer = numVal == 1 ? 1 : 0;
                        else if (k == "healthbarmonster") _s6HpMonster = numVal == 1 ? 1 : 0;
                    }
                    else if (sec == "[discord]" && isNum)
                    {
                        if (k == "discordshowpresence") _s6DiscordPresence = numVal == 1 ? 1 : 0;
                    }
                    else if (sec == "[autologin]" && k == "user" && !string.IsNullOrWhiteSpace(v))
                    {
                        _accountIdBox.Text = v.Length > 14 ? v.Substring(0, 14) : v;
                    }
                }
                else
                {
                    if (sec == "[graphics]" && isNum)
                    {
                        if (k == "graphicspreset") _selectedPreset = Math.Max(0, Math.Min(3, numVal));
                        else if (k == "borderless") _displayMode = numVal == 1 ? "Borderless" : "Windowed";
                        else if (k == "fpstarget") _fpsTarget = numVal;
                        else if (k == "glowenabled") _glowEnabled = numVal == 1;
                        else if (k == "chromeenabled") _chromeEnabled = numVal == 1;
                        else if (k == "fxaaenabled") _fxaaEnabled = numVal == 1;
                        else if (k == "fogenabled") _fogEnabled = numVal == 1;
                    }
                    else if (sec == "[language]" && k == "code")
                    {
                        for (int li = 0; li < _languageBox.Items.Count; li++)
                        {
                            if (string.Equals(Convert.ToString(_languageBox.Items[li]), v, StringComparison.OrdinalIgnoreCase))
                            {
                                _languageBox.SelectedIndex = li;
                                break;
                            }
                        }
                    }
                }
            }
            if (schema == "settings_ini_s6")
            {
                if (hasStaticDisable) _selectedPreset = 0;
                else if (hasDynDisable) _selectedPreset = 1;
                else if (hasReduceMem) _selectedPreset = 2;
                else _selectedPreset = 3;
            }
        }

        private string BuildConfigIniSummaryText()
        {
            string det;
            string targetPath;
            ResolveClientIniTarget(ActiveServer, out det, out targetPath);
            if (!string.IsNullOrEmpty(targetPath) && File.Exists(targetPath))
            {
                try { return File.ReadAllText(targetPath); } catch { }
            }
            string clientDir = ResolveEffectiveClientDir(ActiveServer);
            return "// config.ini / Settings.ini is already provided by your MU client." + Environment.NewLine
                + "// Not found in: " + clientDir + Environment.NewLine
                + "// Click FOLDER... or DETECT .INI to point the launcher to your client.";
        }

        private void BuildBottomDock()
        {
            _bottomDock.SetBounds(1, 523, 582, 78);
            _bottomDock.BackColor = Color.Transparent;
            _bottomDock.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                DrawTransparentCastleBackdrop(g, _bottomDock, 24);
                using (var bg = new SolidBrush(Color.FromArgb(156, 10, 13, 20)))
                    g.FillRectangle(bg, _bottomDock.ClientRectangle);
                HextechColors.DrawMaterialLine(g, 0, 0, _bottomDock.Width, 0, HextechColors.MaterialOutlineSubtle, 1.0f);

                // Module 1 Pod Frame: Launch CTA + Readiness Progress
                int podH = 58;
                int podY = (_bottomDock.Height - podH) / 2;
                int launchRight = Math.Max(310, _progressBar.Right + 10);
                Rectangle launchPod = new Rectangle(12, podY, launchRight - 12, podH);
                using (var lp = HextechColors.MakeRoundedRectPath(launchPod, 11))
                using (var lbg = new SolidBrush(Color.FromArgb(172, 13, 19, 32)))
                    g.FillPath(lbg, lp);
                HextechColors.DrawMaterialBorder(g, launchPod, 11, Color.FromArgb(56, 142, 144, 153), 1.0f);

                // Server name + shortCode subline inside Launch Pod
                Rectangle subRect = new Rectangle(_progressBar.Left, _progressBar.Bottom + 3, _progressBar.Width, 14);
                using (var fSub = HextechFonts.Create(6.8f))
                using (var fCode = HextechFonts.Create(6.8f, FontStyle.Bold))
                {
                    string srvCode = (ActiveServer.ShortCode ?? "").ToUpperInvariant();
                    Size codeSz = TextRenderer.MeasureText(g, srvCode, fCode, new Size(72, 14), TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                    TextRenderer.DrawText(g, ActiveServer.Name, fSub, new Rectangle(subRect.X, subRect.Y, Math.Max(40, subRect.Width - codeSz.Width - 6), 14), Color.FromArgb(142, 148, 162), TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                    TextRenderer.DrawText(g, srvCode, fCode, new Rectangle(subRect.Right - codeSz.Width - 2, subRect.Y, codeSz.Width + 2, 14), HextechColors.TextMuted, TextFormatFlags.Right | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                }

                // Module 2 Pod Frame: Segmented Portal + Launcher Modules
                int navLeft = _dockRegisterButton.Left - 6;
                int navRight = _dockChatButton.Right + 6;
                if (navRight > navLeft + 40)
                {
                    Rectangle navPod = new Rectangle(navLeft, podY, navRight - navLeft, podH);
                    using (var np = HextechColors.MakeRoundedRectPath(navPod, 11))
                    using (var nbg = new SolidBrush(Color.FromArgb(158, 13, 19, 32)))
                        g.FillPath(nbg, np);
                    HextechColors.DrawMaterialBorder(g, navPod, 11, Color.FromArgb(52, 142, 144, 153), 1.0f);

                    int divX = (_dockRankingsButton.Right + _dockNotesButton.Left) / 2;
                    using (var dPen = new Pen(Color.FromArgb(38, 255, 255, 255), 1.0f))
                        g.DrawLine(dPen, divX, podY + 12, divX, podY + podH - 12);
                }
            };

            _playButton.Text = "PLAY";
            _playButton.Font = HextechFonts.Create(10.5f, FontStyle.Bold);
            _playButton.AccessibleName = "Play Selected Server";
            _playButton.AccessibleDescription = "Verifies main.exe pre-flight requirements and launches the selected MuOnline server.";
            _playButton.SetBounds(18, 18, 162, 42);
            _playButton.Click += async delegate
            {
                var srv = ActiveServer;
                if (_launcherUpdateAvailable)
                    await SelfUpdateLauncherAsync(null);
                else if (!IsClientInstalled(srv))
                    await InstallZipClientAsync(srv);
                else if ((_pendingUpdateCounts.ContainsKey(srv.Id) ? _pendingUpdateCounts[srv.Id] : 0) > 0)
                    await RunAutoUpdateAsync(srv);
                else
                    await CheckAndPlayAsync(srv);
            };

            _dockRegisterButton.Glyph = HextechGlyphKind.Register;
            _dockRegisterButton.Text = "Register";
            _dockRegisterButton.AccessibleName = "Register Account";
            _dockRegisterButton.SetBounds(398, 17, 72, 44);
            _dockRegisterButton.Click += delegate
            {
                OpenExternalUrl(ResolveConfiguredUrl(ActiveServer.RegisterUrl, ActiveServer.WebsiteUrl, "/register"));
            };

            _dockStoreButton.Glyph = HextechGlyphKind.Store;
            _dockStoreButton.Text = "Store";
            _dockStoreButton.AccessibleName = "Open Web Store";
            _dockStoreButton.SetBounds(474, 17, 72, 44);
            _dockStoreButton.Click += delegate
            {
                OpenExternalUrl(ResolveConfiguredUrl(ActiveServer.StoreUrl, ActiveServer.WebsiteUrl, "/store"));
            };

            _dockRankingsButton.Glyph = HextechGlyphKind.Rankings;
            _dockRankingsButton.Text = "Rankings";
            _dockRankingsButton.AccessibleName = "View Rankings";
            _dockRankingsButton.SetBounds(550, 17, 72, 44);
            _dockRankingsButton.Click += delegate
            {
                OpenExternalUrl(ResolveConfiguredUrl(ActiveServer.RankingsUrl, ActiveServer.WebsiteUrl, "/rankings"));
            };

            _statusLabel.UseMnemonic = false;
            _statusLabel.Font = HextechFonts.Create(7.5f, FontStyle.Bold);
            _statusLabel.ForeColor = HextechColors.GoldBright;
            _statusLabel.BackColor = Color.Transparent;
            _statusLabel.AutoEllipsis = true;
            _statusLabel.SetBounds(188, 17, 152, 17);

            _progressPctLabel.UseMnemonic = false;
            _progressPctLabel.Font = HextechFonts.Create(7.5f, FontStyle.Bold);
            _progressPctLabel.ForeColor = HextechColors.CyanAccent;
            _progressPctLabel.BackColor = Color.Transparent;
            _progressPctLabel.TextAlign = ContentAlignment.MiddleRight;
            _progressPctLabel.SetBounds(342, 17, 42, 17);

            _progressBar.AccessibleName = "Client Zip Installation and Update Progress";
            _progressBar.SetBounds(188, 38, 196, 6);

            _dockNotesButton.Glyph = HextechGlyphKind.Notes;
            _dockNotesButton.Text = "Notes";
            _dockNotesButton.AccessibleName = "Open Patch Notes Tab";
            _dockNotesButton.SetBounds(634, 17, 62, 44);
            _dockNotesButton.Click += delegate { _selectedNewsIndex = -1; SwitchModuleTab("news"); };

            _dockChatButton.Glyph = HextechGlyphKind.Chat;
            _dockChatButton.Text = "Chat";
            _dockChatButton.AccessibleName = "Open Game Chat Tab";
            _dockChatButton.SetBounds(700, 17, 62, 44);
            _dockChatButton.Click += async delegate { SwitchModuleTab("chat"); await LoadChatMessagesAsync(ActiveServer); };

            _dockOnlineLabel.BackColor = Color.Transparent;
            _dockOnlineLabel.SetBounds(752, 11, 166, 54);
            _dockOnlineLabel.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

                Rectangle capsule = new Rectangle(0, 0, _dockOnlineLabel.Width - 1, _dockOnlineLabel.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(capsule, 11))
                using (var bg = new SolidBrush(Color.FromArgb(172, 13, 19, 32)))
                    g.FillPath(bg, gp);
                HextechColors.DrawMaterialBorder(g, _dockOnlineLabel.ClientRectangle, 11, Color.FromArgb(56, 142, 144, 153), 1.0f);

                using (var fStat = HextechFonts.Create(8.4f, FontStyle.Bold))
                using (var fVer = HextechFonts.Create(7.0f))
                {
                    TextFormatFlags rFlags = TextFormatFlags.Right | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
                    using (var haloBr = new SolidBrush(Color.FromArgb(64, _dockOnlineColor.R, _dockOnlineColor.G, _dockOnlineColor.B)))
                        g.FillEllipse(haloBr, 10, (_dockOnlineLabel.Height - 14) / 2, 14, 14);
                    using (var dotBr = new SolidBrush(_dockOnlineColor))
                        g.FillEllipse(dotBr, 13, (_dockOnlineLabel.Height - 8) / 2, 8, 8);
                    TextRenderer.DrawText(g, _dockOnlineText, fStat, new Rectangle(26, 10, Math.Max(60, _dockOnlineLabel.Width - 38), 16), _dockOnlineColor, rFlags);
                    string verMeta = (ActiveServer.ShortCode ?? "") + " \\u00b7 v" + (ActiveServer.ClientVersion ?? "");
                    TextRenderer.DrawText(g, verMeta, fVer, new Rectangle(26, 28, Math.Max(60, _dockOnlineLabel.Width - 38), 15), Color.FromArgb(154, 160, 172), rFlags);
                }
            };

            _bottomDock.Controls.AddRange(new Control[] {
                _playButton, _dockRegisterButton, _dockStoreButton, _dockRankingsButton,
                _statusLabel, _progressPctLabel, _progressBar,
                _dockNotesButton, _dockChatButton, _dockOnlineLabel
            });
        }

        private void ApplyStageGeometry()
        {
            ApplyResponsiveLayout();
        }

        private void ApplyResponsiveLayout()
        {
            int cw = Math.Max(1000, ClientSize.Width);
            int ch = Math.Max(640, ClientSize.Height);
            bool compactRail = !_railExpanded;
            int railW = compactRail ? 64 : Math.Min(292, Math.Max(246, (int)(cw * 0.224)));
            int mainW = cw - railW - 2;
            bool narrowDock = mainW <= 980;
            int dockH = 78;
            int dockY = ch - dockH - 1;

            int fw = Math.Max(998, cw - 2);
            _windowFrameBar.SetBounds(1, 1, fw, 28);
            _closeButton.SetBounds(fw - 24, 6, 18, 16);
            _maxButton.SetBounds(fw - 44, 6, 18, 16);
            _minButton.SetBounds(fw - 64, 6, 18, 16);
            _presetMaxBtn.SetBounds(fw - 134, 4, 62, 20);
            _preset1600Btn.SetBounds(fw - 208, 4, 70, 20);
            _preset1280Btn.SetBounds(fw - 276, 4, 64, 20);
            _preset1000Btn.SetBounds(fw - 344, 4, 64, 20);
            UpdateWindowPresetButtons();

            _topBar.SetBounds(1, 29, mainW, 54);
            _syncTopButton.SetBounds(mainW - 40, 12, 30, 30);
            _optionsTopButton.SetBounds(mainW - 74, 12, 30, 30);
            _discordTopButton.SetBounds(mainW - 108, 12, 30, 30);

            _maintenanceBanner.SetBounds(1, 83, mainW, 24);
            _maintenanceBannerLabel.SetBounds(12, 4, mainW - 24, 16);

            bool maint = ActiveServer.MaintenanceMode;
            _maintenanceBanner.Visible = maint;
            int topY = maint ? 107 : 83;
            int stageH = Math.Max(300, dockY - topY - 1);

            _homeModule.SetBounds(1, topY, mainW, stageH);
            _newsModule.SetBounds(1, topY, mainW, stageH);
            _chatModule.SetBounds(1, topY, mainW, stageH);
            _settingsModule.SetBounds(1, topY, mainW, stageH);

            // Center Stage: Home & Merged Game Servers + Realms
            _homeHeaderBar.SetBounds(14, 8, mainW - 28, 28);
            int telemetryH = 64;
            _homeTelemetryBar.SetBounds(14, stageH - telemetryH - 12, mainW - 28, telemetryH);
            _homeServersContainer.SetBounds(14, 40, mainW - 28, Math.Max(160, stageH - telemetryH - 60));
            bool needsScroll = (_cfg.Servers.Count * 129) > _homeServersContainer.Height;
            int cardW = Math.Max(460, _homeServersContainer.ClientSize.Width - (needsScroll ? 20 : 2));
            int cardY = 0;
            foreach (var card in _mergedServerCards)
            {
                card.SetBounds(0, cardY, cardW, 122);
                card.Invalidate();
                cardY += 129;
            }

            // News Module
            _newsListContainer.SetBounds(14, 44, mainW - 28, stageH - 58);
            if (_activeTab == "news" && Math.Abs(_newsListContainer.ClientSize.Width - _lastNewsLayoutW) > 6)
                RebuildNewsCards();

            // Chat Module
            _chatSyncStatusLabel.SetBounds(mainW - 428, 14, 118, 24);
            _chatCountLabel.SetBounds(mainW - 304, 14, 88, 24);
            _chatDiscordLink.SetBounds(mainW - 210, 14, 196, 24);
            _chatFeedFrame.SetBounds(14, 44, mainW - 28, stageH - 128);
            _chatNoticeLabel.SetBounds(14, stageH - 78, mainW - 28, 18);
            int inputY = stageH - 56;
            _chatClassBtn.SetBounds(14, inputY, 64, 30);
            _chatChannelCombo.SetBounds(84, inputY, 96, 30);
            _chatAuthorWrap.SetBounds(186, inputY, 156, 30);
            _chatAuthorBox.SetBounds(8, 6, 140, 20);
            _chatSendButton.SetBounds(mainW - 100, inputY, 86, 30);
            int inputWrapW = Math.Max(130, mainW - 454);
            _chatInputWrap.SetBounds(348, inputY, inputWrapW, 30);
            _chatInputBox.SetBounds(8, 6, inputWrapW - 16, 20);

            // Settings Module (responsive reflow for v4 config.ini, S6 Settings.ini, audio & Commander ID)
            _settingsHeaderLabel.SetBounds(16, 10, Math.Max(220, mainW - 520), 22);
            _configFormatSubLabel.SetBounds(16, 33, Math.Max(220, mainW - 520), 18);
            _browseClientDirBtn.SetBounds(mainW - 492, 14, 78, 28);
            _detectIniBtn.SetBounds(mainW - 408, 14, 92, 28);
            _configFormatBtn.SetBounds(mainW - 310, 14, 108, 28);
            _exportRegBtn.SetBounds(mainW - 196, 14, 54, 28);
            _rawConfigToggleBtn.SetBounds(mainW - 136, 14, 120, 28);
            _settingsProfileHead.SetBounds(16, 58, 280, 18);
            int presetW = (mainW - 32 - 24) / 4;
            for (int i = 0; i < 4; i++)
            {
                if (_presetCards[i] != null) _presetCards[i].SetBounds(16 + i * (presetW + 8), 78, presetW, 48);
            }
            int halfCardW = (mainW - 44) / 2;
            int cfgCardH = 148;
            _settingsDisplayCard.SetBounds(16, 134, halfCardW, cfgCardH);
            int modeGap = 4;
            int modeBtnW = Math.Max(64, (halfCardW - 24 - modeGap * 2) / 3);
            _modeWindowedBtn.SetBounds(12, 35, modeBtnW, 28);
            _modeBorderlessBtn.SetBounds(12 + modeBtnW + modeGap, 35, modeBtnW, 28);
            _modeFullBtn.SetBounds(12 + (modeBtnW + modeGap) * 2, 35, halfCardW - 24 - (modeBtnW + modeGap) * 2, 28);
            int halfSelectW = Math.Max(80, (halfCardW - 32) / 2);
            _settingsResLabel.SetBounds(12, 71, halfSelectW, 18);
            _resolutionBox.SetBounds(12, 91, halfSelectW, 26);
            _settingsLangLabel.SetBounds(20 + halfSelectW, 71, halfSelectW, 18);
            _languageBox.SetBounds(20 + halfSelectW, 91, halfCardW - 32 - halfSelectW, 26);

            _settingsFpsCard.SetBounds(28 + halfCardW, 134, halfCardW, cfgCardH);
            int fpsGap = 4;
            int fpsBtnW = Math.Max(46, (halfCardW - 24 - fpsGap * 3) / 4);
            _fps60Btn.SetBounds(12, 35, fpsBtnW, 28);
            _fps120Btn.SetBounds(12 + fpsBtnW + fpsGap, 35, fpsBtnW, 28);
            _fps144Btn.SetBounds(12 + (fpsBtnW + fpsGap) * 2, 35, fpsBtnW, 28);
            _fpsMaxBtn.SetBounds(12 + (fpsBtnW + fpsGap) * 3, 35, halfCardW - 24 - (fpsBtnW + fpsGap) * 3, 28);
            int shaderW = Math.Max(90, (halfCardW - 30) / 2);
            _shaderGlowBtn.SetBounds(12, 72, shaderW, 28);
            _shaderChromeBtn.SetBounds(18 + shaderW, 72, halfCardW - 30 - shaderW, 28);
            _shaderFxaaBtn.SetBounds(12, 106, shaderW, 28);
            _shaderFogBtn.SetBounds(18 + shaderW, 106, halfCardW - 30 - shaderW, 28);

            _settingsS6GfxCard.SetBounds(16, 134, halfCardW, cfgCardH);
            _s6MaxAnisoBtn.SetBounds(halfCardW - 92, 7, 80, 22);
            _s6IfaceLabel.SetBounds(12, 34, halfSelectW, 17);
            _s6CustomIfaceBox.SetBounds(12, 52, halfSelectW, 24);
            _s6ResLabel.SetBounds(20 + halfSelectW, 34, halfSelectW, 17);
            _s6ResBox.SetBounds(20 + halfSelectW, 52, halfCardW - 32 - halfSelectW, 24);
            int s6C3Gap = 4;
            int s6C3W = Math.Max(68, (halfCardW - 24 - s6C3Gap * 2) / 3);
            _s6AnisoBtn.SetBounds(12, 86, s6C3W, 25);
            _s6FogBtn.SetBounds(12 + s6C3W + s6C3Gap, 86, s6C3W, 25);
            _s6TronBtn.SetBounds(12 + (s6C3W + s6C3Gap) * 2, 86, halfCardW - 24 - (s6C3W + s6C3Gap) * 2, 25);
            _s6WideBtn.SetBounds(12, 115, s6C3W, 25);
            _s6SkyBoxBtn.SetBounds(12 + s6C3W + s6C3Gap, 115, s6C3W, 25);
            _s6DayNightBtn.SetBounds(12 + (s6C3W + s6C3Gap) * 2, 115, halfCardW - 24 - (s6C3W + s6C3Gap) * 2, 25);

            _settingsS6AntiLagCard.SetBounds(28 + halfCardW, 134, halfCardW, cfgCardH);
            int alGap = 4;
            int alW = Math.Max(46, (halfCardW - 24 - alGap * 3) / 4);
            _s6NoGlowBtn.SetBounds(12, 35, alW, 28);
            _s6NoDynBtn.SetBounds(12 + alW + alGap, 35, alW, 28);
            _s6NoSkillBtn.SetBounds(12 + (alW + alGap) * 2, 35, alW, 28);
            _s6NoWingsBtn.SetBounds(12 + (alW + alGap) * 3, 35, halfCardW - 24 - (alW + alGap) * 3, 28);
            _s6NoShadowBtn.SetBounds(12, 71, alW, 28);
            _s6NoBlurBtn.SetBounds(12 + alW + alGap, 71, alW, 28);
            _s6NoStaticBtn.SetBounds(12 + (alW + alGap) * 2, 71, alW, 28);
            _s6ReduceMemBtn.SetBounds(12 + (alW + alGap) * 3, 71, halfCardW - 24 - (alW + alGap) * 3, 28);
            _s6HpPlayerBtn.SetBounds(12, 109, s6C3W, 26);
            _s6HpMobBtn.SetBounds(12 + s6C3W + s6C3Gap, 109, s6C3W, 26);
            _s6DiscordBtn.SetBounds(12 + (s6C3W + s6C3Gap) * 2, 109, halfCardW - 24 - (s6C3W + s6C3Gap) * 2, 26);

            int audioCardW = mainW - 32;
            _settingsAudioCard.SetBounds(16, 290, audioCardW, 102);
            _sfxToggleBtn.SetBounds(12, 14, 72, 28);
            _musicToggleBtn.SetBounds(90, 14, 78, 28);
            int rightAccountW = Math.Min(184, Math.Max(132, audioCardW / 5));
            int accountLabelW = 104;
            int accountLabelX = audioCardW - 12 - rightAccountW - accountLabelW - 6;
            int volValX = accountLabelX - 58;
            int trackW = Math.Max(80, volValX - 180);
            _volumeTrack.SetBounds(174, 14, trackW, 28);
            _volumeValueLabel.SetBounds(volValX, 19, 52, 20);
            _settingsAccountLabel.SetBounds(accountLabelX, 19, accountLabelW, 20);
            _settingsAccountWrap.SetBounds(audioCardW - 12 - rightAccountW, 14, rightAccountW, 28);
            _accountIdBox.SetBounds(8, 5, rightAccountW - 16, 20);
            _installPathLabel.SetBounds(12, 48, audioCardW - 24, 46);

            _settingsRawFrame.SetBounds(16, 58, mainW - 32, Math.Max(140, stageH - 120));
            int footerBtnY = Math.Max(400, stageH - 46);
            _settingsResetButton.SetBounds(16, footerBtnY, 140, 32);
            _settingsFeedbackLabel.SetBounds(162, footerBtnY + 6, Math.Max(60, mainW - 408), 20);
            _settingsBackHomeButton.SetBounds(mainW - 244, footerBtnY, 86, 32);
            _settingsBackButton.SetBounds(mainW - 150, footerBtnY, 134, 32);

            // Bottom Dock: 3-Pod Compact Modular Architecture (Launch Pod | Portal & Modules Pod | Status Capsule)
            _bottomDock.SetBounds(1, dockY, mainW, dockH);
            int dockPodY = 11;
            int playW = narrowDock ? 154 : 168;
            int progW = narrowDock ? 168 : 196;
            _playButton.SetBounds(18, 18, playW, 42);
            int progX = 18 + playW + 8;
            _statusLabel.SetBounds(progX, 17, progW - 44, 17);
            _progressPctLabel.SetBounds(progX + progW - 42, 17, 42, 17);
            _progressBar.SetBounds(progX, 38, progW, 6);

            int launchPodRight = progX + progW + 10;
            int statusPodW = narrowDock ? 146 : 164;
            int statusPodX = mainW - statusPodW - 12;
            _dockOnlineLabel.SetBounds(statusPodX, dockPodY, statusPodW, 56);

            int pTileW = narrowDock ? 68 : 76;
            int mTileW = narrowDock ? 58 : 66;
            int tileH = 44;
            int tileGap = 4;
            int divGap = 11;
            int navInnerW = (pTileW * 3) + (tileGap * 2) + divGap + (mTileW * 2) + tileGap;
            int navAreaMid = (launchPodRight + statusPodX) / 2;
            int navStartX = Math.Max(launchPodRight + 14, navAreaMid - (navInnerW / 2));
            int tileY = 17;
            _dockRegisterButton.SetBounds(navStartX, tileY, pTileW, tileH);
            _dockStoreButton.SetBounds(navStartX + pTileW + tileGap, tileY, pTileW, tileH);
            _dockRankingsButton.SetBounds(navStartX + (pTileW + tileGap) * 2, tileY, pTileW, tileH);
            int modStartX = navStartX + (pTileW * 3) + (tileGap * 2) + divGap;
            _dockNotesButton.SetBounds(modStartX, tileY, mTileW, tileH);
            _dockChatButton.SetBounds(modStartX + mTileW + tileGap, tileY, mTileW, tileH);

            // Right Sidebar Rail: starts below 28px window frame bar; defaults to 64px compact strip across all resolutions
            int railH = Math.Max(300, ch - 30);
            _serverRail.SetBounds(mainW + 2, 29, railW, railH);
            if (compactRail)
            {
                _profileAvatarBtn.SetBounds(12, 7, 40, 40);
                _compactExpandBtn.SetBounds(14, 64, 36, 32);
                _compactNewsBtn.SetBounds(14, 108, 36, 36);
                _compactChatBtn.SetBounds(14, 156, 36, 36);
                _compactPortalBtn.SetBounds(14, railH - 92, 36, 34);
                _compactDiscordBtn.SetBounds(14, railH - 50, 36, 34);
            }
            else
            {
                _profileAvatarBtn.SetBounds(11, 7, 40, 40);
                _profileNameLabel.SetBounds(56, 10, Math.Max(90, railW - 120), 18);
                _profileMetaLabel.SetBounds(56, 30, Math.Max(90, railW - 120), 16);
                _railCollapseBtn.SetBounds(railW - 54, 16, 22, 22);
                _profileEditBadge.SetBounds(railW - 28, 16, 22, 22);

                int footerH = 36;
                int bodyH = Math.Max(180, railH - 55 - footerH);
                _railScrollBody.SetBounds(1, 55, railW - 2, bodyH);

                var srv = ActiveServer;
                int newsCount = (srv.News != null && srv.News.Count > 0) ? Math.Min(3, srv.News.Count) : 1;
                int newsPanelH = (srv.News != null && srv.News.Count > 0)
                    ? (newsCount * 98 + Math.Max(0, newsCount - 1) * 8)
                    : 40;
                int totalRailContentH = 6 + 22 + 6 + 146 + 8 + newsPanelH + 8 + 54 + 6 + 54 + 10;
                bool railNeedsScroll = totalRailContentH > bodyH;
                int innerRailW = Math.Max(160, _railScrollBody.ClientSize.Width - 20 - (railNeedsScroll ? 18 : 0));

                _railSectionHead.SetBounds(10, 6, innerRailW, 22);
                _heroBanner.SetBounds(10, 32, innerRailW, 146);
                _heroReadMoreButton.SetBounds(11, 108, 104, 26);

                int newsY = 186;
                _railNewsPanel.SetBounds(10, newsY, innerRailW, newsPanelH);
                int promoY = newsY + newsPanelH + 8;
                _siegePromoCard.SetBounds(10, promoY, innerRailW, 54);
                _chatPromoCard.SetBounds(10, promoY + 60, innerRailW, 54);

                _railFooter.SetBounds(1, railH - footerH, railW - 2, footerH);
                int fwFooter = Math.Max(80, (_railFooter.Width - 26) / 2);
                _portalFooterBtn.SetBounds(10, 6, fwFooter, 24);
                _discordFooterBtn.SetBounds(16 + fwFooter, 6, fwFooter, 24);
            }

            bool showExp = !compactRail;
            _profileNameLabel.Visible = showExp;
            _profileMetaLabel.Visible = showExp;
            _profileEditBadge.Visible = showExp;
            _railCollapseBtn.Visible = showExp;
            _railScrollBody.Visible = showExp;
            _railFooter.Visible = showExp;
            _compactExpandBtn.Visible = compactRail;
            _compactNewsBtn.Visible = compactRail;
            _compactChatBtn.Visible = compactRail;
            _compactPortalBtn.Visible = compactRail;
            _compactDiscordBtn.Visible = compactRail;

            _windowFrameBar.Invalidate();
            _serverRail.Invalidate();
            _railSectionHead.Invalidate();
            _railFooter.Invalidate();
            _portalFooterBtn.Invalidate();
            _discordFooterBtn.Invalidate();
            _topBar.Invalidate();
            _bottomDock.Invalidate();
            _homeHeaderBar.Invalidate();
            _homeTelemetryBar.Invalidate();
            Invalidate(false);
        }

        private void SwitchModuleTab(string tab)
        {
            _activeTab = tab;
            _homeModule.Visible = (tab == "home");
            _newsModule.Visible = (tab == "news");
            _chatModule.Visible = (tab == "chat");
            _settingsModule.Visible = (tab == "settings");

            _homeTabButton.SelectedTab = (tab == "home");
            _newsTabButton.SelectedTab = (tab == "news");
            _chatTabButton.SelectedTab = (tab == "chat");
            _optionsTopButton.Active = (tab == "settings");

            if (tab == "news") RebuildNewsCards();
            if (tab == "home") _homeTelemetryBar.Invalidate();
            Invalidate(true);
        }

        private void UpdateSiegePromoText()
        {
            string stateLabel;
            string cd;
            string sched;
            bool live;
            ComputeCastleSiegeSummary(ActiveServer, out stateLabel, out cd, out sched, out live);
            _siegePromoCard.KickerColor = live ? HextechColors.EmeraldOnline : HextechColors.GoldPrimary;
            _siegePromoCard.Kicker = live ? cd : ("Next: " + cd);
        }

        private void AppendColoredChatLine(ChatEntry msg)
        {
            Color tagColor = HextechColors.TextMuted;
            if (string.Equals(msg.Channel, "Discord", StringComparison.OrdinalIgnoreCase)) tagColor = HextechColors.DiscordText;
            else if (string.Equals(msg.Channel, "Trade", StringComparison.OrdinalIgnoreCase)) tagColor = HextechColors.GoldPrimary;
            else if (string.Equals(msg.Channel, "Guild", StringComparison.OrdinalIgnoreCase)) tagColor = HextechColors.EmeraldOnline;

            Color authorColor = HextechColors.CyanAccent;
            if (string.Equals(msg.Role, "gm", StringComparison.OrdinalIgnoreCase)) authorColor = HextechColors.GoldPrimary;
            else if (string.Equals(msg.Role, "discord", StringComparison.OrdinalIgnoreCase)) authorColor = HextechColors.DiscordText;
            else if (string.Equals(msg.Role, "guild", StringComparison.OrdinalIgnoreCase)) authorColor = HextechColors.EmeraldOnline;

            int clsIdx = ResolveMuClassIndex(msg.CharacterClassId, msg.CharacterClass, msg.Author);
            string clsTag = MuClassTags[clsIdx];

            _chatFeedBox.SelectionStart = _chatFeedBox.TextLength;
            _chatFeedBox.SelectionColor = Color.FromArgb(107, 114, 128);
            _chatFeedBox.AppendText(msg.TimeLabel + " ");
            _chatFeedBox.SelectionColor = tagColor;
            _chatFeedBox.AppendText("[" + msg.Channel + "] ");
            _chatFeedBox.SelectionColor = HextechColors.TextMuted;
            _chatFeedBox.AppendText("[" + clsTag + "] ");
            _chatFeedBox.SelectionColor = authorColor;
            _chatFeedBox.AppendText(msg.Author + ": ");
            _chatFeedBox.SelectionColor = HextechColors.GoldBright;
            _chatFeedBox.AppendText(msg.Text + " ");
            if (string.Equals(msg.DeliveryStatus, "failed", StringComparison.OrdinalIgnoreCase))
            {
                _chatFeedBox.SelectionColor = HextechColors.RedAlert;
                _chatFeedBox.AppendText("[! LOCAL ONLY]");
            }
            else if (string.Equals(msg.DeliveryStatus, "sending", StringComparison.OrdinalIgnoreCase))
            {
                _chatFeedBox.SelectionColor = Color.FromArgb(142, 144, 153);
                _chatFeedBox.AppendText("\\u2713");
            }
            else if (msg.VerifiedByServer)
            {
                _chatFeedBox.SelectionColor = Color.FromArgb(83, 189, 235);
                _chatFeedBox.AppendText("\\u2713\\u2713");
            }
            _chatFeedBox.AppendText(Environment.NewLine);
        }

        private void OpenPlayerProfileDialog()
        {
            using (Form dlg = new Form())
            {
                dlg.AutoScaleMode = AutoScaleMode.None;
                dlg.Text = "Player Profile & Character Class Icon (Season 1 - 22)";
                dlg.FormBorderStyle = FormBorderStyle.FixedDialog;
                dlg.StartPosition = FormStartPosition.CenterParent;
                dlg.MaximizeBox = false;
                dlg.MinimizeBox = false;
                dlg.KeyPreview = true;
                dlg.BackColor = HextechColors.BgRail;
                dlg.ForeColor = HextechColors.GoldBright;
                dlg.ClientSize = new Size(648, 558);

                string draftClassId = _playerClassId;
                int hoverTileIdx = -1;

                var hdrBar = new DoubleBufferedPanel { Left = 0, Top = 0, Width = 648, Height = 54, BackColor = HextechColors.BgCard };
                hdrBar.Paint += (s, e) =>
                {
                    Graphics g = e.Graphics;
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                    using (var fH = HextechFonts.Create(9.6f, FontStyle.Bold))
                        TextRenderer.DrawText(g, "PLAYER PROFILE & CHARACTER CLASS ICON", fH, new Rectangle(18, 9, 610, 18), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.NoPrefix);
                    using (var fS = HextechFonts.Create(7.5f))
                        TextRenderer.DrawText(g, "Choose your Player Name and official MU Online class icon (Season 1 - Season 22)", fS, new Rectangle(18, 29, 610, 16), HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.NoPrefix);
                    HextechColors.DrawMaterialLine(g, 0, hdrBar.Height - 1, hdrBar.Width, hdrBar.Height - 1, HextechColors.MaterialOutlineSubtle, 1.0f);
                };

                var previewBar = new DoubleBufferedPanel();
                previewBar.SetBounds(16, 64, 616, 74);
                previewBar.BackColor = HextechColors.BgRail;

                Label nameLbl = new Label { UseMnemonic = false, Text = "PLAYER NAME (SHOWN IN PROFILE & CHAT)", Left = 276, Top = 11, Width = 324, Height = 16, ForeColor = HextechColors.TextMuted, BackColor = Color.Transparent, Font = HextechFonts.Create(7.2f, FontStyle.Bold) };
                var nameWrap = new DoubleBufferedPanel { Left = 276, Top = 30, Width = 324, Height = 30, BackColor = HextechColors.BgCard };
                TextBox nameBox = new TextBox { Text = _playerName, Left = 10, Top = 6, Width = 304, Height = 20, MaxLength = 24, BackColor = HextechColors.BgTop, ForeColor = HextechColors.GoldBright, BorderStyle = BorderStyle.None, Font = HextechFonts.Create(9.2f) };
                nameWrap.Paint += (s, e) =>
                {
                    e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                    Rectangle rr = new Rectangle(0, 0, nameWrap.Width - 1, nameWrap.Height - 1);
                    using (var gp = HextechColors.MakeRoundedRectPath(rr, 8))
                    using (var bg = new SolidBrush(HextechColors.BgTop))
                        e.Graphics.FillPath(bg, gp);
                    HextechColors.DrawMaterialBorder(e.Graphics, nameWrap.ClientRectangle, 8, nameBox.Focused ? HextechColors.MaterialBlue : HextechColors.MaterialOutlineVariant, nameBox.Focused ? 1.5f : 1.0f);
                };
                nameBox.GotFocus += delegate { nameWrap.Invalidate(); };
                nameBox.LostFocus += delegate { nameWrap.Invalidate(); };
                nameBox.TextChanged += delegate { previewBar.Invalidate(); };
                nameWrap.Controls.Add(nameBox);

                previewBar.Paint += (s, e) =>
                {
                    Graphics g = e.Graphics;
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                    Rectangle pr = new Rectangle(0, 0, previewBar.Width - 1, previewBar.Height - 1);
                    using (var gp = HextechColors.MakeRoundedRectPath(pr, 10))
                    using (var bg = new SolidBrush(HextechColors.BgCard))
                        g.FillPath(bg, gp);
                    HextechColors.DrawMaterialBorder(g, previewBar.ClientRectangle, 10, HextechColors.MaterialOutlineSubtle, 1.0f);
                    int cIdx = ResolveMuClassIndex(draftClassId, "", "");
                    Rectangle ir = new Rectangle(12, 13, 48, 48);
                    Image av = GetCircularImage("class_" + MuClassIds[cIdx] + ".jpg", 40) ?? GetCircularImage("crest.jpg", 40);
                    if (av != null) g.DrawImage(av, ir);
                    HextechColors.DrawMaterialCircleRing(g, ir, true);
                    string previewName = string.IsNullOrWhiteSpace(nameBox.Text) ? "DARK_KNIGHT_99" : nameBox.Text.Trim();
                    using (var fn = HextechFonts.Create(9.2f, FontStyle.Bold))
                        TextRenderer.DrawText(g, previewName, fn, new Rectangle(70, 12, 198, 20), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                    using (var fc = HextechFonts.Create(7.8f, FontStyle.Bold))
                        TextRenderer.DrawText(g, MuClassNames[cIdx], fc, new Rectangle(70, 32, 198, 16), HextechColors.MaterialBlue, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                    using (var fs = HextechFonts.Create(7.0f))
                        TextRenderer.DrawText(g, "[" + MuClassTags[cIdx] + "] \\u00b7 " + MuClassSeasons[cIdx], fs, new Rectangle(70, 48, 198, 15), HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                };
                previewBar.Controls.AddRange(new Control[] { nameLbl, nameWrap });

                Label gridLbl = new Label { UseMnemonic = false, Text = "AVAILABLE CHARACTER CLASS ICONS", Left = 16, Top = 148, Width = 380, Height = 18, ForeColor = HextechColors.TextMuted, Font = HextechFonts.Create(7.8f, FontStyle.Bold) };
                Label gridCountLbl = new Label { UseMnemonic = false, Text = "16 CLASSES \\u00b7 S1-S22", Left = 440, Top = 148, Width = 192, Height = 18, TextAlign = ContentAlignment.MiddleRight, ForeColor = HextechColors.MaterialBlue, Font = HextechFonts.Create(7.6f, FontStyle.Bold) };
                Label errLbl = new Label { UseMnemonic = false, Text = "", Left = 16, Top = 514, Width = 380, Height = 20, ForeColor = HextechColors.RedAlert, BackColor = Color.Transparent, Font = HextechFonts.Create(8.0f, FontStyle.Bold) };

                FlowLayoutPanel grid = new FlowLayoutPanel { Left = 16, Top = 168, Width = 616, Height = 334, AutoScroll = true, BackColor = HextechColors.BgShell, Padding = new Padding(2, 2, 0, 2) };
                HextechColors.ApplyDarkScrollbars(grid);
                var tiles = new List<DoubleBufferedPanel>();
                for (int i = 0; i < MuClassIds.Length; i++)
                {
                    int idx = i;
                    DoubleBufferedPanel tile = new DoubleBufferedPanel { Width = 142, Height = 96, Margin = new Padding(4), Cursor = Cursors.Hand, BackColor = HextechColors.BgShell };
                    tile.Tag = MuClassIds[idx];
                    tile.MouseEnter += delegate { hoverTileIdx = idx; tile.Invalidate(); };
                    tile.MouseLeave += delegate { if (hoverTileIdx == idx) hoverTileIdx = -1; tile.Invalidate(); };
                    tile.Paint += (s, ev) =>
                    {
                        Graphics g = ev.Graphics;
                        g.SmoothingMode = SmoothingMode.AntiAlias;
                        g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                        bool sel = string.Equals(draftClassId, MuClassIds[idx], StringComparison.OrdinalIgnoreCase);
                        bool hov = (hoverTileIdx == idx);
                        Rectangle br = new Rectangle(0, 0, tile.Width - 1, tile.Height - 1);
                        Color tFill = sel ? HextechColors.BgSelectedRow : (hov ? HextechColors.MaterialSurfaceHigh : HextechColors.BgCard);
                        Color tStroke = sel ? HextechColors.MaterialBlue : (hov ? HextechColors.MaterialOutline : HextechColors.MaterialOutlineSubtle);
                        using (var gp = HextechColors.MakeRoundedRectPath(br, 10))
                        using (var bg = new SolidBrush(tFill))
                            g.FillPath(bg, gp);
                        HextechColors.DrawMaterialBorder(g, tile.ClientRectangle, 10, tStroke, sel ? 1.6f : 1.0f);
                        Rectangle ir = new Rectangle((tile.Width - 46) / 2, 8, 46, 46);
                        Image av = GetCircularImage("class_" + MuClassIds[idx] + ".jpg", 40) ?? GetCircularImage("crest.jpg", 40);
                        if (av != null) g.DrawImage(av, ir);
                        HextechColors.DrawMaterialCircleRing(g, ir, sel);
                        using (var fn = HextechFonts.Create(8.0f, FontStyle.Bold))
                            TextRenderer.DrawText(g, MuClassNames[idx], fn, new Rectangle(4, 57, tile.Width - 8, 18), sel ? HextechColors.MaterialOnPrimaryContainer : HextechColors.GoldBright, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                        using (var fs = HextechFonts.Create(6.8f))
                            TextRenderer.DrawText(g, MuClassSeasons[idx], fs, new Rectangle(4, 75, tile.Width - 8, 15), HextechColors.TextMuted, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
                    };
                    tile.Click += delegate
                    {
                        draftClassId = MuClassIds[idx];
                        previewBar.Invalidate();
                        foreach (var t in tiles) t.Invalidate();
                    };
                    tiles.Add(tile);
                    grid.Controls.Add(tile);
                }

                Action commitProfile = delegate
                {
                    string cleanName = nameBox.Text.Trim();
                    if (cleanName.Length < 2)
                    {
                        errLbl.Text = "Player name must be at least 2 characters.";
                        nameBox.Focus();
                        return;
                    }
                    _playerName = cleanName;
                    _playerClassId = draftClassId;
                    _profileNameLabel.Text = _playerName;
                    _accountIdBox.Text = _playerName;
                    _chatAuthorBox.Text = _playerName;
                    SaveBrowserWindowConfig();
                    RefreshServerStateUi();
                    _profileAvatarBtn.Invalidate();
                    _chatClassBtn.Invalidate();
                    dlg.DialogResult = DialogResult.OK;
                    dlg.Close();
                };

                HextechButton cancelBtn = new HextechButton { Text = "Cancel", Style = HextechButtonStyle.DarkSolid };
                cancelBtn.SetBounds(424, 510, 94, 34);
                cancelBtn.Click += delegate { dlg.DialogResult = DialogResult.Cancel; dlg.Close(); };

                HextechButton saveBtn = new HextechButton { Text = "Save Profile", Style = HextechButtonStyle.PlayGold };
                saveBtn.SetBounds(526, 510, 106, 34);
                saveBtn.Click += delegate { commitProfile(); };

                dlg.KeyDown += (s, ke) =>
                {
                    if (ke.KeyCode == Keys.Escape) { dlg.DialogResult = DialogResult.Cancel; dlg.Close(); }
                    else if (ke.KeyCode == Keys.Enter && !nameBox.Multiline) { ke.SuppressKeyPress = true; commitProfile(); }
                };

                dlg.Controls.AddRange(new Control[] { hdrBar, previewBar, gridLbl, gridCountLbl, grid, errLbl, cancelBtn, saveBtn });
                dlg.ShowDialog(this);
            }
        }

        private string ComputeChatSignature()
        {
            var sb = new StringBuilder();
            sb.Append(_chatFilter).Append('|').Append(_cachedChat.Count).Append('|').Append(_pendingLocalChat.Count);
            foreach (var m in _cachedChat)
            {
                sb.Append('|').Append(m.Id).Append(':').Append(m.TimeLabel).Append(':').Append(m.DeliveryStatus).Append(':').Append(m.VerifiedByServer ? "1" : "0").Append(':').Append(m.Text);
            }
            foreach (var p in _pendingLocalChat)
            {
                sb.Append("|P:").Append(p.ClientMessageId).Append(':').Append(p.DeliveryStatus).Append(':').Append(p.Text);
            }
            return sb.ToString();
        }

        private void RenderFilteredChat()
        {
            RenderFilteredChat(false);
        }

        private static bool ChatEntriesMatchPending(ChatEntry confirmed, ChatEntry pending)
        {
            if (confirmed == null || pending == null) return false;
            if (!string.IsNullOrWhiteSpace(confirmed.ClientMessageId) &&
                !string.IsNullOrWhiteSpace(pending.ClientMessageId) &&
                string.Equals(confirmed.ClientMessageId.Trim(), pending.ClientMessageId.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
            return string.Equals((confirmed.Channel ?? "").Trim(), (pending.Channel ?? "").Trim(), StringComparison.OrdinalIgnoreCase)
                && string.Equals((confirmed.Author ?? "").Trim(), (pending.Author ?? "").Trim(), StringComparison.OrdinalIgnoreCase)
                && string.Equals((confirmed.Text ?? "").Trim(), (pending.Text ?? "").Trim(), StringComparison.Ordinal);
        }

        private void RenderFilteredChat(bool forceRedraw)
        {
            string sig = ComputeChatSignature();
            if (!forceRedraw && sig == _lastRenderedChatSig)
            {
                return;
            }
            _lastRenderedChatSig = sig;
            _chatFeedBox.Clear();
            var combined = new List<ChatEntry>(_cachedChat);
            foreach (var p in _pendingLocalChat)
            {
                bool alreadyConfirmed = false;
                foreach (var c in _cachedChat)
                {
                    if (ChatEntriesMatchPending(c, p)) { alreadyConfirmed = true; break; }
                }
                if (!alreadyConfirmed) combined.Add(p);
            }

            int shown = 0;
            foreach (var m in combined)
            {
                if (_chatFilter != "All" && !string.Equals(m.Channel, _chatFilter, StringComparison.OrdinalIgnoreCase))
                    continue;
                AppendColoredChatLine(m);
                shown++;
            }
            if (shown == 0)
            {
                AppendColoredChatLine(new ChatEntry {
                    TimeLabel = DateTime.Now.ToString("HH:mm"),
                    Channel = "System",
                    Role = "gm",
                    Author = ActiveServer.ShortCode,
                    Text = "No messages in " + _chatFilter + " chat yet.",
                    DeliveryStatus = "verified",
                    VerifiedByServer = true
                });
            }
            _chatFeedBox.SelectionStart = _chatFeedBox.TextLength;
            _chatFeedBox.ScrollToCaret();
            _chatCountLabel.Text = "Last " + Math.Min(combined.Count, 30) + "/30";
            _filterAllBtn.Style = _chatFilter == "All" ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _filterGlobalBtn.Style = _chatFilter == "Global" ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _filterTradeBtn.Style = _chatFilter == "Trade" ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _filterGuildBtn.Style = _chatFilter == "Guild" ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
            _filterDiscordBtn.Style = _chatFilter == "Discord" ? HextechButtonStyle.GoldOutline : HextechButtonStyle.DarkSolid;
        }

        private async Task<string> GetStringWithPhpFallbackAsync(string primaryUrl, string phpFallbackUrl)
        {
            try
            {
                var r1 = await Http.GetAsync(primaryUrl);
                if (r1.IsSuccessStatusCode) return await r1.Content.ReadAsStringAsync();
            }
            catch { }

            if (!string.IsNullOrWhiteSpace(phpFallbackUrl))
            {
                var r2 = await Http.GetAsync(phpFallbackUrl);
                r2.EnsureSuccessStatusCode();
                return await r2.Content.ReadAsStringAsync();
            }
            throw new HttpRequestException("Endpoint unavailable: " + primaryUrl);
        }

        private async Task<byte[]> GetBytesWithPhpFallbackAsync(string primaryUrl, string phpFallbackUrl)
        {
            try
            {
                var r1 = await Http.GetAsync(primaryUrl);
                if (r1.IsSuccessStatusCode) return await r1.Content.ReadAsByteArrayAsync();
            }
            catch { }

            var r2 = await Http.GetAsync(phpFallbackUrl);
            r2.EnsureSuccessStatusCode();
            return await r2.Content.ReadAsByteArrayAsync();
        }

        private async Task<HttpResponseMessage> PostWithPhpFallbackAsync(string primaryUrl, string phpFallbackUrl, string jsonPayload)
        {
            try
            {
                var r1 = await Http.PostAsync(primaryUrl, new StringContent(jsonPayload, Encoding.UTF8, "application/json"));
                if (r1.IsSuccessStatusCode) return r1;
            }
            catch { }

            return await Http.PostAsync(phpFallbackUrl, new StringContent(jsonPayload, Encoding.UTF8, "application/json"));
        }

        private static string DictStr(Dictionary<string, object> d, string key, string fallback)
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return fallback;
            return Convert.ToString(d[key]);
        }

        private static bool DictBool(Dictionary<string, object> d, string key, bool fallback)
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return fallback;
            try { return Convert.ToBoolean(d[key]); } catch { return fallback; }
        }

        private static int DictInt(Dictionary<string, object> d, string key, int fallback)
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return fallback;
            try { return Convert.ToInt32(d[key]); } catch { return fallback; }
        }

        private static long DictLong(Dictionary<string, object> d, string key, long fallback)
        {
            if (d == null || !d.ContainsKey(key) || d[key] == null) return fallback;
            try { return Convert.ToInt64(d[key]); } catch { return fallback; }
        }

        private static string FormatSizeShort(long bytes)
        {
            if (bytes < 1024) return bytes + " B";
            if (bytes < 1048576) return (bytes / 1024.0).ToString("0.0") + " KB";
            return (bytes / 1048576.0).ToString("0.00") + " MB";
        }

        private string GetInstallPathsFile()
        {
            string assetBase = LauncherIniConfig.ResolveLauncherRoot(_launcherRoot);
            return Path.Combine(assetBase, _cfg.AssetsDir, "install_paths.ini");
        }

        private void LoadInstallPathOverrides()
        {
            _installPathOverrides.Clear();
            try
            {
                string fp = GetInstallPathsFile();
                if (!File.Exists(fp)) return;
                foreach (string raw in File.ReadAllLines(fp))
                {
                    string line = raw.Trim();
                    if (line.Length == 0 || line.StartsWith(";")) continue;
                    int eq = line.IndexOf('=');
                    if (eq <= 0) continue;
                    string id = line.Substring(0, eq).Trim();
                    string dir = line.Substring(eq + 1).Trim();
                    if (!string.IsNullOrEmpty(id) && !string.IsNullOrEmpty(dir))
                        _installPathOverrides[id] = dir;
                }
            }
            catch { }
        }

        private void SaveInstallPathOverrides()
        {
            try
            {
                string fp = GetInstallPathsFile();
                Directory.CreateDirectory(Path.GetDirectoryName(fp));
                var sb = new StringBuilder();
                foreach (var kv in _installPathOverrides)
                    sb.AppendLine(kv.Key + "=" + kv.Value);
                File.WriteAllText(fp, sb.ToString(), Utf8NoBom);
            }
            catch { }
        }

        private static string FindExecutableDirectory(string rootDir, string exeName)
        {
            if (string.IsNullOrWhiteSpace(rootDir) || !Directory.Exists(rootDir)) return null;
            string target = string.IsNullOrWhiteSpace(exeName) ? "main.exe" : exeName.Trim();
            try
            {
                if (File.Exists(Path.Combine(rootDir, target))) return rootDir;
                foreach (string f in Directory.GetFiles(rootDir, "*.exe"))
                {
                    if (string.Equals(Path.GetFileName(f), target, StringComparison.OrdinalIgnoreCase))
                        return rootDir;
                }
                foreach (string sub in Directory.GetDirectories(rootDir))
                {
                    if (File.Exists(Path.Combine(sub, target))) return sub;
                    foreach (string f in Directory.GetFiles(sub, "*.exe"))
                    {
                        if (string.Equals(Path.GetFileName(f), target, StringComparison.OrdinalIgnoreCase))
                            return sub;
                    }
                    foreach (string sub2 in Directory.GetDirectories(sub))
                    {
                        if (File.Exists(Path.Combine(sub2, target))) return sub2;
                    }
                }
            }
            catch { }
            return null;
        }

        private string ReadVersionDatServerId(string dirPath)
        {
            try
            {
                string vp = Path.Combine(dirPath, _cfg.AssetsDir, "version.dat");
                if (!File.Exists(vp)) return "";
                foreach (string raw in File.ReadAllLines(vp))
                {
                    string line = raw.Trim();
                    if (line.StartsWith("ServerId=", StringComparison.OrdinalIgnoreCase))
                        return line.Substring(9).Trim();
                }
            }
            catch { }
            return "";
        }

        private string ResolveEffectiveClientDir(ServerProfileEntry srv)
        {
            if (srv == null) return _launcherRoot;
            string exeName = string.IsNullOrWhiteSpace(srv.ExecutableName) ? "main.exe" : srv.ExecutableName;

            string ov;
            if (_installPathOverrides.TryGetValue(srv.Id, out ov) && !string.IsNullOrWhiteSpace(ov))
            {
                string foundOv = FindExecutableDirectory(ov, exeName);
                if (foundOv != null) return foundOv;
                if (Directory.Exists(ov)) return ov;
            }

            if (!string.IsNullOrWhiteSpace(srv.InstallDir))
            {
                string foundCfg = FindExecutableDirectory(srv.InstallDir, exeName);
                if (foundCfg != null) return foundCfg;
            }

            string slug = new string(Array.FindAll((srv.ShortCode ?? srv.Id).ToCharArray(), c => char.IsLetterOrDigit(c)));
            string[] candidates = new string[] {
                Path.Combine(_launcherRoot, "Clients", srv.Id),
                Path.Combine(_launcherRoot, srv.Id),
                string.IsNullOrEmpty(slug) ? "" : Path.Combine(_launcherRoot, slug)
            };
            foreach (string cand in candidates)
            {
                if (string.IsNullOrEmpty(cand)) continue;
                string foundCand = FindExecutableDirectory(cand, exeName);
                if (foundCand != null) return foundCand;
            }

            string verSrvId = ReadVersionDatServerId(_launcherRoot);
            bool singleSrv = _cfg.Servers != null && _cfg.Servers.Count <= 1;
            bool isPrimary = _cfg.Servers != null && _cfg.Servers.Count > 0 && _cfg.Servers[0].Id == srv.Id;
            if (singleSrv || string.Equals(verSrvId, srv.Id, StringComparison.OrdinalIgnoreCase) || (string.IsNullOrEmpty(verSrvId) && isPrimary))
            {
                if (FindExecutableDirectory(_launcherRoot, exeName) != null)
                    return _launcherRoot;
            }

            return !string.IsNullOrWhiteSpace(srv.InstallDir)
                ? srv.InstallDir
                : Path.Combine(_launcherRoot, "Clients", srv.Id);
        }

        private bool IsClientInstalled(ServerProfileEntry srv)
        {
            if (srv == null) return false;
            string dir = ResolveEffectiveClientDir(srv);
            string exeName = string.IsNullOrWhiteSpace(srv.ExecutableName) ? "main.exe" : srv.ExecutableName;
            return FindExecutableDirectory(dir, exeName) != null;
        }

        private async Task BootstrapFromWebServerAsync()
        {
            await RefreshLiveServerStateAsync();
            await SyncLauncherAssetsFromWebServerAsync(null);
            await CheckServerPendingUpdatesAsync(ActiveServer);
            RefreshServerStateUi();
        }

        private async Task SyncLauncherAssetsFromWebServerAsync(ArrayList preloadedAssets)
        {
            if (_syncingAssets || !_webServerOnline) return;
            _syncingAssets = true;
            try
            {
                string origin = !string.IsNullOrWhiteSpace(ActiveServer.GetOriginBase()) ? ActiveServer.GetOriginBase() : _cfg.GetOriginBase();
                ArrayList assets = preloadedAssets;
                if (assets == null)
                {
                    string raw = await GetStringWithPhpFallbackAsync(origin + "/api/launcher-assets", origin + "/api.php?route=launcher_assets");
                    var dto = Json.Deserialize<Dictionary<string, object>>(raw);
                    if (dto != null && dto.ContainsKey("assets")) assets = dto["assets"] as ArrayList;
                }
                if (assets == null || assets.Count == 0) return;

                string assetBase = LauncherIniConfig.ResolveLauncherRoot(_launcherRoot);
                string assetsFolder = Path.Combine(assetBase, _cfg.AssetsDir, "assets");
                Directory.CreateDirectory(assetsFolder);

                var pending = new List<Dictionary<string, object>>();
                foreach (Dictionary<string, object> item in assets)
                {
                    string name = DictStr(item, "name", "");
                    if (string.IsNullOrWhiteSpace(name)) continue;
                    string dest = Path.Combine(assetsFolder, Path.GetFileName(name));
                    string expectedCrc = DictStr(item, "crc32", "");
                    bool missingOrChanged = !File.Exists(dest)
                        || (!string.IsNullOrEmpty(expectedCrc) && !string.Equals(Crc32Helper.ComputeFileHex(dest), expectedCrc, StringComparison.OrdinalIgnoreCase));
                    if (missingOrChanged) pending.Add(item);
                }

                if (pending.Count == 0) return;

                bool changedAny = false;
                for (int i = 0; i < pending.Count; i++)
                {
                    var item = pending[i];
                    string name = Path.GetFileName(DictStr(item, "name", ""));
                    string dest = Path.Combine(assetsFolder, name);
                    string url = DictStr(item, "url", origin + "/api/launcher-assets/" + Uri.EscapeDataString(name));
                    string phpUrl = DictStr(item, "phpUrl", origin + "/api.php?route=launcher_asset&file=" + Uri.EscapeDataString(name));
                    string itemCrc = DictStr(item, "crc32", "");
                    try
                    {
                        if (!_isBusy)
                            _statusLabel.Text = "Installing assets (" + (i + 1) + "/" + pending.Count + "): " + name;
                        byte[] bytes = await GetBytesWithPhpFallbackAsync(url, phpUrl);
                        if (bytes != null && bytes.Length > 0)
                        {
                            if (!string.IsNullOrEmpty(itemCrc))
                            {
                                string actualCrc = Crc32Helper.ComputeBytesHex(bytes);
                                if (!string.Equals(actualCrc, itemCrc, StringComparison.OrdinalIgnoreCase))
                                    continue;
                            }
                            string partDest = dest + ".part";
                            File.WriteAllBytes(partDest, bytes);
                            if (File.Exists(dest)) File.Delete(dest);
                            File.Move(partDest, dest);
                            changedAny = true;
                        }
                    }
                    catch { }
                }

                if (changedAny)
                {
                    PreloadBundledAssets();
                    ApplyLauncherWindowIcon();
                    RefreshServerStateUi();
                    Invalidate(true);
                }
            }
            catch { }
            finally
            {
                _syncingAssets = false;
            }
        }

        private void ApplyRemoteServerFields(ServerProfileEntry srv, Dictionary<string, object> remote, string originFallback)
        {
            string baseWeb = !string.IsNullOrWhiteSpace(originFallback) ? originFallback : srv.WebBaseUrl;
            if (!string.IsNullOrWhiteSpace(baseWeb)) srv.WebBaseUrl = baseWeb;

            var cfgMap = remote.ContainsKey("config") ? remote["config"] as Dictionary<string, object> : null;
            if (cfgMap != null)
            {
                srv.Name = DictStr(cfgMap, "serverName", srv.Name);
                srv.Season = DictStr(cfgMap, "seasonLabel", srv.Season);
                srv.ExpRate = DictStr(cfgMap, "expRate", srv.ExpRate);
                srv.DropRate = DictStr(cfgMap, "dropRate", srv.DropRate);
                srv.ClientVersion = DictStr(cfgMap, "clientVersion", srv.ClientVersion);
                srv.WebsiteUrl = DictStr(cfgMap, "websiteUrl", srv.WebsiteUrl);
                srv.RegisterUrl = DictStr(cfgMap, "registerUrl", srv.RegisterUrl);
                srv.StoreUrl = DictStr(cfgMap, "storeUrl", srv.StoreUrl);
                srv.RankingsUrl = DictStr(cfgMap, "rankingsUrl", srv.RankingsUrl);
                string cfgDiscord = DictStr(cfgMap, "discordUrl", "");
                if (!string.IsNullOrWhiteSpace(cfgDiscord)) srv.DiscordInvite = cfgDiscord;
                srv.MaintenanceMode = DictBool(cfgMap, "maintenanceMode", srv.MaintenanceMode);
                srv.MaintenanceMessage = DictStr(cfgMap, "maintenanceMessage", srv.MaintenanceMessage);
                srv.ConnectServerHost = DictStr(cfgMap, "connectServerHost", srv.ConnectServerHost);
                srv.ConnectServerPort = DictInt(cfgMap, "connectServerPort", srv.ConnectServerPort);
                string upd = DictStr(cfgMap, "updateBaseUrl", "");
                if (!string.IsNullOrWhiteSpace(upd)) srv.UpdateBaseUrl = upd;
                else if (!string.IsNullOrWhiteSpace(baseWeb)) srv.UpdateBaseUrl = baseWeb.TrimEnd('/') + "/api/servers/" + srv.Id + "/updates";
            }
            string shortCode = DictStr(remote, "shortCode", "");
            if (!string.IsNullOrWhiteSpace(shortCode)) srv.ShortCode = shortCode;
            string cardColor = DictStr(remote, "cardColor", "");
            if (!string.IsNullOrWhiteSpace(cardColor)) srv.CardColor = cardColor;
            string heroAsset = DictStr(remote, "heroAssetName", "");
            if (!string.IsNullOrWhiteSpace(heroAsset)) srv.HeroAssetName = heroAsset;
            // Player Settings Isolation: config.ini & Settings.ini live inside the client folder and are configured
            // solely by Launcher.exe; preserve _installPathOverrides, _playerName, _playerClassId, and browser_window.ini.
            string defDir = DictStr(remote, "defaultInstallDir", "");
            if (!string.IsNullOrWhiteSpace(defDir) && !_installPathOverrides.ContainsKey(srv.Id)) srv.InstallDir = defDir;

            var zipMap = remote.ContainsKey("fullClientZip") ? remote["fullClientZip"] as Dictionary<string, object> : null;
            if (zipMap != null)
            {
                srv.DisplayArchiveSize = DictStr(zipMap, "displayArchiveSize", srv.DisplayArchiveSize);
                srv.ClientZipName = DictStr(zipMap, "packageName", srv.ClientZipName);
                string archUrl = DictStr(zipMap, "archiveUrl", "");
                if (!string.IsNullOrWhiteSpace(archUrl)) srv.ClientZipUrl = archUrl;
                else if (!string.IsNullOrWhiteSpace(baseWeb)) srv.ClientZipUrl = baseWeb.TrimEnd('/') + "/api/servers/" + srv.Id + "/client-package.zip";
            }

            var mainMap = remote.ContainsKey("mainExe") ? remote["mainExe"] as Dictionary<string, object> : null;
            if (mainMap != null)
            {
                srv.ExecutableName = DictStr(mainMap, "executableName", srv.ExecutableName);
                srv.CliTemplate = DictStr(mainMap, "cliTemplate", srv.CliTemplate);
                srv.MutexName = DictStr(mainMap, "mutexName", srv.MutexName);
            }

            if (!string.IsNullOrWhiteSpace(baseWeb))
            {
                string trimOrigin = baseWeb.TrimEnd('/');
                srv.ManifestUrl = trimOrigin + "/api/servers/" + srv.Id + "/manifest";
                srv.HandshakeUrl = trimOrigin + "/api/servers/" + srv.Id + "/launch-handshake";
                srv.ChatUrl = trimOrigin + "/api/servers/" + srv.Id + "/chat";
            }

            var discordMap = remote.ContainsKey("discord") ? remote["discord"] as Dictionary<string, object> : null;
            if (discordMap != null)
            {
                srv.DiscordEnabled = DictBool(discordMap, "enabled", srv.DiscordEnabled);
                string dcInvite = DictStr(discordMap, "inviteUrl", "");
                if (!string.IsNullOrWhiteSpace(dcInvite)) srv.DiscordInvite = dcInvite;
                srv.DiscordChannel = DictStr(discordMap, "channelName", srv.DiscordChannel);
            }

            var realmsRaw = remote.ContainsKey("realms") ? remote["realms"] as ArrayList : null;
            if (realmsRaw != null)
            {
                srv.Realms.Clear();
                foreach (Dictionary<string, object> rr in realmsRaw)
                {
                    srv.Realms.Add(new RealmEntry {
                        Name = DictStr(rr, "name", "Realm"),
                        Type = DictStr(rr, "type", "PvP"),
                        PlayersOnline = DictInt(rr, "playersOnline", 0),
                        MaxPlayers = Math.Max(1, DictInt(rr, "maxPlayers", 400)),
                        Online = DictBool(rr, "online", true)
                    });
                }
            }
            var newsRaw = remote.ContainsKey("news") ? remote["news"] as ArrayList : null;
            if (newsRaw != null)
            {
                srv.News.Clear();
                foreach (Dictionary<string, object> nr in newsRaw)
                {
                    srv.News.Add(new NewsEntry {
                        Title = DictStr(nr, "title", ""),
                        Category = DictStr(nr, "category", "Update"),
                        Summary = DictStr(nr, "summary", ""),
                        Content = DictStr(nr, "content", ""),
                        PublishedAt = DictStr(nr, "publishedAt", "")
                    });
                }
            }
            var csMap = remote.ContainsKey("castleSiege") ? remote["castleSiege"] as Dictionary<string, object> : null;
            if (csMap != null)
            {
                srv.CastleSiegeEnabled = DictBool(csMap, "enabled", srv.CastleSiegeEnabled);
                srv.CastleSiegeCycleStartYear = DictInt(csMap, "CastleSiegeCycleStartYear", srv.CastleSiegeCycleStartYear);
                srv.CastleSiegeCycleStartMonth = DictInt(csMap, "CastleSiegeCycleStartMonth", srv.CastleSiegeCycleStartMonth);
                srv.CastleSiegeCycleStartDay = DictInt(csMap, "CastleSiegeCycleStartDay", srv.CastleSiegeCycleStartDay);
                srv.CastleSiegeSpecificState = DictInt(csMap, "CastleSiegeSpecificState", srv.CastleSiegeSpecificState);
                srv.CastleSiegeStateStartYear = DictInt(csMap, "CastleSiegeStateStartYear", srv.CastleSiegeStateStartYear);
                srv.CastleSiegeStateStartMonth = DictInt(csMap, "CastleSiegeStateStartMonth", srv.CastleSiegeStateStartMonth);
                srv.CastleSiegeStateStartDay = DictInt(csMap, "CastleSiegeStateStartDay", srv.CastleSiegeStateStartDay);
                srv.CastleSiegeStateStartHour = DictInt(csMap, "CastleSiegeStateStartHour", srv.CastleSiegeStateStartHour);
                srv.CastleSiegeStateStartMinute = DictInt(csMap, "CastleSiegeStateStartMinute", srv.CastleSiegeStateStartMinute);
                srv.CastleSiegeDurationMinutes = DictInt(csMap, "siegeDurationMinutes", srv.CastleSiegeDurationMinutes);
                srv.CastleSiegeDefaultDayOfWeek = DictInt(csMap, "defaultDayOfWeek", srv.CastleSiegeDefaultDayOfWeek);
                srv.CastleSiegeDefaultStartHour = DictInt(csMap, "defaultStartHour", srv.CastleSiegeDefaultStartHour);
                srv.CastleSiegeDefaultStartMinute = DictInt(csMap, "defaultStartMinute", srv.CastleSiegeDefaultStartMinute);
            }
        }

        private async Task ProbeConnectServerAsync(ServerProfileEntry srv)
        {
            if (srv == null || string.IsNullOrWhiteSpace(srv.ConnectServerHost))
            {
                _connectServerChecked = true;
                _connectServerOnline = false;
                _connectServerPingMs = 0;
                return;
            }
            Stopwatch csSw = Stopwatch.StartNew();
            try
            {
                using (var tcp = new TcpClient())
                {
                    Task connectTask = tcp.ConnectAsync(srv.ConnectServerHost.Trim(), Math.Max(1, srv.ConnectServerPort));
                    Task done = await Task.WhenAny(connectTask, Task.Delay(1200));
                    csSw.Stop();
                    if (done == connectTask && tcp.Connected)
                    {
                        _connectServerChecked = true;
                        _connectServerOnline = true;
                        _connectServerPingMs = Math.Max(1L, csSw.ElapsedMilliseconds);
                        return;
                    }
                }
            }
            catch { }
            _connectServerChecked = true;
            _connectServerOnline = false;
            _connectServerPingMs = 0;
        }

        private async Task RefreshLiveServerStateAsync()
        {
            Stopwatch sw = Stopwatch.StartNew();
            bool probeNeededAfterError = false;
            try
            {
                string origin = !string.IsNullOrWhiteSpace(ActiveServer.GetOriginBase()) ? ActiveServer.GetOriginBase() : _cfg.GetOriginBase();
                string raw = "";
                bool primaryConfigFailed = false;
                try
                {
                    raw = await GetStringWithPhpFallbackAsync(origin + "/api/launcher-config", origin + "/api.php?route=launcher_config");
                }
                catch
                {
                    primaryConfigFailed = true;
                }
                if (primaryConfigFailed)
                {
                    raw = await GetStringWithPhpFallbackAsync(origin + "/api/state", origin + "/api.php?route=state");
                }
                sw.Stop();

                var root = Json.Deserialize<Dictionary<string, object>>(raw);
                var list = root != null && root.ContainsKey("servers") ? root["servers"] as ArrayList : null;
                _webServerChecked = true;
                _webServerOnline = root != null && list != null;
                _webServerLatencyMs = sw.ElapsedMilliseconds;
                _webServerLastError = "";

                if (list == null)
                {
                    await ProbeConnectServerAsync(ActiveServer);
                    RefreshServerStateUi();
                    return;
                }

                string remoteNet = DictStr(root, "networkName", "");
                if (!string.IsNullOrWhiteSpace(remoteNet)) _cfg.NetworkName = remoteNet;

                string remoteIni = DictStr(root, "launcherIni", "");
                if (!string.IsNullOrWhiteSpace(remoteIni))
                {
                    try
                    {
                        string iniPath = _cfg.GetIniPath(_launcherRoot);
                        Directory.CreateDirectory(Path.GetDirectoryName(iniPath));
                        File.WriteAllText(iniPath, remoteIni, Utf8NoBom);
                    }
                    catch { }
                }

                string selectedId = ActiveServer != null ? ActiveServer.Id : "";
                var nextServers = new List<ServerProfileEntry>();
                foreach (Dictionary<string, object> remote in list)
                {
                    string id = DictStr(remote, "id", "");
                    if (string.IsNullOrWhiteSpace(id)) continue;
                    ServerProfileEntry existing = null;
                    foreach (var s in _cfg.Servers) { if (s.Id == id) { existing = s; break; } }
                    if (existing == null)
                    {
                        existing = new ServerProfileEntry {
                            Id = id,
                            WebBaseUrl = origin,
                            InstallDir = Path.Combine(_launcherRoot, "Clients", id)
                        };
                    }
                    ApplyRemoteServerFields(existing, remote, origin);
                    nextServers.Add(existing);
                }

                if (nextServers.Count > 0)
                {
                    bool listChanged = nextServers.Count != _cfg.Servers.Count;
                    if (!listChanged)
                    {
                        for (int i = 0; i < nextServers.Count; i++)
                        {
                            if (_cfg.Servers[i].Id != nextServers[i].Id) { listChanged = true; break; }
                        }
                    }
                    _cfg.Servers = nextServers;
                    int newIdx = 0;
                    for (int i = 0; i < _cfg.Servers.Count; i++)
                    {
                        if (_cfg.Servers[i].Id == selectedId) { newIdx = i; break; }
                    }
                    _activeServerIndex = newIdx;
                    if (listChanged) RebuildMergedServerCards();
                }

                var remoteAssets = root.ContainsKey("assets") ? root["assets"] as ArrayList : null;
                if (remoteAssets != null && !_syncingAssets)
                    await SyncLauncherAssetsFromWebServerAsync(remoteAssets);

                var launcherUpdateDto = root.ContainsKey("launcherUpdate") ? root["launcherUpdate"] as Dictionary<string, object> : null;
                await CheckLauncherSelfUpdateAsync(launcherUpdateDto);
                await CheckServerPendingUpdatesAsync(ActiveServer);
                await ProbeConnectServerAsync(ActiveServer);

                RefreshServerStateUi();
            }
            catch (Exception ex)
            {
                sw.Stop();
                _webServerChecked = true;
                _webServerOnline = false;
                _webServerLatencyMs = 0;
                _webServerLastError = ex.Message;
                probeNeededAfterError = true;
            }
            if (probeNeededAfterError)
            {
                await ProbeConnectServerAsync(ActiveServer);
                RefreshServerStateUi();
            }
        }

        private void ApplyChatMessagesDto(ServerProfileEntry srv, Dictionary<string, object> dto)
        {
            var list = dto != null && dto.ContainsKey("messages") ? dto["messages"] as ArrayList : null;
            _cachedChat.Clear();
            if (list != null)
            {
                foreach (Dictionary<string, object> m in list)
                {
                    DateTime dt;
                    string tsRaw = DictStr(m, "timestamp", "");
                    string timeLbl = DateTime.TryParse(tsRaw, out dt) ? dt.ToLocalTime().ToString("HH:mm") : DateTime.Now.ToString("HH:mm");
                    string msgId = DictStr(m, "id", "");
                    string cMsgId = DictStr(m, "clientMessageId", "");
                    bool isVerified = DictBool(m, "verifiedByServer", true);
                    string dStatus = DictStr(m, "deliveryStatus", isVerified ? "verified" : "sending");
                    _cachedChat.Add(new ChatEntry {
                        Id = msgId,
                        ClientMessageId = cMsgId,
                        Channel = DictStr(m, "channel", "Global"),
                        Author = DictStr(m, "author", "Player"),
                        Role = DictStr(m, "role", "player"),
                        CharacterClassId = DictStr(m, "characterClassId", ""),
                        CharacterClass = DictStr(m, "characterClass", ""),
                        Text = DictStr(m, "text", ""),
                        TimeLabel = timeLbl,
                        DeliveryStatus = dStatus,
                        VerifiedByServer = isVerified
                    });
                }
            }
            for (int p = _pendingLocalChat.Count - 1; p >= 0; p--)
            {
                var pending = _pendingLocalChat[p];
                bool matched = false;
                foreach (var confirmed in _cachedChat)
                {
                    if (ChatEntriesMatchPending(confirmed, pending)) { matched = true; break; }
                }
                if (matched) _pendingLocalChat.RemoveAt(p);
            }
            _chatSyncOnline = true;
            _chatSyncStatusLabel.ForeColor = HextechColors.EmeraldOnline;
            _chatSyncStatusLabel.Text = "LIVE 1s SYNC";
            if (!_webServerOnline)
            {
                _webServerChecked = true;
                _webServerOnline = true;
                _topBar.Invalidate();
                _dockOnlineLabel.Invalidate();
            }
            RenderFilteredChat(true);
            if (_cachedChat.Count > 0)
            {
                var last = _cachedChat[_cachedChat.Count - 1];
                srv.InitialChatSnippet = last.Author + ": " + last.Text;
                _chatPromoCard.Kicker = srv.InitialChatSnippet;
            }
        }

        private async Task LoadChatMessagesAsync(ServerProfileEntry srv)
        {
            if (string.IsNullOrWhiteSpace(srv.ChatUrl) || _loadingChat) return;
            _loadingChat = true;
            string targetId = srv.Id;
            try
            {
                string raw = await GetStringWithPhpFallbackAsync(srv.ChatUrl, srv.GetPhpRouteUrl("chat"));
                if (ActiveServer.Id != targetId) return;

                var dto = Json.Deserialize<Dictionary<string, object>>(raw);
                ApplyChatMessagesDto(srv, dto);
            }
            catch
            {
                if (ActiveServer.Id != targetId) return;
                _chatSyncOnline = false;
                _chatSyncStatusLabel.ForeColor = HextechColors.RedAlert;
                _chatSyncStatusLabel.Text = "OFFLINE \\u00b7 1s";
                if (_cachedChat.Count == 0 && _pendingLocalChat.Count == 0)
                {
                    _chatNoticeLabel.ForeColor = HextechColors.RedAlert;
                    _chatNoticeLabel.Text = "Unable to reach WebServer chat - retrying every 1s.";
                }
            }
            finally
            {
                _loadingChat = false;
            }
        }

        private async Task SendChatMessageAsync(ServerProfileEntry srv)
        {
            if (_sendingChat) return;
            string txt = _chatInputBox.Text.Trim();
            string author = _chatAuthorBox.Text.Trim();
            if (author.Length < 2)
            {
                _chatNoticeLabel.ForeColor = HextechColors.RedAlert;
                _chatNoticeLabel.Text = "Character name must be at least 2 characters.";
                return;
            }
            if (txt.Length == 0 || string.IsNullOrWhiteSpace(srv.ChatUrl)) return;
            _sendingChat = true;
            _chatSendButton.Enabled = false;
            _chatNoticeLabel.Text = "";
            string clientMsgId = "win-" + Guid.NewGuid().ToString("N").Substring(0, 10);
            int cIdx = ResolveMuClassIndex(_playerClassId, "", author);
            string ch = Convert.ToString(_chatChannelCombo.SelectedItem ?? "Global");
            var optimistic = new ChatEntry {
                Id = clientMsgId,
                ClientMessageId = clientMsgId,
                Channel = ch,
                Author = author,
                Role = "player",
                CharacterClassId = MuClassIds[cIdx],
                CharacterClass = MuClassNames[cIdx],
                Text = txt,
                TimeLabel = DateTime.Now.ToString("HH:mm"),
                DeliveryStatus = "sending",
                VerifiedByServer = false
            };
            _pendingLocalChat.Add(optimistic);
            _chatInputBox.Text = "";
            RenderFilteredChat(true);

            try
            {
                string payload = Json.Serialize(new Dictionary<string, string> {
                    { "author", author },
                    { "channel", ch },
                    { "text", txt },
                    { "characterClassId", MuClassIds[cIdx] },
                    { "characterClass", MuClassNames[cIdx] },
                    { "clientMessageId", clientMsgId }
                });
                var resp = await PostWithPhpFallbackAsync(srv.ChatUrl, srv.GetPhpRouteUrl("chat"), payload);
                string body = await resp.Content.ReadAsStringAsync();
                if (!resp.IsSuccessStatusCode)
                {
                    optimistic.DeliveryStatus = "failed";
                    optimistic.VerifiedByServer = false;
                    _chatNoticeLabel.ForeColor = HextechColors.RedAlert;
                    _chatNoticeLabel.Text = "Not delivered to WebServer (HTTP " + (int)resp.StatusCode + ") - local only.";
                    RenderFilteredChat(true);
                    return;
                }
                var dto = Json.Deserialize<Dictionary<string, object>>(body);
                if (DictBool(dto, "discordRelayed", false))
                {
                    _chatNoticeLabel.ForeColor = HextechColors.DiscordText;
                    _chatNoticeLabel.Text = "Verified on WebServer & sent to " + srv.DiscordChannel + " on Discord.";
                }
                _pendingLocalChat.Remove(optimistic);
                if (dto != null && dto.ContainsKey("messages"))
                {
                    ApplyChatMessagesDto(srv, dto);
                }
                else
                {
                    while (_loadingChat) await Task.Delay(40);
                    await LoadChatMessagesAsync(srv);
                }
            }
            catch
            {
                optimistic.DeliveryStatus = "failed";
                optimistic.VerifiedByServer = false;
                _chatNoticeLabel.ForeColor = HextechColors.RedAlert;
                _chatNoticeLabel.Text = "Unable to reach WebServer - message only visible locally.";
                RenderFilteredChat(true);
            }
            finally
            {
                _sendingChat = false;
                _chatSendButton.Enabled = true;
            }
        }

        private void RefreshServerStateUi()
        {
            var srv = ActiveServer;
            string resolvedDir = ResolveEffectiveClientDir(srv);
            if (!string.IsNullOrWhiteSpace(resolvedDir)) srv.InstallDir = resolvedDir;
            bool isInstalled = IsClientInstalled(srv);
            string[] presetNames = new string[] { "Low", "Medium", "High", "Ultra" };
            string presetWord = presetNames[Math.Max(0, Math.Min(3, _selectedPreset))];
            int clsIdx = ResolveMuClassIndex(_playerClassId, "", _playerName);

            ApplyStageGeometry();
            _maintenanceBannerLabel.Text = "MAINTENANCE: " + srv.MaintenanceMessage;
            _profileNameLabel.Text = _playerName;
            _profileMetaLabel.Text = MuClassNames[clsIdx] + " \\u00b7 " + srv.ShortCode + " \\u00b7 " + presetWord;
            string cfgDetail;
            string cfgFmt = DetectClientConfigFormat(srv, out cfgDetail);
            _configFormatSubLabel.Text = "Detected: " + cfgDetail;
            _configFormatBtn.Text = _configFormatMode == "auto" ? "FMT: AUTO" : (cfgFmt == "settings_ini_s6" ? "FMT: S6 INI" : "FMT: V4 INI");
            if (!_showingRawConfigIni) _rawConfigToggleBtn.Text = cfgFmt == "settings_ini_s6" ? "RAW SETTINGS" : "RAW CONFIG.INI";
            _installPathLabel.Text = "Client Root (%root%): " + resolvedDir + (isInstalled ? " [INSTALLED]" : " [NOT FOUND]") + Environment.NewLine + "Detected Config: " + cfgDetail;
            string resolvedPortalUrl = ResolveConfiguredUrl(srv.WebsiteUrl, "https://aethelgardmu.net", "");
            string resolvedDiscordUrl = ResolveConfiguredUrl(srv.DiscordInvite, resolvedPortalUrl, "");
            string resolvedRegisterUrl = ResolveConfiguredUrl(srv.RegisterUrl, resolvedPortalUrl, "/register");
            string resolvedStoreUrl = ResolveConfiguredUrl(srv.StoreUrl, resolvedPortalUrl, "/store");
            string resolvedRankingsUrl = ResolveConfiguredUrl(srv.RankingsUrl, resolvedPortalUrl, "/rankings");
            bool hasDiscord = srv.DiscordEnabled && !string.IsNullOrWhiteSpace(srv.DiscordInvite);
            _chatDiscordLink.Text = "Discord " + (string.IsNullOrWhiteSpace(srv.DiscordChannel) ? "#global-chat" : srv.DiscordChannel);
            _chatDiscordLink.Visible = hasDiscord;
            _toolTip.SetToolTip(_chatSyncStatusLabel, _chatSyncOnline ? "WebServer live chat synchronized (1s poll)" : "WebServer chat waiting / retrying every 1s");
            _discordTopButton.Enabled = hasDiscord;
            _discordFooterBtn.Enabled = hasDiscord;
            _compactDiscordBtn.Enabled = hasDiscord;
            _toolTip.SetToolTip(_portalFooterBtn, "Open Web Portal (" + resolvedPortalUrl + ")");
            _toolTip.SetToolTip(_compactPortalBtn, "Open Web Portal (" + resolvedPortalUrl + ")");
            _toolTip.SetToolTip(_discordTopButton, "Join Discord (" + resolvedDiscordUrl + ")");
            _toolTip.SetToolTip(_discordFooterBtn, "Join Discord (" + resolvedDiscordUrl + ")");
            _toolTip.SetToolTip(_compactDiscordBtn, "Join Discord (" + resolvedDiscordUrl + ")");
            _toolTip.SetToolTip(_dockRegisterButton, "Register Account (" + resolvedRegisterUrl + ")");
            _toolTip.SetToolTip(_dockStoreButton, "Web Store (" + resolvedStoreUrl + ")");
            _toolTip.SetToolTip(_dockRankingsButton, "Rankings (" + resolvedRankingsUrl + ")");

            _chatPromoCard.BackgroundArt = null;
            if (_cachedChat.Count > 0)
            {
                var last = _cachedChat[_cachedChat.Count - 1];
                int lastCls = ResolveMuClassIndex(last.CharacterClassId, last.CharacterClass, last.Author);
                _chatPromoCard.AvatarArt = GetCircularImage("class_" + MuClassIds[lastCls] + ".jpg", 30) ?? GetCircularImage("crest.jpg", 30);
                _chatPromoCard.Kicker = last.Author + ": " + last.Text;
            }
            else if (!string.IsNullOrWhiteSpace(srv.InitialChatSnippet))
            {
                _chatPromoCard.AvatarArt = GetCircularImage(GetCurrentClassAssetName(), 30) ?? GetCircularImage("crest.jpg", 30);
                _chatPromoCard.Kicker = srv.InitialChatSnippet;
            }
            else
            {
                _chatPromoCard.AvatarArt = GetCircularImage(GetCurrentClassAssetName(), 30) ?? GetCircularImage("crest.jpg", 30);
                _chatPromoCard.Kicker = srv.DiscordChannel + " \\u00b7 Live";
            }
            UpdateSiegePromoText();

            if (!_isBusy)
            {
                int activePending = _pendingUpdateCounts.ContainsKey(srv.Id) ? _pendingUpdateCounts[srv.Id] : 0;
                long activePendingBytes = _pendingUpdateBytes.ContainsKey(srv.Id) ? _pendingUpdateBytes[srv.Id] : 0L;
                if (srv.MaintenanceMode)
                {
                    _playButton.Text = "MAINT";
                    _playButton.Tone = PlayBevelTone.AmberSync;
                    _playButton.Enabled = false;
                    _statusLabel.Text = "MAINTENANCE";
                    _progressPctLabel.Text = "0%";
                    _progressBar.Value = 0;
                    _progressBar.FillColor = HextechColors.RedAlert;
                }
                else if (_launcherUpdateAvailable)
                {
                    _playButton.Text = "UPDATE LAUNCHER";
                    _playButton.Tone = PlayBevelTone.AmberSync;
                    _playButton.Enabled = true;
                    _statusLabel.Text = "LAUNCHER UPDATE v" + _remoteLauncherVersion + " (" + FormatSizeShort(_remoteLauncherBytes) + ")";
                    _progressPctLabel.Text = "0%";
                    _progressBar.Value = 0;
                    _progressBar.FillColor = HextechColors.GoldPrimary;
                }
                else if (!isInstalled)
                {
                    _playButton.Text = "INSTALL .ZIP";
                    _playButton.Tone = PlayBevelTone.CyanInstall;
                    _playButton.Enabled = true;
                    _statusLabel.Text = (!_webServerChecked || _webServerOnline) ? ("READY / " + srv.DisplayArchiveSize) : "WEBSERVER OFFLINE";
                    _progressPctLabel.Text = "0%";
                    _progressBar.Value = 0;
                    _progressBar.FillColor = (_webServerChecked && !_webServerOnline) ? HextechColors.RedAlert : HextechColors.CyanAccent;
                }
                else if (activePending > 0)
                {
                    _playButton.Text = "UPDATE (" + activePending + ")";
                    _playButton.Tone = PlayBevelTone.AmberSync;
                    _playButton.Enabled = true;
                    _statusLabel.Text = "UPDATE (" + activePending + "): " + FormatSizeShort(activePendingBytes);
                    _progressPctLabel.Text = "0%";
                    _progressBar.Value = 0;
                    _progressBar.FillColor = HextechColors.GoldPrimary;
                }
                else
                {
                    _playButton.Text = "PLAY";
                    _playButton.Tone = PlayBevelTone.GoldPlay;
                    _playButton.Enabled = true;
                    _statusLabel.Text = (_webServerChecked && !_webServerOnline) ? ("OFFLINE / v" + srv.ClientVersion) : ("READY / v" + srv.ClientVersion);
                    _progressPctLabel.Text = "100%";
                    _progressBar.Value = 100;
                    _progressBar.FillColor = HextechColors.CyanAccent;
                }
            }

            string gameTip = _connectServerChecked
                ? (_connectServerOnline ? ("Game ConnectServer: Online (" + _connectServerPingMs + "ms)") : ("Game ConnectServer: Offline (" + srv.ConnectServerHost + ":" + srv.ConnectServerPort + ")"))
                : "Game ConnectServer: Checking...";
            if (srv.MaintenanceMode)
            {
                _dockOnlineText = "MAINT";
                _dockOnlineColor = HextechColors.RedAlert;
                _toolTip.SetToolTip(_dockOnlineLabel, srv.MaintenanceMessage + " | " + gameTip);
            }
            else if (!_webServerChecked)
            {
                _dockOnlineText = "CHECKING";
                _dockOnlineColor = HextechColors.MaterialBlue;
                _toolTip.SetToolTip(_dockOnlineLabel, "Checking WebServer & ConnectServer...");
            }
            else if (_webServerOnline)
            {
                _dockOnlineText = "ONLINE";
                _dockOnlineColor = HextechColors.EmeraldOnline;
                _toolTip.SetToolTip(_dockOnlineLabel, "WebServer Online (" + _webServerLatencyMs + "ms) - " + srv.GetOriginBase() + " | " + gameTip);
            }
            else
            {
                _dockOnlineText = "OFFLINE";
                _dockOnlineColor = HextechColors.RedAlert;
                _toolTip.SetToolTip(_dockOnlineLabel, "WebServer Offline (" + srv.GetOriginBase() + "): " + _webServerLastError + " | " + gameTip);
            }

            _topBar.Invalidate();
            _dockOnlineLabel.Invalidate();
            _homeHeaderBar.Invalidate();
            foreach (var c in _mergedServerCards) c.Invalidate();
            _railSectionHead.Invalidate();
            _heroBanner.Invalidate();
            _railNewsPanel.Invalidate();
            _siegePromoCard.Invalidate();
            _chatPromoCard.Invalidate();
            _homeTelemetryBar.Invalidate();
            _bottomDock.Invalidate();
            if (_activeTab == "news") RebuildNewsCards();
        }

        // STAGE 1: Full Client .zip Install
        private async Task InstallZipClientAsync(ServerProfileEntry srv)
        {
            if (IsClientInstalled(srv))
            {
                await RunAutoUpdateAsync(srv);
                return;
            }
            _isBusy = true;
            _playButton.Enabled = false;
            _playButton.Tone = PlayBevelTone.CyanInstall;
            _playButton.Text = "INSTALLING...";
            _progressBar.FillColor = HextechColors.CyanAccent;
            _progressBar.Value = 5;
            _progressPctLabel.Text = "5%";
            try
            {
                string targetInstallDir = ResolveEffectiveClientDir(srv);
                if (!LauncherIniConfig.IsDirectoryWritable(targetInstallDir))
                    targetInstallDir = Path.Combine(_launcherRoot, "Clients", srv.Id);
                Directory.CreateDirectory(targetInstallDir);
                srv.InstallDir = targetInstallDir;

                string assetBase = LauncherIniConfig.ResolveLauncherRoot(_launcherRoot);
                string cacheZipPath = Path.Combine(assetBase, _cfg.CacheDir, srv.ClientZipName);
                string partZipPath = cacheZipPath + ".part";
                Directory.CreateDirectory(Path.GetDirectoryName(cacheZipPath));
                if (File.Exists(partZipPath)) { try { File.Delete(partZipPath); } catch { } }

                _statusLabel.Text = "Downloading " + srv.ClientZipName + "...";
                HttpResponseMessage resp = null;
                try
                {
                    resp = await DownloadHttp.GetAsync(srv.ClientZipUrl, HttpCompletionOption.ResponseHeadersRead);
                    if (!resp.IsSuccessStatusCode) { resp.Dispose(); resp = null; }
                }
                catch { resp = null; }

                if (resp == null)
                    resp = await DownloadHttp.GetAsync(srv.GetPhpRouteUrl("client_zip"), HttpCompletionOption.ResponseHeadersRead);

                using (resp)
                {
                    resp.EnsureSuccessStatusCode();
                    _webServerChecked = true;
                    _webServerOnline = true;
                    long totalBytes = resp.Content.Headers.ContentLength ?? -1;
                    using (var netStream = await resp.Content.ReadAsStreamAsync())
                    using (var fileStream = File.Create(partZipPath))
                    {
                        byte[] buf = new byte[65536];
                        long received = 0;
                        int read;
                        while ((read = await netStream.ReadAsync(buf, 0, buf.Length)) > 0)
                        {
                            await fileStream.WriteAsync(buf, 0, read);
                            received += read;
                            if (totalBytes > 0)
                            {
                                int pct = Math.Min(65, (int)(received * 65.0 / totalBytes));
                                _progressBar.Value = pct;
                                _progressPctLabel.Text = pct + "%";
                            }
                        }
                    }
                }

                byte[] sig = new byte[2];
                using (var chk = File.OpenRead(partZipPath))
                {
                    if (chk.Read(sig, 0, 2) < 2 || sig[0] != 0x50 || sig[1] != 0x4B)
                        throw new InvalidDataException("Downloaded client package is not a valid ZIP archive.");
                }
                if (File.Exists(cacheZipPath)) File.Delete(cacheZipPath);
                File.Move(partZipPath, cacheZipPath);

                _statusLabel.Text = "Extracting .zip...";
                await Task.Run(() =>
                {
                    using (var archive = ZipFile.OpenRead(cacheZipPath))
                    {
                        int count = Math.Max(1, archive.Entries.Count);
                        string commonPrefix = null;
                        bool hasRootExe = false;
                        foreach (var entry in archive.Entries)
                        {
                            if (string.IsNullOrEmpty(entry.Name)) continue;
                            string norm = entry.FullName.Replace('\\\\', '/').TrimStart('/');
                            if (!norm.Contains("/") && string.Equals(norm, srv.ExecutableName, StringComparison.OrdinalIgnoreCase))
                            {
                                hasRootExe = true;
                                break;
                            }
                            int slash = norm.IndexOf('/');
                            if (slash <= 0) { commonPrefix = ""; break; }
                            string firstSeg = norm.Substring(0, slash + 1);
                            if (commonPrefix == null) commonPrefix = firstSeg;
                            else if (!string.Equals(commonPrefix, firstSeg, StringComparison.OrdinalIgnoreCase)) { commonPrefix = ""; break; }
                        }
                        if (hasRootExe || commonPrefix == null) commonPrefix = "";

                        int done = 0;
                        string fullRoot = Path.GetFullPath(targetInstallDir);
                        foreach (var entry in archive.Entries)
                        {
                            if (string.IsNullOrEmpty(entry.Name)) { done++; continue; }
                            string norm = entry.FullName.Replace('\\\\', '/').TrimStart('/');
                            if (commonPrefix.Length > 0 && norm.StartsWith(commonPrefix, StringComparison.OrdinalIgnoreCase))
                                norm = norm.Substring(commonPrefix.Length);
                            if (string.IsNullOrWhiteSpace(norm)) { done++; continue; }

                            string destPath = Path.GetFullPath(Path.Combine(fullRoot, norm.Replace('/', Path.DirectorySeparatorChar)));
                            if (!IsPathInsideRoot(destPath, fullRoot)) continue;
                            Directory.CreateDirectory(Path.GetDirectoryName(destPath));
                            entry.ExtractToFile(destPath, true);
                            done++;
                            int pct = 65 + Math.Min(35, (int)(done * 35.0 / count));
                            BeginInvoke((Action)(() => { _progressBar.Value = pct; _progressPctLabel.Text = pct + "%"; }));
                        }
                    }
                });

                string detectedDir = FindExecutableDirectory(targetInstallDir, srv.ExecutableName) ?? targetInstallDir;
                srv.InstallDir = detectedDir;
                _installPathOverrides[srv.Id] = detectedDir;
                SaveInstallPathOverrides();

                _isBusy = false;
                RefreshServerStateUi();
                if (_webServerOnline) await RunAutoUpdateAsync(srv);
            }
            catch (Exception ex)
            {
                AppLog("InstallZipClientAsync error: " + ex.Message);
                _webServerChecked = true;
                _webServerOnline = false;
                _webServerLastError = ex.Message;
                _statusLabel.Text = "Install failed: " + ex.Message;
                _progressBar.FillColor = HextechColors.RedAlert;
            }
            finally
            {
                _isBusy = false;
                RefreshServerStateUi();
            }
        }

        private async Task CheckLauncherSelfUpdateAsync(Dictionary<string, object> preloaded)
        {
            try
            {
                string origin = !string.IsNullOrWhiteSpace(ActiveServer.GetOriginBase()) ? ActiveServer.GetOriginBase() : _cfg.GetOriginBase();
                Dictionary<string, object> dto = preloaded;
                if (dto == null)
                {
                    string raw = await GetStringWithPhpFallbackAsync(origin + "/api/launcher-update", origin + "/api.php?route=launcher_update");
                    dto = Json.Deserialize<Dictionary<string, object>>(raw);
                }
                if (dto == null) return;

                bool hasDisk = DictBool(dto, "hasDiskBinary", false);
                string remoteCrc = DictStr(dto, "crc32", "");
                string remoteVer = DictStr(dto, "version", "");
                long remoteBytes = DictLong(dto, "sizeBytes", 0L);
                string dlUrl = DictStr(dto, "downloadUrl", origin + "/api/launcher-update/download");
                string phpDlUrl = DictStr(dto, "phpDownloadUrl", origin + "/api.php?route=launcher_update_download");

                _remoteLauncherVersion = remoteVer;
                _remoteLauncherCrc = remoteCrc;
                _remoteLauncherBytes = remoteBytes;
                _remoteLauncherUrl = dlUrl;
                _remoteLauncherPhpUrl = phpDlUrl;

                string localExeCrc = (!string.IsNullOrEmpty(_currentExePath) && File.Exists(_currentExePath))
                    ? Crc32Helper.ComputeFileHex(_currentExePath)
                    : "";
                _launcherUpdateAvailable = hasDisk
                    && !string.IsNullOrEmpty(remoteCrc)
                    && !string.IsNullOrEmpty(localExeCrc)
                    && !string.Equals(localExeCrc, remoteCrc, StringComparison.OrdinalIgnoreCase);
            }
            catch
            {
                _launcherUpdateAvailable = false;
            }
        }

        private async Task<int> CheckServerPendingUpdatesAsync(ServerProfileEntry srv)
        {
            if (srv == null) return 0;
            if (!IsClientInstalled(srv))
            {
                _pendingUpdateCounts[srv.Id] = 0;
                _pendingUpdateBytes[srv.Id] = 0;
                return 0;
            }
            try
            {
                string rawJson = await GetStringWithPhpFallbackAsync(srv.ManifestUrl, srv.GetPhpRouteUrl("manifest"));
                var manifest = Json.Deserialize<Dictionary<string, object>>(rawJson);
                _webServerChecked = true;
                _webServerOnline = true;
                _webServerLastError = "";

                if (DictBool(manifest, "maintenanceMode", false))
                {
                    srv.MaintenanceMode = true;
                    srv.MaintenanceMessage = DictStr(manifest, "maintenanceMessage", srv.MaintenanceMessage);
                    return -1;
                }

                string clientDir = ResolveEffectiveClientDir(srv);
                string fullClientRoot = Path.GetFullPath(clientDir);
                var files = manifest.ContainsKey("files") ? manifest["files"] as ArrayList : null;
                int pending = 0;
                long pendingBytes = 0;
                if (files != null)
                {
                    foreach (Dictionary<string, object> entry in files)
                    {
                        string rel = DictStr(entry, "relativePath", "");
                        string expectedCrc = DictStr(entry, "crc32", "");
                        if (string.IsNullOrEmpty(rel)) continue;
                        string safeRel = rel.Replace('/', Path.DirectorySeparatorChar);
                        string targetPath = Path.GetFullPath(Path.Combine(clientDir, safeRel));
                        if (!IsPathInsideRoot(targetPath, fullClientRoot)) continue;

                        if (!string.IsNullOrEmpty(_currentExePath)
                            && string.Equals(targetPath, Path.GetFullPath(_currentExePath), StringComparison.OrdinalIgnoreCase))
                        {
                            string selfCrc = File.Exists(_currentExePath) ? Crc32Helper.ComputeFileHex(_currentExePath) : "";
                            if (!string.Equals(selfCrc, expectedCrc, StringComparison.OrdinalIgnoreCase))
                            {
                                pending++;
                                pendingBytes += DictLong(entry, "sizeBytes", 0L);
                            }
                            continue;
                        }

                        bool needsDownload = !File.Exists(targetPath)
                            || !string.Equals(Crc32Helper.ComputeFileHex(targetPath), expectedCrc, StringComparison.OrdinalIgnoreCase);
                        if (needsDownload)
                        {
                            pending++;
                            pendingBytes += DictLong(entry, "sizeBytes", 0L);
                        }
                    }
                }
                _pendingUpdateCounts[srv.Id] = pending;
                _pendingUpdateBytes[srv.Id] = pendingBytes;
                return pending;
            }
            catch
            {
                return -1;
            }
        }

        private async Task SelfUpdateLauncherAsync(byte[] preloadedBytes)
        {
            if (string.IsNullOrEmpty(_currentExePath)) return;
            _isBusy = true;
            _syncTopButton.Enabled = false;
            _playButton.Enabled = false;
            _playButton.Tone = PlayBevelTone.AmberSync;
            _playButton.Text = "UPDATING...";
            _progressBar.FillColor = HextechColors.GoldPrimary;
            _progressBar.Value = 15;
            _progressPctLabel.Text = "15%";
            try
            {
                _statusLabel.Text = "Downloading Launcher v" + (_remoteLauncherVersion.Length > 0 ? _remoteLauncherVersion : "new") + "...";
                byte[] bytes = preloadedBytes;
                if (bytes == null || bytes.Length == 0)
                {
                    string origin = !string.IsNullOrWhiteSpace(ActiveServer.GetOriginBase()) ? ActiveServer.GetOriginBase() : _cfg.GetOriginBase();
                    string dlUrl = !string.IsNullOrWhiteSpace(_remoteLauncherUrl) ? _remoteLauncherUrl : (origin + "/api/launcher-update/download");
                    string phpUrl = !string.IsNullOrWhiteSpace(_remoteLauncherPhpUrl) ? _remoteLauncherPhpUrl : (origin + "/api.php?route=launcher_update_download");
                    bytes = await GetBytesWithPhpFallbackAsync(dlUrl, phpUrl);
                }
                if (bytes == null || bytes.Length == 0)
                    throw new InvalidOperationException("Downloaded Launcher binary is empty.");

                string dlCrc = Crc32Helper.ComputeBytesHex(bytes);
                if (!string.IsNullOrEmpty(_remoteLauncherCrc)
                    && !string.Equals(dlCrc, _remoteLauncherCrc, StringComparison.OrdinalIgnoreCase))
                {
                    throw new InvalidOperationException("Launcher binary CRC32 mismatch.");
                }

                _progressBar.Value = 75;
                _progressPctLabel.Text = "75%";
                _statusLabel.Text = "Applying Launcher update...";

                string stagedNew = _currentExePath + ".new";
                File.WriteAllBytes(stagedNew, bytes);

                string batPath = Path.Combine(Path.GetTempPath(), "mu_launcher_selfupdate_" + Process.GetCurrentProcess().Id + ".cmd");
                string bat = "@echo off" + Environment.NewLine
                    + "set /a tries=0" + Environment.NewLine
                    + ":retry" + Environment.NewLine
                    + "set /a tries+=1" + Environment.NewLine
                    + "ping 127.0.0.1 -n 2 > nul" + Environment.NewLine
                    + "move /Y \\"" + stagedNew + "\\" \\"" + _currentExePath + "\\" > nul 2>&1" + Environment.NewLine
                    + "if errorlevel 1 (" + Environment.NewLine
                    + "  if %tries% LSS 15 goto retry" + Environment.NewLine
                    + "  exit /b 1" + Environment.NewLine
                    + ")" + Environment.NewLine
                    + "start \\"\\" \\"" + _currentExePath + "\\"" + Environment.NewLine
                    + "del \\"%~f0\\"" + Environment.NewLine;
                File.WriteAllText(batPath, bat, Encoding.ASCII);

                _progressBar.Value = 100;
                _progressPctLabel.Text = "100%";

                var psi = new ProcessStartInfo
                {
                    FileName = "cmd.exe",
                    Arguments = "/c \\"" + batPath + "\\"",
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden,
                    UseShellExecute = false
                };
                Process.Start(psi);
                Application.Exit();
            }
            catch (Exception ex)
            {
                _statusLabel.Text = "Launcher update failed: " + ex.Message;
                _progressBar.FillColor = HextechColors.RedAlert;
            }
            finally
            {
                _isBusy = false;
                _syncTopButton.Enabled = true;
                RefreshServerStateUi();
            }
        }

        private async Task CheckAndPlayAsync(ServerProfileEntry srv)
        {
            await CheckLauncherSelfUpdateAsync(null);
            if (_launcherUpdateAvailable)
            {
                await SelfUpdateLauncherAsync(null);
                return;
            }
            if (!IsClientInstalled(srv))
            {
                await InstallZipClientAsync(srv);
                if (!IsClientInstalled(srv)) return;
            }
            bool syncOk = await RunAutoUpdateAsync(srv);
            if (!syncOk || srv.MaintenanceMode || _launcherUpdateAvailable) return;
            await LaunchMainExeAsync(srv);
        }

        // STAGE 2: Incremental CRC32 Delta AutoUpdate
        private async Task<bool> RunAutoUpdateAsync(ServerProfileEntry srv)
        {
            _isBusy = true;
            _syncTopButton.Enabled = false;
            _playButton.Enabled = false;
            _playButton.Tone = PlayBevelTone.AmberSync;
            _playButton.Text = "UPDATING...";
            _progressBar.FillColor = HextechColors.CyanAccent;
            _progressBar.Value = 10;
            _progressPctLabel.Text = "10%";
            byte[] stagedSelfUpdate = null;
            bool ok = false;
            try
            {
                _statusLabel.Text = "Checking manifest...";
                string rawJson = await GetStringWithPhpFallbackAsync(srv.ManifestUrl, srv.GetPhpRouteUrl("manifest"));
                var manifest = Json.Deserialize<Dictionary<string, object>>(rawJson);
                _webServerChecked = true;
                _webServerOnline = true;
                _webServerLastError = "";

                bool maint = manifest.ContainsKey("maintenanceMode") && Convert.ToBoolean(manifest["maintenanceMode"]);
                if (maint)
                {
                    srv.MaintenanceMode = true;
                    srv.MaintenanceMessage = Convert.ToString(manifest["maintenanceMessage"]);
                    _statusLabel.Text = "MAINTENANCE";
                    _progressBar.FillColor = HextechColors.RedAlert;
                    return false;
                }

                string clientDir = ResolveEffectiveClientDir(srv);
                Directory.CreateDirectory(clientDir);
                srv.InstallDir = clientDir;
                string fullClientRoot = Path.GetFullPath(clientDir);

                string clientVersion = Convert.ToString(manifest["clientVersion"]);
                string updateBaseUrl = Convert.ToString(manifest["updateBaseUrl"]).TrimEnd('/');
                var files = manifest["files"] as ArrayList ?? new ArrayList();

                int total = Math.Max(1, files.Count);
                int processed = 0;
                foreach (Dictionary<string, object> entry in files)
                {
                    string rel = Convert.ToString(entry["relativePath"]);
                    string expectedCrc = Convert.ToString(entry["crc32"]);
                    string safeRel = rel.Replace('/', Path.DirectorySeparatorChar);
                    string targetPath = Path.GetFullPath(Path.Combine(clientDir, safeRel));
                    if (!IsPathInsideRoot(targetPath, fullClientRoot))
                        throw new InvalidOperationException("Unsafe manifest path: " + rel);

                    bool isRunningSelf = !string.IsNullOrEmpty(_currentExePath)
                        && string.Equals(targetPath, Path.GetFullPath(_currentExePath), StringComparison.OrdinalIgnoreCase);

                    if (isRunningSelf)
                    {
                        string selfCrc = File.Exists(_currentExePath) ? Crc32Helper.ComputeFileHex(_currentExePath) : "";
                        if (!string.Equals(selfCrc, expectedCrc, StringComparison.OrdinalIgnoreCase))
                        {
                            _statusLabel.Text = "Fetching self-update " + Path.GetFileName(rel);
                            string directFileUrl = updateBaseUrl + "/" + rel.TrimStart('/');
                            string phpFileUrl = srv.GetPhpRouteUrl("update_file") + "&file=" + Uri.EscapeDataString(rel.TrimStart('/'));
                            stagedSelfUpdate = await GetBytesWithPhpFallbackAsync(directFileUrl, phpFileUrl);
                            _remoteLauncherCrc = expectedCrc;
                            _remoteLauncherVersion = clientVersion;
                        }
                        processed++;
                        int selfPct = Math.Min(100, (int)(processed * 100.0 / total));
                        _progressBar.Value = selfPct;
                        _progressPctLabel.Text = selfPct + "%";
                        continue;
                    }

                    bool needsDownload = !File.Exists(targetPath) ||
                        !string.Equals(Crc32Helper.ComputeFileHex(targetPath), expectedCrc, StringComparison.OrdinalIgnoreCase);

                    if (needsDownload)
                    {
                        _statusLabel.Text = "Updating (" + (processed + 1) + "/" + total + ") " + Path.GetFileName(rel);
                        Directory.CreateDirectory(Path.GetDirectoryName(targetPath));
                        string directFileUrl = updateBaseUrl + "/" + rel.TrimStart('/');
                        string phpFileUrl = srv.GetPhpRouteUrl("update_file") + "&file=" + Uri.EscapeDataString(rel.TrimStart('/'));
                        byte[] bytes = await GetBytesWithPhpFallbackAsync(directFileUrl, phpFileUrl);
                        if (!string.IsNullOrEmpty(expectedCrc))
                        {
                            string gotCrc = Crc32Helper.ComputeBytesHex(bytes);
                            if (!string.Equals(gotCrc, expectedCrc, StringComparison.OrdinalIgnoreCase))
                                throw new InvalidOperationException("CRC32 mismatch on " + rel);
                        }
                        string partTarget = targetPath + ".part";
                        File.WriteAllBytes(partTarget, bytes);
                        if (File.Exists(targetPath)) File.Delete(targetPath);
                        File.Move(partTarget, targetPath);
                    }
                    processed++;
                    int pct = Math.Min(100, (int)(processed * 100.0 / total));
                    _progressBar.Value = pct;
                    _progressPctLabel.Text = pct + "%";
                }

                srv.ClientVersion = clientVersion;
                _pendingUpdateCounts[srv.Id] = 0;
                _pendingUpdateBytes[srv.Id] = 0;
                try
                {
                    string assetBase = LauncherIniConfig.ResolveLauncherRoot(clientDir);
                    string vdatDir = Path.Combine(assetBase, _cfg.AssetsDir);
                    Directory.CreateDirectory(vdatDir);
                    File.WriteAllText(
                        Path.Combine(vdatDir, "version.dat"),
                        "ServerId=" + srv.Id + Environment.NewLine + "Version=" + clientVersion + Environment.NewLine,
                        Utf8NoBom
                    );
                }
                catch { }
                _statusLabel.Text = "READY / v" + clientVersion;
                ok = true;
            }
            catch (Exception ex)
            {
                AppLog("RunAutoUpdateAsync error: " + ex.Message);
                _webServerChecked = true;
                _webServerOnline = false;
                _webServerLastError = ex.Message;
                _statusLabel.Text = "Update error: " + ex.Message;
                _progressBar.FillColor = HextechColors.RedAlert;
                ok = false;
            }
            finally
            {
                _isBusy = false;
                _syncTopButton.Enabled = true;
                RefreshServerStateUi();
            }
            if (stagedSelfUpdate != null && stagedSelfUpdate.Length > 0)
            {
                _launcherUpdateAvailable = true;
                await SelfUpdateLauncherAsync(stagedSelfUpdate);
                return false;
            }
            return ok;
        }

        private static string NormalizeHkcuSubkey(string rawPath)
        {
            string s = (rawPath ?? "").Trim();
            if (s.StartsWith("HKEY_CURRENT_USER\\\\", StringComparison.OrdinalIgnoreCase))
                s = s.Substring("HKEY_CURRENT_USER\\\\".Length);
            else if (s.StartsWith("HKCU\\\\", StringComparison.OrdinalIgnoreCase))
                s = s.Substring("HKCU\\\\".Length);
            return s.Trim('\\\\');
        }

        private List<string> GetWebzenRegistrySubkeys()
        {
            var keys = new List<string>();
            string[] candidates = new string[] {
                NormalizeHkcuSubkey(_cfg.RegistrySubkey),
                @"Software\\Webzen\\Mu\\Config",
                @"Software\\Webzen\\Mu2\\Config"
            };
            for (int i = 0; i < candidates.Length; i++)
            {
                string cand = candidates[i];
                if (string.IsNullOrWhiteSpace(cand)) continue;
                bool exists = false;
                for (int j = 0; j < keys.Count; j++)
                {
                    if (string.Equals(keys[j], cand, StringComparison.OrdinalIgnoreCase)) { exists = true; break; }
                }
                if (!exists) keys.Add(cand);
            }
            return keys;
        }

        private void LoadWebzenRegistryIntoControls()
        {
            try
            {
                var subkeys = GetWebzenRegistrySubkeys();
                RegistryView view = _cfg.Registry32BitView ? RegistryView.Registry32 : RegistryView.Default;
                using (var baseKey = RegistryKey.OpenBaseKey(RegistryHive.CurrentUser, view))
                {
                    for (int i = 0; i < subkeys.Count; i++)
                    {
                        using (var key = baseKey.OpenSubKey(subkeys[i], false))
                        {
                            if (key == null) continue;
                            object resObj = key.GetValue("Resolution");
                            if (resObj != null)
                            {
                                int resIdx = Convert.ToInt32(resObj);
                                if (resIdx >= 0 && resIdx < _resolutionBox.Items.Count) _resolutionBox.SelectedIndex = resIdx;
                            }
                            object winObj = key.GetValue("WindowMode");
                            if (winObj != null)
                            {
                                _displayMode = Convert.ToInt32(winObj) == 0 ? "Fullscreen" : "Windowed";
                            }
                            object sfxObj = key.GetValue("SoundOnOFF") ?? key.GetValue("SoundOnOff");
                            if (sfxObj != null) _sfxEnabled = Convert.ToInt32(sfxObj) != 0;
                            object musObj = key.GetValue("MusicOnOFF") ?? key.GetValue("MusicOnOff");
                            if (musObj != null) _musicEnabled = Convert.ToInt32(musObj) != 0;
                            object volObj = key.GetValue("VolumeLevel");
                            if (volObj != null)
                            {
                                int vol = Math.Max(0, Math.Min(10, Convert.ToInt32(volObj)));
                                _volumeTrack.Value = vol;
                                _volumeValueLabel.Text = "VOL " + vol;
                            }
                            object langObj = key.GetValue("LangSelection");
                            if (langObj != null)
                            {
                                string lVal = Convert.ToString(langObj);
                                for (int li = 0; li < _languageBox.Items.Count; li++)
                                {
                                    if (string.Equals(Convert.ToString(_languageBox.Items[li]), lVal, StringComparison.OrdinalIgnoreCase))
                                    {
                                        _languageBox.SelectedIndex = li;
                                        break;
                                    }
                                }
                            }
                            object idObj = key.GetValue("ID");
                            if (idObj != null)
                            {
                                string acc = Convert.ToString(idObj).Trim();
                                if (!string.IsNullOrEmpty(acc))
                                {
                                    _playerName = acc.Length > 14 ? acc.Substring(0, 14) : acc;
                                    _accountIdBox.Text = _playerName;
                                }
                            }
                            break;
                        }
                    }
                }
                SyncGamingConfigButtons();
            }
            catch { }
        }

        private bool ApplyMuRegistryAndConfigIni(ServerProfileEntry srv, string mainExeFullPath)
        {
            string resText = Convert.ToString(_resolutionBox.SelectedItem ?? "1920x1080");
            string[] resParts = resText.Split('x');
            int rw = 1920;
            int rh = 1080;
            if (resParts.Length == 2)
            {
                int.TryParse(resParts[0], out rw);
                int.TryParse(resParts[1], out rh);
            }
            string langCode = Convert.ToString(_languageBox.SelectedItem ?? "Eng");

            if (_cfg.WriteRegistryOnLaunch)
            {
                var subkeys = GetWebzenRegistrySubkeys();
                RegistryView view = _cfg.Registry32BitView ? RegistryView.Registry32 : RegistryView.Default;
                using (var baseKey = RegistryKey.OpenBaseKey(RegistryHive.CurrentUser, view))
                {
                    for (int i = 0; i < subkeys.Count; i++)
                    {
                        using (var key = baseKey.CreateSubKey(subkeys[i]))
                        {
                            if (key != null)
                            {
                                key.SetValue("Resolution", Math.Max(0, _resolutionBox.SelectedIndex), RegistryValueKind.DWord);
                                key.SetValue("ResolutionWidth", rw, RegistryValueKind.DWord);
                                key.SetValue("ResolutionHeight", rh, RegistryValueKind.DWord);
                                key.SetValue("WindowMode", _displayMode == "Fullscreen" ? 0 : 1, RegistryValueKind.DWord);
                                key.SetValue("ColorDepth", 1, RegistryValueKind.DWord);
                                key.SetValue("SoundOnOFF", _sfxEnabled ? 1 : 0, RegistryValueKind.DWord);
                                key.SetValue("MusicOnOFF", _musicEnabled ? 1 : 0, RegistryValueKind.DWord);
                                key.SetValue("VolumeLevel", _volumeTrack.Value, RegistryValueKind.DWord);
                                key.SetValue("LangSelection", langCode, RegistryValueKind.String);
                                key.SetValue("ID", _accountIdBox.Text.Trim(), RegistryValueKind.String);
                            }
                        }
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

            string det;
            string targetIniPath;
            string cfgFmt = ResolveClientIniTarget(srv, out det, out targetIniPath);
            if (string.IsNullOrEmpty(targetIniPath) || !File.Exists(targetIniPath))
            {
                return false;
            }
            if (cfgFmt == "settings_ini_s6")
            {
                return ApplySettingsIni(targetIniPath, _accountIdBox.Text.Trim());
            }

            int[] msaaMap = new int[] { 0, 2, 4, 8 };
            int[] shadowMap = new int[] { 0, 1, 2, 3 };
            int[] effectMap = new int[] { 1, 2, 3, 4 };
            int pIdx = Math.Max(0, Math.Min(3, _selectedPreset));
            var lines = new List<string>(File.ReadAllLines(targetIniPath));
            UpsertIniKey(lines, "[Graphics]", "GraphicsPreset", pIdx.ToString(), "=");
            UpsertIniKey(lines, "[Graphics]", "Borderless", (_displayMode == "Borderless" ? 1 : 0).ToString(), "=");
            UpsertIniKey(lines, "[Graphics]", "FpsTarget", _fpsTarget.ToString(), "=");
            UpsertIniKey(lines, "[Graphics]", "MSAALevel", msaaMap[pIdx].ToString(), "=");
            UpsertIniKey(lines, "[Graphics]", "ShadowQuality", shadowMap[pIdx].ToString(), "=");
            UpsertIniKey(lines, "[Graphics]", "EffectQuality", effectMap[pIdx].ToString(), "=");
            UpsertIniKey(lines, "[Graphics]", "GlowEnabled", (_glowEnabled ? 1 : 0).ToString(), "=");
            UpsertIniKey(lines, "[Graphics]", "ChromeEnabled", (_chromeEnabled ? 1 : 0).ToString(), "=");
            UpsertIniKey(lines, "[Graphics]", "FXAAEnabled", (_fxaaEnabled ? 1 : 0).ToString(), "=");
            UpsertIniKey(lines, "[Graphics]", "FogEnabled", (_fogEnabled ? 1 : 0).ToString(), "=");
            UpsertIniKey(lines, "[Language]", "Code", langCode, "=");
            File.WriteAllLines(targetIniPath, lines.ToArray(), Utf8NoBom);
            return true;
        }

        private static void UpsertIniKey(List<string> lines, string sectionHeader, string key, string value, string sep)
        {
            string sec = "";
            int secHeaderIdx = -1;
            int secInsertIdx = -1;
            for (int i = 0; i < lines.Count; i++)
            {
                string t = lines[i].Trim();
                if (t.StartsWith("[") && t.EndsWith("]"))
                {
                    if (string.Equals(sec, sectionHeader, StringComparison.OrdinalIgnoreCase) && secInsertIdx < 0)
                        secInsertIdx = i;
                    sec = t;
                    if (string.Equals(sec, sectionHeader, StringComparison.OrdinalIgnoreCase))
                        secHeaderIdx = i;
                    continue;
                }
                if (string.Equals(sec, sectionHeader, StringComparison.OrdinalIgnoreCase))
                {
                    int eq = t.IndexOf('=');
                    if (eq > 0)
                    {
                        string curKey = t.Substring(0, eq).Trim();
                        if (string.Equals(curKey, key, StringComparison.OrdinalIgnoreCase))
                        {
                            lines[i] = key + sep + value;
                            return;
                        }
                    }
                }
            }
            if (secHeaderIdx >= 0)
            {
                int pos = secInsertIdx > secHeaderIdx ? secInsertIdx : lines.Count;
                lines.Insert(pos, key + sep + value);
            }
            else
            {
                if (lines.Count > 0 && !string.IsNullOrWhiteSpace(lines[lines.Count - 1])) lines.Add("");
                lines.Add(sectionHeader);
                lines.Add(key + sep + value);
            }
        }

        private bool ApplySettingsIni(string settingsPath, string accountUser)
        {
            if (string.IsNullOrEmpty(settingsPath) || !File.Exists(settingsPath)) return false;
            var lines = new List<string>(File.ReadAllLines(settingsPath));
            UpsertIniKey(lines, "[AntiLag]", "DisableStaticEffect", _s6NoStatic.ToString(), " = ");
            UpsertIniKey(lines, "[AntiLag]", "DisableDynamicEffect", _s6NoDyn.ToString(), " = ");
            UpsertIniKey(lines, "[AntiLag]", "DisableSkillEffect", _s6NoSkill.ToString(), " = ");
            UpsertIniKey(lines, "[AntiLag]", "DisableGlowEffect", _s6NoGlow.ToString(), " = ");
            UpsertIniKey(lines, "[AntiLag]", "DisableWings", _s6NoWings.ToString(), " = ");
            UpsertIniKey(lines, "[AntiLag]", "DisableShadow", _s6NoShadow.ToString(), " = ");
            UpsertIniKey(lines, "[AntiLag]", "DisableBlur", _s6NoBlur.ToString(), " = ");
            UpsertIniKey(lines, "[AntiLag]", "ReduceMemory", _s6ReduceMem.ToString(), " = ");
            UpsertIniKey(lines, "[Graphics]", "Anisotropy", _s6Anisotropy.ToString(), " = ");
            UpsertIniKey(lines, "[Graphics]", "MaxAnisotropy", _s6MaxAnisotropy.ToString(), " = ");
            UpsertIniKey(lines, "[Graphics]", "TronEffects", _s6TronEffects.ToString(), " = ");
            UpsertIniKey(lines, "[Graphics]", "Fog", (_fogEnabled ? 1 : 0).ToString(), " = ");
            UpsertIniKey(lines, "[Other]", "CustomInterface", _s6CustomInterface.ToString(), " = ");
            UpsertIniKey(lines, "[Other]", "WideScreenMode", _s6WideScreenMode.ToString(), " = ");
            UpsertIniKey(lines, "[Options]", "HealthBarPlayer", _s6HpPlayer.ToString(), " = ");
            UpsertIniKey(lines, "[Options]", "HealthBarMonster", _s6HpMonster.ToString(), " = ");
            UpsertIniKey(lines, "[Configuracion]", "SkyBox", _s6SkyBox.ToString(), " = ");
            UpsertIniKey(lines, "[Configuracion]", "DayNight", _s6DayNight.ToString(), " = ");
            UpsertIniKey(lines, "[Discord]", "DiscordShowPresence", _s6DiscordPresence.ToString(), " = ");
            if (!string.IsNullOrWhiteSpace(accountUser))
                UpsertIniKey(lines, "[AutoLogin]", "User", "\\"" + accountUser + "\\"", " = ");
            File.WriteAllLines(settingsPath, lines.ToArray(), Utf8NoBom);
            return true;
        }

        private void ExportWebzenRegScript()
        {
            using (var sfd = new SaveFileDialog())
            {
                sfd.Title = "Export Webzen MU Online Registry Script";
                sfd.Filter = "Windows Registry Script (*.reg)|*.reg|All Files (*.*)|*.*";
                sfd.FileName = "Mu_Mu2_Config.reg";
                if (sfd.ShowDialog(this) != DialogResult.OK) return;

                string resHex = Math.Max(0, _resolutionBox.SelectedIndex).ToString("x8");
                string winHex = (_displayMode == "Fullscreen" ? 0 : 1).ToString("x8");
                string sfxHex = (_sfxEnabled ? 1 : 0).ToString("x8");
                string musHex = (_musicEnabled ? 1 : 0).ToString("x8");
                string volHex = Math.Max(0, Math.Min(10, _volumeTrack.Value)).ToString("x8");
                string langCode = Convert.ToString(_languageBox.SelectedItem ?? "Eng");

                var sb = new StringBuilder();
                sb.AppendLine("Windows Registry Editor Version 5.00");
                sb.AppendLine();
                string[] roots = new string[] {
                    "HKEY_CURRENT_USER\\\\Software\\\\Webzen\\\\Mu\\\\Config",
                    "HKEY_CURRENT_USER\\\\Software\\\\Webzen\\\\Mu2\\\\Config"
                };
                for (int i = 0; i < roots.Length; i++)
                {
                    sb.AppendLine("[" + roots[i] + "]");
                    sb.AppendLine("\\"Resolution\\"=dword:" + resHex);
                    sb.AppendLine("\\"WindowMode\\"=dword:" + winHex);
                    sb.AppendLine("\\"SoundOnOFF\\"=dword:" + sfxHex);
                    sb.AppendLine("\\"MusicOnOFF\\"=dword:" + musHex);
                    sb.AppendLine("\\"VolumeLevel\\"=dword:" + volHex);
                    sb.AppendLine("\\"LangSelection\\"=\\"" + langCode + "\\"");
                    sb.AppendLine();
                }
                File.WriteAllText(sfd.FileName, sb.ToString(), Encoding.Unicode);
                _settingsFeedbackLabel.ForeColor = HextechColors.EmeraldOnline;
                _settingsFeedbackLabel.Text = "Exported " + Path.GetFileName(sfd.FileName);
            }
        }

        private async Task LaunchMainExeAsync(ServerProfileEntry srv)
        {
            try
            {
                string clientDir = ResolveEffectiveClientDir(srv);
                string mainExePath = Path.Combine(clientDir, srv.ExecutableName);
                if (!File.Exists(mainExePath))
                {
                    MessageBox.Show("Client not installed at " + clientDir, srv.Name);
                    return;
                }

                ApplyMuRegistryAndConfigIni(srv, mainExePath);
                if (_cfg.EnforceMutex && !string.IsNullOrWhiteSpace(srv.MutexName))
                    _heldMutexes.Add(new Mutex(false, srv.MutexName));

                string token = "LOCAL_LAUNCH";
                if (_webServerOnline || !_webServerChecked)
                {
                    try
                    {
                        var bodyJson = "{\\"launcherVersion\\":\\"${escapeCSharpString(primary.config.minLauncherVersion)}\\"}";
                        var resp = await PostWithPhpFallbackAsync(srv.HandshakeUrl, srv.GetPhpRouteUrl("handshake"), bodyJson);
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
                }

                string args = srv.CliTemplate
                    .Replace("{HOST}", srv.ConnectServerHost)
                    .Replace("{PORT}", srv.ConnectServerPort.ToString())
                    .Replace("{TOKEN}", token)
                    .Replace("{LANG}", Convert.ToString(_languageBox.SelectedItem ?? "Eng"))
                    .Replace("{ACCOUNT}", _accountIdBox.Text.Trim());

                var psi = new ProcessStartInfo
                {
                    FileName = mainExePath,
                    Arguments = args,
                    WorkingDirectory = _cfg.EnforceWorkingDir ? clientDir : Environment.CurrentDirectory,
                    UseShellExecute = _cfg.RequireAdmin,
                    Verb = _cfg.RequireAdmin ? "runas" : string.Empty
                };
                Process.Start(psi);
                _statusLabel.Text = "Launched (" + args + ")";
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

  return `# ${srv.config.serverName} — Single-EXE Self-Installing Multi-Server Launcher

Engineered in a **Battle.net/Hextech multi-server shell** supporting **Win7 SP1 through Win11 (32-bit & 64-bit)**.

## Single-EXE First-Run Auto-Install & WebServer Config Hosting
- Distribute ONLY \`dist\\Launcher.exe\` (compiled with \`app.ico\` via \`/win32icon:app.ico\` and the embedded ZendaMU emblem logo). On first launch, it automatically creates \`${assetsDirWin}\\\` (\`assets\\\`, \`cache\\\`, \`launcher.ini\`, \`version.dat\`), syncs all server/launcher configurations from \`${resolved.origin}/api/launcher-config\`, downloads UI assets from \`/api/launcher-assets\`, and reports live \`WEB ONLINE\` / \`WEB OFFLINE\` status.
${servers
  .map(
    (s) =>
      `- **${s.config.serverName} (${s.shortCode})** — Full Client Archive: \`${s.fullClientZip.packageName}\` -> \`${s.defaultInstallDir}\``
  )
  .join('\n')}

- **Stage 1 (Full Client Install)**: Downloads the selected server's \`.zip\` archive, automatically strips outer wrapper folders if present, and detects installed \`main.exe\` paths.
- **Stage 2 (AutoUpdate)**: Separate IEEE 802.3 CRC32 delta patch verification against \`/api/servers/<id>/manifest\`.

## Client Folder Layout (\`%root%\`)
\`\`\`
%root%\\
├── Launcher.exe
├── ${srv.mainExe.executableName}
├── config.ini                (Graphics, Presets, CEffect, Language)
└── ${assetsDirWin}\\
    ├── launcher.ini          (Synced live from WebServer: ${resolved.origin})
    ├── install_paths.ini     (Persisted local client directories per server)
    ├── version.dat           (Current version: ${srv.config.clientVersion})
    ├── cache\\                (Downloaded .zip installers & delta patches)
    └── assets\\               (Downloaded automatically from WebServer)
\`\`\`
`;
}
