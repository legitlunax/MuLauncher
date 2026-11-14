<?php
/**
 * XAMPP Apache + PHP Entrypoint (used when opened via XAMPP instead of Node/Vite).
 * Serves compiled dist/index.html if present, or falls back cleanly without a white screen.
 */
$distIndex = __DIR__ . '/dist/index.html';
if (is_file($distIndex)) {
    $html = file_get_contents($distIndex);
    if ($html !== false) {
        $html = str_replace(
            ['href="./assets/', 'src="./assets/', 'href="/assets/', 'src="/assets/'],
            ['href="./dist/assets/', 'src="./dist/assets/', 'href="./dist/assets/', 'src="./dist/assets/'],
            $html
        );
        header('Content-Type: text/html; charset=utf-8');
        echo $html;
        exit;
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Aethelgard MU — XAMPP Setup</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #010A13; color: #F0E6D2; padding: 36px 20px; }
    .card { max-width: 720px; margin: 0 auto; background: #091428; border: 1px solid #785A28; padding: 24px; border-radius: 4px; }
    h1 { margin-top: 0; color: #C8AA6E; font-size: 20px; }
    p { color: #A09B8C; line-height: 1.6; font-size: 14px; }
    code { background: #010A13; border: 1px solid #1E2837; padding: 2px 6px; color: #0AC8B9; }
  </style>
</head>
<body>
  <div class="card">
    <h1>XAMPP Apache Detected — Compiled Build Needed</h1>
    <p>
      Opening the uncompiled TypeScript workspace directly in Apache cannot execute <code>/src/main.tsx</code>.
      Run <code>npm run build</code> in this folder (so <code>dist/index.html</code> is created) or extract the
      <strong>XAMPP htdocs (.zip)</strong> download from the app into <code>C:\xampp\htdocs\mu-launcher\</code>.
    </p>
  </div>
</body>
</html>
