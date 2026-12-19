// README için docs/screenshots/*.png üretir. Önce `npm run build` çalıştırılmış olmalı.
// Kullanım: node scripts/make-screenshots.mjs
import { chromium } from 'playwright-core';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { findChromium } from './chromium.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'docs/screenshots');
const dist = path.join(root, 'dist');
await mkdir(out, { recursive: true });

// Örnek (kurgusal) notlar: en yeni üstte olacak şekilde createdAt = şimdi - i sn
const samples = [
  { text: 'Basit olan, karmaşık olandan her zaman daha zordur; çünkü sadelik çok emek ister.', title: 'Tasarım Üzerine', url: 'https://ornek.com/tasarim', tags: ['tasarım', 'okuma'], comment: 'Sunumda kullan', pinned: true },
  { text: 'İyi bir arayüz, kullanıcıya düşünmek yerine yapmak için yer bırakır.', title: 'Arayüz Notları', url: 'https://ornek.com/arayuz', tags: ['ux'], comment: '' },
  { text: 'Yazılım bitmez; yalnızca bırakılır.', title: 'Yazılım Mühendisliği', url: 'https://ornek.com/yazilim', tags: ['mühendislik'], comment: '' },
  { text: 'Küçük adımlar, büyük sıçramalardan daha güvenilirdir.', title: 'Alışkanlıklar', url: 'https://ornek.com/aliskanlik', tags: [], comment: 'Haftalık plana ekle' },
];

async function shoot(scheme, name, prepare) {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'alinti-shot-'));
  const ctx = await chromium.launchPersistentContext(tmp, {
    executablePath: await findChromium(),
    headless: false,
    colorScheme: scheme,
    deviceScaleFactor: 2,
    args: ['--headless=new', `--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const id = new URL(sw.url()).host;
  await sw.evaluate(async (list) => {
    const entries = list.map((n, i) => {
      const noteId = `ornek-${i}`;
      const t = Date.now() - i * 60_000;
      return [`note:${noteId}`, { id: noteId, comment: '', ...n, createdAt: t, updatedAt: t }];
    });
    await chrome.storage.local.set(Object.fromEntries(entries));
  }, samples);
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 400, height: 600 });
  await page.goto(`chrome-extension://${id}/popup.html`);
  await page.waitForSelector('.card');
  await prepare?.(page);
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  await ctx.close();
  await rm(tmp, { recursive: true, force: true });
}

await shoot('light', 'acik');
await shoot('dark', 'koyu');
await shoot('light', 'secim', async (page) => {
  await page.click('#selectToggle');
  await page.locator('.pick').nth(0).check();
  await page.locator('.pick').nth(2).check();
});
await shoot('light', 'tema', async (page) => {
  await page.click('#themeBtn');
  await page.click('button.theme[data-theme="okyanus"]');
});
console.log('Ekran görüntüleri üretildi → docs/screenshots/');
