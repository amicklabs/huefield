import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? listFiles(p) : [p];
  });
}

/** Emits sw.js with a precache list of every built file, so the app works offline after one visit. */
function serviceWorker(): Plugin {
  return {
    name: 'huefield-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = [
        './',
        './index.html',
        ...Object.keys(bundle).filter((f) => f !== 'index.html').map((f) => `./${f}`),
        ...listFiles('public').map((f) => `./${relative('public', f).split('\\').join('/')}`),
      ];
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      const source = readFileSync('src/sw-template.js', 'utf8')
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify(files, null, 2));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  plugins: [serviceWorker()],
  test: { testTimeout: 60000 },
});
