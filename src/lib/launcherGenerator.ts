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
      const realmEntries = (srv.realms || [])
        .slice(0, 6)
        .map(
          (r) =>
            `new RealmEntry { Name = "${escapeCSharpString(r.name)}", Type = "${escapeCSharpString(r.type)}", PlayersOnline = ${r.playersOnline}, MaxPlayers = ${Math.max(1, r.maxPlayers)}, Online = ${r.online ? 'true' : 'false'} }`
        )
        .join(', ');
      const newsEntries = (srv.news || [])
        .slice(0, 6)
        .map(
          (n) =>
            `new NewsEntry { Title = "${escapeCSharpString(n.title)}", Category = "${escapeCSharpString(n.category)}", Summary = "${escapeCSharpString(n.summary)}", PublishedAt = "${escapeCSharpString(n.publishedAt)}" }`
        )
        .join(', ');
      const eventEntries = (srv.events || [])
        .slice(0, 6)
        .map(
          (ev) =>
            `new EventEntry { Name = "${escapeCSharpString(ev.name)}", MapName = "${escapeCSharpString(ev.mapName)}", IntervalMinutes = ${Math.max(1, ev.intervalMinutes)}, OffsetMinutes = ${ev.offsetMinutes} }`
        )
        .join(', ');

      const lastMsg = srv.chatMessages && srv.chatMessages.length > 0 ? srv.chatMessages[srv.chatMessages.length - 1] : null;
      const latestChatSnippet = lastMsg ? `${lastMsg.author}: ${lastMsg.text}` : '';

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
                    DiscordInvite = "${escapeCSharpString(srv.discord?.inviteUrl || srv.config.discordUrl)}",
                    DiscordChannel = "${escapeCSharpString(srv.discord?.channelName || '#global-chat')}",
                    InitialChatSnippet = "${escapeCSharpString(latestChatSnippet)}",
                    Realms = new List<RealmEntry> { ${realmEntries} },
                    News = new List<NewsEntry> { ${newsEntries} },
                    Events = new List<EventEntry> { ${eventEntries} }
                }`;
    })
    .join(',\n');

  return `// Compatible with C# 5 (.NET Framework 4.5-4.8 csc.exe) through .NET 8 (Win7 SP1 - Win11)
