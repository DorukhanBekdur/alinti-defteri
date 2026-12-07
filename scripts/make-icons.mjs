// scripts/icon.svg dosyasından public/icons/*.png üretir. Kullanım: node scripts/make-icons.mjs
// Bir Chromium gerekir (Playwright önbelleğinden bulunur; yoksa CHROMIUM_PATH ver).
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { findChromium } from './chromium.mjs';

const root = path.resolve(import.meta.dirname, '..');
const svg = await readFile(path.join(root, 'scripts/icon.svg'), 'utf8');

const browser = await chromium.launch({ executablePath: await findChromium(), args: ['--headless=new'] });
for (const size of [16, 32, 48, 128]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  const sized = svg.replace('width="128" height="128"', `width="${size}" height="${size}"`);
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${sized}`);
  await page.screenshot({ path: path.join(root, `public/icons/icon${size}.png`), omitBackground: true });
  await page.close();
}
await browser.close();
console.log('İkonlar üretildi → public/icons/');
