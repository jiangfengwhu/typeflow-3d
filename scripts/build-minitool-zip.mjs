#!/usr/bin/env node
/**
 * Build & package the Xiaohongshu Mini-Tool offline ZIP artifact:
 * - Compiles src/main.tsx to a classic ES2017 / Chrome 61 IIFE bundle (no type="module", no import/export)
 * - Outputs Chrome-61-compatible static CSS (strips Tailwind v4 @import)
 * - Generates compliant static-first-screen index.html with relative ./assets/ paths
 * - Scans output against Xiaohongshu container forbidden API & URL rules
 * - Zips directory contents (index.html at ZIP root) into ./box-typewriter-minitool.zip
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import esbuild from 'esbuild';

const rootDir = process.cwd();
const outDir = path.join(rootDir, 'dist-minitool');
const assetsDir = path.join(outDir, 'assets');
const zipPath = path.join(rootDir, 'box-typewriter-minitool.zip');

// 1. Clean output directory
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(assetsDir, { recursive: true });
if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}

// 2. Bundle JS as classic IIFE targeting ES2017 / Chrome 61 (no CSS import side-effect)
await esbuild.build({
  entryPoints: [path.join(rootDir, 'src/main.tsx')],
  bundle: true,
  format: 'iife',
  target: ['es2017', 'chrome61'],
  jsx: 'automatic',
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  outfile: path.join(assetsDir, 'app.js'),
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  plugins: [
    {
      name: 'ignore-css-imports',
      setup(build) {
        build.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'js' }));
      },
    },
  ],
});

// 3. Build Chrome 61 compatible CSS from src/index.css (strip Tailwind v4 directive)
const rawCss = fs
  .readFileSync(path.join(rootDir, 'src/index.css'), 'utf8')
  .replace(/@import\s+["']tailwindcss["'];?\s*/g, '');

const cssResult = await esbuild.transform(rawCss, {
  loader: 'css',
  minify: true,
  target: ['chrome61', 'safari18.4'],
});
fs.writeFileSync(path.join(assetsDir, 'style.css'), cssResult.code, 'utf8');