// 1:1 800x600 League-style Hextech Multi-Server Launcher with Full .zip Client Installer + CRC32 AutoUpdate + News + Events + Game Chat + Discord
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
        public static readonly Color BgShell = Color.FromArgb(4, 11, 22);
        public static readonly Color BgTop = Color.FromArgb(12, 25, 46);
        public static readonly Color BgTopBot = Color.FromArgb(6, 15, 30);
        public static readonly Color BgRail = Color.FromArgb(7, 17, 34);
        public static readonly Color BgRailHead = Color.FromArgb(5, 13, 26);
        public static readonly Color BgCard = Color.FromArgb(9, 20, 40);
        public static readonly Color BgSelectedRow = Color.FromArgb(14, 34, 63);
        public static readonly Color BgChatFeed = Color.FromArgb(2, 8, 18);
        public static readonly Color GoldBright = Color.FromArgb(240, 230, 210);
        public static readonly Color GoldPrimary = Color.FromArgb(200, 170, 110);
        public static readonly Color GoldDark = Color.FromArgb(120, 90, 40);
        public static readonly Color GoldBorderMuted = Color.FromArgb(70, 55, 20);
        public static readonly Color CyanAccent = Color.FromArgb(10, 200, 185);
        public static readonly Color CyanDark = Color.FromArgb(4, 76, 94);
        public static readonly Color EmeraldOnline = Color.FromArgb(52, 211, 153);
        public static readonly Color RedAlert = Color.FromArgb(248, 113, 113);
        public static readonly Color DiscordBlue = Color.FromArgb(78, 93, 148);
        public static readonly Color DiscordText = Color.FromArgb(142, 161, 225);
        public static readonly Color TextMuted = Color.FromArgb(160, 155, 140);
        public static readonly Color BorderSlate = Color.FromArgb(30, 40, 55);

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
    }

    public sealed class DoubleBufferedPanel : Panel
    {
        public DoubleBufferedPanel()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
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
        DarkSolid
    }

    public sealed class HextechButton : Control
    {
        private bool _hover;
        private bool _down;
        private HextechButtonStyle _style = HextechButtonStyle.GoldOutline;
        private bool _selectedTab;
        private bool _showChevron;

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

        public HextechButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Selectable | ControlStyles.ResizeRedraw, true);
            Cursor = Cursors.Hand;
            Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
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

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            if (_style == HextechButtonStyle.NavTab)
            {
                using (var bg = new LinearGradientBrush(ClientRectangle, HextechColors.BgTop, HextechColors.BgTopBot, LinearGradientMode.Vertical))
                    g.FillRectangle(bg, ClientRectangle);
                if (_selectedTab || _hover)
                {
                    Rectangle pill = new Rectangle(2, 5, Width - 5, Height - 12);
                    Color pillTop = _selectedTab ? Color.FromArgb(20, 40, 72) : Color.FromArgb(14, 28, 52);
                    Color pillBot = _selectedTab ? Color.FromArgb(12, 26, 48) : Color.FromArgb(9, 20, 40);
                    using (var gp = HextechColors.MakeRoundedRectPath(pill, 8))
                    using (var pBg = new LinearGradientBrush(pill, pillTop, pillBot, LinearGradientMode.Vertical))
                    {
                        g.FillPath(pBg, gp);
                        if (_selectedTab)
                        {
                            using (var sheen = new Pen(Color.FromArgb(38, 240, 230, 210), 1f))
                                g.DrawPath(sheen, gp);
                        }
                    }
                }
                if (_selectedTab)
                {
                    Rectangle barRect = new Rectangle(6, Height - 3, Math.Max(10, Width - 12), 3);
                    using (var barGp = HextechColors.MakeRoundedRectPath(barRect, 2))
                    using (var ind = new LinearGradientBrush(barRect, Color.FromArgb(40, 200, 170, 110), HextechColors.GoldPrimary, LinearGradientMode.Horizontal))
                        g.FillPath(ind, barGp);
                }
                Color tc = _selectedTab ? HextechColors.GoldBright : (_hover ? HextechColors.GoldBright : HextechColors.TextMuted);
                TextRenderer.DrawText(g, Text, Font, ClientRectangle, tc, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
                return;
            }

            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            Color cTop = HextechColors.BgVoid;
            Color cBot = HextechColors.BgShell;
            Color border = HextechColors.GoldPrimary;
            Color textColor = HextechColors.GoldBright;

            if (!Enabled)
            {
                cTop = Color.FromArgb(14, 21, 33);
                cBot = Color.FromArgb(9, 15, 25);
                border = Color.FromArgb(48, 56, 70);
                textColor = Color.FromArgb(118, 125, 138);
            }
            else if (_style == HextechButtonStyle.PlayGold)
            {
                cTop = _hover ? Color.FromArgb(234, 198, 124) : Color.FromArgb(218, 184, 114);
                cBot = _down ? Color.FromArgb(142, 106, 44) : Color.FromArgb(164, 126, 62);
                border = Color.FromArgb(245, 226, 172);
                textColor = HextechColors.BgVoid;
            }
            else if (_style == HextechButtonStyle.TealOutline)
            {
                cTop = _hover ? HextechColors.CyanAccent : Color.FromArgb(12, 74, 92);
                cBot = _hover ? Color.FromArgb(8, 162, 150) : Color.FromArgb(4, 48, 62);
                border = HextechColors.CyanAccent;
                textColor = _hover ? HextechColors.BgVoid : HextechColors.CyanAccent;
            }
            else if (_style == HextechButtonStyle.Discord)
            {
                cTop = _hover ? Color.FromArgb(44, 54, 96) : Color.FromArgb(30, 38, 70);
                cBot = Color.FromArgb(16, 22, 42);
                border = _hover ? HextechColors.DiscordText : HextechColors.DiscordBlue;
                textColor = HextechColors.DiscordText;
            }
            else if (_style == HextechButtonStyle.DarkSolid)
            {
                cTop = _hover ? Color.FromArgb(24, 42, 70) : Color.FromArgb(14, 26, 48);
                cBot = Color.FromArgb(7, 15, 29);
                border = _hover ? HextechColors.GoldPrimary : Color.FromArgb(42, 58, 82);
                textColor = _hover ? HextechColors.GoldBright : HextechColors.TextMuted;
            }
            else
            {
                cTop = _hover ? HextechColors.GoldPrimary : Color.FromArgb(24, 44, 74);
                cBot = _hover ? Color.FromArgb(168, 132, 68) : Color.FromArgb(10, 20, 38);
                border = HextechColors.GoldPrimary;
                textColor = _hover ? HextechColors.BgVoid : HextechColors.GoldBright;
            }

            using (var gp = HextechColors.MakeRoundedRectPath(r, 10))
            using (var brush = new LinearGradientBrush(r, cTop, cBot, LinearGradientMode.Vertical))
            using (var pen = new Pen(border, 1.2f))
            {
                g.FillPath(brush, gp);
                g.DrawPath(pen, gp);
            }
            if (Enabled && Width > 14 && Height > 10)
            {
                using (var hiPen = new Pen(Color.FromArgb(52, 255, 250, 232), 1f))
                    g.DrawLine(hiPen, 9, 1, Width - 10, 1);
            }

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
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Selectable | ControlStyles.ResizeRedraw, true);
            Cursor = Cursors.Hand;
            Font = new Font("Georgia", 11.5f, FontStyle.Bold);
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

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            using (var back = new SolidBrush(Color.FromArgb(6, 16, 32)))
                g.FillRectangle(back, ClientRectangle);

            Rectangle outer = new Rectangle(1, 1, Width - 3, Height - 3);
            Rectangle inner = new Rectangle(3, 3, Width - 7, Height - 7);

            Color rimTop = Color.FromArgb(255, 241, 201);
            Color rimBot = Color.FromArgb(107, 74, 20);
            Color fillTop = _hover ? Color.FromArgb(232, 174, 62) : Color.FromArgb(204, 145, 44);
            Color fillBot = _down ? Color.FromArgb(95, 58, 12) : Color.FromArgb(128, 72, 16);
            Color fg = HextechColors.GoldBright;

            if (!Enabled)
            {
                rimTop = Color.FromArgb(95, 86, 66);
                rimBot = Color.FromArgb(46, 42, 34);
                fillTop = Color.FromArgb(34, 42, 54);
                fillBot = Color.FromArgb(20, 26, 36);
                fg = Color.FromArgb(148, 152, 160);
            }
            else if (_tone == PlayBevelTone.CyanInstall)
            {
                rimTop = Color.FromArgb(110, 245, 234);
                rimBot = Color.FromArgb(4, 76, 94);
                fillTop = _hover ? Color.FromArgb(24, 206, 194) : Color.FromArgb(10, 158, 162);
                fillBot = _down ? Color.FromArgb(4, 68, 86) : Color.FromArgb(5, 92, 114);
                fg = Color.FromArgb(240, 250, 252);
            }
            else if (_tone == PlayBevelTone.AmberSync)
            {
                rimTop = Color.FromArgb(253, 224, 140);
                rimBot = Color.FromArgb(146, 64, 14);
                fillTop = _hover ? Color.FromArgb(228, 134, 16) : Color.FromArgb(188, 100, 18);
                fillBot = Color.FromArgb(120, 53, 15);
            }

            using (var outerPath = HextechColors.MakeRoundedRectPath(outer, 14))
            using (var rimBrush = new LinearGradientBrush(outer, rimTop, rimBot, LinearGradientMode.Vertical))
            {
                g.FillPath(rimBrush, outerPath);
            }
            using (var innerPath = HextechColors.MakeRoundedRectPath(inner, 12))
            using (var fillBrush = new LinearGradientBrush(inner, fillTop, fillBot, LinearGradientMode.Vertical))
            {
                g.FillPath(fillBrush, innerPath);
            }
            if (Enabled && Width > 32)
            {
                using (var spec = new Pen(Color.FromArgb(92, 255, 250, 232), 1.1f))
                    g.DrawLine(spec, 16, 4, Width - 17, 4);
            }

            int textLeftOffset = 14;
            int cy = Height / 2 + (_down ? 1 : 0);
            Size sz = TextRenderer.MeasureText(g, Text, Font, new Size(Width, Height), TextFormatFlags.NoPrefix);
            int totalW = sz.Width + 16;
            int iconX = Math.Max(22, (Width - totalW) / 2);

            if (_tone == PlayBevelTone.CyanInstall)
            {
                using (var p = new Pen(fg, 1.8f))
                {
                    g.DrawLine(p, iconX + 5, cy - 5, iconX + 5, cy + 3);
                    g.DrawLine(p, iconX + 2, cy, iconX + 5, cy + 3);
                    g.DrawLine(p, iconX + 8, cy, iconX + 5, cy + 3);
                    g.DrawLine(p, iconX + 1, cy + 5, iconX + 9, cy + 5);
                }
            }
            else
            {
                using (var br = new SolidBrush(fg))
                {
                    g.FillPolygon(br, new Point[] {
                        new Point(iconX + 1, cy - 6),
                        new Point(iconX + 11, cy),
                        new Point(iconX + 1, cy + 6)
                    });
                }
            }

            Rectangle textRect = new Rectangle(iconX + textLeftOffset, _down ? 1 : 0, Math.Max(40, Width - (iconX + textLeftOffset) - 10), Height);
            TextRenderer.DrawText(g, Text, Font, textRect, fg, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
        }
    }

    public enum HextechGlyphKind
    {
        Discord,
        Gear,
        IniDoc,
        Sync,
        Minimize,
        Close,
        Notes,
        Chat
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
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Selectable | ControlStyles.ResizeRedraw, true);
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
            bool wasDown = _down;
            _down = false;
            Invalidate();
            if (wasDown && Enabled && ClientRectangle.Contains(e.Location)) OnClick(EventArgs.Empty);
            base.OnMouseUp(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;

            bool isCaption = _glyph == HextechGlyphKind.Minimize || _glyph == HextechGlyphKind.Close;
            if (isCaption)
            {
                using (var clr = new SolidBrush(HextechColors.BgRailHead))
                    g.FillRectangle(clr, ClientRectangle);
                if (_hover)
                {
                    Color capBg = _glyph == HextechGlyphKind.Close ? Color.FromArgb(156, 38, 52) : Color.FromArgb(26, 48, 82);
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
                    else
                    {
                        g.DrawLine(pen, cx - 4, cy - 4, cx + 4, cy + 4);
                        g.DrawLine(pen, cx + 4, cy - 4, cx - 4, cy + 4);
                    }
                }
                return;
            }

            if (_glyph == HextechGlyphKind.Notes || _glyph == HextechGlyphKind.Chat)
            {
                using (var clr = new SolidBrush(Color.FromArgb(6, 16, 32)))
                    g.FillRectangle(clr, ClientRectangle);
                Rectangle tileRect = new Rectangle(0, 0, Width - 1, Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(tileRect, 10))
                using (var bg = new LinearGradientBrush(tileRect, _hover ? Color.FromArgb(22, 42, 74) : Color.FromArgb(14, 28, 52), Color.FromArgb(7, 15, 29), LinearGradientMode.Vertical))
                using (var bdr = new Pen(_hover ? HextechColors.GoldPrimary : Color.FromArgb(40, 56, 80), 1f))
                {
                    g.FillPath(bg, gp);
                    g.DrawPath(bdr, gp);
                }
                Color iconClr = _glyph == HextechGlyphKind.Notes ? HextechColors.GoldPrimary : HextechColors.DiscordText;
                int mx = Width / 2;
                using (var p = new Pen(iconClr, 1.4f))
                {
                    if (_glyph == HextechGlyphKind.Notes)
                    {
                        g.DrawRectangle(p, mx - 5, 6, 10, 12);
                        g.DrawLine(p, mx - 3, 10, mx + 3, 10);
                        g.DrawLine(p, mx - 3, 13, mx + 2, 13);
                    }
                    else
                    {
                        g.DrawEllipse(p, mx - 6, 6, 12, 10);
                        g.DrawLine(p, mx - 3, 16, mx - 5, 19);
                    }
                }
                using (var f = new Font("Segoe UI", 7f, FontStyle.Bold))
                {
                    TextRenderer.DrawText(g, Text.ToUpperInvariant(), f, new Rectangle(0, 22, Width, 16), _hover ? HextechColors.GoldBright : HextechColors.TextMuted, TextFormatFlags.HorizontalCenter | TextFormatFlags.Top | TextFormatFlags.NoPrefix);
                }
                return;
            }

            Rectangle box = new Rectangle(0, 0, Width - 1, Height - 1);
            Color bgTop = _glyph == HextechGlyphKind.Discord
                ? (_hover ? Color.FromArgb(42, 52, 92) : Color.FromArgb(30, 38, 70))
                : (_active ? Color.FromArgb(24, 48, 86) : (_hover ? Color.FromArgb(20, 38, 66) : Color.FromArgb(12, 24, 44)));
            Color bgBot = _glyph == HextechGlyphKind.Discord ? Color.FromArgb(16, 22, 42) : Color.FromArgb(6, 14, 28);
            Color border = _glyph == HextechGlyphKind.Discord
                ? (_hover ? HextechColors.DiscordText : HextechColors.DiscordBlue)
                : ((_hover || _active) ? HextechColors.GoldPrimary : Color.FromArgb(44, 60, 86));
            Color stroke = !Enabled
                ? Color.FromArgb(74, 82, 96)
                : (_glyph == HextechGlyphKind.Discord ? (_hover ? Color.White : HextechColors.DiscordText) : ((_hover || _active) ? HextechColors.GoldBright : HextechColors.TextMuted));

            using (var gp = HextechColors.MakeRoundedRectPath(box, 9))
            using (var bg = new LinearGradientBrush(box, bgTop, bgBot, LinearGradientMode.Vertical))
            using (var pen = new Pen(border, _active ? 1.3f : 1f))
            {
                g.FillPath(bg, gp);
                g.DrawPath(pen, gp);
            }

            int x = Width / 2;
            int y = Height / 2 + (_down ? 1 : 0);
            using (var p = new Pen(stroke, 1.5f))
            {
                if (_glyph == HextechGlyphKind.Discord)
                {
                    g.DrawEllipse(p, x - 6, y - 5, 12, 9);
                    g.DrawLine(p, x - 3, y + 4, x - 5, y + 7);
                }
                else if (_glyph == HextechGlyphKind.Gear)
                {
                    g.DrawEllipse(p, x - 4, y - 4, 8, 8);
                    g.DrawLine(p, x, y - 7, x, y - 5);
                    g.DrawLine(p, x, y + 5, x, y + 7);
                    g.DrawLine(p, x - 7, y, x - 5, y);
                    g.DrawLine(p, x + 5, y, x + 7, y);
                }
                else if (_glyph == HextechGlyphKind.IniDoc)
                {
                    g.DrawRectangle(p, x - 5, y - 6, 10, 12);
                    g.DrawLine(p, x - 2, y - 2, x + 2, y - 2);
                    g.DrawLine(p, x - 2, y + 1, x + 2, y + 1);
                }
                else
                {
                    g.DrawArc(p, x - 5, y - 5, 10, 10, 30, 290);
                    g.DrawLine(p, x + 3, y - 5, x + 6, y - 2);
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
        private string _kicker = "";
        private Color _kickerColor = HextechColors.CyanAccent;
        private PromoCardBadge _badge = PromoCardBadge.None;

        public Image BackgroundArt
        {
            get { return _bgImage; }
            set { _bgImage = value; Invalidate(); }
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
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Selectable | ControlStyles.ResizeRedraw, true);
            Cursor = Cursors.Hand;
            Font = new Font("Georgia", 9f, FontStyle.Bold);
            Size = new Size(228, 134);
        }

        protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hover = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnMouseUp(MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left && ClientRectangle.Contains(e.Location)) OnClick(EventArgs.Empty);
            base.OnMouseUp(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            Rectangle full = ClientRectangle;
            Rectangle cardBounds = new Rectangle(0, 0, full.Width - 1, full.Height - 1);
            using (var shellClear = new SolidBrush(HextechColors.BgShell))
                g.FillRectangle(shellClear, full);

            using (var cardPath = HextechColors.MakeRoundedRectPath(cardBounds, 12))
            {
                Region prevClip = g.Clip;
                g.SetClip(cardPath);
                using (var baseBg = new SolidBrush(HextechColors.BgCard))
                    g.FillRectangle(baseBg, full);

                if (_bgImage != null)
                {
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    float scale = Math.Max((float)full.Width / _bgImage.Width, (float)full.Height / _bgImage.Height);
                    int w = (int)(_bgImage.Width * scale);
                    int h = (int)(_bgImage.Height * scale);
                    g.DrawImage(_bgImage, (full.Width - w) / 2, (full.Height - h) / 2, w, h);
                    using (var dim = new SolidBrush(Color.FromArgb(_hover ? 88 : 122, 1, 10, 19)))
                        g.FillRectangle(dim, full);
                }

                using (var sideGrad = new LinearGradientBrush(full, Color.FromArgb(240, 1, 10, 19), Color.FromArgb(55, 1, 10, 19), LinearGradientMode.Horizontal))
                    g.FillRectangle(sideGrad, full);

                using (var botGrad = new LinearGradientBrush(full, Color.FromArgb(10, 1, 10, 19), Color.FromArgb(228, 1, 10, 19), LinearGradientMode.Vertical))
                    g.FillRectangle(botGrad, full);

                g.Clip = prevClip;

                Color bdrColor = _hover ? (_badge == PromoCardBadge.Chat ? HextechColors.DiscordText : HextechColors.GoldPrimary) : HextechColors.GoldDark;
                using (var bdr = new Pen(bdrColor, _hover ? 1.5f : 1.1f))
                    g.DrawPath(bdr, cardPath);
            }

            int textX = 12;
            int iconOffset = 0;
            if (_badge == PromoCardBadge.Siege || _badge == PromoCardBadge.Chat)
            {
                iconOffset = 16;
                using (var p = new Pen(_kickerColor, 1.3f))
                {
                    if (_badge == PromoCardBadge.Siege)
                    {
                        int iy = full.Height - 46;
                        g.DrawLine(p, textX + 1, iy - 5, textX + 10, iy + 4);
                        g.DrawLine(p, textX + 10, iy - 5, textX + 1, iy + 4);
                    }
                    else
                    {
                        int iy = full.Height - 50;
                        g.DrawRectangle(p, textX + 1, iy, 10, 8);
                        g.DrawLine(p, textX + 3, iy + 8, textX + 1, iy + 11);
                    }
                }
            }

            Rectangle kRect = new Rectangle(textX + iconOffset, full.Height - 55, full.Width - 24 - iconOffset, 18);
            using (var kFont = new Font("Consolas", 8f, FontStyle.Bold))
                TextRenderer.DrawText(g, _kicker, kFont, kRect, _kickerColor, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);

            Rectangle tRect = new Rectangle(12, full.Height - 34, full.Width - 24, 24);
            TextRenderer.DrawText(g, Text.ToUpperInvariant(), Font, tRect, HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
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
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            Size = new Size(214, 8);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            Rectangle r = new Rectangle(0, 0, Width - 1, Height - 1);
            int rad = Math.Max(2, Height / 2);
            using (var trackPath = HextechColors.MakeRoundedRectPath(r, rad))
            using (var bg = new SolidBrush(HextechColors.BgVoid))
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
        public string PublishedAt = "";
    }

    public sealed class EventEntry
    {
        public string Name = "";
        public string MapName = "";
        public int IntervalMinutes = 120;
        public int OffsetMinutes;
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
        public List<RealmEntry> Realms = new List<RealmEntry>();
        public List<NewsEntry> News = new List<NewsEntry>();
        public List<EventEntry> Events = new List<EventEntry>();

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
            return ShortCode + " · " + ExpRate.Split(' ')[0];
        }
    }

    public sealed class ChatEntry
    {
        public string Channel = "Global";
        public string Author = "";
        public string Role = "player";
        public string Text = "";
        public string TimeLabel = "";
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

        public string GetIniPath(string rootDir)
        {
            return Path.Combine(ResolveLauncherRoot(rootDir), AssetsDir, "launcher.ini");
        }

        public static LauncherIniConfig LoadFromClientRoot(string rootDir)
        {
            var cfg = new LauncherIniConfig();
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
                            DisplayArchiveSize = existing != null ? existing.DisplayArchiveSize : "512 MB",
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
                            MaintenanceMode = existing != null && existing.MaintenanceMode,
                            MaintenanceMessage = existing != null ? existing.MaintenanceMessage : "",
                            DiscordEnabled = existing == null || existing.DiscordEnabled,
                            DiscordInvite = s.ContainsKey("DiscordInvite") ? s["DiscordInvite"] : (existing != null ? existing.DiscordInvite : ""),
                            DiscordChannel = existing != null ? existing.DiscordChannel : "#global-chat",
                            Realms = existing != null ? existing.Realms : new List<RealmEntry>(),
                            News = existing != null ? existing.News : new List<NewsEntry>(),
                            Events = existing != null ? existing.Events : new List<EventEntry>()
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
        private readonly Dictionary<string, Image> _circularCache = new Dictionary<string, Image>(StringComparer.OrdinalIgnoreCase);
        private readonly List<ChatEntry> _cachedChat = new List<ChatEntry>();
        private readonly System.Windows.Forms.Timer _countdownTimer = new System.Windows.Forms.Timer { Interval = 1000 };

        private bool _dragging;
        private Point _dragMouseStart;
        private Point _dragFormStart;
        private string _activeTab = "home";
        private string _chatFilter = "All";
        private bool _syncingSelection;
        private bool _isBusy;
        private bool _loadingChat;
        private int _chatPollTicks;

        // Top Bar (582x54) & Optional Maintenance Strip (582x24)
        private readonly DoubleBufferedPanel _topBar = new DoubleBufferedPanel();
        private readonly HextechButton _homeTabButton = new HextechButton();
        private readonly HextechButton _newsTabButton = new HextechButton();
        private readonly HextechButton _eventsTabButton = new HextechButton();
        private readonly HextechButton _chatTabButton = new HextechButton();
        private readonly HextechIconButton _discordTopButton = new HextechIconButton();
        private readonly HextechIconButton _optionsTopButton = new HextechIconButton();
        private readonly HextechIconButton _iniTopButton = new HextechIconButton();
        private readonly HextechIconButton _syncTopButton = new HextechIconButton();
        private readonly DoubleBufferedPanel _maintenanceBanner = new DoubleBufferedPanel();
        private readonly Label _maintenanceBannerLabel = new Label();

        // Right Sidebar Rail (215x598 full height)
        private readonly DoubleBufferedPanel _serverRail = new DoubleBufferedPanel();
        private readonly HextechIconButton _minButton = new HextechIconButton();
        private readonly HextechIconButton _closeButton = new HextechIconButton();
        private readonly Label _profileNameLabel = new Label();
        private readonly Label _profileMetaLabel = new Label();
        private readonly DoubleBufferedPanel _serversHead = new DoubleBufferedPanel();
        private readonly Label _serversHeadLabel = new Label();
        private readonly ListBox _serverListBox = new ListBox();
        private readonly DoubleBufferedPanel _realmsHead = new DoubleBufferedPanel();
        private readonly Label _realmsHeadLabel = new Label();
        private readonly DoubleBufferedPanel _realmsCanvas = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _railFooter = new DoubleBufferedPanel();
        private readonly LinkLabel _portalLink = new LinkLabel();
        private readonly LinkLabel _discordLink = new LinkLabel();

        // Center Stage Modules (582x453)
        private readonly DoubleBufferedPanel _homeModule = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _heroBanner = new DoubleBufferedPanel();
        private readonly HextechButton _heroReadMoreButton = new HextechButton();
        private readonly HextechButton _heroInstallButton = new HextechButton();
        private readonly HextechPromoCard _ratesPromoCard = new HextechPromoCard();
        private readonly HextechPromoCard _siegePromoCard = new HextechPromoCard();
        private readonly HextechPromoCard _chatPromoCard = new HextechPromoCard();

        private readonly DoubleBufferedPanel _newsModule = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _newsListContainer = new DoubleBufferedPanel();

        private readonly DoubleBufferedPanel _eventsModule = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _eventsSchedulePanel = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel _eventsRealmsPanel = new DoubleBufferedPanel();

        private readonly DoubleBufferedPanel _chatModule = new DoubleBufferedPanel();
        private readonly HextechButton _filterAllBtn = new HextechButton();
        private readonly HextechButton _filterGlobalBtn = new HextechButton();
        private readonly HextechButton _filterTradeBtn = new HextechButton();
        private readonly HextechButton _filterGuildBtn = new HextechButton();
        private readonly HextechButton _filterDiscordBtn = new HextechButton();
        private readonly Label _chatCountLabel = new Label();
        private readonly LinkLabel _chatDiscordLink = new LinkLabel();
        private readonly RichTextBox _chatFeedBox = new RichTextBox();
        private readonly Label _chatNoticeLabel = new Label();
        private readonly ComboBox _chatChannelCombo = new ComboBox();
        private readonly TextBox _chatAuthorBox = new TextBox();
        private readonly TextBox _chatInputBox = new TextBox();
        private readonly HextechButton _chatSendButton = new HextechButton();

        private readonly DoubleBufferedPanel _settingsModule = new DoubleBufferedPanel();
        private readonly DoubleBufferedPanel[] _presetCards = new DoubleBufferedPanel[4];
        private int _selectedPreset = ${primary.rootConfigIni?.graphics.GraphicsPreset ?? 2};
        private string _displayMode = "${primary.rootConfigIni?.graphics.Borderless === 1 ? 'Borderless' : 'Windowed'}";
        private int _fpsTarget = ${primary.rootConfigIni?.graphics.FpsTarget ?? 60};
        private bool _glowEnabled = ${(primary.rootConfigIni?.graphics.GlowEnabled ?? 1) === 1 ? 'true' : 'false'};
        private bool _chromeEnabled = ${(primary.rootConfigIni?.graphics.ChromeEnabled ?? 1) === 1 ? 'true' : 'false'};
        private bool _fxaaEnabled = ${(primary.rootConfigIni?.graphics.FXAAEnabled ?? 1) === 1 ? 'true' : 'false'};
        private bool _fogEnabled = ${(primary.rootConfigIni?.graphics.FogEnabled ?? 1) === 1 ? 'true' : 'false'};
        private bool _sfxEnabled = true;
        private bool _musicEnabled = true;
        private bool _showingRawConfigIni;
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
        private readonly HextechButton _sfxToggleBtn = new HextechButton();
        private readonly HextechButton _musicToggleBtn = new HextechButton();
        private readonly TrackBar _volumeTrack = new TrackBar();
        private readonly Label _volumeValueLabel = new Label();
        private readonly TextBox _accountIdBox = new TextBox();
        private readonly HextechButton _rawConfigToggleBtn = new HextechButton();
        private readonly TextBox _rawConfigPreviewBox = new TextBox();
        private readonly Label _settingsFeedbackLabel = new Label();
        private readonly Label _installPathLabel = new Label();
        private readonly HextechButton _settingsResetButton = new HextechButton();
        private readonly HextechButton _settingsBackHomeButton = new HextechButton();
        private readonly HextechButton _settingsBackButton = new HextechButton();

        private readonly DoubleBufferedPanel _iniModule = new DoubleBufferedPanel();
        private readonly TextBox _iniEditorBox = new TextBox();
        private readonly HextechButton _iniReloadButton = new HextechButton();
        private readonly HextechButton _iniBackButton = new HextechButton();

        // Bottom Dock (582x91)
        private readonly DoubleBufferedPanel _bottomDock = new DoubleBufferedPanel();
        private readonly ComboBox _dockServerCombo = new ComboBox();
        private readonly HextechPlayBevelButton _playButton = new HextechPlayBevelButton();
        private readonly Label _statusLabel = new Label();
        private readonly Label _progressPctLabel = new Label();
        private readonly HextechProgressBar _progressBar = new HextechProgressBar();
        private readonly HextechIconButton _dockNotesButton = new HextechIconButton();
        private readonly HextechIconButton _dockChatButton = new HextechIconButton();
        private readonly Label _dockOnlineLabel = new Label();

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
            AccessibleDescription = "League-style Hextech game launcher supporting full .zip installation, silent updates, News, Events, 30-message Game Chat, Discord integration, and config.ini configuration.";
            Size = new Size(800, 600);
            ClientSize = new Size(800, 600);
            KeyPreview = true;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = HextechColors.BgShell;
            ForeColor = HextechColors.GoldBright;

            ApplySmoothWindowRegion();
            PreloadBundledAssets();
            BuildTopActionBar();
            BuildMaintenanceBanner();
            BuildServerRail();
            BuildHomeModule();
            BuildNewsModule();
            BuildEventsModule();
            BuildChatModule();
            BuildSettingsModule();
            BuildIniModule();
            BuildBottomDock();

            Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle frame = new Rectangle(1, 1, Width - 3, Height - 3);
                using (var gp = HextechColors.MakeRoundedRectPath(frame, 15))
                using (var pen = new Pen(HextechColors.GoldDark, 2f))
                    e.Graphics.DrawPath(pen, gp);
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
                    SwitchModuleTab("events");
                else if (e.Alt && e.KeyCode == Keys.D4)
                    SwitchModuleTab("news");
            };

            Controls.AddRange(new Control[] {
                _topBar, _maintenanceBanner, _serverRail, _homeModule, _newsModule, _eventsModule, _chatModule, _settingsModule, _iniModule, _bottomDock
            });

            _countdownTimer.Tick += async delegate
            {
                UpdateSiegePromoText();
                if (_activeTab == "events") _eventsSchedulePanel.Invalidate();
                _chatPollTicks++;
                if (_chatPollTicks >= 8)
                {
                    _chatPollTicks = 0;
                    if (_activeTab == "chat" && !_isBusy && !_loadingChat)
                        await LoadChatMessagesAsync(ActiveServer);
                }
            };
            _countdownTimer.Start();

            SwitchModuleTab("home");
            RefreshServerStateUi();
            Shown += async delegate
            {
                await RefreshLiveServerStateAsync();
                await LoadChatMessagesAsync(ActiveServer);
            };
        }

        private void ApplySmoothWindowRegion()
        {
            if (Width <= 4 || Height <= 4) return;
            using (var gp = HextechColors.MakeRoundedRectPath(new Rectangle(0, 0, Width, Height), 16))
            {
                Region old = Region;
                Region = new Region(gp);
                if (old != null) old.Dispose();
            }
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            ApplySmoothWindowRegion();
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            _countdownTimer.Stop();
            _countdownTimer.Dispose();
            foreach (var img in _imageCache.Values) img.Dispose();
            foreach (var img in _circularCache.Values) img.Dispose();
            _imageCache.Clear();
            _circularCache.Clear();
            base.OnFormClosed(e);
        }

        private void PreloadBundledAssets()
        {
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
                    using (var fs = File.OpenRead(file))
                    using (var img = Image.FromStream(fs))
                    {
                        string name = Path.GetFileName(file);
                        Bitmap bmp = new Bitmap(img);
                        _imageCache[name] = bmp;
                        _circularCache[name + "_38"] = CreateCircularBitmap(bmp, 38);
                        _circularCache[name + "_30"] = CreateCircularBitmap(bmp, 30);
                    }
                }
                catch { }
            }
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

        private Image GetAssetImage(string assetName)
        {
            if (!string.IsNullOrEmpty(assetName) && _imageCache.ContainsKey(assetName))
                return _imageCache[assetName];
            return _imageCache.ContainsKey("hero_seasonx.jpg") ? _imageCache["hero_seasonx.jpg"] : null;
        }

        private Image GetCircularImage(string assetName, int size)
        {
            string key = (assetName ?? "hero_seasonx.jpg") + "_" + size;
            if (_circularCache.ContainsKey(key)) return _circularCache[key];
            string fb = "hero_seasonx.jpg_" + size;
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
            _maintenanceBanner.BackColor = Color.FromArgb(68, 16, 22);
            _maintenanceBanner.Visible = false;
            _maintenanceBanner.Paint += (s, e) =>
            {
                using (var pen = new Pen(Color.FromArgb(140, 185, 28, 28), 1f))
                    e.Graphics.DrawLine(pen, 0, _maintenanceBanner.Height - 1, _maintenanceBanner.Width, _maintenanceBanner.Height - 1);
            };
            _maintenanceBannerLabel.Font = new Font("Segoe UI", 8f, FontStyle.Bold);
            _maintenanceBannerLabel.ForeColor = Color.FromArgb(254, 202, 202);
            _maintenanceBannerLabel.BackColor = Color.Transparent;
            _maintenanceBannerLabel.AutoEllipsis = true;
            _maintenanceBannerLabel.SetBounds(12, 4, 558, 16);
            _maintenanceBanner.Controls.Add(_maintenanceBannerLabel);
        }

        private static string ComputeEventCountdownText(int intervalMinutes, int offsetMinutes)
        {
            int intervalSec = Math.Max(60, intervalMinutes * 60);
            long nowSec = (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalSeconds;
            long shifted = nowSec - (offsetMinutes * 60L);
            long rem = intervalSec - ((shifted % intervalSec + intervalSec) % intervalSec);
            if (rem == intervalSec) rem = 0;
            long h = rem / 3600;
            long m = (rem % 3600) / 60;
            long s = rem % 60;
            return h.ToString("00") + ":" + m.ToString("00") + ":" + s.ToString("00");
        }

        private void OpenExternalUrl(string url)
        {
            if (string.IsNullOrWhiteSpace(url)) return;
            try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
            catch { }
        }

        private void BuildTopActionBar()
        {
            _topBar.SetBounds(1, 1, 582, 54);
            _topBar.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                using (var bg = new LinearGradientBrush(_topBar.ClientRectangle, HextechColors.BgTop, HextechColors.BgTopBot, LinearGradientMode.Vertical))
                    g.FillRectangle(bg, _topBar.ClientRectangle);
                using (var pen = new Pen(HextechColors.GoldBorderMuted, 1f))
                    g.DrawLine(pen, 0, _topBar.Height - 1, _topBar.Width, _topBar.Height - 1);

                // Winged MU Crest diamond shield
                Point[] outerDiamond = new Point[] { new Point(26, 13), new Point(39, 27), new Point(26, 41), new Point(13, 27) };
                using (var wingPen = new Pen(HextechColors.GoldDark, 1.5f))
                {
                    g.DrawLine(wingPen, 8, 22, 17, 27);
                    g.DrawLine(wingPen, 44, 22, 35, 27);
                }
                using (var fill = new LinearGradientBrush(new Rectangle(13, 13, 26, 28), HextechColors.GoldBright, HextechColors.GoldDark, LinearGradientMode.ForwardDiagonal))
                    g.FillPolygon(fill, outerDiamond);
                using (var border = new Pen(HextechColors.CyanAccent, 1.2f))
                    g.DrawPolygon(border, outerDiamond);

                using (var fMu = new Font("Georgia", 9f, FontStyle.Bold))
                    TextRenderer.DrawText(g, "MU", fMu, new Rectangle(46, 12, 48, 16), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.NoPrefix);
                using (var fSub = new Font("Segoe UI", 6.8f, FontStyle.Bold))
                    TextRenderer.DrawText(g, "ONLINE", fSub, new Rectangle(47, 27, 48, 13), HextechColors.CyanAccent, TextFormatFlags.Left | TextFormatFlags.NoPrefix);
            };
            AttachDragHandlers(_topBar);

            _homeTabButton.Text = "HOME";
            _homeTabButton.AccessibleName = "Home Overview Tab";
            _homeTabButton.Style = HextechButtonStyle.NavTab;
            _homeTabButton.Font = new Font("Georgia", 8.5f, FontStyle.Bold);
            _homeTabButton.SetBounds(108, 8, 62, 40);
            _homeTabButton.Click += delegate { SwitchModuleTab("home"); };

            _newsTabButton.Text = "NEWS";
            _newsTabButton.AccessibleName = "Patch Notes and News Tab";
            _newsTabButton.Style = HextechButtonStyle.NavTab;
            _newsTabButton.Font = new Font("Georgia", 8.5f, FontStyle.Bold);
            _newsTabButton.SetBounds(174, 8, 62, 40);
            _newsTabButton.Click += delegate { SwitchModuleTab("news"); };

            _eventsTabButton.Text = "EVENTS";
            _eventsTabButton.AccessibleName = "In-Game Events and Realms Tab";
            _eventsTabButton.Style = HextechButtonStyle.NavTab;
            _eventsTabButton.Font = new Font("Georgia", 8.5f, FontStyle.Bold);
            _eventsTabButton.SetBounds(240, 8, 72, 40);
            _eventsTabButton.Click += delegate { SwitchModuleTab("events"); };

            _chatTabButton.Text = "CHAT";
            _chatTabButton.AccessibleName = "Game Chat 30 Messages Tab";
            _chatTabButton.AccessibleDescription = "CHAT (Alt+2) live 30-message feed and Discord bridge";
            _chatTabButton.Style = HextechButtonStyle.NavTab;
            _chatTabButton.Font = new Font("Georgia", 8.5f, FontStyle.Bold);
            _chatTabButton.SetBounds(316, 8, 62, 40);
            _chatTabButton.Click += async delegate { SwitchModuleTab("chat"); await LoadChatMessagesAsync(ActiveServer); };

            _discordTopButton.Glyph = HextechGlyphKind.Discord;
            _discordTopButton.AccessibleName = "Join Discord Community";
            _discordTopButton.SetBounds(440, 12, 30, 30);
            _discordTopButton.Click += delegate { OpenExternalUrl(ActiveServer.DiscordInvite); };

            _optionsTopButton.Glyph = HextechGlyphKind.Gear;
            _optionsTopButton.AccessibleName = "Client Options and config.ini";
            _optionsTopButton.SetBounds(474, 12, 30, 30);
            _optionsTopButton.Click += delegate { SwitchModuleTab(_activeTab == "settings" ? "home" : "settings"); };

            _iniTopButton.Glyph = HextechGlyphKind.IniDoc;
            _iniTopButton.AccessibleName = "View launcher.ini Configuration";
            _iniTopButton.SetBounds(508, 12, 30, 30);
            _iniTopButton.Click += delegate { LoadIniEditorText(); SwitchModuleTab(_activeTab == "ini" ? "home" : "ini"); };

            _syncTopButton.Glyph = HextechGlyphKind.Sync;
            _syncTopButton.AccessibleName = "Sync Client Files (F5)";
            _syncTopButton.SetBounds(542, 12, 30, 30);
            _syncTopButton.Click += async delegate
            {
                await RefreshLiveServerStateAsync();
                await RunAutoUpdateAsync(ActiveServer);
            };

            _topBar.Controls.AddRange(new Control[] {
                _homeTabButton, _newsTabButton, _eventsTabButton, _chatTabButton,
                _discordTopButton, _optionsTopButton, _iniTopButton, _syncTopButton
            });
        }

        private void BuildServerRail()
        {
            _serverRail.SetBounds(584, 1, 215, 598);
            _serverRail.BackColor = HextechColors.BgRail;
            _serverRail.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                using (var border = new Pen(HextechColors.GoldBorderMuted, 1f))
                    g.DrawLine(border, 0, 0, 0, _serverRail.Height);

                Rectangle headRect = new Rectangle(1, 0, _serverRail.Width - 1, 54);
                using (var hBg = new LinearGradientBrush(headRect, HextechColors.BgTop, HextechColors.BgRail, LinearGradientMode.Vertical))
                    g.FillRectangle(hBg, headRect);
                using (var hBdr = new Pen(HextechColors.BorderSlate, 1f))
                    g.DrawLine(hBdr, 1, 53, _serverRail.Width, 53);

                Image crest = GetCircularImage("crest.jpg", 38);
                Rectangle avatarRect = new Rectangle(12, 8, 38, 38);
                if (crest != null) g.DrawImage(crest, avatarRect);
                else
                {
                    using (var fill = new SolidBrush(HextechColors.BgCard)) g.FillEllipse(fill, avatarRect);
                }
                using (var ring = new Pen(HextechColors.GoldPrimary, 1.8f))
                    g.DrawEllipse(ring, avatarRect);
            };
            AttachDragHandlers(_serverRail);

            _minButton.Glyph = HextechGlyphKind.Minimize;
            _minButton.AccessibleName = "Minimize Launcher Window";
            _minButton.SetBounds(168, 4, 21, 20);
            _minButton.Click += delegate { WindowState = FormWindowState.Minimized; };

            _closeButton.Glyph = HextechGlyphKind.Close;
            _closeButton.AccessibleName = "Close Launcher Window";
            _closeButton.SetBounds(190, 4, 21, 20);
            _closeButton.Click += delegate { Close(); };

            _profileNameLabel.Text = "DARK_KNIGHT_99";
            _profileNameLabel.Font = new Font("Georgia", 8.5f, FontStyle.Bold);
            _profileNameLabel.ForeColor = HextechColors.GoldBright;
            _profileNameLabel.BackColor = Color.Transparent;
            _profileNameLabel.SetBounds(56, 13, 114, 16);
            AttachDragHandlers(_profileNameLabel);

            _profileMetaLabel.Text = "Season X · High";
            _profileMetaLabel.Font = new Font("Consolas", 8f);
            _profileMetaLabel.ForeColor = HextechColors.CyanAccent;
            _profileMetaLabel.BackColor = Color.Transparent;
            _profileMetaLabel.SetBounds(56, 30, 145, 16);
            AttachDragHandlers(_profileMetaLabel);

            _serversHead.SetBounds(1, 54, 214, 28);
            _serversHead.BackColor = HextechColors.BgRailHead;
            _serversHead.Paint += (s, e) =>
            {
                using (var p = new Pen(HextechColors.BorderSlate, 1f))
                    e.Graphics.DrawLine(p, 0, _serversHead.Height - 1, _serversHead.Width, _serversHead.Height - 1);
            };
            _serversHeadLabel.Text = "GAME SERVERS (" + _cfg.Servers.Count + ")";
            _serversHeadLabel.AccessibleName = "Game Servers Heading";
            _serversHeadLabel.Font = new Font("Segoe UI", 8f, FontStyle.Bold);
            _serversHeadLabel.ForeColor = HextechColors.GoldPrimary;
            _serversHeadLabel.BackColor = Color.Transparent;
            _serversHeadLabel.SetBounds(10, 6, 190, 16);
            _serversHead.Controls.Add(_serversHeadLabel);

            _serverListBox.AccessibleName = "Game Server Selector List";
            _serverListBox.AccessibleDescription = "Switch between configured Season X, Classic 99b, and Season 6 game servers.";
            _serverListBox.BackColor = HextechColors.BgRail;
            _serverListBox.BorderStyle = BorderStyle.None;
            _serverListBox.IntegralHeight = false;
            _serverListBox.DrawMode = DrawMode.OwnerDrawFixed;
            _serverListBox.ItemHeight = 48;
            _serverListBox.SetBounds(1, 82, 214, 146);
            _serverListBox.DrawItem += (s, e) =>
            {
                if (e.Index < 0 || e.Index >= _serverListBox.Items.Count) return;
                ServerProfileEntry srv = (ServerProfileEntry)_serverListBox.Items[e.Index];
                bool selected = (e.State & DrawItemState.Selected) == DrawItemState.Selected;
                bool installed = File.Exists(Path.Combine(srv.InstallDir, srv.ExecutableName));

                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                using (var railClear = new SolidBrush(HextechColors.BgRail))
                    g.FillRectangle(railClear, e.Bounds);

                Rectangle cardBounds = new Rectangle(e.Bounds.X + 6, e.Bounds.Y + 3, e.Bounds.Width - 12, e.Bounds.Height - 6);
                using (var gp = HextechColors.MakeRoundedRectPath(cardBounds, 10))
                {
                    if (selected)
                    {
                        using (var selBg = new LinearGradientBrush(cardBounds, Color.FromArgb(19, 41, 75), HextechColors.BgSelectedRow, LinearGradientMode.Horizontal))
                            g.FillPath(selBg, gp);
                        using (var selBdr = new Pen(Color.FromArgb(190, 200, 170, 110), 1.1f))
                            g.DrawPath(selBdr, gp);
                    }
                    else
                    {
                        using (var rowBg = new SolidBrush(Color.FromArgb(100, 9, 20, 40)))
                            g.FillPath(rowBg, gp);
                    }
                }

                Rectangle thumbRect = new Rectangle(e.Bounds.X + 10, e.Bounds.Y + 9, 30, 30);
                Image thumb = GetCircularImage(srv.HeroAssetName, 30);
                if (thumb != null) g.DrawImage(thumb, thumbRect);
                else
                {
                    using (var fb = new SolidBrush(HextechColors.BgCard)) g.FillEllipse(fb, thumbRect);
                }
                using (var ring = new Pen(selected ? HextechColors.GoldPrimary : HextechColors.GoldDark, 1.2f))
                    g.DrawEllipse(ring, thumbRect);

                string badgeText = srv.MaintenanceMode ? "Maint" : (installed ? "Ready" : srv.DisplayArchiveSize);
                Color badgeColor = srv.MaintenanceMode ? HextechColors.RedAlert : (installed ? HextechColors.EmeraldOnline : HextechColors.CyanAccent);

                Rectangle codeRect = new Rectangle(e.Bounds.X + 48, e.Bounds.Y + 8, 92, 16);
                using (var fCode = new Font("Georgia", 8.5f, FontStyle.Bold))
                    TextRenderer.DrawText(g, srv.ShortCode.ToUpperInvariant(), fCode, codeRect, HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);

                Rectangle badgeRect = new Rectangle(e.Bounds.Right - 68, e.Bounds.Y + 8, 58, 16);
                using (var fBadge = new Font("Consolas", 8f, FontStyle.Bold))
                    TextRenderer.DrawText(g, badgeText, fBadge, badgeRect, badgeColor, TextFormatFlags.Right | TextFormatFlags.NoPrefix);

                Rectangle nameRect = new Rectangle(e.Bounds.X + 48, e.Bounds.Y + 25, e.Bounds.Width - 56, 16);
                using (var fName = new Font("Segoe UI", 8f))
                    TextRenderer.DrawText(g, srv.Name, fName, nameRect, selected ? HextechColors.GoldBright : HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            };
            foreach (var srv in _cfg.Servers) _serverListBox.Items.Add(srv);
            _serverListBox.SelectedIndex = 0;
            _serverListBox.SelectedIndexChanged += async delegate
            {
                if (_syncingSelection) return;
                _syncingSelection = true;
                if (_dockServerCombo.SelectedIndex != _serverListBox.SelectedIndex)
                    _dockServerCombo.SelectedIndex = _serverListBox.SelectedIndex;
                _syncingSelection = false;
                _cachedChat.Clear();
                RefreshServerStateUi();
                await LoadChatMessagesAsync(ActiveServer);
            };

            _realmsHead.SetBounds(1, 228, 214, 28);
            _realmsHead.BackColor = HextechColors.BgRailHead;
            _realmsHead.Paint += (s, e) =>
            {
                using (var p = new Pen(HextechColors.BorderSlate, 1f))
                {
                    e.Graphics.DrawLine(p, 0, 0, _realmsHead.Width, 0);
                    e.Graphics.DrawLine(p, 0, _realmsHead.Height - 1, _realmsHead.Width, _realmsHead.Height - 1);
                }
            };
            _realmsHeadLabel.Text = "ACTIVE REALMS (3)";
            _realmsHeadLabel.Font = new Font("Segoe UI", 8f, FontStyle.Bold);
            _realmsHeadLabel.ForeColor = HextechColors.GoldPrimary;
            _realmsHeadLabel.BackColor = Color.Transparent;
            _realmsHeadLabel.SetBounds(10, 6, 190, 16);
            _realmsHead.Controls.Add(_realmsHeadLabel);

            _realmsCanvas.SetBounds(1, 256, 214, 308);
            _realmsCanvas.BackColor = HextechColors.BgRail;
            _realmsCanvas.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                var srv = ActiveServer;
                int y = 6;
                using (var fTitle = new Font("Segoe UI", 8.5f, FontStyle.Bold))
                using (var fSub = new Font("Segoe UI", 7.5f))
                using (var fPop = new Font("Consolas", 8f, FontStyle.Bold))
                using (var div = new Pen(Color.FromArgb(140, 30, 40, 55), 1f))
                {
                    foreach (var r in srv.Realms)
                    {
                        bool online = r.Online && !srv.MaintenanceMode;
                        TextRenderer.DrawText(g, r.Name, fTitle, new Rectangle(10, y, 128, 16), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                        TextRenderer.DrawText(g, r.Type, fSub, new Rectangle(10, y + 16, 128, 14), HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                        string pop = online ? (r.PlayersOnline + "/" + r.MaxPlayers) : "Offline";
                        TextRenderer.DrawText(g, pop, fPop, new Rectangle(136, y + 6, 68, 18), online ? HextechColors.EmeraldOnline : HextechColors.RedAlert, TextFormatFlags.Right | TextFormatFlags.NoPrefix);
                        g.DrawLine(div, 8, y + 36, 206, y + 36);
                        y += 42;
                        if (y > _realmsCanvas.Height - 36) break;
                    }
                }
            };

            _railFooter.SetBounds(1, 564, 214, 34);
            _railFooter.BackColor = HextechColors.BgRailHead;
            _railFooter.Paint += (s, e) =>
            {
                using (var p = new Pen(HextechColors.BorderSlate, 1f))
                    e.Graphics.DrawLine(p, 0, 0, _railFooter.Width, 0);
            };
            _portalLink.Text = "Portal  ^";
            _portalLink.LinkColor = HextechColors.TextMuted;
            _portalLink.ActiveLinkColor = HextechColors.GoldPrimary;
            _portalLink.LinkBehavior = LinkBehavior.HoverUnderline;
            _portalLink.Font = new Font("Segoe UI", 8f);
            _portalLink.SetBounds(10, 9, 80, 18);
            _portalLink.LinkClicked += delegate { OpenExternalUrl(ActiveServer.WebsiteUrl); };

            _discordLink.Text = "Discord  ^";
            _discordLink.LinkColor = HextechColors.DiscordText;
            _discordLink.ActiveLinkColor = Color.White;
            _discordLink.LinkBehavior = LinkBehavior.HoverUnderline;
            _discordLink.Font = new Font("Segoe UI", 8f);
            _discordLink.TextAlign = ContentAlignment.TopRight;
            _discordLink.SetBounds(132, 9, 72, 18);
            _discordLink.LinkClicked += delegate { OpenExternalUrl(ActiveServer.DiscordInvite); };
            _railFooter.Controls.AddRange(new Control[] { _portalLink, _discordLink });

            _serverRail.Controls.AddRange(new Control[] {
                _minButton, _closeButton, _profileNameLabel, _profileMetaLabel,
                _serversHead, _serverListBox, _realmsHead, _realmsCanvas, _railFooter
            });
        }

        private void BuildHomeModule()
        {
            _homeModule.SetBounds(1, 55, 582, 453);
            _homeModule.BackColor = HextechColors.BgShell;

            // Left Major Featured Hero Banner (314x425) matching web showcase 1:1
            _heroBanner.SetBounds(14, 14, 314, 425);
            _heroBanner.BackColor = HextechColors.BgShell;
            _heroBanner.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                var srv = ActiveServer;
                Rectangle full = _heroBanner.ClientRectangle;
                Rectangle cardRect = new Rectangle(0, 0, full.Width - 1, full.Height - 1);
                using (var shellBg = new SolidBrush(HextechColors.BgShell))
                    g.FillRectangle(shellBg, full);

                using (var heroPath = HextechColors.MakeRoundedRectPath(cardRect, 12))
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
                        using (var fallback = new LinearGradientBrush(full, HextechColors.BgCard, HextechColors.BgVoid, LinearGradientMode.ForwardDiagonal))
                            g.FillRectangle(fallback, full);
                    }

                    using (var botFade = new LinearGradientBrush(full, Color.Transparent, HextechColors.BgVoid, LinearGradientMode.Vertical))
                    {
                        ColorBlend blend = new ColorBlend();
                        blend.Colors = new Color[] { Color.FromArgb(40, 1, 10, 19), Color.FromArgb(95, 1, 10, 19), Color.FromArgb(205, 1, 10, 19), Color.FromArgb(248, 1, 10, 19) };
                        blend.Positions = new float[] { 0f, 0.42f, 0.72f, 1f };
                        botFade.InterpolationColors = blend;
                        g.FillRectangle(botFade, full);
                    }

                    g.Clip = prevClip;

                    using (var outerBdr = new Pen(HextechColors.GoldDark, 1.3f))
                        g.DrawPath(outerBdr, heroPath);
                }

                Rectangle trimRect = new Rectangle(6, 6, full.Width - 13, full.Height - 13);
                using (var trimGp = HextechColors.MakeRoundedRectPath(trimRect, 8))
                using (var innerTrim = new Pen(Color.FromArgb(65, 200, 170, 110), 1f))
                    g.DrawPath(innerTrim, trimGp);

                string seasonUpper = (srv.Season ?? "").ToUpperInvariant();
                using (var fSeason = new Font("Segoe UI", 8f, FontStyle.Bold))
                    TextRenderer.DrawText(g, seasonUpper, fSeason, new Rectangle(18, 224, 276, 18), HextechColors.GoldPrimary, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);

                using (var fTitle = new Font("Georgia", 18.5f, FontStyle.Bold))
                    TextRenderer.DrawText(g, srv.Name.ToUpperInvariant(), fTitle, new Rectangle(18, 246, 278, 62), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix);

                string newsHeadline = (srv.News != null && srv.News.Count > 0) ? srv.News[0].Title : ("Client v" + srv.ClientVersion + " · ConnectServer " + srv.ConnectServerHost);
                using (var fNews = new Font("Segoe UI", 8.8f))
                    TextRenderer.DrawText(g, newsHeadline, fNews, new Rectangle(18, 314, 278, 42), Color.FromArgb(209, 213, 219), TextFormatFlags.Left | TextFormatFlags.WordBreak | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            };

            _heroReadMoreButton.Text = "READ MORE";
            _heroReadMoreButton.AccessibleName = "Read Patch Notes";
            _heroReadMoreButton.Style = HextechButtonStyle.GoldOutline;
            _heroReadMoreButton.ShowChevron = true;
            _heroReadMoreButton.Font = new Font("Georgia", 8f, FontStyle.Bold);
            _heroReadMoreButton.SetBounds(18, 372, 114, 32);
            _heroReadMoreButton.Click += delegate { SwitchModuleTab("news"); };

            _heroInstallButton.Text = "INSTALL .ZIP";
            _heroInstallButton.AccessibleName = "Download and Install Full Client .zip";
            _heroInstallButton.Style = HextechButtonStyle.TealOutline;
            _heroInstallButton.Font = new Font("Segoe UI", 7.8f, FontStyle.Bold);
            _heroInstallButton.SetBounds(138, 372, 162, 32);
            _heroInstallButton.Click += async delegate { await InstallZipClientAsync(ActiveServer); };

            _heroBanner.Controls.AddRange(new Control[] { _heroReadMoreButton, _heroInstallButton });

            // Right Column: 3 Vertically Stacked Artwork Promo Cards (228x133 each)
            _ratesPromoCard.SetBounds(340, 14, 228, 134);
            _ratesPromoCard.Text = "SERVER RATES & BONUSES";
            _ratesPromoCard.AccessibleName = "Server Rates and Bonuses Card";
            _ratesPromoCard.Badge = PromoCardBadge.Rates;
            _ratesPromoCard.KickerColor = HextechColors.CyanAccent;
            _ratesPromoCard.BackgroundArt = GetAssetImage("crest.jpg");
            _ratesPromoCard.Click += delegate { SwitchModuleTab("events"); };

            _siegePromoCard.SetBounds(340, 160, 228, 134);
            _siegePromoCard.Text = "CASTLE SIEGE CHAMPIONSHIP";
            _siegePromoCard.AccessibleName = "Castle Siege Countdown Card";
            _siegePromoCard.Badge = PromoCardBadge.Siege;
            _siegePromoCard.KickerColor = HextechColors.GoldPrimary;
            _siegePromoCard.BackgroundArt = GetAssetImage("siege.jpg");
            _siegePromoCard.Click += delegate { SwitchModuleTab("events"); };

            _chatPromoCard.SetBounds(340, 305, 228, 134);
            _chatPromoCard.Text = "GAME CHAT & DISCORD";
            _chatPromoCard.AccessibleName = "Open Game Chat Tab Card";
            _chatPromoCard.Badge = PromoCardBadge.Chat;
            _chatPromoCard.KickerColor = HextechColors.DiscordText;
            _chatPromoCard.BackgroundArt = GetAssetImage("hero_seasonx.jpg");
            _chatPromoCard.Click += async delegate { SwitchModuleTab("chat"); await LoadChatMessagesAsync(ActiveServer); };

            _homeModule.Controls.AddRange(new Control[] {
                _heroBanner, _ratesPromoCard, _siegePromoCard, _chatPromoCard
            });
        }

        private void BuildNewsModule()
        {
            _newsModule.SetBounds(1, 55, 582, 453);
            _newsModule.BackColor = HextechColors.BgShell;

            Label title = new Label();
            title.Text = "PATCH NOTES & NETWORK ANNOUNCEMENTS";
            title.Font = new Font("Georgia", 11f, FontStyle.Bold);
            title.ForeColor = HextechColors.GoldBright;
            title.SetBounds(18, 14, 540, 24);

            _newsListContainer.SetBounds(14, 44, 554, 395);
            _newsListContainer.BackColor = HextechColors.BgShell;
            _newsListContainer.AutoScroll = true;

            _newsModule.Controls.AddRange(new Control[] { title, _newsListContainer });
        }

        private void RebuildNewsCards()
        {
            _newsListContainer.Controls.Clear();
            var srv = ActiveServer;
            int y = 4;
            if (srv.News == null || srv.News.Count == 0)
            {
                Label empty = new Label();
                empty.Text = "No announcements published for " + srv.Name + " yet.";
                empty.ForeColor = HextechColors.TextMuted;
                empty.SetBounds(6, 12, 520, 24);
                _newsListContainer.Controls.Add(empty);
                return;
            }
            foreach (var item in srv.News)
            {
                var card = new DoubleBufferedPanel();
                card.SetBounds(2, y, 528, 92);
                card.BackColor = HextechColors.BgShell;
                var localItem = item;
                card.Paint += (s, e) =>
                {
                    Graphics g = e.Graphics;
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                    Rectangle cr = new Rectangle(0, 0, card.Width - 1, card.Height - 1);
                    using (var gp = HextechColors.MakeRoundedRectPath(cr, 11))
                    using (var bg = new SolidBrush(HextechColors.BgCard))
                    using (var pen = new Pen(HextechColors.BorderSlate, 1f))
                    {
                        g.FillPath(bg, gp);
                        g.DrawPath(pen, gp);
                    }
                    using (var fMeta = new Font("Consolas", 8f, FontStyle.Bold))
                        TextRenderer.DrawText(g, localItem.Category.ToUpperInvariant() + "  ·  " + localItem.PublishedAt, fMeta, new Rectangle(14, 10, 500, 16), HextechColors.GoldPrimary, TextFormatFlags.Left | TextFormatFlags.NoPrefix);
                    using (var fHead = new Font("Segoe UI", 9.5f, FontStyle.Bold))
                        TextRenderer.DrawText(g, localItem.Title, fHead, new Rectangle(14, 28, 500, 20), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                    using (var fSum = new Font("Segoe UI", 8.5f))
                        TextRenderer.DrawText(g, localItem.Summary, fSum, new Rectangle(14, 50, 500, 34), HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.WordBreak | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                };
                _newsListContainer.Controls.Add(card);
                y += 102;
            }
        }

        private void BuildEventsModule()
        {
            _eventsModule.SetBounds(1, 55, 582, 453);
            _eventsModule.BackColor = HextechColors.BgShell;

            Label hLeft = new Label();
            hLeft.Text = "IN-GAME EVENT SCHEDULE";
            hLeft.Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            hLeft.ForeColor = HextechColors.GoldPrimary;
            hLeft.SetBounds(16, 16, 260, 18);

            _eventsSchedulePanel.SetBounds(16, 40, 268, 396);
            _eventsSchedulePanel.BackColor = HextechColors.BgShell;
            _eventsSchedulePanel.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                Rectangle pr = new Rectangle(0, 0, _eventsSchedulePanel.Width - 1, _eventsSchedulePanel.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(pr, 12))
                using (var bg = new SolidBrush(HextechColors.BgCard))
                using (var bdr = new Pen(HextechColors.BorderSlate, 1f))
                {
                    g.FillPath(bg, gp);
                    g.DrawPath(bdr, gp);
                }
                var srv = ActiveServer;
                int y = 12;
                using (var fName = new Font("Segoe UI", 9f, FontStyle.Bold))
                using (var fMap = new Font("Segoe UI", 8f))
                using (var fTimer = new Font("Consolas", 9f, FontStyle.Bold))
                using (var div = new Pen(HextechColors.BorderSlate, 1f))
                {
                    foreach (var ev in srv.Events)
                    {
                        TextRenderer.DrawText(g, ev.Name, fName, new Rectangle(12, y, 164, 18), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                        TextRenderer.DrawText(g, ev.MapName, fMap, new Rectangle(12, y + 18, 164, 16), HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                        string timer = ComputeEventCountdownText(ev.IntervalMinutes, ev.OffsetMinutes);
                        TextRenderer.DrawText(g, timer, fTimer, new Rectangle(176, y + 8, 80, 18), HextechColors.GoldPrimary, TextFormatFlags.Right | TextFormatFlags.NoPrefix);
                        g.DrawLine(div, 12, y + 40, _eventsSchedulePanel.Width - 13, y + 40);
                        y += 48;
                    }
                }
            };

            Label hRight = new Label();
            hRight.Text = "SUB-SERVER REALMS";
            hRight.Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            hRight.ForeColor = HextechColors.GoldPrimary;
            hRight.SetBounds(298, 16, 260, 18);

            _eventsRealmsPanel.SetBounds(298, 40, 268, 396);
            _eventsRealmsPanel.BackColor = HextechColors.BgShell;
            _eventsRealmsPanel.Paint += (s, e) =>
            {
                Graphics g = e.Graphics;
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                Rectangle pr = new Rectangle(0, 0, _eventsRealmsPanel.Width - 1, _eventsRealmsPanel.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(pr, 12))
                using (var bg = new SolidBrush(HextechColors.BgCard))
                using (var bdr = new Pen(HextechColors.BorderSlate, 1f))
                {
                    g.FillPath(bg, gp);
                    g.DrawPath(bdr, gp);
                }
                var srv = ActiveServer;
                int y = 14;
                using (var fName = new Font("Segoe UI", 9f, FontStyle.Bold))
                using (var fCount = new Font("Consolas", 8.5f, FontStyle.Bold))
                using (var trackBg = new SolidBrush(HextechColors.BgVoid))
                {
                    foreach (var r in srv.Realms)
                    {
                        bool online = r.Online && !srv.MaintenanceMode;
                        TextRenderer.DrawText(g, r.Name + " · " + r.Type, fName, new Rectangle(12, y, 174, 18), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
                        string pop = online ? (r.PlayersOnline + "/" + r.MaxPlayers) : "Offline";
                        TextRenderer.DrawText(g, pop, fCount, new Rectangle(184, y, 72, 18), online ? HextechColors.EmeraldOnline : HextechColors.RedAlert, TextFormatFlags.Right | TextFormatFlags.NoPrefix);

                        Rectangle barTrack = new Rectangle(12, y + 22, 244, 8);
                        using (var trackGp = HextechColors.MakeRoundedRectPath(barTrack, 4))
                            g.FillPath(trackBg, trackGp);
                        if (online)
                        {
                            int fillW = Math.Max(6, (int)(244.0 * Math.Min(1.0, (double)r.PlayersOnline / Math.Max(1, r.MaxPlayers))));
                            Rectangle fillRect = new Rectangle(12, y + 22, fillW, 8);
                            using (var fillGp = HextechColors.MakeRoundedRectPath(fillRect, 4))
                            using (var cyan = new SolidBrush(HextechColors.CyanAccent))
                                g.FillPath(cyan, fillGp);
                        }
                        y += 46;
                    }
                }
            };

            _eventsModule.Controls.AddRange(new Control[] {
                hLeft, _eventsSchedulePanel, hRight, _eventsRealmsPanel
            });
        }

        private void BuildChatModule()
        {
            _chatModule.SetBounds(1, 55, 582, 453);
            _chatModule.BackColor = HextechColors.BgShell;

            SetupFilterButton(_filterAllBtn, "All", 14, 52);
            SetupFilterButton(_filterGlobalBtn, "Global", 70, 62);
            SetupFilterButton(_filterTradeBtn, "Trade", 136, 58);
            SetupFilterButton(_filterGuildBtn, "Guild", 198, 56);
            SetupFilterButton(_filterDiscordBtn, "Discord", 258, 66);

            _chatCountLabel.Text = "Last 0/30";
            _chatCountLabel.Font = new Font("Consolas", 8.5f);
            _chatCountLabel.ForeColor = HextechColors.TextMuted;
            _chatCountLabel.TextAlign = ContentAlignment.MiddleRight;
            _chatCountLabel.SetBounds(336, 14, 76, 24);

            _chatDiscordLink.Text = "Discord #global";
            _chatDiscordLink.LinkColor = HextechColors.DiscordText;
            _chatDiscordLink.ActiveLinkColor = Color.White;
            _chatDiscordLink.LinkBehavior = LinkBehavior.HoverUnderline;
            _chatDiscordLink.Font = new Font("Segoe UI", 8.5f, FontStyle.Bold);
            _chatDiscordLink.TextAlign = ContentAlignment.MiddleRight;
            _chatDiscordLink.SetBounds(416, 14, 152, 24);
            _chatDiscordLink.LinkClicked += delegate { OpenExternalUrl(ActiveServer.DiscordInvite); };

            var feedFrame = new DoubleBufferedPanel();
            feedFrame.SetBounds(14, 44, 554, 324);
            feedFrame.BackColor = HextechColors.BgShell;
            feedFrame.Padding = new Padding(10);
            feedFrame.Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle fr = new Rectangle(0, 0, feedFrame.Width - 1, feedFrame.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(fr, 11))
                using (var bg = new SolidBrush(HextechColors.BgChatFeed))
                using (var bdr = new Pen(HextechColors.BorderSlate, 1f))
                {
                    e.Graphics.FillPath(bg, gp);
                    e.Graphics.DrawPath(bdr, gp);
                }
            };

            _chatFeedBox.Dock = DockStyle.Fill;
            _chatFeedBox.ReadOnly = true;
            _chatFeedBox.WordWrap = true;
            _chatFeedBox.BorderStyle = BorderStyle.None;
            _chatFeedBox.ScrollBars = RichTextBoxScrollBars.Vertical;
            _chatFeedBox.BackColor = HextechColors.BgChatFeed;
            _chatFeedBox.ForeColor = HextechColors.GoldBright;
            _chatFeedBox.Font = new Font("Segoe UI", 9.2f);
            _chatFeedBox.AccessibleName = "Game Chat Last 30 Messages";
            feedFrame.Controls.Add(_chatFeedBox);

            _chatNoticeLabel.Font = new Font("Segoe UI", 8f);
            _chatNoticeLabel.ForeColor = HextechColors.DiscordText;
            _chatNoticeLabel.BackColor = Color.Transparent;
            _chatNoticeLabel.SetBounds(14, 374, 554, 16);

            _chatChannelCombo.AccessibleName = "Chat Message Channel";
            _chatChannelCombo.DropDownStyle = ComboBoxStyle.DropDownList;
            _chatChannelCombo.BackColor = HextechColors.BgCard;
            _chatChannelCombo.ForeColor = HextechColors.GoldBright;
            _chatChannelCombo.FlatStyle = FlatStyle.Flat;
            _chatChannelCombo.Items.AddRange(new object[] { "Global", "Trade", "Guild" });
            _chatChannelCombo.SelectedIndex = 0;
            AttachDarkComboRenderer(_chatChannelCombo);
            _chatChannelCombo.SetBounds(14, 396, 78, 30);

            var authorWrap = new DoubleBufferedPanel();
            authorWrap.SetBounds(98, 396, 108, 30);
            authorWrap.BackColor = HextechColors.BgShell;
            authorWrap.Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle ar = new Rectangle(0, 0, authorWrap.Width - 1, authorWrap.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(ar, 9))
                using (var bg = new SolidBrush(HextechColors.BgCard))
                using (var p = new Pen(_chatAuthorBox.Focused ? HextechColors.GoldPrimary : HextechColors.BorderSlate, 1f))
                {
                    e.Graphics.FillPath(bg, gp);
                    e.Graphics.DrawPath(p, gp);
                }
            };
            _chatAuthorBox.AccessibleName = "Character Name";
            _chatAuthorBox.BackColor = HextechColors.BgCard;
            _chatAuthorBox.ForeColor = HextechColors.GoldBright;
            _chatAuthorBox.BorderStyle = BorderStyle.None;
            _chatAuthorBox.Font = new Font("Segoe UI", 9.5f);
            _chatAuthorBox.Text = "DarkKnight99";
            _chatAuthorBox.MaxLength = 24;
            _chatAuthorBox.SetBounds(8, 7, 92, 18);
            _chatAuthorBox.GotFocus += delegate { authorWrap.Invalidate(); };
            _chatAuthorBox.LostFocus += delegate { authorWrap.Invalidate(); };
            authorWrap.Controls.Add(_chatAuthorBox);

            var inputWrap = new DoubleBufferedPanel();
            inputWrap.SetBounds(212, 396, 266, 30);
            inputWrap.BackColor = HextechColors.BgShell;
            inputWrap.Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle ir = new Rectangle(0, 0, inputWrap.Width - 1, inputWrap.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(ir, 9))
                using (var bg = new SolidBrush(HextechColors.BgCard))
                using (var p = new Pen(_chatInputBox.Focused ? HextechColors.GoldPrimary : HextechColors.BorderSlate, 1f))
                {
                    e.Graphics.FillPath(bg, gp);
                    e.Graphics.DrawPath(p, gp);
                }
            };
            _chatInputBox.AccessibleName = "Send Game Chat Message";
            _chatInputBox.BackColor = HextechColors.BgCard;
            _chatInputBox.ForeColor = HextechColors.GoldBright;
            _chatInputBox.BorderStyle = BorderStyle.None;
            _chatInputBox.Font = new Font("Segoe UI", 9.5f);
            _chatInputBox.MaxLength = 240;
            _chatInputBox.SetBounds(8, 7, 250, 18);
            _chatInputBox.GotFocus += delegate { inputWrap.Invalidate(); };
            _chatInputBox.LostFocus += delegate { inputWrap.Invalidate(); };
            _chatInputBox.KeyDown += async (s, e) =>
            {
                if (e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; await SendChatMessageAsync(ActiveServer); }
            };
            inputWrap.Controls.Add(_chatInputBox);

            _chatSendButton.Text = "SEND";
            _chatSendButton.AccessibleName = "Send Chat Message";
            _chatSendButton.Style = HextechButtonStyle.PlayGold;
            _chatSendButton.SetBounds(486, 396, 82, 30);
            _chatSendButton.Click += async delegate { await SendChatMessageAsync(ActiveServer); };

            _chatModule.Controls.AddRange(new Control[] {
                _filterAllBtn, _filterGlobalBtn, _filterTradeBtn, _filterGuildBtn, _filterDiscordBtn,
                _chatCountLabel, _chatDiscordLink, feedFrame, _chatNoticeLabel,
                _chatChannelCombo, authorWrap, inputWrap, _chatSendButton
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
                RenderFilteredChat();
            };
        }

        private void BuildSettingsModule()
        {
            _settingsModule.SetBounds(1, 55, 582, 453);
            _settingsModule.BackColor = HextechColors.BgShell;

            Label hdr = new Label();
            hdr.Text = "GAME & ENGINE CONFIGURATION";
            hdr.Font = new Font("Georgia", 11.5f, FontStyle.Bold);
            hdr.ForeColor = HextechColors.GoldBright;
            hdr.SetBounds(16, 12, 380, 22);

            Label sub = new Label();
            sub.Text = "Syncs HKCU Webzen Registry & %root%\\\\config.ini";
            sub.Font = new Font("Segoe UI", 8f);
            sub.ForeColor = HextechColors.TextMuted;
            sub.SetBounds(16, 34, 380, 16);

            _rawConfigToggleBtn.Text = "RAW CONFIG.INI";
            _rawConfigToggleBtn.AccessibleName = "Toggle Raw config.ini Preview";
            _rawConfigToggleBtn.Style = HextechButtonStyle.DarkSolid;
            _rawConfigToggleBtn.Font = new Font("Segoe UI", 7.8f, FontStyle.Bold);
            _rawConfigToggleBtn.SetBounds(444, 14, 122, 28);
            _rawConfigToggleBtn.Click += delegate
            {
                _showingRawConfigIni = !_showingRawConfigIni;
                _rawConfigPreviewBox.Visible = _showingRawConfigIni;
                if (_showingRawConfigIni)
                {
                    _rawConfigPreviewBox.Text = BuildConfigIniSummaryText();
                    _rawConfigPreviewBox.BringToFront();
                }
                _rawConfigToggleBtn.Text = _showingRawConfigIni ? "CONFIG VIEW" : "RAW CONFIG.INI";
            };

            Label profileHead = new Label();
            profileHead.Text = "HARDWARE RENDER PROFILE";
            profileHead.Font = new Font("Segoe UI", 7.8f, FontStyle.Bold);
            profileHead.ForeColor = HextechColors.GoldPrimary;
            profileHead.SetBounds(16, 56, 260, 16);

            string[] presetTitles = new string[] { "LOW", "MEDIUM", "HIGH", "ULTRA" };
            string[] presetSpecs = new string[] { "Max FPS · 0x", "Balanced · 2x", "Sharp · 4x", "Extreme · 8x" };
            for (int i = 0; i < 4; i++)
            {
                int presetIdx = i;
                var card = new DoubleBufferedPanel();
                card.SetBounds(16 + i * 140, 74, 132, 48);
                card.Cursor = Cursors.Hand;
                card.BackColor = HextechColors.BgShell;
                card.Paint += (s, e) =>
                {
                    Graphics g = e.Graphics;
                    g.SmoothingMode = SmoothingMode.AntiAlias;
                    g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
                    bool active = _selectedPreset == presetIdx;
                    Rectangle cr = new Rectangle(0, 0, card.Width - 1, card.Height - 1);
                    using (var gp = HextechColors.MakeRoundedRectPath(cr, 10))
                    using (var bg = new LinearGradientBrush(cr, active ? Color.FromArgb(23, 43, 77) : HextechColors.BgCard, active ? Color.FromArgb(11, 24, 48) : Color.FromArgb(5, 13, 26), LinearGradientMode.Vertical))
                    using (var pen = new Pen(active ? HextechColors.GoldPrimary : HextechColors.BorderSlate, active ? 1.4f : 1f))
                    {
                        g.FillPath(bg, gp);
                        g.DrawPath(pen, gp);
                    }
                    using (var ft = new Font("Georgia", 8.5f, FontStyle.Bold))
                        TextRenderer.DrawText(g, presetTitles[presetIdx], ft, new Rectangle(10, 6, 90, 18), HextechColors.GoldBright, TextFormatFlags.Left | TextFormatFlags.NoPrefix);
                    if (active)
                    {
                        using (var fc = new Font("Consolas", 8.5f, FontStyle.Bold))
                            TextRenderer.DrawText(g, "ON", fc, new Rectangle(96, 6, 28, 16), HextechColors.CyanAccent, TextFormatFlags.Right | TextFormatFlags.NoPrefix);
                    }
                    using (var fs = new Font("Consolas", 7.8f))
                        TextRenderer.DrawText(g, presetSpecs[presetIdx], fs, new Rectangle(10, 25, 114, 16), active ? HextechColors.CyanAccent : HextechColors.TextMuted, TextFormatFlags.Left | TextFormatFlags.NoPrefix);
                };
                card.Click += delegate
                {
                    _selectedPreset = presetIdx;
                    _glowEnabled = presetIdx >= 1;
                    _chromeEnabled = presetIdx >= 1;
                    _fxaaEnabled = presetIdx >= 2;
                    _fogEnabled = presetIdx >= 1;
                    SyncGamingConfigButtons();
                };
                _presetCards[i] = card;
                _settingsModule.Controls.Add(card);
            }

            // Left Card: Display & Resolution
            var displayCard = new DoubleBufferedPanel();
            displayCard.SetBounds(16, 130, 270, 128);
            displayCard.BackColor = HextechColors.BgShell;
            displayCard.Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle dr = new Rectangle(0, 0, displayCard.Width - 1, displayCard.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(dr, 12))
                using (var bg = new SolidBrush(Color.FromArgb(7, 17, 34)))
                using (var pen = new Pen(HextechColors.BorderSlate, 1f))
                {
                    e.Graphics.FillPath(bg, gp);
                    e.Graphics.DrawPath(pen, gp);
                }
            };

            Label dispHead = new Label { Text = "DISPLAY & RESOLUTION", Font = new Font("Segoe UI", 8f, FontStyle.Bold), ForeColor = HextechColors.GoldBright, BackColor = Color.Transparent };
            dispHead.SetBounds(12, 10, 240, 16);

            _modeWindowedBtn.Text = "Window";
            _modeWindowedBtn.Font = new Font("Segoe UI", 7.6f, FontStyle.Bold);
            _modeWindowedBtn.SetBounds(12, 30, 80, 26);
            _modeWindowedBtn.Click += delegate { _displayMode = "Windowed"; SyncGamingConfigButtons(); };

            _modeBorderlessBtn.Text = "Borderless";
            _modeBorderlessBtn.Font = new Font("Segoe UI", 7.6f, FontStyle.Bold);
            _modeBorderlessBtn.SetBounds(95, 30, 82, 26);
            _modeBorderlessBtn.Click += delegate { _displayMode = "Borderless"; SyncGamingConfigButtons(); };

            _modeFullBtn.Text = "Full";
            _modeFullBtn.Font = new Font("Segoe UI", 7.6f, FontStyle.Bold);
            _modeFullBtn.SetBounds(180, 30, 78, 26);
            _modeFullBtn.Click += delegate { _displayMode = "Fullscreen"; SyncGamingConfigButtons(); };

            Label resLbl = new Label { Text = "Resolution", Font = new Font("Segoe UI", 7.5f), ForeColor = HextechColors.TextMuted, BackColor = Color.Transparent };
            resLbl.SetBounds(12, 66, 120, 14);
            _resolutionBox.AccessibleName = "Screen Resolution Preset";
            _resolutionBox.DropDownStyle = ComboBoxStyle.DropDownList;
            _resolutionBox.BackColor = HextechColors.BgCard;
            _resolutionBox.ForeColor = HextechColors.GoldBright;
            _resolutionBox.FlatStyle = FlatStyle.Flat;
            _resolutionBox.Items.AddRange(new object[] { "640x480", "800x600", "1024x768", "1280x1024", "1366x768", "1600x900", "1920x1080", "2560x1440" });
            _resolutionBox.SelectedIndex = 6;
            AttachDarkComboRenderer(_resolutionBox);
            _resolutionBox.SetBounds(12, 83, 120, 26);

            Label langLbl = new Label { Text = "Language", Font = new Font("Segoe UI", 7.5f), ForeColor = HextechColors.TextMuted, BackColor = Color.Transparent };
            langLbl.SetBounds(140, 66, 118, 14);
            _languageBox.AccessibleName = "Client Language";
            _languageBox.DropDownStyle = ComboBoxStyle.DropDownList;
            _languageBox.BackColor = HextechColors.BgCard;
            _languageBox.ForeColor = HextechColors.GoldBright;
            _languageBox.FlatStyle = FlatStyle.Flat;
            _languageBox.Items.AddRange(new object[] { "Eng", "Por", "Spn", "Kor", "Vtm" });
            _languageBox.SelectedIndex = 0;
            AttachDarkComboRenderer(_languageBox);
            _languageBox.SetBounds(140, 83, 118, 26);

            displayCard.Controls.AddRange(new Control[] {
                dispHead, _modeWindowedBtn, _modeBorderlessBtn, _modeFullBtn, resLbl, _resolutionBox, langLbl, _languageBox
            });

            // Right Card: Frame Cap & Shaders
            var fpsCard = new DoubleBufferedPanel();
            fpsCard.SetBounds(296, 130, 270, 128);
            fpsCard.BackColor = HextechColors.BgShell;
            fpsCard.Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle fr = new Rectangle(0, 0, fpsCard.Width - 1, fpsCard.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(fr, 12))
                using (var bg = new SolidBrush(Color.FromArgb(7, 17, 34)))
                using (var pen = new Pen(HextechColors.BorderSlate, 1f))
                {
                    e.Graphics.FillPath(bg, gp);
                    e.Graphics.DrawPath(pen, gp);
                }
            };

            Label fpsHead = new Label { Text = "FRAME CAP & SHADERS", Font = new Font("Segoe UI", 8f, FontStyle.Bold), ForeColor = HextechColors.GoldBright, BackColor = Color.Transparent };
            fpsHead.SetBounds(12, 10, 240, 16);

            _fps60Btn.Text = "60 FPS";
            _fps60Btn.Font = new Font("Consolas", 7.5f, FontStyle.Bold);
            _fps60Btn.SetBounds(12, 30, 58, 26);
            _fps60Btn.Click += delegate { _fpsTarget = 60; SyncGamingConfigButtons(); };

            _fps120Btn.Text = "120";
            _fps120Btn.Font = new Font("Consolas", 7.5f, FontStyle.Bold);
            _fps120Btn.SetBounds(73, 30, 58, 26);
            _fps120Btn.Click += delegate { _fpsTarget = 120; SyncGamingConfigButtons(); };

            _fps144Btn.Text = "144";
            _fps144Btn.Font = new Font("Consolas", 7.5f, FontStyle.Bold);
            _fps144Btn.SetBounds(134, 30, 58, 26);
            _fps144Btn.Click += delegate { _fpsTarget = 144; SyncGamingConfigButtons(); };

            _fpsMaxBtn.Text = "Max";
            _fpsMaxBtn.Font = new Font("Consolas", 7.5f, FontStyle.Bold);
            _fpsMaxBtn.SetBounds(195, 30, 63, 26);
            _fpsMaxBtn.Click += delegate { _fpsTarget = 0; SyncGamingConfigButtons(); };

            _shaderGlowBtn.Font = new Font("Segoe UI", 7.5f, FontStyle.Bold);
            _shaderGlowBtn.SetBounds(12, 64, 120, 24);
            _shaderGlowBtn.Click += delegate { _glowEnabled = !_glowEnabled; SyncGamingConfigButtons(); };

            _shaderChromeBtn.Font = new Font("Segoe UI", 7.5f, FontStyle.Bold);
            _shaderChromeBtn.SetBounds(138, 64, 120, 24);
            _shaderChromeBtn.Click += delegate { _chromeEnabled = !_chromeEnabled; SyncGamingConfigButtons(); };

            _shaderFxaaBtn.Font = new Font("Segoe UI", 7.5f, FontStyle.Bold);
            _shaderFxaaBtn.SetBounds(12, 93, 120, 24);
            _shaderFxaaBtn.Click += delegate { _fxaaEnabled = !_fxaaEnabled; SyncGamingConfigButtons(); };

            _shaderFogBtn.Font = new Font("Segoe UI", 7.5f, FontStyle.Bold);
            _shaderFogBtn.SetBounds(138, 93, 120, 24);
            _shaderFogBtn.Click += delegate { _fogEnabled = !_fogEnabled; SyncGamingConfigButtons(); };

            fpsCard.Controls.AddRange(new Control[] {
                fpsHead, _fps60Btn, _fps120Btn, _fps144Btn, _fpsMaxBtn,
                _shaderGlowBtn, _shaderChromeBtn, _shaderFxaaBtn, _shaderFogBtn
            });

            // Bottom Strip Card: Audio & Commander ID
            var audioCard = new DoubleBufferedPanel();
            audioCard.SetBounds(16, 266, 550, 96);
            audioCard.BackColor = HextechColors.BgShell;
            audioCard.Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle ar = new Rectangle(0, 0, audioCard.Width - 1, audioCard.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(ar, 12))
                using (var bg = new SolidBrush(Color.FromArgb(7, 17, 34)))
                using (var pen = new Pen(HextechColors.BorderSlate, 1f))
                {
                    e.Graphics.FillPath(bg, gp);
                    e.Graphics.DrawPath(pen, gp);
                }
            };

            _sfxToggleBtn.Font = new Font("Segoe UI", 7.8f, FontStyle.Bold);
            _sfxToggleBtn.SetBounds(12, 14, 72, 28);
            _sfxToggleBtn.Click += delegate { _sfxEnabled = !_sfxEnabled; SyncGamingConfigButtons(); };

            _musicToggleBtn.Font = new Font("Segoe UI", 7.8f, FontStyle.Bold);
            _musicToggleBtn.SetBounds(90, 14, 78, 28);
            _musicToggleBtn.Click += delegate { _musicEnabled = !_musicEnabled; SyncGamingConfigButtons(); };

            _volumeTrack.Minimum = 0;
            _volumeTrack.Maximum = 10;
            _volumeTrack.Value = 8;
            _volumeTrack.TickStyle = TickStyle.None;
            _volumeTrack.BackColor = Color.FromArgb(7, 17, 34);
            _volumeTrack.SetBounds(174, 14, 114, 28);
            _volumeTrack.ValueChanged += delegate { _volumeValueLabel.Text = "VOL " + _volumeTrack.Value; };

            _volumeValueLabel.Text = "VOL 8";
            _volumeValueLabel.Font = new Font("Consolas", 8f, FontStyle.Bold);
            _volumeValueLabel.ForeColor = HextechColors.GoldPrimary;
            _volumeValueLabel.BackColor = Color.Transparent;
            _volumeValueLabel.SetBounds(290, 20, 44, 18);

            Label idLbl = new Label { Text = "Commander ID", Font = new Font("Segoe UI", 7.8f), ForeColor = HextechColors.TextMuted, BackColor = Color.Transparent };
            idLbl.SetBounds(340, 20, 82, 16);

            var accWrap = new DoubleBufferedPanel();
            accWrap.SetBounds(424, 14, 114, 28);
            accWrap.BackColor = Color.FromArgb(7, 17, 34);
            accWrap.Paint += (s, e) =>
            {
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                Rectangle rr = new Rectangle(0, 0, accWrap.Width - 1, accWrap.Height - 1);
                using (var gp = HextechColors.MakeRoundedRectPath(rr, 8))
                using (var bg = new SolidBrush(HextechColors.BgChatFeed))
                using (var p = new Pen(_accountIdBox.Focused ? HextechColors.GoldPrimary : HextechColors.BorderSlate, 1f))
                {
                    e.Graphics.FillPath(bg, gp);
                    e.Graphics.DrawPath(p, gp);
                }
            };
            _accountIdBox.AccessibleName = "Commander Account ID";
            _accountIdBox.BackColor = HextechColors.BgChatFeed;
            _accountIdBox.ForeColor = HextechColors.GoldBright;
            _accountIdBox.BorderStyle = BorderStyle.None;
            _accountIdBox.Font = new Font("Consolas", 8.5f);
            _accountIdBox.MaxLength = 14;
            _accountIdBox.Text = "DARK_KNIGHT_99";
            _accountIdBox.SetBounds(8, 7, 98, 16);
            _accountIdBox.GotFocus += delegate { accWrap.Invalidate(); };
            _accountIdBox.LostFocus += delegate { accWrap.Invalidate(); };
            _accountIdBox.TextChanged += delegate
            {
                string val = _accountIdBox.Text.Trim();
                _profileNameLabel.Text = string.IsNullOrEmpty(val) ? "DARK_KNIGHT_99" : val;
            };
            accWrap.Controls.Add(_accountIdBox);

            _installPathLabel.Font = new Font("Consolas", 7.8f);
            _installPathLabel.ForeColor = HextechColors.CyanAccent;
            _installPathLabel.BackColor = Color.Transparent;
            _installPathLabel.SetBounds(12, 54, 526, 32);

            audioCard.Controls.AddRange(new Control[] {
                _sfxToggleBtn, _musicToggleBtn, _volumeTrack, _volumeValueLabel, idLbl, accWrap, _installPathLabel
            });

            _rawConfigPreviewBox.Multiline = true;
            _rawConfigPreviewBox.ReadOnly = true;
            _rawConfigPreviewBox.ScrollBars = ScrollBars.Vertical;
            _rawConfigPreviewBox.BackColor = HextechColors.BgChatFeed;
            _rawConfigPreviewBox.ForeColor = HextechColors.GoldBright;
            _rawConfigPreviewBox.BorderStyle = BorderStyle.FixedSingle;
            _rawConfigPreviewBox.Font = new Font("Consolas", 8.5f);
            _rawConfigPreviewBox.SetBounds(16, 56, 550, 310);
            _rawConfigPreviewBox.Visible = false;

            _settingsResetButton.Text = "RESET DEFAULTS";
            _settingsResetButton.Style = HextechButtonStyle.DarkSolid;
            _settingsResetButton.Font = new Font("Segoe UI", 8f, FontStyle.Bold);
            _settingsResetButton.SetBounds(16, 378, 126, 32);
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
                _volumeTrack.Value = 8;
                _resolutionBox.SelectedIndex = 6;
                _languageBox.SelectedIndex = 0;
                SyncGamingConfigButtons();
            };

            _settingsFeedbackLabel.Font = new Font("Consolas", 8f, FontStyle.Bold);
            _settingsFeedbackLabel.ForeColor = HextechColors.EmeraldOnline;
            _settingsFeedbackLabel.BackColor = Color.Transparent;
            _settingsFeedbackLabel.TextAlign = ContentAlignment.MiddleRight;
            _settingsFeedbackLabel.SetBounds(148, 384, 174, 20);

            _settingsBackHomeButton.Text = "BACK";
            _settingsBackHomeButton.Style = HextechButtonStyle.DarkSolid;
            _settingsBackHomeButton.Font = new Font("Segoe UI", 8f, FontStyle.Bold);
            _settingsBackHomeButton.SetBounds(328, 378, 86, 32);
            _settingsBackHomeButton.Click += delegate { SwitchModuleTab("home"); };

            _settingsBackButton.Text = "SAVE & APPLY";
            _settingsBackButton.Style = HextechButtonStyle.PlayGold;
            _settingsBackButton.Font = new Font("Georgia", 8.5f, FontStyle.Bold);
            _settingsBackButton.SetBounds(422, 378, 144, 32);
            _settingsBackButton.Click += delegate
            {
                string mainPath = Path.Combine(ActiveServer.InstallDir, ActiveServer.ExecutableName);
                try { ApplyMuRegistryAndConfigIni(ActiveServer, mainPath); } catch { }
                _settingsFeedbackLabel.Text = "Saved config.ini";
                RefreshServerStateUi();
            };

            _settingsModule.Controls.AddRange(new Control[] {
                hdr, sub, _rawConfigToggleBtn, profileHead,
                displayCard, fpsCard, audioCard, _rawConfigPreviewBox,
                _settingsResetButton, _settingsFeedbackLabel, _settingsBackHomeButton, _settingsBackButton
            });
            SyncGamingConfigButtons();
        }

        private void SyncGamingConfigButtons()
        {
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

            _sfxToggleBtn.Text = "SFX: " + (_sfxEnabled ? "ON" : "OFF");
            _sfxToggleBtn.Style = _sfxEnabled ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;
            _musicToggleBtn.Text = "Music: " + (_musicEnabled ? "ON" : "OFF");
            _musicToggleBtn.Style = _musicEnabled ? HextechButtonStyle.TealOutline : HextechButtonStyle.DarkSolid;

            RefreshServerStateUi();
        }

        private string BuildConfigIniSummaryText()
        {
            string rootCfg = Path.Combine(ActiveServer.InstallDir, "config.ini");
            if (File.Exists(rootCfg)) return File.ReadAllText(rootCfg);
            string[] msaaMap = new string[] { "0", "2", "4", "8" };
            return "[Graphics]" + Environment.NewLine
                + "GraphicsPreset=" + _selectedPreset + Environment.NewLine
                + "Borderless=" + (_displayMode == "Borderless" ? "1" : "0") + Environment.NewLine
                + "FpsTarget=" + _fpsTarget + Environment.NewLine
                + "MSAALevel=" + msaaMap[Math.Max(0, Math.Min(3, _selectedPreset))] + Environment.NewLine
                + "GlowEnabled=" + (_glowEnabled ? "1" : "0") + Environment.NewLine
                + "ChromeEnabled=" + (_chromeEnabled ? "1" : "0") + Environment.NewLine
                + "FXAAEnabled=" + (_fxaaEnabled ? "1" : "0") + Environment.NewLine
                + "FogEnabled=" + (_fogEnabled ? "1" : "0") + Environment.NewLine
                + Environment.NewLine + "[Language]" + Environment.NewLine
                + "Code=" + Convert.ToString(_languageBox.SelectedItem ?? "Eng");
        }

        private void BuildIniModule()
        {
            _iniModule.SetBounds(1, 55, 582, 453);
            _iniModule.BackColor = HextechColors.BgShell;

            Label hdr = new Label();
            hdr.Text = "Data\\\\launcher\\\\launcher.ini";
            hdr.Font = new Font("Georgia", 11.5f, FontStyle.Bold);
            hdr.ForeColor = HextechColors.GoldBright;
            hdr.SetBounds(16, 14, 340, 24);

            _iniReloadButton.Text = "RELOAD INI";
            _iniReloadButton.Style = HextechButtonStyle.GoldOutline;
            _iniReloadButton.SetBounds(368, 12, 96, 28);
            _iniReloadButton.Click += delegate { LoadIniEditorText(); };

            _iniBackButton.Text = "CLOSE";
            _iniBackButton.Style = HextechButtonStyle.DarkSolid;
            _iniBackButton.SetBounds(472, 12, 94, 28);
            _iniBackButton.Click += delegate { SwitchModuleTab("home"); };

            _iniEditorBox.Multiline = true;
            _iniEditorBox.ReadOnly = true;
            _iniEditorBox.ScrollBars = ScrollBars.Both;
            _iniEditorBox.WordWrap = false;
            _iniEditorBox.BackColor = HextechColors.BgChatFeed;
            _iniEditorBox.ForeColor = HextechColors.GoldBright;
            _iniEditorBox.BorderStyle = BorderStyle.FixedSingle;
            _iniEditorBox.Font = new Font("Consolas", 8.5f);
            _iniEditorBox.SetBounds(16, 48, 550, 388);

            _iniModule.Controls.AddRange(new Control[] { hdr, _iniReloadButton, _iniBackButton, _iniEditorBox });
        }

        private void LoadIniEditorText()
        {
            string p = _cfg.GetIniPath(_launcherRoot);
            if (File.Exists(p))
            {
                _iniEditorBox.Text = File.ReadAllText(p);
            }
            else
            {
                _iniEditorBox.Text = "; launcher.ini not found at " + p + Environment.NewLine
                    + "[WebServer]" + Environment.NewLine
                    + "Host=" + _cfg.WebServerHost + Environment.NewLine
                    + "Port=" + _cfg.WebServerPort + Environment.NewLine
                    + "BasePath=" + _cfg.BasePath + Environment.NewLine
                    + "ChatUrl=" + ActiveServer.ChatUrl;
            }
        }

        private void BuildBottomDock()
        {
            _bottomDock.SetBounds(1, 508, 582, 91);
            _bottomDock.Paint += (s, e) =>
            {
                using (var bg = new LinearGradientBrush(_bottomDock.ClientRectangle, HextechColors.BgTop, Color.FromArgb(3, 10, 20), LinearGradientMode.Vertical))
                    e.Graphics.FillRectangle(bg, _bottomDock.ClientRectangle);
                using (var pen = new Pen(HextechColors.GoldBorderMuted, 1f))
                    e.Graphics.DrawLine(pen, 0, 0, _bottomDock.Width, 0);
            };

            _dockServerCombo.AccessibleName = "Active Game Server";
            _dockServerCombo.DropDownStyle = ComboBoxStyle.DropDownList;
            _dockServerCombo.BackColor = HextechColors.BgShell;
            _dockServerCombo.ForeColor = HextechColors.GoldBright;
            _dockServerCombo.Font = new Font("Georgia", 8.5f, FontStyle.Bold);
            _dockServerCombo.FlatStyle = FlatStyle.Flat;
            foreach (var srv in _cfg.Servers) _dockServerCombo.Items.Add(srv);
            _dockServerCombo.SelectedIndex = 0;
            AttachDarkComboRenderer(_dockServerCombo);
            _dockServerCombo.SetBounds(14, 30, 152, 26);
            _dockServerCombo.SelectedIndexChanged += async delegate
            {
                if (_syncingSelection) return;
                _syncingSelection = true;
                if (_serverListBox.SelectedIndex != _dockServerCombo.SelectedIndex)
                    _serverListBox.SelectedIndex = _dockServerCombo.SelectedIndex;
                _syncingSelection = false;
                _cachedChat.Clear();
                RefreshServerStateUi();
                await LoadChatMessagesAsync(ActiveServer);
            };

            _playButton.Text = "PLAY";
            _playButton.AccessibleName = "Play Selected Server";
            _playButton.AccessibleDescription = "Verifies main.exe pre-flight requirements and launches the selected MuOnline server.";
            _playButton.SetBounds(184, 11, 212, 40);
            _playButton.Click += async delegate
            {
                var srv = ActiveServer;
                if (!File.Exists(Path.Combine(srv.InstallDir, srv.ExecutableName)))
                    await InstallZipClientAsync(srv);
                else
                    await LaunchMainExeAsync(srv);
            };

            _statusLabel.Font = new Font("Consolas", 8f);
            _statusLabel.ForeColor = HextechColors.TextMuted;
            _statusLabel.BackColor = Color.Transparent;
            _statusLabel.SetBounds(184, 58, 170, 15);

            _progressPctLabel.Font = new Font("Consolas", 8f, FontStyle.Bold);
            _progressPctLabel.ForeColor = HextechColors.CyanAccent;
            _progressPctLabel.BackColor = Color.Transparent;
            _progressPctLabel.TextAlign = ContentAlignment.MiddleRight;
            _progressPctLabel.SetBounds(354, 58, 42, 15);

            _progressBar.AccessibleName = "Client Zip Installation and Update Progress";
            _progressBar.SetBounds(184, 76, 212, 7);

            _dockNotesButton.Glyph = HextechGlyphKind.Notes;
            _dockNotesButton.Text = "Notes";
            _dockNotesButton.AccessibleName = "Open Patch Notes Tab";
            _dockNotesButton.SetBounds(420, 24, 46, 40);
            _dockNotesButton.Click += delegate { SwitchModuleTab("news"); };

            _dockChatButton.Glyph = HextechGlyphKind.Chat;
            _dockChatButton.Text = "Chat";
            _dockChatButton.AccessibleName = "Open Game Chat Tab";
            _dockChatButton.SetBounds(468, 24, 46, 40);
            _dockChatButton.Click += async delegate { SwitchModuleTab("chat"); await LoadChatMessagesAsync(ActiveServer); };

            _dockOnlineLabel.Font = new Font("Consolas", 8.5f, FontStyle.Bold);
            _dockOnlineLabel.ForeColor = HextechColors.EmeraldOnline;
            _dockOnlineLabel.BackColor = Color.Transparent;
            _dockOnlineLabel.TextAlign = ContentAlignment.MiddleRight;
            _dockOnlineLabel.SetBounds(514, 34, 56, 18);

            _bottomDock.Controls.AddRange(new Control[] {
                _dockServerCombo, _playButton, _statusLabel, _progressPctLabel, _progressBar,
                _dockNotesButton, _dockChatButton, _dockOnlineLabel
            });
        }

        private void ApplyStageGeometry()
        {
            bool maint = ActiveServer.MaintenanceMode;
            _maintenanceBanner.Visible = maint;
            int topY = maint ? 79 : 55;
            int stageH = maint ? 429 : 453;
            _homeModule.SetBounds(1, topY, 582, stageH);
            _newsModule.SetBounds(1, topY, 582, stageH);
            _eventsModule.SetBounds(1, topY, 582, stageH);
            _chatModule.SetBounds(1, topY, 582, stageH);
            _settingsModule.SetBounds(1, topY, 582, stageH);
            _iniModule.SetBounds(1, topY, 582, stageH);
        }

        private void SwitchModuleTab(string tab)
        {
            _activeTab = tab;
            _homeModule.Visible = (tab == "home");
            _newsModule.Visible = (tab == "news");
            _eventsModule.Visible = (tab == "events");
            _chatModule.Visible = (tab == "chat");
            _settingsModule.Visible = (tab == "settings");
            _iniModule.Visible = (tab == "ini");

            _homeTabButton.SelectedTab = (tab == "home");
            _newsTabButton.SelectedTab = (tab == "news");
            _eventsTabButton.SelectedTab = (tab == "events");
            _chatTabButton.SelectedTab = (tab == "chat");
            _optionsTopButton.Active = (tab == "settings");
            _iniTopButton.Active = (tab == "ini");

            if (tab == "news") RebuildNewsCards();
            if (tab == "events") { _eventsSchedulePanel.Invalidate(); _eventsRealmsPanel.Invalidate(); }
        }

        private void UpdateSiegePromoText()
        {
            var srv = ActiveServer;
            EventEntry siege = null;
            if (srv.Events != null)
            {
                foreach (var ev in srv.Events)
                {
                    if (ev.Name.IndexOf("siege", StringComparison.OrdinalIgnoreCase) >= 0) { siege = ev; break; }
                }
                if (siege == null && srv.Events.Count > 0) siege = srv.Events[0];
            }
            string cd = siege != null ? ComputeEventCountdownText(siege.IntervalMinutes, siege.OffsetMinutes) : "00:00:00";
            _siegePromoCard.Kicker = "Next Siege: " + cd;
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

            _chatFeedBox.SelectionStart = _chatFeedBox.TextLength;
            _chatFeedBox.SelectionColor = Color.FromArgb(107, 114, 128);
            _chatFeedBox.AppendText(msg.TimeLabel + " ");
            _chatFeedBox.SelectionColor = tagColor;
            _chatFeedBox.AppendText("[" + msg.Channel + "] ");
            _chatFeedBox.SelectionColor = authorColor;
            _chatFeedBox.AppendText(msg.Author + ": ");
            _chatFeedBox.SelectionColor = HextechColors.GoldBright;
            _chatFeedBox.AppendText(msg.Text + Environment.NewLine);
        }

        private void RenderFilteredChat()
        {
            _chatFeedBox.Clear();
            int shown = 0;
            foreach (var m in _cachedChat)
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
                    Text = "No messages in " + _chatFilter + " chat yet."
                });
            }
            _chatCountLabel.Text = "Last " + Math.Min(_cachedChat.Count, 30) + "/30";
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

        private async Task RefreshLiveServerStateAsync()
        {
            try
            {
                string origin = ActiveServer.GetOriginBase();
                string raw = await GetStringWithPhpFallbackAsync(origin + "/api/state", origin + "/api.php?route=state");
                var root = Json.Deserialize<Dictionary<string, object>>(raw);
                var list = root != null && root.ContainsKey("servers") ? root["servers"] as ArrayList : null;
                if (list == null) return;

                foreach (Dictionary<string, object> remote in list)
                {
                    string id = DictStr(remote, "id", "");
                    foreach (var srv in _cfg.Servers)
                    {
                        if (srv.Id != id) continue;
                        var cfgMap = remote.ContainsKey("config") ? remote["config"] as Dictionary<string, object> : null;
                        if (cfgMap != null)
                        {
                            srv.Name = DictStr(cfgMap, "serverName", srv.Name);
                            srv.Season = DictStr(cfgMap, "seasonLabel", srv.Season);
                            srv.ExpRate = DictStr(cfgMap, "expRate", srv.ExpRate);
                            srv.DropRate = DictStr(cfgMap, "dropRate", srv.DropRate);
                            srv.ClientVersion = DictStr(cfgMap, "clientVersion", srv.ClientVersion);
                            srv.WebsiteUrl = DictStr(cfgMap, "websiteUrl", srv.WebsiteUrl);
                            srv.MaintenanceMode = DictBool(cfgMap, "maintenanceMode", srv.MaintenanceMode);
                            srv.MaintenanceMessage = DictStr(cfgMap, "maintenanceMessage", srv.MaintenanceMessage);
                        }
                        var zipMap = remote.ContainsKey("fullClientZip") ? remote["fullClientZip"] as Dictionary<string, object> : null;
                        if (zipMap != null)
                            srv.DisplayArchiveSize = DictStr(zipMap, "displayArchiveSize", srv.DisplayArchiveSize);

                        var discordMap = remote.ContainsKey("discord") ? remote["discord"] as Dictionary<string, object> : null;
                        if (discordMap != null)
                        {
                            srv.DiscordEnabled = DictBool(discordMap, "enabled", srv.DiscordEnabled);
                            srv.DiscordInvite = DictStr(discordMap, "inviteUrl", srv.DiscordInvite);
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
                                    PublishedAt = DictStr(nr, "publishedAt", "")
                                });
                            }
                        }
                        var eventsRaw = remote.ContainsKey("events") ? remote["events"] as ArrayList : null;
                        if (eventsRaw != null)
                        {
                            srv.Events.Clear();
                            foreach (Dictionary<string, object> er in eventsRaw)
                            {
                                srv.Events.Add(new EventEntry {
                                    Name = DictStr(er, "name", "Event"),
                                    MapName = DictStr(er, "mapName", "Lorencia"),
                                    IntervalMinutes = Math.Max(1, DictInt(er, "intervalMinutes", 120)),
                                    OffsetMinutes = DictInt(er, "offsetMinutes", 0)
                                });
                            }
                        }
                    }
                }
                RefreshServerStateUi();
            }
            catch { }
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
                var list = dto != null && dto.ContainsKey("messages") ? dto["messages"] as ArrayList : null;
                _cachedChat.Clear();
                if (list != null)
                {
                    foreach (Dictionary<string, object> m in list)
                    {
                        DateTime dt;
                        string tsRaw = DictStr(m, "timestamp", "");
                        string timeLbl = DateTime.TryParse(tsRaw, out dt) ? dt.ToLocalTime().ToString("HH:mm") : DateTime.Now.ToString("HH:mm");
                        _cachedChat.Add(new ChatEntry {
                            Channel = DictStr(m, "channel", "Global"),
                            Author = DictStr(m, "author", "Player"),
                            Role = DictStr(m, "role", "player"),
                            Text = DictStr(m, "text", ""),
                            TimeLabel = timeLbl
                        });
                    }
                }
                RenderFilteredChat();
                if (_cachedChat.Count > 0)
                {
                    var last = _cachedChat[_cachedChat.Count - 1];
                    srv.InitialChatSnippet = last.Author + ": " + last.Text;
                    _chatPromoCard.Kicker = srv.InitialChatSnippet;
                }
            }
            catch (Exception ex)
            {
                if (ActiveServer.Id != targetId) return;
                _chatFeedBox.Clear();
                AppendColoredChatLine(new ChatEntry {
                    TimeLabel = DateTime.Now.ToString("HH:mm"),
                    Channel = "System",
                    Role = "gm",
                    Author = "WebServer",
                    Text = "Unable to reach Game Chat (" + ex.Message + "). Checked: " + srv.ChatUrl + " and " + srv.GetPhpRouteUrl("chat")
                });
            }
            finally
            {
                _loadingChat = false;
            }
        }

        private async Task SendChatMessageAsync(ServerProfileEntry srv)
        {
            string txt = _chatInputBox.Text.Trim();
            string author = _chatAuthorBox.Text.Trim();
            if (author.Length < 2)
            {
                _chatNoticeLabel.ForeColor = HextechColors.RedAlert;
                _chatNoticeLabel.Text = "Character name must be at least 2 characters.";
                return;
            }
            if (txt.Length == 0 || string.IsNullOrWhiteSpace(srv.ChatUrl)) return;
            _chatSendButton.Enabled = false;
            _chatNoticeLabel.Text = "";
            try
            {
                string ch = Convert.ToString(_chatChannelCombo.SelectedItem ?? "Global");
                string payload = Json.Serialize(new Dictionary<string, string> {
                    { "author", author },
                    { "channel", ch },
                    { "text", txt }
                });
                var resp = await PostWithPhpFallbackAsync(srv.ChatUrl, srv.GetPhpRouteUrl("chat"), payload);
                string body = await resp.Content.ReadAsStringAsync();
                if (!resp.IsSuccessStatusCode)
                {
                    _chatNoticeLabel.ForeColor = HextechColors.RedAlert;
                    _chatNoticeLabel.Text = "Unable to send message (HTTP " + (int)resp.StatusCode + ").";
                    return;
                }
                var dto = Json.Deserialize<Dictionary<string, object>>(body);
                if (DictBool(dto, "discordRelayed", false))
                {
                    _chatNoticeLabel.ForeColor = HextechColors.DiscordText;
                    _chatNoticeLabel.Text = "Sent to " + srv.DiscordChannel + " on Discord.";
                }
                _chatInputBox.Text = "";
                await LoadChatMessagesAsync(srv);
            }
            catch
            {
                _chatNoticeLabel.ForeColor = HextechColors.RedAlert;
                _chatNoticeLabel.Text = "Unable to reach Game Chat server.";
            }
            finally
            {
                _chatSendButton.Enabled = true;
            }
        }

        private void RefreshServerStateUi()
        {
            var srv = ActiveServer;
            bool isInstalled = File.Exists(Path.Combine(srv.InstallDir, srv.ExecutableName));
            string[] presetNames = new string[] { "Low", "Medium", "High", "Ultra" };
            string presetWord = presetNames[Math.Max(0, Math.Min(3, _selectedPreset))];

            ApplyStageGeometry();
            _maintenanceBannerLabel.Text = "MAINTENANCE: " + srv.MaintenanceMessage;
            _profileMetaLabel.Text = srv.ShortCode + " · " + presetWord;
            _realmsHeadLabel.Text = "ACTIVE REALMS (" + srv.Realms.Count + ")";
            _installPathLabel.Text = "Client Root (%root%): " + srv.InstallDir + Environment.NewLine + "WebServer Base: " + srv.GetOriginBase();
            _chatDiscordLink.Text = "Discord " + (string.IsNullOrWhiteSpace(srv.DiscordChannel) ? "#global-chat" : srv.DiscordChannel);
            _chatDiscordLink.Visible = srv.DiscordEnabled && !string.IsNullOrWhiteSpace(srv.DiscordInvite);
            _discordTopButton.Enabled = srv.DiscordEnabled && !string.IsNullOrWhiteSpace(srv.DiscordInvite);

            _ratesPromoCard.Kicker = "EXP " + srv.ExpRate.ToUpperInvariant() + " · DROP " + srv.DropRate.ToUpperInvariant();
            _chatPromoCard.BackgroundArt = GetAssetImage(srv.HeroAssetName);
            if (_cachedChat.Count > 0)
            {
                var last = _cachedChat[_cachedChat.Count - 1];
                _chatPromoCard.Kicker = last.Author + ": " + last.Text;
            }
            else if (!string.IsNullOrWhiteSpace(srv.InitialChatSnippet))
            {
                _chatPromoCard.Kicker = srv.InitialChatSnippet;
            }
            else
            {
                _chatPromoCard.Kicker = srv.DiscordChannel + " · Live Chat";
            }
            UpdateSiegePromoText();

            _heroInstallButton.Visible = !isInstalled;
            _heroInstallButton.Text = "INSTALL .ZIP (" + srv.DisplayArchiveSize + ")";

            if (!_isBusy)
            {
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
                else if (!isInstalled)
                {
                    _playButton.Text = "INSTALL .ZIP";
                    _playButton.Tone = PlayBevelTone.CyanInstall;
                    _playButton.Enabled = true;
                    _statusLabel.Text = "READY / " + srv.DisplayArchiveSize;
                    _progressPctLabel.Text = "0%";
                    _progressBar.Value = 0;
                    _progressBar.FillColor = HextechColors.CyanAccent;
                }
                else
                {
                    _playButton.Text = "PLAY";
                    _playButton.Tone = PlayBevelTone.GoldPlay;
                    _playButton.Enabled = true;
                    _statusLabel.Text = "READY / v" + srv.ClientVersion;
                    _progressPctLabel.Text = "100%";
                    _progressBar.Value = 100;
                    _progressBar.FillColor = HextechColors.CyanAccent;
                }
            }

            _dockOnlineLabel.Text = srv.MaintenanceMode ? "MAINT" : "ONLINE";
            _dockOnlineLabel.ForeColor = srv.MaintenanceMode ? HextechColors.RedAlert : HextechColors.EmeraldOnline;

            _heroBanner.Invalidate();
            _serverListBox.Invalidate();
            _realmsCanvas.Invalidate();
            if (_activeTab == "news") RebuildNewsCards();
            if (_activeTab == "events") { _eventsSchedulePanel.Invalidate(); _eventsRealmsPanel.Invalidate(); }
        }

        // STAGE 1: Full Client .zip Install
        private async Task InstallZipClientAsync(ServerProfileEntry srv)
        {
            if (File.Exists(Path.Combine(srv.InstallDir, srv.ExecutableName)))
            {
                await RunAutoUpdateAsync(srv);
                return;
            }
            _isBusy = true;
            _heroInstallButton.Enabled = false;
            _playButton.Enabled = false;
            _playButton.Tone = PlayBevelTone.CyanInstall;
            _playButton.Text = "INSTALLING...";
            _progressBar.FillColor = HextechColors.CyanAccent;
            _progressBar.Value = 5;
            _progressPctLabel.Text = "5%";
            try
            {
                Directory.CreateDirectory(srv.InstallDir);
                string assetBase = LauncherIniConfig.ResolveLauncherRoot(_launcherRoot);
                string cacheZipPath = Path.Combine(assetBase, _cfg.CacheDir, srv.ClientZipName);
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
                            if (totalBytes > 0)
                            {
                                int pct = Math.Min(65, (int)(received * 65.0 / totalBytes));
                                _progressBar.Value = pct;
                                _progressPctLabel.Text = pct + "%";
                            }
                        }
                    }
                }

                _statusLabel.Text = "Extracting .zip...";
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
                            int pct = 65 + Math.Min(35, (int)(done * 35.0 / count));
                            BeginInvoke((Action)(() => { _progressBar.Value = pct; _progressPctLabel.Text = pct + "%"; }));
                        }
                    }
                });

                _isBusy = false;
                RefreshServerStateUi();
                await RunAutoUpdateAsync(srv);
            }
            catch (Exception ex)
            {
                _statusLabel.Text = "Install failed: " + ex.Message;
                _progressBar.FillColor = HextechColors.RedAlert;
            }
            finally
            {
                _isBusy = false;
                _heroInstallButton.Enabled = true;
                RefreshServerStateUi();
            }
        }

        // STAGE 2: Incremental CRC32 Delta AutoUpdate
        private async Task RunAutoUpdateAsync(ServerProfileEntry srv)
        {
            _isBusy = true;
            _syncTopButton.Enabled = false;
            _playButton.Enabled = false;
            _playButton.Tone = PlayBevelTone.AmberSync;
            _playButton.Text = "SYNCING...";
            _progressBar.FillColor = HextechColors.CyanAccent;
            _progressBar.Value = 10;
            _progressPctLabel.Text = "10%";
            try
            {
                _statusLabel.Text = "Checking manifest...";
                string rawJson = await GetStringWithPhpFallbackAsync(srv.ManifestUrl, srv.GetPhpRouteUrl("manifest"));
                var manifest = Json.Deserialize<Dictionary<string, object>>(rawJson);

                bool maint = manifest.ContainsKey("maintenanceMode") && Convert.ToBoolean(manifest["maintenanceMode"]);
                if (maint)
                {
                    srv.MaintenanceMode = true;
                    srv.MaintenanceMessage = Convert.ToString(manifest["maintenanceMessage"]);
                    _statusLabel.Text = "MAINTENANCE";
                    _progressBar.FillColor = HextechColors.RedAlert;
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
                        _statusLabel.Text = "Syncing (" + (processed + 1) + "/" + total + ") " + Path.GetFileName(rel);
                        Directory.CreateDirectory(Path.GetDirectoryName(targetPath));
                        string directFileUrl = updateBaseUrl + "/" + rel.TrimStart('/');
                        string phpFileUrl = srv.GetPhpRouteUrl("update_file") + "&file=" + Uri.EscapeDataString(rel.TrimStart('/'));
                        byte[] bytes = await GetBytesWithPhpFallbackAsync(directFileUrl, phpFileUrl);
                        File.WriteAllBytes(targetPath, bytes);
                    }
                    processed++;
                    int pct = Math.Min(100, (int)(processed * 100.0 / total));
                    _progressBar.Value = pct;
                    _progressPctLabel.Text = pct + "%";
                }

                srv.ClientVersion = clientVersion;
                _statusLabel.Text = "READY / v" + clientVersion;
            }
            catch (Exception ex)
            {
                _statusLabel.Text = "Sync error: " + ex.Message;
                _progressBar.FillColor = HextechColors.RedAlert;
            }
            finally
            {
                _isBusy = false;
                _syncTopButton.Enabled = true;
                RefreshServerStateUi();
            }
        }

        private void ApplyMuRegistryAndConfigIni(ServerProfileEntry srv, string mainExeFullPath)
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
                RegistryView view = _cfg.Registry32BitView ? RegistryView.Registry32 : RegistryView.Default;
                using (var baseKey = RegistryKey.OpenBaseKey(RegistryHive.CurrentUser, view))
                using (var key = baseKey.CreateSubKey(_cfg.RegistrySubkey))
                {
                    if (key != null)
                    {
                        key.SetValue("Resolution", _resolutionBox.SelectedIndex, RegistryValueKind.DWord);
                        key.SetValue("ResolutionWidth", rw, RegistryValueKind.DWord);
                        key.SetValue("ResolutionHeight", rh, RegistryValueKind.DWord);
                        key.SetValue("WindowMode", _displayMode == "Fullscreen" ? 0 : 1, RegistryValueKind.DWord);
                        key.SetValue("ColorDepth", 1, RegistryValueKind.DWord);
                        key.SetValue("SoundOnOff", _sfxEnabled ? 1 : 0, RegistryValueKind.DWord);
                        key.SetValue("MusicOnOff", _musicEnabled ? 1 : 0, RegistryValueKind.DWord);
                        key.SetValue("VolumeLevel", _volumeTrack.Value, RegistryValueKind.DWord);
                        key.SetValue("LangSelection", langCode, RegistryValueKind.String);
                        key.SetValue("ID", _accountIdBox.Text.Trim(), RegistryValueKind.String);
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
                int[] msaaMap = new int[] { 0, 2, 4, 8 };
                int[] shadowMap = new int[] { 0, 1, 2, 3 };
                int[] effectMap = new int[] { 1, 2, 3, 4 };
                int pIdx = Math.Max(0, Math.Min(3, _selectedPreset));
                var lines = new List<string>(File.ReadAllLines(rootConfigPath));
                string sec = "";
                for (int i = 0; i < lines.Count; i++)
                {
                    string t = lines[i].Trim();
                    if (t.StartsWith("[") && t.EndsWith("]"))
                    {
                        sec = t;
                    }
                    else if (string.Equals(sec, "[Graphics]", StringComparison.OrdinalIgnoreCase))
                    {
                        if (t.StartsWith("GraphicsPreset=", StringComparison.OrdinalIgnoreCase)) lines[i] = "GraphicsPreset=" + pIdx;
                        else if (t.StartsWith("Borderless=", StringComparison.OrdinalIgnoreCase)) lines[i] = "Borderless=" + (_displayMode == "Borderless" ? 1 : 0);
                        else if (t.StartsWith("FpsTarget=", StringComparison.OrdinalIgnoreCase)) lines[i] = "FpsTarget=" + _fpsTarget;
                        else if (t.StartsWith("MSAALevel=", StringComparison.OrdinalIgnoreCase)) lines[i] = "MSAALevel=" + msaaMap[pIdx];
                        else if (t.StartsWith("ShadowQuality=", StringComparison.OrdinalIgnoreCase)) lines[i] = "ShadowQuality=" + shadowMap[pIdx];
                        else if (t.StartsWith("EffectQuality=", StringComparison.OrdinalIgnoreCase)) lines[i] = "EffectQuality=" + effectMap[pIdx];
                        else if (t.StartsWith("GlowEnabled=", StringComparison.OrdinalIgnoreCase)) lines[i] = "GlowEnabled=" + (_glowEnabled ? 1 : 0);
                        else if (t.StartsWith("ChromeEnabled=", StringComparison.OrdinalIgnoreCase)) lines[i] = "ChromeEnabled=" + (_chromeEnabled ? 1 : 0);
                        else if (t.StartsWith("FXAAEnabled=", StringComparison.OrdinalIgnoreCase)) lines[i] = "FXAAEnabled=" + (_fxaaEnabled ? 1 : 0);
                        else if (t.StartsWith("FogEnabled=", StringComparison.OrdinalIgnoreCase)) lines[i] = "FogEnabled=" + (_fogEnabled ? 1 : 0);
                    }
                    else if (string.Equals(sec, "[Language]", StringComparison.OrdinalIgnoreCase))
                    {
                        if (t.StartsWith("Code=", StringComparison.OrdinalIgnoreCase)) lines[i] = "Code=" + langCode;
                    }
                }
                File.WriteAllLines(rootConfigPath, lines.ToArray());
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
                    .Replace("{LANG}", Convert.ToString(_languageBox.SelectedItem ?? "Eng"))
                    .Replace("{ACCOUNT}", _accountIdBox.Text.Trim());

                var psi = new ProcessStartInfo
                {
                    FileName = mainExePath,
                    Arguments = args,
                    WorkingDirectory = _cfg.EnforceWorkingDir ? srv.InstallDir : Environment.CurrentDirectory,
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
