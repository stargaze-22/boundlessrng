/**
 * Bundles the compiled Vite production app (dist/) into two single-file HTML builds:
 *   1. templates/index.html  — Full frontend bundle for PythonAnywhere Flask (`app.py`).
 *   2. mini_index.html       — Full BACKEND + FRONTEND self-contained in a single HTML file
 *                              (runs 100% standalone with zero server needed, backed by
 *                              localStorage via the inlined standalone-backend engine).
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildSync } from 'esbuild';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const entryPath = path.join(distDir, 'index.html');

if (!fs.existsSync(entryPath)) {
  console.error('dist/index.html not found. Run `npm run build` first.');
  process.exit(1);
}

let html = fs.readFileSync(entryPath, 'utf8');

// Inline all local stylesheet <link rel="stylesheet" href="..."> tags
html = html.replace(
  /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\/[^"']+\.css)["'][^>]*>/gi,
  (match, href) => {
    const filePath = path.join(distDir, href.replace(/^\//, ''));
    if (!fs.existsSync(filePath)) return match;
    const css = fs.readFileSync(filePath, 'utf8').replace(/<\/style/gi, '<\\/style');
    return `<style>${css}</style>`;
  }
);

// Remove modulepreload hints for assets we are about to inline
html = html.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>/gi, '');

// Inline all local <script type="module" ... src="/assets/...js"></script> tags
html = html.replace(
  /<script\b([^>]*?)src=["'](\/[^"']+\.js)["']([^>]*)><\/script>/gi,
  (match, pre, src, post) => {
    const filePath = path.join(distDir, src.replace(/^\//, ''));
    if (!fs.existsSync(filePath)) return match;
    const js = fs.readFileSync(filePath, 'utf8').replace(/<\/script/gi, '<\\/script');
    const isModule = /type=["']module["']/i.test(pre + post);
    return isModule
      ? `<script type="module">${js}</script>`
      : `<script>${js}</script>`;
  }
);

// 1. Write PythonAnywhere frontend bundle (talks to Flask app.py /api/*)
fs.mkdirSync(path.join(root, 'templates'), { recursive: true });
const templatesOut = path.join(root, 'templates', 'index.html');
fs.writeFileSync(templatesOut, html, 'utf8');

// 2. Bundle full standalone in-browser backend engine with esbuild (IIFE so it runs
//    synchronously BEFORE the frontend <script type="module"> executes!)
const backendResult = buildSync({
  entryPoints: [path.join(root, 'scripts', 'standalone-backend.ts')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  platform: 'browser',
  write: false,
});

const backendJs = backendResult.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

// Inject the backend synchronously right before the first <script type="module">
const miniHtml = html.replace(
  /<script type="module">/,
  `<script>${backendJs}</script>\n<script type="module">`
);

const miniOut = path.join(root, 'mini_index.html');
fs.writeFileSync(miniOut, miniHtml, 'utf8');

const tplKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
const miniKb = (Buffer.byteLength(miniHtml, 'utf8') / 1024).toFixed(1);
console.log(`Bundled templates/index.html (${tplKb} KB) — frontend for Flask app.py`);
console.log(`Bundled mini_index.html (${miniKb} KB) — FULL backend + frontend in one file`);