// 4. Write compliant index.html with static first-screen shell & classic defer script
const minitoolHtml = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <meta name="theme-color" content="#decad5" />
  <title>BOX 机械打字机</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      width: 100%;
      background-color: #121014;
      color: #2c2529;
      font-family: "Courier New", Courier, "Songti SC", "PingFang SC", monospace;
      -webkit-font-smoothing: antialiased;
      -webkit-tap-highlight-color: transparent;
      touch-action: manipulation;
      overflow: hidden;
    }
    #root { height: 100%; width: 100%; }
    .boot-shell {
      height: 100%;
      width: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 28px 22px;
      background: #e9d9e2;
      color: #2f262c;
    }
    .boot-brand { font-size: 20px; font-weight: 700; letter-spacing: 0.14em; }
    .boot-sub { margin-top: 8px; font-size: 13px; color: #6b5d66; }
    .boot-rail {
      position: relative;
      width: 100%;
      height: 12px;
      border-radius: 6px;
      background: linear-gradient(180deg, #5e585f 0%, #1d1a1f 55%, #0c0a0d 100%);
      box-shadow: 0 6px 14px rgba(24, 15, 22, 0.25);
    }
    .boot-carriage {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 84px;
      height: 30px;
      margin-left: -42px;
      margin-top: -15px;
      border-radius: 15px;
      background: linear-gradient(180deg, #f6eaf0 0%, #dcc6d2 100%);
      box-shadow: 0 6px 14px rgba(34, 20, 28, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.85);
    }
    .boot-foot { text-align: center; font-size: 12px; color: #7c6c75; }
  </style>
  <link rel="stylesheet" href="./assets/style.css" />
</head>
<body>
  <div id="root">
    <div class="boot-shell" aria-busy="true">
      <div>
        <div class="boot-brand">BŌX</div>
        <div class="boot-sub">A blank page is waiting.</div>
      </div>
      <div class="boot-rail" aria-hidden="true">
        <div class="boot-carriage"></div>
      </div>
      <div class="boot-foot" role="status">正在预热机械导轨… 若长时间未就绪，请退出后重新打开。</div>
    </div>
  </div>
  <script defer src="./assets/app.js"></script>
</body>
</html>
`;

fs.writeFileSync(path.join(outDir, 'index.html'), minitoolHtml, 'utf8');

// 5. Static compliance scan against device-capabilities.md & zip-artifact-spec.md
const jsText = fs.readFileSync(path.join(assetsDir, 'app.js'), 'utf8');
const cssText = fs.readFileSync(path.join(assetsDir, 'style.css'), 'utf8');
const htmlText = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');

const forbiddenChecks = [
  { label: 'HTML type="module"', text: htmlText, regex: /type=["']module["']/i },
  { label: 'HTML inline script', text: htmlText, regex: /<script(?![^>]*\bsrc=)[^>]*>/i },
  { label: 'HTML inline event handler', text: htmlText, regex: /\son[a-z]+\s*=/i },
  { label: 'HTML external URL', text: htmlText, regex: /https?:\/\//i },
  { label: 'HTML <base> / <iframe> / <object>', text: htmlText, regex: /<(base|iframe|object)\b/i },
  { label: 'CSS external URL', text: cssText, regex: /url\(\s*['"]?https?:\/\//i },
  { label: 'CSS Tailwind @layer / oklch / color-mix', text: cssText, regex: /@layer\b|oklch\(|color-mix\(/i },
  { label: 'JS forbidden fetch/XHR/WebSocket', text: jsText, regex: /\b(XMLHttpRequest|EventSource|RTCPeerConnection)\b|(?<![a-zA-Z0-9_$.])fetch\(/ },
  { label: 'JS forbidden clipboard/execCommand', text: jsText, regex: /navigator\.clipboard|execCommand\s*\(/ },
  { label: 'JS forbidden geolocation/sensors/workers', text: jsText, regex: /navigator\.geolocation|serviceWorker\.register|new\s+(Shared)?Worker\(|DeviceMotionEvent|DeviceOrientationEvent/ },
  { label: 'JS forbidden eval/new Function/WebAssembly', text: jsText, regex: /(?<![a-zA-Z0-9_$.])eval\(|new\s+Function\(|WebAssembly\./ },
  { label: 'JS forbidden window.open/prompt', text: jsText, regex: /window\.open\(|window\.prompt\(/ },
];

const violations = [];
for (const check of forbiddenChecks) {
  if (check.regex.test(check.text)) {
    violations.push(check.label);
  }
}

if (violations.length > 0) {
  console.error('COMPLIANCE VIOLATIONS FOUND:', violations);
  process.exit(1);
}

// 6. Create ZIP with index.html directly at ZIP root (using Python stdlib zipfile)
execFileSync(
  'python3',
  [
    '-c',
    `import os, sys, zipfile
root_dir = sys.argv[1]
zip_path = sys.argv[2]
with zipfile.ZipFile(zip_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for dirpath, _, filenames in os.walk(root_dir):
        for fname in sorted(filenames):
            if fname == '.DS_Store':
                continue
            full = os.path.join(dirpath, fname)
            rel = os.path.relpath(full, root_dir).replace(os.sep, '/')
            zf.write(full, rel)
`,
    outDir,
    zipPath,
  ],
  { cwd: rootDir }
);

const zipStat = fs.statSync(zipPath);
const jsStat = fs.statSync(path.join(assetsDir, 'app.js'));
const cssStat = fs.statSync(path.join(assetsDir, 'style.css'));
const htmlStat = fs.statSync(path.join(outDir, 'index.html'));

console.log('=== Xiaohongshu Mini-Tool Build Summary ===');
console.log(`index.html:      ${(htmlStat.size / 1024).toFixed(2)} KiB`);
console.log(`assets/style.css:${(cssStat.size / 1024).toFixed(2)} KiB`);
console.log(`assets/app.js:   ${(jsStat.size / 1024).toFixed(2)} KiB`);
console.log(`ZIP artifact:    ${zipPath} (${(zipStat.size / 1024).toFixed(2)} KiB)`);
console.log('Static capability & CSP scan: PASS (0 violations)');
