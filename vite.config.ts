import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const BASE = '/Kane-Kash-blocky-world/';

function listFiles(dir: string, root = dir): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p, root));
    else out.push(relative(root, p).split('\\').join('/'));
  }
  return out;
}

// Writes dist/sw.js after the build, with every built file listed for offline precaching.
function offlineServiceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'blocky-offline-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = listFiles(outDir)
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) {
        hash.update(f);
        hash.update(readFileSync(join(outDir, f)));
      }
      const version = hash.digest('hex').slice(0, 12);
      const urls = [BASE, ...files.map((f) => BASE + f)];
      const template = readFileSync(resolve(here, 'sw-template.js'), 'utf8');
      const sw = template
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify([...new Set(urls)], null, 2));
      writeFileSync(join(outDir, 'sw.js'), sw);
      console.log(`[offline] wrote dist/sw.js (version ${version}, ${urls.length} files)`);
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineServiceWorker()],
  base: BASE,
  server: { host: '0.0.0.0', port: 5173 },
  preview: { host: '0.0.0.0', port: 4173 },
  build: { target: 'es2020', chunkSizeWarningLimit: 1200 },
});
