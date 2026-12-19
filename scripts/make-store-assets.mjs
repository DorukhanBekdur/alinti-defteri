// Chrome Web Store görsellerini üretir: docs/store/screenshot-{1,2,3,4}.png (1280x800) ve promo-small.png (440x280).
// Önce `node scripts/make-screenshots.mjs` ile popup görüntüleri üretilmiş olmalı.
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { findChromium } from './chromium.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'docs/store');
const dataUri = async (rel) => `data:image/png;base64,${(await readFile(path.join(root, rel))).toString('base64')}`;

const themes = {
  light: { bg: 'linear-gradient(135deg,#eaf4ee,#cfe6d8)', ink: '#17221b', muted: '#3f5a4a', accent: '#2d6a4f', chip: 'rgba(45,106,79,.12)', shadow: '0 30px 70px rgba(23,34,27,.28)' },
  dark: { bg: 'linear-gradient(135deg,#121814,#223329)', ink: '#e5ede7', muted: '#a9c2b2', accent: '#6fcf97', chip: 'rgba(111,207,151,.16)', shadow: '0 30px 70px rgba(0,0,0,.55)' },
};

const slides = [
  { file: 'screenshot-1.png', theme: 'light', img: 'docs/screenshots/acik.png', title: 'Seç. Kaydet.<br>Kaynağına dön.', sub: 'Metni kaynağıyla birlikte tek hareketle kaydet. Tıklayınca sayfa alıntıya kaydırılır ve vurgulanır.', chips: ['Sağ tık ya da Alt+Shift+S', 'Satır sonları korunur', 'iframe desteği'] },
  { file: 'screenshot-2.png', theme: 'dark', img: 'docs/screenshots/koyu.png', title: 'Sabitle, sürükle,<br>sırala.', sub: 'Önemli notları üste sabitle, tutamaçtan sürükleyerek istediğin sıraya diz. Etiketle ve anında ara.', chips: ['Yorum ve etiket', '#etiket ile arama', 'Geri dönüşüm kutusu'] },
  { file: 'screenshot-3.png', theme: 'light', img: 'docs/screenshots/secim.png', title: 'Toplu seç,<br>dışa aktar.', sub: 'Birçok notu aynı anda sabitle, Markdown olarak indir ya da sil. JSON ile yedekle.', chips: ['Markdown (Obsidian / Notion)', 'JSON yedek', 'Veriler yalnızca cihazında'] },
  { file: 'screenshot-4.png', theme: 'light', img: 'docs/screenshots/tema.png', title: 'Kendi rengini<br>seç.', sub: 'Beş renk teması, açık ve koyu görünüm. Sayfadan seçmeden de + ile not ekle.', chips: ['5 renk teması', 'Açık / koyu', 'Elle not ekleme'] },
];

const slideHtml = (s, img) => {
  const t = themes[s.theme];
  return `<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0}
    body{width:1280px;height:800px;background:${t.bg};font-family:-apple-system,"SF Pro Display","Segoe UI",system-ui,sans-serif;color:${t.ink};display:flex;align-items:center;padding:0 110px 0 120px;gap:90px;overflow:hidden}
    .text{flex:1}
    h1{font-size:68px;line-height:1.08;font-weight:750;letter-spacing:-1.5px}
    p{font-size:25px;line-height:1.45;color:${t.muted};margin-top:26px;max-width:560px}
    .chips{display:flex;flex-wrap:wrap;gap:12px;margin-top:38px;max-width:600px}
    .chip{background:${t.chip};color:${t.accent};font-weight:650;font-size:20px;padding:10px 18px;border-radius:99px}
    img{width:400px;height:600px;border-radius:16px;box-shadow:${t.shadow};flex:none}
  </style><div class="text"><h1>${s.title}</h1><p>${s.sub}</p><div class="chips">${s.chips.map((c) => `<span class="chip">${c}</span>`).join('')}</div></div><img src="${img}">`;
};

const promoHtml = (icon) => `<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0}
  body{width:440px;height:280px;background:linear-gradient(135deg,#4aa57a,#1f5a40);font-family:-apple-system,"SF Pro Display","Segoe UI",system-ui,sans-serif;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center}
  img{width:92px;height:92px;filter:drop-shadow(0 8px 16px rgba(0,0,0,.28))}
  h1{font-size:38px;font-weight:750;letter-spacing:-.8px}
  p{font-size:17px;opacity:.92}
</style><img src="${icon}"><h1>Alıntı Defteri</h1><p>Seç, kaydet, kaynağına dön.</p>`;

const browser = await chromium.launch({ executablePath: await findChromium(), args: ['--headless=new'] });
const shoot = async (html, size, file) => {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: path.join(out, file) });
  await page.close();
};
for (const s of slides) await shoot(slideHtml(s, await dataUri(s.img)), { width: 1280, height: 800 }, s.file);
await shoot(promoHtml(await dataUri('public/icons/icon128.png')), { width: 440, height: 280 }, 'promo-small.png');
await browser.close();
console.log('Mağaza görselleri üretildi → docs/store/');
