# Aethelgard MU Network — XAMPP (Apache + PHP) Deployment Guide

Run the entire Multi-Server AutoUpdate, .zip Client Installer, 30-Message Game Chat, and Discord Bridge directly on **XAMPP for Windows/Linux** with zero Node.js required.

## 1. Extract into XAMPP `htdocs`
1. Extract this archive into `C:\xampp\htdocs\mu-launcher\`.
2. Ensure `C:\xampp\php\php.ini` has `extension=zip` and `extension=curl` uncommented (enabled by default in modern XAMPP).
3. Start **Apache** in the XAMPP Control Panel (MySQL is optional — state persists in `data/webserver-state.json`).

## 2. Place Real Game Files & Full Client `.zip`
- Put your patch files per server inside `C:\xampp\htdocs\mu-launcher\updates\<serverId>\` (e.g. `updates/srv-seasonx/main.exe`).
- Put your pre-packed full client `.zip` archives inside `C:\xampp\htdocs\mu-launcher\clients\` (e.g. `Aethelgard-SeasonX-FullClient.zip`) or let `api.php` build them dynamically.
- Open `http://localhost/mu-launcher/admin.php` and click **Rescan updates/ CRC32** whenever you drop new patch files.

## 3. Configure Discord Integration
1. In Discord Server Settings -> **Integrations -> Webhooks**, create a Webhook for your chat channel and paste it into `admin.php` (or Server Admin before exporting).
2. Optional: Enable **Server Widget** in Discord Server Settings and copy your Guild ID so the launcher shows live Discord online member counts.
3. Launcher Chat messages (last 30 kept) automatically relay to Discord, and external Discord bots can push messages back via `POST /mu-launcher/api/servers/<id>/discord/inbound`.

## 4. Connect `Launcher.exe`
1. Place `Data\launcher\launcher.ini` inside your Launcher folder with:
   - `Host=127.0.0.1` (or your public domain/IP)
   - `Port=80`
   - `Protocol=http`
   - `BasePath=/mu-launcher`
   - `Engine=xampp`
