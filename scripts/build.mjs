import { mkdirSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { readAssets } from './assets.mjs';

const fromRoot = (path) => new URL('../' + path, import.meta.url);
mkdirSync(fromRoot('dist/server/'), { recursive: true });
mkdirSync(fromRoot('dist/.openai/'), { recursive: true });
await build({
  stdin: {
    contents: 'import { createApp } from "./src/worker.js";\nexport default createApp(' + JSON.stringify(readAssets()) + ');\n',
    resolveDir: fileURLToPath(fromRoot('')),
  },
  outfile: fileURLToPath(fromRoot('dist/server/index.js')),
  bundle: true, format: 'esm', platform: 'browser', mainFields: ['module', 'main'], target: 'es2022',
});
copyFileSync(fromRoot('.openai/hosting.json'), fromRoot('dist/.openai/hosting.json'));
console.log('Готово: dist/server/index.js');
