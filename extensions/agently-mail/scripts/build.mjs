import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const extensionRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Copy Lucide SVG icons
const iconNames = ['mail', 'link', 'circle-check', 'send', 'inbox', 'search', 'refresh-cw', 'download', 'badge-check', 'circle-alert'];
const iconsDir = resolve(extensionRoot, 'icons');
await mkdir(iconsDir, { recursive: true });
await Promise.all(iconNames.map((name) => copyFile(
  resolve(extensionRoot, 'node_modules/lucide-static/icons', `${name}.svg`),
  resolve(iconsDir, `${name}.svg`),
)));

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: extensionRoot,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if ((result.status ?? 1) !== 0) process.exit(result.status ?? 1);
}

// Type-check only: the emitted JavaScript comes from the bundler below, so tsc
// must not write dist/ (a stale dist/ would otherwise survive a type error).
run('npx', ['tsc', '-p', 'tsconfig.json', '--noEmit']);

// Bundle both entry points so runtime dependencies (notably
// @modelcontextprotocol/sdk) are inlined into dist/. The published tarball
// carries no node_modules and the mini-tool installer never runs `npm install`,
// so a bare runtime import can never resolve on a user's machine.
const esbuildArgs = [
  'node_modules/esbuild/bin/esbuild',
  '--bundle',
  '--platform=node',
  '--format=esm',
  '--target=es2022',
  '--log-level=warning',
  // ESM output has no CommonJS `require`; the SDK reaches for it internally.
  '--banner:js=import { createRequire } from \'node:module\'; const require = createRequire(import.meta.url);',
];
run('node', [...esbuildArgs, 'src/index.ts', '--outfile=dist/index.js']);
run('node', [...esbuildArgs, 'src/mcp-server.ts', '--outfile=dist/mcp-server.js']);
