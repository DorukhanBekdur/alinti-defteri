// Eklentiyi dist/ klasörüne derler. Kullanım: node build.mjs [--watch]
import * as esbuild from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';

const watch = process.argv.includes('--watch');
const outdir = 'dist';

async function copyStatic() {
  await cp('public', outdir, { recursive: true });
  await cp('src/popup/popup.html', `${outdir}/popup.html`);
  await cp('src/popup/popup.css', `${outdir}/popup.css`);
}

const common = {
  bundle: true,
  target: 'chrome120',
  sourcemap: watch ? 'inline' : false,
  minify: !watch,
  logLevel: 'info',
};

const configs = [
  // Service worker manifest'te "type": "module" olarak tanımlı → ESM
  { ...common, entryPoints: ['src/background/index.ts'], outfile: `${outdir}/background.js`, format: 'esm' },
  { ...common, entryPoints: ['src/popup/popup.ts'], outfile: `${outdir}/popup.js`, format: 'iife' },
];

await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
await copyStatic();

if (watch) {
  const staticPlugin = {
    name: 'copy-static',
    setup(build) {
      build.onEnd(() => copyStatic().catch(console.error));
    },
  };
  for (const cfg of configs) {
    const ctx = await esbuild.context({ ...cfg, plugins: [staticPlugin] });
    await ctx.watch();
  }
  console.log('İzleme modu açık. Değişikliklerden sonra chrome://extensions sayfasında eklentiyi yenile.');
} else {
  await Promise.all(configs.map((cfg) => esbuild.build(cfg)));
  console.log('Derleme tamam → dist/');
}
