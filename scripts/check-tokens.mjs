// Design-token gate (run: npm run check:tokens). Fails when
//  1. a component stylesheet or template gains a hard-coded hex colour (src/app/core/hex-allowlist.json may only shrink), or
//  2. a theme in styles/tokens.css lacks a required semantic token, or a shared scale is missing.
// Pass --update to rewrite the allow-list downwards (never upwards).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const listFile = path.join(root, 'src/app/core/hex-allowlist.json');
const allow = JSON.parse(fs.readFileSync(listFile, 'utf8'));
const HEX = /#[0-9a-fA-F]{3,8}\b/g;
const problems = [];
const current = {};

(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) { walk(p); continue; }
    if (!/\.(css|html)$/.test(name)) continue;
    const key = path.relative(root, p).split(path.sep).join('/');
    const n = (fs.readFileSync(p, 'utf8').match(HEX) ?? []).length;
    if (n) current[key] = n;
    if (n > (allow[key] ?? 0)) problems.push(`${key}: ${n} hex colours, allowed ${allow[key] ?? 0}. Use a token from styles/tokens.css.`);
  }
})(path.join(root, 'src/app'));
// the shared list-page stylesheet is not a token file, so it is held to the same rule
{
  const key = 'src/styles/list-page.css';
  const n = (fs.readFileSync(path.join(root, key), 'utf8').match(HEX) ?? []).length;
  if (n) current[key] = n;
  if (n > (allow[key] ?? 0)) problems.push(`${key}: ${n} hex colours, allowed ${allow[key] ?? 0}. Use a token from styles/tokens.css.`);
}

const css = fs.readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf8');
const required = ['--primary', '--primary-contrast', '--bg', '--surface', '--surface-2', '--ink', '--muted', '--border', '--nav', '--nav-text',
  '--success', '--warning', '--danger', '--info', '--success-soft', '--warning-soft', '--danger-soft', '--info-soft', '--text-disabled'];
for (const theme of ['light', 'dark', 'midnight', 'rose-gold']) {
  const start = css.indexOf(`[data-theme="${theme}"]`);
  if (start < 0) { problems.push(`theme "${theme}" not found in tokens.css`); continue; }
  const block = css.slice(start, css.indexOf('\n}', start));
  for (const t of required) if (!new RegExp(`${t}\\s*:`).test(block)) problems.push(`theme "${theme}" is missing ${t}`);
}
for (const t of ['--fs-xs', '--fs-sm', '--fs-3xl', '--sp-1', '--sp-8', '--table-header-bg', '--table-row-hover', '--focus-ring', '--header-bg'])
  if (!new RegExp(`${t}\\s*:`).test(css)) problems.push(`shared scale token ${t} is missing`);

if (process.argv.includes('--update') && !problems.length) {
  fs.writeFileSync(listFile, JSON.stringify(current, null, 1));
  console.log('allow-list updated:', Object.keys(current).length, 'files');
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`design tokens OK: ${Object.values(current).reduce((a, b) => a + b, 0)} hex colours remain in ${Object.keys(current).length} files (allow-list), 4 themes complete`);
