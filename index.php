<?php
/**
 * ============================================================================
 * Aethelgard MU Network — XAMPP Web Entrypoint (index.php)
 * Prevents white/blank pages in Apache:
 *   1) Serves the compiled SPA (index.html or dist/index.html) when present.
 *   2) Otherwise renders a ready-to-use PHP WebServer & Launcher status portal.
 * ============================================================================
 */
$builtLocal = __DIR__ . '/index.html';
$builtDist = __DIR__ . '/dist/index.html';

if (is_file($builtLocal)) {
    $html = file_get_contents($builtLocal);
    if ($html !== false && strpos($html, '/src/main.tsx') === false) {
        header('Content-Type: text/html; charset=utf-8');
        echo $html;
        exit;
    }
}

if (is_file($builtDist)) {
    $html = file_get_contents($builtDist);
    if ($html !== false) {
        $html = str_replace(['href="./assets/', 'src="./assets/', 'href="/assets/', 'src="/assets/'], ['href="./dist/assets/', 'src="./dist/assets/', 'href="./dist/assets/', 'src="./dist/assets/'], $html);
        header('Content-Type: text/html; charset=utf-8');
        echo $html;
        exit;
    }
}

$stateFile = __DIR__ . '/data/webserver-state.json';
$state = is_file($stateFile) ? json_decode(file_get_contents($stateFile), true) : null;
$servers = is_array($state['servers'] ?? null) ? $state['servers'] : [];
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Aethelgard MU Network — XAMPP WebServer Portal</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #010A13; color: #F0E6D2; padding: 32px 20px; }
    .wrap { max-width: 820px; margin: 0 auto; }
    .panel { background: #091428; border: 1px solid #785A28; padding: 24px; border-radius: 4px; margin-bottom: 20px; }
    h1 { margin: 0 0 8px; color: #C8AA6E; font-size: 22px; letter-spacing: 0.04em; text-transform: uppercase; }
    p { color: #A09B8C; font-size: 14px; line-height: 1.5; }
    code { background: #010A13; border: 1px solid #1E2837; padding: 2px 6px; color: #0AC8B9; font-size: 13px; }
    .btn { display: inline-block; background: #C8AA6E; color: #010A13; font-weight: 700; text-decoration: none; padding: 10px 16px; border-radius: 3px; font-size: 13px; margin-right: 10px; margin-top: 10px; }
    .btn-cyan { background: #0AC8B9; }
    .srv { border-top: 1px solid #1E2837; padding-top: 12px; margin-top: 12px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="panel">
      <h1>Aethelgard MU Network — XAMPP WebServer Ready</h1>
      <p>
        Apache + PHP <?= PHP_VERSION ?> is active. To load the full interactive Hextech web UI directly in XAMPP, run
        <code>npm run build</code> (or extract the <strong>XAMPP htdocs (.zip)</strong> download into this folder so the compiled <code>index.html</code> + <code>assets/</code> are present).
      </p>
      <a class="btn btn-cyan" href="admin.php">Open PHP Control Panel (admin.php)</a>
      <a class="btn" href="api.php?route=state">Inspect JSON API (api.php?route=state)</a>
    </div>
    <?php if (!empty($servers)): ?>
    <div class="panel">
      <h2 style="margin-top:0; font-size:15px; color:#C8AA6E;">Configured Game Servers (<?= count($servers) ?>)</h2>
      <?php foreach ($servers as $srv): ?>
      <div class="srv">
        <div>
          <strong><?= htmlspecialchars($srv['config']['serverName']) ?></strong>
          <span style="color:#A09B8C; font-size:13px;">(<?= htmlspecialchars($srv['shortCode']) ?> · v<?= htmlspecialchars($srv['config']['clientVersion']) ?>)</span>
        </div>
        <div>
          <a class="btn" style="margin-top:0; padding:6px 10px; font-size:12px;" href="api.php?route=launcher_ini&serverId=<?= urlencode($srv['id']) ?>">launcher.ini</a>
          <a class="btn btn-cyan" style="margin-top:0; padding:6px 10px; font-size:12px;" href="api.php?route=client_zip&serverId=<?= urlencode($srv['id']) ?>">Download .zip</a>
        </div>
      </div>
      <?php endforeach; ?>
    </div>
    <?php endif; ?>
  </div>
</body>
</html>
