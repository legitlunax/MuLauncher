import { normalizeAssetsDir, resolveClientZipUrl, resolveWebServerOrigin } from './launcherIni';
import { getActiveServer } from './seedState';
import type { ServerProfile, WebServerState } from './types';

function escapeCSharpString(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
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
    if exist Data xcopy /E /I /Y /Q Data dist\\Data >nul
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
      const realmText = srv.realms
        .slice(0, 3)
        .map((r) => `${r.name} (${r.type})  ${r.online ? `${r.playersOnline}/${r.maxPlayers}` : 'Offline'}`)
        .join('\n');
      return `                new ServerProfileEntry {
                    Id = "${escapeCSharpString(srv.id)}",
                    Name = "${escapeCSharpString(srv.config.serverName)}",
                    ShortCode = "${escapeCSharpString(srv.shortCode)}",
                    Season = "${escapeCSharpString(srv.config.seasonLabel)}",
                    ExpRate = "${escapeCSharpString(srv.config.expRate)}",
                    DropRate = "${escapeCSharpString(srv.config.dropRate)}",
                    HeroAssetName = "${escapeCSharpString(srv.heroAssetName || 'hero_seasonx.jpg')}",
                    WebBaseUrl = "${escapeCSharpString(srvResolved.baseUrl)}",
                    WebsiteUrl = "${escapeCSharpString(srv.config.websiteUrl)}",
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
                    DiscordInvite = "${escapeCSharpString(srv.discord?.inviteUrl || srv.config.discordUrl)}",
                    RealmsSummary = "${escapeCSharpString(realmText)}"
                }`;
    })
    .join(',\n');

  return `// Compatible with C# 5 (.NET Framework 4.5-4.8 csc.exe) through .NET 8 (Win7 SP1 - Win11)
// Multi-Server Hextech Launcher with Full .zip Client Installer + CRC32 AutoUpdate + Game Chat + Discord
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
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

    internal static class HextechColors
    {
        public static readonly Color BgVoid = Color.FromArgb(1, 10, 19);
        public static readonly Color BgPanel = Color.FromArgb(9, 20, 40);
        public static readonly Color BgCard = Color.FromArgb(13, 25, 48);
        public static readonly Color BgDarkInput = Color.FromArgb(5, 13, 26);
        public static readonly Color GoldBright = Color.FromArgb(240, 230, 210);
        public static readonly Color GoldPrimary = Color.FromArgb(200, 170, 110);
        public static readonly Color GoldDark = Color.FromArgb(120, 90, 40);
        public static readonly Color GoldBorderMuted = Color.FromArgb(70, 55, 20);
        public static readonly Color CyanAccent = Color.FromArgb(10, 200, 185);
        public static readonly Color DiscordBlue = Color.FromArgb(88, 101, 242);
        public static readonly Color DiscordText = Color.FromArgb(180, 194, 255);
        public static readonly Color TextMuted = Color.FromArgb(160, 155, 140);
        public static readonly Color BorderSlate = Color.FromArgb(30, 40, 55);
    }

    public enum HextechButtonStyle
    {
        PlayGold,
        TealAction,
        GoldOutline,
        Discord,
        NavTab,
        WindowCaption
    }

    public sealed class HextechButton : Control
    {
        private bool _hover;
        private bool _down;
        private HextechButtonStyle _style = HextechButtonStyle.GoldOutline;
        private bool _selectedTab;
        private int _chamfer = 8;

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

        public int ChamferSize
        {
            get { return _chamfer; }
            set { _chamfer = value; Invalidate(); }
        }

        public HextechButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Selectable | ControlStyles.ResizeRedraw, true);
            Cursor = Cursors.Hand;
            Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            Size = new Size(120, 34);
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
            bool wasDown = _down;
            _down = false;
            Invalidate();
            if (wasDown && Enabled && ClientRectangle.Contains(e.Location)) OnClick(EventArgs.Empty);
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

        private static GraphicsPath MakeChamferPath(Rectangle r, int cut)
        {
            var path = new GraphicsPath();
            if (cut <= 0)
            {
                path.AddRectangle(r);
                return path;
            }
            path.AddLine(r.Left + cut, r.Top, r.Right - cut, r.Top);
            path.AddLine(r.Right - cut, r.Top, r.Right, r.Top + cut);
            path.AddLine(r.Right, r.Top + cut, r.Right, r.Bottom - cut);
            path.AddLine(r.Right, r.Bottom - cut, r.Right - cut, r.Bottom);
            path.AddLine(r.Right - cut, r.Bottom, r.Left + cut, r.Bottom);
            path.AddLine(r.Left + cut, r.Bottom, r.Left, r.Bottom - cut);
            path.AddLine(r.Left, r.Bottom - cut, r.Left, r.Top + cut);
            path.CloseFigure();
            return path;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            if (_style == HextechButtonStyle.NavTab)
            {
                using (var bg = new SolidBrush(HextechColors.BgPanel)) g.FillRectangle(bg, ClientRectangle);
                if (_selectedTab)
                {
                    using (var ind = new LinearGradientBrush(new Point(0, Height - 4), new Point(Width, Height - 4), Color.FromArgb(40, 200, 170, 110), HextechColors.GoldPrimary))
                    {
                        g.FillRectangle(ind, 8, Height - 3, Width - 16, 3);
                    }
                }
                Color tc = _selectedTab ? HextechColors.GoldBright : (_hover ? HextechColors.GoldPrimary : HextechColors.TextMuted);
                TextRenderer.DrawText(g, Text, Font, ClientRectangle, tc, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
                return;
            }

            if (_style == HextechButtonStyle.WindowCaption)
            {
                Color capBg = _hover ? Color.FromArgb(30, 46, 74) : HextechColors.BgPanel;
                using (var bg = new SolidBrush(capBg)) g.FillRectangle(bg, ClientRectangle);
                TextRenderer.DrawText(g, Text, Font, ClientRectangle, _hover ? Color.White : HextechColors.TextMuted, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
                return;
            }

            Color cTop = Color.FromArgb(24, 34, 52);
            Color cBot = Color.FromArgb(14, 22, 36);
            Color border = HextechColors.GoldBorderMuted;
            Color textColor = HextechColors.GoldBright;
            int cut = (_style == HextechButtonStyle.PlayGold || _style == HextechButtonStyle.TealAction) ? _chamfer : 2;

            if (!Enabled)
            {
                cTop = Color.FromArgb(22, 29, 41);
                cBot = Color.FromArgb(15, 20, 29);
                border = Color.FromArgb(52, 60, 74);
                textColor = Color.FromArgb(132, 138, 150);
            }
            else if (_style == HextechButtonStyle.PlayGold)
            {
                cTop = _hover ? Color.FromArgb(224, 178, 86) : Color.FromArgb(200, 155, 60);
                cBot = _down ? Color.FromArgb(110, 78, 28) : Color.FromArgb(138, 98, 36);
                border = Color.FromArgb(244, 220, 156);
                textColor = HextechColors.BgVoid;
            }
            else if (_style == HextechButtonStyle.TealAction)
            {
                cTop = _hover ? Color.FromArgb(26, 222, 206) : HextechColors.CyanAccent;
                cBot = _down ? Color.FromArgb(6, 118, 110) : Color.FromArgb(8, 146, 136);
                border = Color.FromArgb(164, 245, 238);
                textColor = HextechColors.BgVoid;
            }
            else if (_style == HextechButtonStyle.Discord)
            {
                cTop = _hover ? Color.FromArgb(44, 54, 102) : Color.FromArgb(24, 30, 58);
                cBot = Color.FromArgb(17, 22, 42);
                border = HextechColors.DiscordBlue;
                textColor = HextechColors.DiscordText;
            }
            else
            {
                cTop = _hover ? Color.FromArgb(30, 42, 66) : Color.FromArgb(16, 28, 48);
                cBot = Color.FromArgb(9, 18, 32);
                border = _hover ? HextechColors.GoldPrimary : HextechColors.GoldDark;
                textColor = _hover ? HextechColors.GoldBright : HextechColors.GoldPrimary;
            }

            using (var gp = MakeChamferPath(r, cut))
            using (var brush = new LinearGradientBrush(r, cTop, cBot, LinearGradientMode.Vertical))
            using (var pen = new Pen(border, _style == HextechButtonStyle.PlayGold ? 1.6f : 1.1f))
            {
                g.FillPath(brush, gp);
                g.DrawPath(pen, gp);
            }

            if (Focused && ShowFocusCues)
            {
                Rectangle fr = Rectangle.Inflate(r, -3, -3);
                ControlPaint.DrawFocusRectangle(g, fr, HextechColors.CyanAccent, Color.Transparent);
            }

            Rectangle tr = _down ? new Rectangle(0, 1, Width, Height) : ClientRectangle;
            TextRenderer.DrawText(g, Text, Font, tr, textColor, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
        }
    }

    public sealed class HextechProgressBar : Control
    {
        private int _val;
        public int Value
        {
            get { return _val; }
            set { _val = Math.Max(0, Math.Min(100, value)); Invalidate(); }
        }

        public HextechProgressBar()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            Size = new Size(340, 10);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            using (var bg = new SolidBrush(HextechColors.BgDarkInput))
            using (var bdr = new Pen(HextechColors.BorderSlate, 1f))
            {
                g.FillRectangle(bg, r);
                g.DrawRectangle(bdr, r);
            }
            if (_val > 0)
            {
                int fillW = Math.Max(4, (int)((Width - 2) * (_val / 100.0)));
                Rectangle fr = new Rectangle(1, 1, fillW, Math.Max(2, Height - 2));
                using (var fill = new LinearGradientBrush(fr, HextechColors.CyanAccent, HextechColors.GoldPrimary, LinearGradientMode.Horizontal))
                {
                    g.FillRectangle(fill, fr);
                }
            }
        }
    }

    public sealed class ServerProfileEntry
    {
        public string Id = "";
        public string Name = "";
        public string ShortCode = "";
        public string Season = "";
        public string ExpRate = "150x";
        public string DropRate = "40%";
        public string HeroAssetName = "hero_seasonx.jpg";
        public string WebBaseUrl = "";
        public string WebsiteUrl = "";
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
        public string RealmsSummary = "";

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

        public static LauncherIniConfig LoadFromClientRoot(string rootDir)
        {
            var cfg = new LauncherIniConfig();
            string effectiveRoot = ResolveLauncherRoot(rootDir);
            string iniPath = Path.Combine(effectiveRoot, cfg.AssetsDir, "launcher.ini");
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

                        loaded.Add(new ServerProfileEntry {
                            Id = srvId,
                            Name = s.ContainsKey("Name") ? s["Name"] : (existing != null ? existing.Name : srvId),
                            ShortCode = s.ContainsKey("ShortCode") ? s["ShortCode"] : (existing != null ? existing.ShortCode : srvId),
                            Season = s.ContainsKey("Season") ? s["Season"] : (existing != null ? existing.Season : ""),
                            ExpRate = existing != null ? existing.ExpRate : "150x",
                            DropRate = existing != null ? existing.DropRate : "40%",
                            HeroAssetName = existing != null ? existing.HeroAssetName : "hero_seasonx.jpg",
                            WebBaseUrl = !string.IsNullOrWhiteSpace(iniBaseUrl) ? iniBaseUrl : (existing != null ? existing.WebBaseUrl : ""),
                            WebsiteUrl = existing != null ? existing.WebsiteUrl : "",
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
                            DiscordInvite = s.ContainsKey("DiscordInvite") ? s["DiscordInvite"] : "",
                            RealmsSummary = existing != null ? existing.RealmsSummary : ""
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
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(12) };
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 16777216 };
        private readonly string _launcherRoot = AppDomain.CurrentDomain.BaseDirectory;
        private readonly LauncherIniConfig _cfg;
        private readonly List<Mutex> _heldMutexes = new List<Mutex>();
        private readonly Dictionary<string, Image> _imageCache = new Dictionary<string, Image>(StringComparer.OrdinalIgnoreCase);

        private bool _dragging;
        private Point _dragStart;
        private string _activeTab = "home";

        private readonly Panel _topBar = new Panel();
        private readonly Panel _serverRail = new Panel();
        private readonly Panel _homeModule = new Panel();
        private readonly Panel _heroBanner = new Panel();
        private readonly Panel _chatModule = new Panel();
        private readonly Panel _settingsModule = new Panel();
        private readonly Panel _bottomDock = new Panel();

        private readonly ListBox _serverListBox = new ListBox();
        private readonly Label _profileNameLabel = new Label();
        private readonly Label _profileMetaLabel = new Label();
        private readonly Label _networkTitle = new Label();
        private readonly Label _realmsTitleLabel = new Label();
        private readonly Label _realmsBodyLabel = new Label();
        private readonly HextechButton _portalLinkButton = new HextechButton();
        private readonly HextechButton _railDiscordButton = new HextechButton();

        private readonly Label _logoBadgeLabel = new Label();
        private readonly HextechButton _homeTabButton = new HextechButton();
        private readonly HextechButton _chatTabButton = new HextechButton();
        private readonly HextechButton _settingsTabButton = new HextechButton();
        private readonly HextechButton _discordButton = new HextechButton();
        private readonly HextechButton _updateButton = new HextechButton();
        private readonly HextechButton _minButton = new HextechButton();
        private readonly HextechButton _closeButton = new HextechButton();

        private readonly HextechButton _heroInstallButton = new HextechButton();
        private readonly HextechButton _playButton = new HextechButton();
        private readonly Label _statusLabel = new Label();
        private readonly Label _versionRightLabel = new Label();
        private readonly Label _installPathLabel = new Label();
        private readonly HextechProgressBar _progressBar = new HextechProgressBar();

        private readonly Label _ratesCardTitle = new Label();
        private readonly Label _ratesCardSub = new Label();
        private readonly Label _siegeCardTitle = new Label();
        private readonly Label _siegeCardSub = new Label();
        private readonly HextechButton _quickChatCardButton = new HextechButton();

        private readonly CheckBox _windowModeBox = new CheckBox();
        private readonly ComboBox _resolutionBox = new ComboBox();
        private readonly ComboBox _presetBox = new ComboBox();

        private readonly Label _chatHeaderLabel = new Label();
        private readonly HextechButton _chatRefreshButton = new HextechButton();
        private readonly RichTextBox _chatFeedBox = new RichTextBox();
        private readonly TextBox _chatInputBox = new TextBox();
        private readonly HextechButton _chatSendButton = new HextechButton();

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
            string assetBase = LauncherIniConfig.ResolveLauncherRoot(_launcherRoot);
            Directory.CreateDirectory(Path.Combine(assetBase, _cfg.AssetsDir));
            Directory.CreateDirectory(Path.Combine(assetBase, _cfg.CacheDir));

            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer, true);
            AutoScaleMode = AutoScaleMode.None;
            FormBorderStyle = FormBorderStyle.None;
            Text = _cfg.NetworkName + " — Multi-Server Launcher (800x600)";
            AccessibleName = _cfg.NetworkName + " Multi-Server Launcher Window";
            AccessibleDescription = "League-style Hextech game launcher supporting full .zip installation, silent updates, 30-message Game Chat, Discord integration, and config.ini configuration.";
            Size = new Size(800, 600);
            ClientSize = new Size(800, 600);
            KeyPreview = true;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = HextechColors.BgVoid;
            ForeColor = HextechColors.GoldBright;

            PreloadBundledAssets();
            BuildTopActionBar();
            BuildServerRail();
            BuildHomeModule();
            BuildChatModule();
            BuildSettingsModule();
            BuildBottomDock();

            Paint += (s, e) =>
            {
                using (var pen = new Pen(HextechColors.GoldDark, 1.5f))
                {
                    e.Graphics.DrawRectangle(pen, 0, 0, Width - 1, Height - 1);
                }
            };

            KeyDown += async (sender, e) =>
            {
                if (e.KeyCode == Keys.F5 && _updateButton.Enabled)
                    await RunAutoUpdateAsync(ActiveServer);
                else if (e.Alt && e.KeyCode == Keys.D1)
                    SwitchModuleTab("home");
                else if (e.Alt && e.KeyCode == Keys.D2)
                {
                    SwitchModuleTab("chat");
                    await LoadChatMessagesAsync(ActiveServer);
                }
                else if (e.Alt && e.KeyCode == Keys.D3)
                    SwitchModuleTab("settings");
            };

            Controls.AddRange(new Control[] {
                _topBar, _serverRail, _homeModule, _chatModule, _settingsModule, _bottomDock
            });

            SwitchModuleTab("home");
            RefreshServerStateUi();
            Shown += async delegate { await LoadChatMessagesAsync(ActiveServer); };
        }

        private void PreloadBundledAssets()
        {
            string assetBase = LauncherIniConfig.ResolveLauncherRoot(_launcherRoot);
            string assetsFolder = Path.Combine(assetBase, _cfg.AssetsDir, "assets");
            if (!Directory.Exists(assetsFolder)) return;
            foreach (string file in Directory.GetFiles(assetsFolder, "*.jpg"))
            {
                try
                {
                    using (var fs = File.OpenRead(file))
                    using (var img = Image.FromStream(fs))
                    {
                        _imageCache[Path.GetFileName(file)] = new Bitmap(img);
                    }
                }
                catch { }
            }
        }

        private Image GetAssetImage(string assetName)
        {
            if (string.IsNullOrEmpty(assetName)) return null;
            if (_imageCache.ContainsKey(assetName)) return _imageCache[assetName];
            return _imageCache.ContainsKey("hero_seasonx.jpg") ? _imageCache["hero_seasonx.jpg"] : null;
        }

        private void AttachDragHandlers(Control ctrl)
        {
            ctrl.MouseDown += (s, e) =>
            {
                if (e.Button == MouseButtons.Left) { _dragging = true; _dragStart = e.Location; }
            };
            ctrl.MouseMove += (s, e) =>
            {
                if (_dragging)
                {
                    Point p = PointToScreen(e.Location);
                    Location = new Point(p.X - _dragStart.X, p.Y - _dragStart.Y);
                }
            };
            ctrl.MouseUp += (s, e) => { _dragging = false; };
        }

        private void BuildTopActionBar()
        {
            _topBar.SetBounds(1, 1, 798, 60);
            _topBar.BackColor = HextechColors.BgPanel;
            _topBar.Paint += (s, e) =>
            {
                using (var pen = new Pen(HextechColors.BorderSlate, 1f))
                {
                    e.Graphics.DrawLine(pen, 0, _topBar.Height - 1, _topBar.Width, _topBar.Height - 1);
                }
                using (var crest = new LinearGradientBrush(new Rectangle(14, 14, 32, 32), HextechColors.GoldBright, HextechColors.GoldDark, LinearGradientMode.ForwardDiagonal))
                {
                    e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                    Point[] diamond = new Point[] { new Point(30, 14), new Point(46, 30), new Point(30, 46), new Point(14, 30) };
                    e.Graphics.FillPolygon(crest, diamond);
                    using (var p = new Pen(HextechColors.CyanAccent, 1.4f)) e.Graphics.DrawPolygon(p, diamond);
                }
            };
            AttachDragHandlers(_topBar);

            _logoBadgeLabel.Text = "MU ONLINE";
            _logoBadgeLabel.Font = new Font("Georgia", 11f, FontStyle.Bold);
            _logoBadgeLabel.ForeColor = HextechColors.GoldBright;
            _logoBadgeLabel.SetBounds(54, 18, 118, 24);
            AttachDragHandlers(_logoBadgeLabel);

            _homeTabButton.Text = "HOME (Alt+1)";
            _homeTabButton.AccessibleName = "Home Overview Tab";
            _homeTabButton.Style = HextechButtonStyle.NavTab;
            _homeTabButton.SetBounds(176, 10, 108, 42);
            _homeTabButton.Click += delegate { SwitchModuleTab("home"); };

            _chatTabButton.Text = "CHAT (Alt+2)";
            _chatTabButton.AccessibleName = "Game Chat 30 Messages Tab";
            _chatTabButton.Style = HextechButtonStyle.NavTab;
            _chatTabButton.SetBounds(286, 10, 108, 42);
            _chatTabButton.Click += async delegate { SwitchModuleTab("chat"); await LoadChatMessagesAsync(ActiveServer); };

            _settingsTabButton.Text = "CONFIG";
            _settingsTabButton.AccessibleName = "Client Options and config.ini Tab";
            _settingsTabButton.Style = HextechButtonStyle.NavTab;
            _settingsTabButton.SetBounds(396, 10, 82, 42);
            _settingsTabButton.Click += delegate { SwitchModuleTab("settings"); };

            _discordButton.Text = "DISCORD";
            _discordButton.AccessibleName = "Join Server Discord";
            _discordButton.Style = HextechButtonStyle.Discord;
            _discordButton.SetBounds(490, 15, 90, 30);
            _discordButton.Click += delegate {
                if (!string.IsNullOrWhiteSpace(ActiveServer.DiscordInvite))
                    Process.Start(new ProcessStartInfo(ActiveServer.DiscordInvite) { UseShellExecute = true });
            };

            _updateButton.Text = "SYNC (F5)";
            _updateButton.AccessibleName = "Verify and Sync Client";
            _updateButton.Style = HextechButtonStyle.GoldOutline;
            _updateButton.SetBounds(588, 15, 114, 30);
            _updateButton.Click += async delegate { await RunAutoUpdateAsync(ActiveServer); };

            _minButton.Text = "_";
            _minButton.AccessibleName = "Minimize Launcher Window";
            _minButton.Style = HextechButtonStyle.WindowCaption;
            _minButton.SetBounds(726, 8, 30, 26);
            _minButton.Click += delegate { WindowState = FormWindowState.Minimized; };

            _closeButton.Text = "X";
            _closeButton.AccessibleName = "Close Launcher Window";
            _closeButton.Style = HextechButtonStyle.WindowCaption;
            _closeButton.SetBounds(760, 8, 30, 26);
            _closeButton.Click += delegate { Close(); };

            _topBar.Controls.AddRange(new Control[] {
                _logoBadgeLabel, _homeTabButton, _chatTabButton, _settingsTabButton,
                _discordButton, _updateButton, _minButton, _closeButton
            });
        }

        private void BuildServerRail()
        {
            _serverRail.SetBounds(570, 61, 229, 538);
            _serverRail.BackColor = HextechColors.BgPanel;
            _serverRail.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                using (var pen = new Pen(HextechColors.BorderSlate, 1f))
                {
                    g.DrawLine(pen, 0, 0, 0, _serverRail.Height);
                    g.DrawLine(pen, 0, 66, _serverRail.Width, 66);
                }
                Image crest = GetAssetImage("crest.jpg");
                Rectangle avatarRect = new Rectangle(14, 14, 38, 38);
                if (crest != null)
                {
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    g.DrawImage(crest, avatarRect);
                }
                else
                {
                    using (var ab = new SolidBrush(HextechColors.BgCard)) g.FillRectangle(ab, avatarRect);
                }
                using (var ap = new Pen(HextechColors.GoldPrimary, 1.5f)) g.DrawRectangle(ap, avatarRect);
            };

            _profileNameLabel.Text = "DARK_KNIGHT_99";
            _profileNameLabel.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            _profileNameLabel.ForeColor = HextechColors.GoldBright;
            _profileNameLabel.SetBounds(60, 15, 160, 20);

            _profileMetaLabel.Text = "Season X · High Preset";
            _profileMetaLabel.Font = new Font("Segoe UI", 8f);
            _profileMetaLabel.ForeColor = HextechColors.CyanAccent;
            _profileMetaLabel.SetBounds(60, 35, 160, 18);

            _networkTitle.Text = "GAME SERVERS (" + _cfg.Servers.Count + ")";
            _networkTitle.AccessibleName = "Game Servers Heading";
            _networkTitle.Font = new Font("Segoe UI", 8f, FontStyle.Bold);
            _networkTitle.ForeColor = HextechColors.TextMuted;
            _networkTitle.SetBounds(12, 76, 204, 18);

            _serverListBox.AccessibleName = "Game Server Selector List";
            _serverListBox.AccessibleDescription = "Switch between configured Season X, Classic 99b, and Season 6 game servers.";
            _serverListBox.BackColor = HextechColors.BgPanel;
            _serverListBox.BorderStyle = BorderStyle.None;
            _serverListBox.DrawMode = DrawMode.OwnerDrawFixed;
            _serverListBox.ItemHeight = 46;
            _serverListBox.SetBounds(10, 98, 209, 238);
            _serverListBox.DrawItem += (s, e) =>
            {
                if (e.Index < 0 || e.Index >= _serverListBox.Items.Count) return;
                ServerProfileEntry srv = (ServerProfileEntry)_serverListBox.Items[e.Index];
                bool selected = (e.State & DrawItemState.Selected) == DrawItemState.Selected;
                bool installed = File.Exists(Path.Combine(srv.InstallDir, srv.ExecutableName));

                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                using (var clearBrush = new SolidBrush(HextechColors.BgPanel)) g.FillRectangle(clearBrush, e.Bounds);

                Rectangle card = new Rectangle(e.Bounds.X + 2, e.Bounds.Y + 3, e.Bounds.Width - 6, e.Bounds.Height - 6);
                using (var bg = new SolidBrush(selected ? Color.FromArgb(19, 39, 72) : HextechColors.BgCard))
                using (var bdr = new Pen(selected ? HextechColors.GoldPrimary : HextechColors.BorderSlate, 1f))
                {
                    g.FillRectangle(bg, card);
                    g.DrawRectangle(bdr, card);
                }
                if (selected)
                {
                    using (var bar = new SolidBrush(HextechColors.CyanAccent))
                        g.FillRectangle(bar, card.X, card.Y, 3, card.Height);
                }

                Rectangle codeRect = new Rectangle(card.X + 10, card.Y + 6, 108, 16);
                using (var codeFont = new Font("Segoe UI", 7.5f, FontStyle.Bold))
                    TextRenderer.DrawText(g, srv.ShortCode.ToUpperInvariant(), codeFont, codeRect, selected ? HextechColors.GoldPrimary : HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.NoPrefix);

                Rectangle badgeRect = new Rectangle(card.Right - 64, card.Y + 5, 56, 16);
                using (var badgeFont = new Font("Segoe UI", 7.5f, FontStyle.Bold))
                    TextRenderer.DrawText(g, installed ? "READY" : ".ZIP", badgeFont, badgeRect, installed ? HextechColors.CyanAccent : HextechColors.GoldPrimary, TextFormatFlags.Right | TextFormatFlags.NoPrefix);

                Rectangle titleRect = new Rectangle(card.X + 10, card.Y + 21, card.Width - 18, 18);
                using (var titleFont = new Font("Segoe UI", 9f, FontStyle.Bold))
                    TextRenderer.DrawText(g, srv.Name, titleFont, titleRect, HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            };
            foreach (var srv in _cfg.Servers) _serverListBox.Items.Add(srv);
            _serverListBox.SelectedIndex = 0;
            _serverListBox.SelectedIndexChanged += async delegate
            {
                RefreshServerStateUi();
                if (_activeTab == "chat") await LoadChatMessagesAsync(ActiveServer);
            };

            _realmsTitleLabel.Text = "ACTIVE REALMS";
            _realmsTitleLabel.Font = new Font("Segoe UI", 8f, FontStyle.Bold);
            _realmsTitleLabel.ForeColor = HextechColors.TextMuted;
            _realmsTitleLabel.SetBounds(12, 344, 204, 18);

            _realmsBodyLabel.Font = new Font("Consolas", 8f);
            _realmsBodyLabel.ForeColor = HextechColors.CyanAccent;
            _realmsBodyLabel.BackColor = HextechColors.BgDarkInput;
            _realmsBodyLabel.Padding = new Padding(8, 6, 8, 6);
            _realmsBodyLabel.SetBounds(12, 366, 205, 108);

            _portalLinkButton.Text = "PORTAL";
            _portalLinkButton.AccessibleName = "Open Server Website";
            _portalLinkButton.Style = HextechButtonStyle.GoldOutline;
            _portalLinkButton.SetBounds(12, 488, 98, 32);
            _portalLinkButton.Click += delegate {
                if (!string.IsNullOrWhiteSpace(ActiveServer.WebsiteUrl))
                    Process.Start(new ProcessStartInfo(ActiveServer.WebsiteUrl) { UseShellExecute = true });
            };

            _railDiscordButton.Text = "DISCORD";
            _railDiscordButton.AccessibleName = "Open Server Discord";
            _railDiscordButton.Style = HextechButtonStyle.Discord;
            _railDiscordButton.SetBounds(118, 488, 99, 32);
            _railDiscordButton.Click += delegate {
                if (!string.IsNullOrWhiteSpace(ActiveServer.DiscordInvite))
                    Process.Start(new ProcessStartInfo(ActiveServer.DiscordInvite) { UseShellExecute = true });
            };

            _serverRail.Controls.AddRange(new Control[] {
                _profileNameLabel, _profileMetaLabel, _networkTitle, _serverListBox,
                _realmsTitleLabel, _realmsBodyLabel, _portalLinkButton, _railDiscordButton
            });
        }

        private void BuildHomeModule()
        {
            _homeModule.SetBounds(1, 61, 569, 456);
            _homeModule.BackColor = HextechColors.BgVoid;

            _heroBanner.SetBounds(14, 12, 541, 286);
            _heroBanner.BackColor = HextechColors.BgPanel;
            _heroBanner.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                var srv = ActiveServer;

                Image art = GetAssetImage(srv.HeroAssetName);
                Rectangle full = _heroBanner.ClientRectangle;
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
                    using (var hexBg = new LinearGradientBrush(full, Color.FromArgb(14, 34, 68), Color.FromArgb(4, 14, 30), LinearGradientMode.ForwardDiagonal))
                        g.FillRectangle(hexBg, full);
                    using (var arcPen = new Pen(Color.FromArgb(55, 10, 200, 185), 2f))
                        g.DrawEllipse(arcPen, full.Width - 190, -40, 220, 220);
                }
                using (var overlay = new LinearGradientBrush(full, Color.FromArgb(45, 1, 10, 19), Color.FromArgb(245, 1, 10, 19), LinearGradientMode.Vertical))
                {
                    g.FillRectangle(overlay, full);
                }
                using (var sideFade = new LinearGradientBrush(full, Color.FromArgb(190, 1, 10, 19), Color.FromArgb(20, 1, 10, 19), LinearGradientMode.Horizontal))
                {
                    g.FillRectangle(sideFade, full);
                }
                using (var bdr = new Pen(HextechColors.GoldDark, 1.2f))
                {
                    g.DrawRectangle(bdr, 0, 0, full.Width - 1, full.Height - 1);
                }

                string seasonUpper = (srv.Season ?? "").ToUpperInvariant();
                using (var fSeason = new Font("Segoe UI", 8.5f, FontStyle.Bold))
                    TextRenderer.DrawText(g, seasonUpper + "  ·  v" + srv.ClientVersion, fSeason, new Rectangle(22, 114, 480, 20), HextechColors.GoldPrimary, TextFormatFlags.Left | TextFormatFlags.NoPrefix);
                using (var fTitle = new Font("Georgia", 20f, FontStyle.Bold))
                    TextRenderer.DrawText(g, srv.Name.ToUpperInvariant(), fTitle, new Rectangle(20, 136, 500, 38), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                using (var fMeta = new Font("Segoe UI", 9f))
                    TextRenderer.DrawText(g, "EXP " + srv.ExpRate + "  ·  Drop " + srv.DropRate + "  ·  ConnectServer " + srv.ConnectServerHost + ":" + srv.ConnectServerPort, fMeta, new Rectangle(22, 180, 500, 22), Color.FromArgb(215, 220, 228), TextFormatFlags.Left | TextFormatFlags.NoPrefix);
                using (var fRoot = new Font("Consolas", 8f))
                    TextRenderer.DrawText(g, "%root%: " + srv.InstallDir, fRoot, new Rectangle(22, 204, 500, 18), HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            };

            _heroInstallButton.Text = "INSTALL .ZIP CLIENT";
            _heroInstallButton.AccessibleName = "Download and Install Full Client .zip";
            _heroInstallButton.Style = HextechButtonStyle.TealAction;
            _heroInstallButton.SetBounds(22, 232, 210, 38);
            _heroInstallButton.Click += async delegate { await InstallZipClientAsync(ActiveServer); };
            _heroBanner.Controls.Add(_heroInstallButton);

            Panel card1 = BuildInfoCard(14, 312, 174, 128, "SERVER RATES", out _ratesCardTitle, out _ratesCardSub);
            Panel card2 = BuildInfoCard(198, 312, 174, 128, "REALM ENDPOINT", out _siegeCardTitle, out _siegeCardSub);

            _quickChatCardButton.Text = "OPEN GAME CHAT\\r\\n(LAST 30 MSGS)";
            _quickChatCardButton.AccessibleName = "Open Game Chat Tab";
            _quickChatCardButton.Style = HextechButtonStyle.GoldOutline;
            _quickChatCardButton.SetBounds(382, 312, 173, 128);
            _quickChatCardButton.Click += async delegate { SwitchModuleTab("chat"); await LoadChatMessagesAsync(ActiveServer); };

            _homeModule.Controls.AddRange(new Control[] { _heroBanner, card1, card2, _quickChatCardButton });
        }

        private Panel BuildInfoCard(int x, int y, int w, int h, string kicker, out Label titleLbl, out Label subLbl)
        {
            Panel p = new Panel();
            p.SetBounds(x, y, w, h);
            p.BackColor = HextechColors.BgCard;
            p.Paint += (s, e) =>
            {
                using (var bdr = new Pen(HextechColors.GoldBorderMuted, 1f))
                    e.Graphics.DrawRectangle(bdr, 0, 0, p.Width - 1, p.Height - 1);
            };

            Label k = new Label();
            k.Text = kicker;
            k.Font = new Font("Segoe UI", 7.5f, FontStyle.Bold);
            k.ForeColor = HextechColors.CyanAccent;
            k.SetBounds(12, 12, w - 24, 16);

            titleLbl = new Label();
            titleLbl.Font = new Font("Segoe UI", 9.5f, FontStyle.Bold);
            titleLbl.ForeColor = HextechColors.GoldBright;
            titleLbl.SetBounds(12, 34, w - 24, 38);

            subLbl = new Label();
            subLbl.Font = new Font("Segoe UI", 8f);
            subLbl.ForeColor = HextechColors.TextMuted;
            subLbl.SetBounds(12, 76, w - 24, 40);

            p.Controls.AddRange(new Control[] { k, titleLbl, subLbl });
            return p;
        }

        private void BuildChatModule()
        {
            _chatModule.SetBounds(1, 61, 569, 456);
            _chatModule.BackColor = HextechColors.BgVoid;

            _chatHeaderLabel.Text = "GAME CHAT LAST 30 MESSAGES · DISCORD BRIDGE";
            _chatHeaderLabel.Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            _chatHeaderLabel.ForeColor = HextechColors.GoldPrimary;
            _chatHeaderLabel.SetBounds(16, 14, 430, 22);

            _chatRefreshButton.Text = "REFRESH";
            _chatRefreshButton.AccessibleName = "Refresh Game Chat Feed";
            _chatRefreshButton.Style = HextechButtonStyle.GoldOutline;
            _chatRefreshButton.SetBounds(465, 10, 90, 28);
            _chatRefreshButton.Click += async delegate { await LoadChatMessagesAsync(ActiveServer); };

            Panel feedFrame = new Panel();
            feedFrame.SetBounds(14, 44, 541, 350);
            feedFrame.BackColor = HextechColors.BgDarkInput;
            feedFrame.Padding = new Padding(10);
            feedFrame.Paint += (s, e) =>
            {
                using (var bdr = new Pen(HextechColors.GoldBorderMuted, 1.1f))
                    e.Graphics.DrawRectangle(bdr, 0, 0, feedFrame.Width - 1, feedFrame.Height - 1);
            };

            _chatFeedBox.Dock = DockStyle.Fill;
            _chatFeedBox.ReadOnly = true;
            _chatFeedBox.WordWrap = true;
            _chatFeedBox.BorderStyle = BorderStyle.None;
            _chatFeedBox.ScrollBars = RichTextBoxScrollBars.Vertical;
            _chatFeedBox.BackColor = HextechColors.BgDarkInput;
            _chatFeedBox.ForeColor = HextechColors.GoldBright;
            _chatFeedBox.Font = new Font("Segoe UI", 9.5f);
            _chatFeedBox.AccessibleName = "Game Chat Last 30 Messages";
            feedFrame.Controls.Add(_chatFeedBox);

            _chatInputBox.AccessibleName = "Send Game Chat Message";
            _chatInputBox.BackColor = HextechColors.BgPanel;
            _chatInputBox.ForeColor = HextechColors.GoldBright;
            _chatInputBox.BorderStyle = BorderStyle.FixedSingle;
            _chatInputBox.Font = new Font("Segoe UI", 10f);
            _chatInputBox.SetBounds(14, 406, 434, 34);
            _chatInputBox.KeyDown += async (s, e) =>
            {
                if (e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; await SendChatMessageAsync(ActiveServer); }
            };

            _chatSendButton.Text = "SEND";
            _chatSendButton.AccessibleName = "Send Chat Message";
            _chatSendButton.Style = HextechButtonStyle.PlayGold;
            _chatSendButton.ChamferSize = 4;
            _chatSendButton.SetBounds(456, 405, 99, 34);
            _chatSendButton.Click += async delegate { await SendChatMessageAsync(ActiveServer); };

            _chatModule.Controls.AddRange(new Control[] {
                _chatHeaderLabel, _chatRefreshButton, feedFrame, _chatInputBox, _chatSendButton
            });
        }

        private void BuildSettingsModule()
        {
            _settingsModule.SetBounds(1, 61, 569, 456);
            _settingsModule.BackColor = HextechColors.BgVoid;

            Label hdr = new Label();
            hdr.Text = "CLIENT OPTIONS & %root%\\\\config.ini";
            hdr.Font = new Font("Georgia", 13f, FontStyle.Bold);
            hdr.ForeColor = HextechColors.GoldBright;
            hdr.SetBounds(20, 18, 520, 28);

            Label sub = new Label();
            sub.Text = "Synced to HKCU Webzen Registry & %root%\\\\config.ini on PLAY:";
            sub.Font = new Font("Segoe UI", 9f);
            sub.ForeColor = HextechColors.TextMuted;
            sub.SetBounds(20, 50, 520, 20);

            _windowModeBox.Text = "Windowed Mode (HKCU\\\\Software\\\\Webzen\\\\Mu\\\\Config)";
            _windowModeBox.AccessibleName = "Windowed Mode Option";
            _windowModeBox.ForeColor = HextechColors.GoldBright;
            _windowModeBox.Font = new Font("Segoe UI", 9.5f);
            _windowModeBox.Checked = true;
            _windowModeBox.SetBounds(20, 88, 480, 26);

            Label resLbl = new Label { Text = "Resolution", Font = new Font("Segoe UI", 8.5f, FontStyle.Bold), ForeColor = HextechColors.GoldPrimary };
            resLbl.SetBounds(20, 130, 240, 18);
            _resolutionBox.AccessibleName = "Screen Resolution Preset";
            _resolutionBox.DropDownStyle = ComboBoxStyle.DropDownList;
            _resolutionBox.BackColor = HextechColors.BgPanel;
            _resolutionBox.ForeColor = HextechColors.GoldBright;
            _resolutionBox.Items.AddRange(new object[] { "640x480", "800x600", "1024x768", "1280x1024", "1366x768", "1600x900", "1920x1080", "2560x1440" });
            _resolutionBox.SelectedIndex = 6;
            _resolutionBox.SetBounds(20, 152, 240, 28);

            Label preLbl = new Label { Text = "config.ini Graphics Preset", Font = new Font("Segoe UI", 8.5f, FontStyle.Bold), ForeColor = HextechColors.GoldPrimary };
            preLbl.SetBounds(284, 130, 240, 18);
            _presetBox.AccessibleName = "config.ini Graphics Preset";
            _presetBox.DropDownStyle = ComboBoxStyle.DropDownList;
            _presetBox.BackColor = HextechColors.BgPanel;
            _presetBox.ForeColor = HextechColors.GoldBright;
            _presetBox.Items.AddRange(new object[] { "Low (Legacy PC)", "Medium", "High (Default)", "Ultra" });
            _presetBox.SelectedIndex = ${primary.rootConfigIni?.graphics.GraphicsPreset ?? 2};
            _presetBox.SetBounds(284, 152, 240, 28);

            _installPathLabel.Font = new Font("Consolas", 8.5f);
            _installPathLabel.ForeColor = HextechColors.CyanAccent;
            _installPathLabel.SetBounds(20, 206, 520, 44);

            _settingsModule.Controls.AddRange(new Control[] {
                hdr, sub, _windowModeBox, resLbl, _resolutionBox, preLbl, _presetBox, _installPathLabel
            });
        }

        private void BuildBottomDock()
        {
            _bottomDock.SetBounds(1, 517, 569, 82);
            _bottomDock.BackColor = HextechColors.BgPanel;
            _bottomDock.Paint += (s, e) =>
            {
                using (var pen = new Pen(HextechColors.BorderSlate, 1f))
                    e.Graphics.DrawLine(pen, 0, 0, _bottomDock.Width, 0);
            };

            _playButton.Text = "PLAY";
            _playButton.AccessibleName = "Play Selected Server";
            _playButton.AccessibleDescription = "Verifies main.exe pre-flight requirements and launches the selected MuOnline server.";
            _playButton.Style = HextechButtonStyle.PlayGold;
            _playButton.Font = new Font("Georgia", 12f, FontStyle.Bold);
            _playButton.SetBounds(14, 18, 154, 46);
            _playButton.Click += async delegate { await LaunchMainExeAsync(ActiveServer); };

            _statusLabel.Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            _statusLabel.ForeColor = HextechColors.CyanAccent;
            _statusLabel.SetBounds(182, 18, 286, 20);

            _versionRightLabel.Font = new Font("Consolas", 8.5f);
            _versionRightLabel.ForeColor = HextechColors.GoldPrimary;
            _versionRightLabel.TextAlign = ContentAlignment.MiddleRight;
            _versionRightLabel.SetBounds(470, 18, 84, 20);

            _progressBar.AccessibleName = "Client Zip Installation and Update Progress";
            _progressBar.SetBounds(182, 46, 372, 12);

            _bottomDock.Controls.AddRange(new Control[] {
                _playButton, _statusLabel, _versionRightLabel, _progressBar
            });
        }

        private void SwitchModuleTab(string tab)
        {
            _activeTab = tab;
            _homeModule.Visible = (tab == "home");
            _chatModule.Visible = (tab == "chat");
            _settingsModule.Visible = (tab == "settings");
            _homeTabButton.SelectedTab = (tab == "home");
            _chatTabButton.SelectedTab = (tab == "chat");
            _settingsTabButton.SelectedTab = (tab == "settings");
        }

        private void AppendColoredChatLine(string channel, string author, string text)
        {
            Color tagColor = HextechColors.CyanAccent;
            if (string.Equals(channel, "Discord", StringComparison.OrdinalIgnoreCase)) tagColor = HextechColors.DiscordText;
            else if (string.Equals(channel, "Trade", StringComparison.OrdinalIgnoreCase)) tagColor = HextechColors.GoldPrimary;

            _chatFeedBox.SelectionStart = _chatFeedBox.TextLength;
            _chatFeedBox.SelectionColor = tagColor;
            _chatFeedBox.AppendText("[" + channel + "] ");
            _chatFeedBox.SelectionColor = HextechColors.GoldBright;
            _chatFeedBox.AppendText(author + ": ");
            _chatFeedBox.SelectionColor = Color.FromArgb(215, 222, 232);
            _chatFeedBox.AppendText(text + Environment.NewLine);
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

        private async Task LoadChatMessagesAsync(ServerProfileEntry srv)
        {
            if (string.IsNullOrWhiteSpace(srv.ChatUrl)) return;
            try
            {
                string raw = await GetStringWithPhpFallbackAsync(srv.ChatUrl, srv.GetPhpRouteUrl("chat"));
                var dto = Json.Deserialize<Dictionary<string, object>>(raw);
                var list = dto != null && dto.ContainsKey("messages") ? dto["messages"] as ArrayList : null;
                _chatFeedBox.Clear();
                if (list != null && list.Count > 0)
                {
                    foreach (Dictionary<string, object> m in list)
                    {
                        AppendColoredChatLine(Convert.ToString(m["channel"]), Convert.ToString(m["author"]), Convert.ToString(m["text"]));
                    }
                }
                else
                {
                    AppendColoredChatLine("System", srv.ShortCode, "No messages yet. Say hello to " + srv.Name + "!");
                }
            }
            catch (Exception ex)
            {
                _chatFeedBox.Clear();
                AppendColoredChatLine("System", "WebServer", "Unable to reach Game Chat (" + ex.Message + "). Checked: " + srv.ChatUrl + " and " + srv.GetPhpRouteUrl("chat"));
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
                await PostWithPhpFallbackAsync(srv.ChatUrl, srv.GetPhpRouteUrl("chat"), payload);
                _chatInputBox.Text = "";
                await LoadChatMessagesAsync(srv);
            }
            catch { }
        }

        private void RefreshServerStateUi()
        {
            var srv = ActiveServer;
            bool isInstalled = File.Exists(Path.Combine(srv.InstallDir, srv.ExecutableName));
            _profileMetaLabel.Text = srv.ShortCode + " · " + (_presetBox.SelectedItem ?? "High");
            _ratesCardTitle.Text = "EXP " + srv.ExpRate;
            _ratesCardSub.Text = "Drop " + srv.DropRate + Environment.NewLine + "Season: " + srv.Season;
            _siegeCardTitle.Text = srv.ConnectServerHost;
            _siegeCardSub.Text = "Port " + srv.ConnectServerPort + Environment.NewLine + "Client v" + srv.ClientVersion;
            _realmsBodyLabel.Text = string.IsNullOrWhiteSpace(srv.RealmsSummary) ? "Online · Sub-1 Ready" : srv.RealmsSummary.Replace("\\n", Environment.NewLine);
            _installPathLabel.Text = "Client Root (%root%): " + srv.InstallDir + Environment.NewLine + "WebServer Base: " + srv.GetOriginBase();
            _versionRightLabel.Text = "v" + srv.ClientVersion;

            _heroInstallButton.Text = isInstalled ? "VERIFY & UPDATE CLIENT" : "INSTALL .ZIP CLIENT";
            _heroInstallButton.Style = isInstalled ? HextechButtonStyle.GoldOutline : HextechButtonStyle.TealAction;
            _updateButton.Enabled = isInstalled;
            _playButton.Enabled = isInstalled;
            _progressBar.Value = isInstalled ? 100 : 0;
            _statusLabel.Text = isInstalled
                ? "READY TO PLAY — " + srv.Name
                : "NOT INSTALLED — Click INSTALL .ZIP CLIENT";
            _heroBanner.Invalidate();
        }

        // STAGE 1: Full Client .zip Install
        private async Task InstallZipClientAsync(ServerProfileEntry srv)
        {
            if (File.Exists(Path.Combine(srv.InstallDir, srv.ExecutableName)))
            {
                await RunAutoUpdateAsync(srv);
                return;
            }
            _heroInstallButton.Enabled = false;
            _progressBar.Value = 5;
            try
            {
                Directory.CreateDirectory(srv.InstallDir);
                string cacheZipPath = Path.Combine(_launcherRoot, _cfg.CacheDir, srv.ClientZipName);
                Directory.CreateDirectory(Path.GetDirectoryName(cacheZipPath));

                _statusLabel.Text = "Downloading " + srv.ClientZipName + "...";
                HttpResponseMessage resp = null;
                try
                {
                    resp = await Http.GetAsync(srv.ClientZipUrl, HttpCompletionOption.ResponseHeadersRead);
                    if (!resp.IsSuccessStatusCode) { resp.Dispose(); resp = null; }
                }
                catch { resp = null; }

                if (resp == null)
                    resp = await Http.GetAsync(srv.GetPhpRouteUrl("client_zip"), HttpCompletionOption.ResponseHeadersRead);

                using (resp)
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
                            if (totalBytes > 0) _progressBar.Value = Math.Min(65, (int)(received * 65.0 / totalBytes));
                        }
                    }
                }

                _statusLabel.Text = "Extracting .zip to " + srv.InstallDir + "...";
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
                await RunAutoUpdateAsync(srv);
            }
            catch (Exception ex)
            {
                _statusLabel.Text = "Install failed: " + ex.Message;
            }
            finally
            {
                _heroInstallButton.Enabled = true;
            }
        }

        // STAGE 2: Incremental CRC32 Delta AutoUpdate
        private async Task RunAutoUpdateAsync(ServerProfileEntry srv)
        {
            _updateButton.Enabled = false;
            _playButton.Enabled = false;
            _progressBar.Value = 10;
            try
            {
                _statusLabel.Text = "Checking AutoUpdate manifest...";
                string rawJson = await GetStringWithPhpFallbackAsync(srv.ManifestUrl, srv.GetPhpRouteUrl("manifest"));
                var manifest = Json.Deserialize<Dictionary<string, object>>(rawJson);

                bool maint = manifest.ContainsKey("maintenanceMode") && Convert.ToBoolean(manifest["maintenanceMode"]);
                if (maint)
                {
                    _statusLabel.Text = "MAINTENANCE: " + Convert.ToString(manifest["maintenanceMessage"]);
                    return;
                }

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
                    string targetPath = Path.GetFullPath(Path.Combine(srv.InstallDir, safeRel));
                    if (!targetPath.StartsWith(Path.GetFullPath(srv.InstallDir), StringComparison.OrdinalIgnoreCase))
                        throw new InvalidOperationException("Unsafe manifest path: " + rel);

                    bool needsDownload = !File.Exists(targetPath) ||
                        !string.Equals(Crc32Helper.ComputeFileHex(targetPath), expectedCrc, StringComparison.OrdinalIgnoreCase);

                    if (needsDownload)
                    {
                        _statusLabel.Text = "Updating (" + (processed + 1) + "/" + total + ") " + Path.GetFileName(rel);
                        Directory.CreateDirectory(Path.GetDirectoryName(targetPath));
                        string directFileUrl = updateBaseUrl + "/" + rel.TrimStart('/');
                        string phpFileUrl = srv.GetPhpRouteUrl("update_file") + "&file=" + Uri.EscapeDataString(rel.TrimStart('/'));
                        byte[] bytes = await GetBytesWithPhpFallbackAsync(directFileUrl, phpFileUrl);
                        File.WriteAllBytes(targetPath, bytes);
                    }
                    processed++;
                    _progressBar.Value = Math.Min(100, (int)(processed * 100.0 / total));
                }

                _statusLabel.Text = "READY TO PLAY — " + srv.Name + " v" + clientVersion;
                _playButton.Enabled = true;
            }
            catch (Exception ex)
            {
                _statusLabel.Text = "Sync error: " + ex.Message;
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
