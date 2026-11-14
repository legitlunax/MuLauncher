<?php
/**
 * Standalone XAMPP Apache + PHP Admin Console for Aethelgard MU Network
 * Open: http://localhost/<your-folder>/admin.php
 */
$stateFile = __DIR__ . '/data/webserver-state.json';
$state = file_exists($stateFile) ? json_decode(file_get_contents($stateFile), true) : ['networkName' => 'Aethelgard MU Network', 'servers' => []];
$message = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['action'])) {
    $srvId = $_POST['serverId'] ?? '';
    foreach ($state['servers'] as &$srv) {
        if ($srv['id'] !== $srvId) continue;
        if ($_POST['action'] === 'save_discord') {
            $srv['discord']['enabled'] = isset($_POST['discord_enabled']);
            $srv['discord']['inviteUrl'] = trim($_POST['discord_invite'] ?? '');
            $srv['discord']['guildId'] = trim($_POST['discord_guild'] ?? '');
            $srv['discord']['channelName'] = trim($_POST['discord_channel'] ?? '#global-chat');
            if (trim($_POST['discord_webhook'] ?? '') !== '') {
                $srv['discord']['webhookUrl'] = trim($_POST['discord_webhook']);
            }
            $srv['discord']['bridgeChatToDiscord'] = isset($_POST['discord_bridge']);
            $srv['config']['discordUrl'] = $srv['discord']['inviteUrl'];
            file_put_contents($stateFile, json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), LOCK_EX);
            $message = "Saved Discord settings for {$srv['config']['serverName']}.";
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Aethelgard MU Network — XAMPP WebServer Admin</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #010A13; color: #F0E6D2; margin: 0; padding: 24px; }
    .wrap { max-width: 960px; margin: 0 auto; }
    .card { background: #091428; border: 1px solid #463714; padding: 18px; margin-bottom: 18px; border-radius: 4px; }
    h1, h2 { color: #C8AA6E; margin-top: 0; }
    input[type="text"], input[type="url"] { width: 100%; padding: 8px; background: #010A13; border: 1px solid #1E2837; color: #F0E6D2; margin: 6px 0 12px; box-sizing: border-box; }
    button, .btn { background: #C8AA6E; color: #010A13; border: 0; padding: 8px 14px; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-block; font-size: 13px; }
    .btn-cyan { background: #0AC8B9; }
    .muted { color: #A09B8C; font-size: 13px; }
    .ok { background: #033A47; border: 1px solid #0AC8B9; padding: 10px; margin-bottom: 16px; }
  </style>
</head>
<body>
<div class="wrap">
  <h1>Aethelgard MU Network — XAMPP Control Panel</h1>
  <p class="muted">Running under Apache + PHP <?= PHP_VERSION ?> · mod_rewrite API + CRC32 AutoUpdate + Game Chat + Discord Bridge</p>
  <?php if ($message): ?><div class="ok"><?= htmlspecialchars($message) ?></div><?php endif; ?>

  <?php foreach ($state['servers'] as $srv): ?>
  <div class="card">
    <h2><?= htmlspecialchars($srv['config']['serverName']) ?> (<?= htmlspecialchars($srv['shortCode']) ?> · v<?= htmlspecialchars($srv['config']['clientVersion']) ?>)</h2>
    <p class="muted">
      Updates Folder: <code>updates/<?= htmlspecialchars($srv['id']) ?>/</code> ·
      Client .zip: <code>clients/<?= htmlspecialchars($srv['fullClientZip']['packageName']) ?></code>
    </p>
    <p>
      <a class="btn btn-cyan" href="api.php?route=manifest&serverId=<?= urlencode($srv['id']) ?>" target="_blank">View JSON Manifest</a>
      <a class="btn" href="api.php?route=launcher_ini&serverId=<?= urlencode($srv['id']) ?>">Download launcher.ini</a>
      <a class="btn" href="api.php?route=admin_scan&serverId=<?= urlencode($srv['id']) ?>" target="_blank">Rescan updates/ CRC32</a>
    </p>
    <form method="post">
      <input type="hidden" name="action" value="save_discord" />
      <input type="hidden" name="serverId" value="<?= htmlspecialchars($srv['id']) ?>" />
      <label><input type="checkbox" name="discord_enabled" <?= !empty($srv['discord']['enabled']) ? 'checked' : '' ?> /> Enable Discord Integration</label><br />
      <label><input type="checkbox" name="discord_bridge" <?= !empty($srv['discord']['bridgeChatToDiscord']) ? 'checked' : '' ?> /> Bridge Launcher Chat to Discord Webhook</label><br /><br />
      <label>Discord Invite URL</label>
      <input type="url" name="discord_invite" value="<?= htmlspecialchars($srv['discord']['inviteUrl'] ?? '') ?>" />
      <label>Discord Guild ID (for live online widget)</label>
      <input type="text" name="discord_guild" value="<?= htmlspecialchars($srv['discord']['guildId'] ?? '') ?>" />
      <label>Channel Label</label>
      <input type="text" name="discord_channel" value="<?= htmlspecialchars($srv['discord']['channelName'] ?? '#global-chat') ?>" />
      <label>Discord Webhook URL (leave blank to keep current)</label>
      <input type="url" name="discord_webhook" placeholder="https://discord.com/api/webhooks/..." />
      <button type="submit">Save Discord Settings</button>
    </form>
  </div>
  <?php endforeach; ?>
</div>
</body>
</html>
