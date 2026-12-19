// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flush, installChromeMock } from './helpers/chromeMock';

const html = readFileSync('src/popup/popup.html', 'utf8');
const body = html.match(/<body>([\s\S]*)<\/body>/)![1]!.replace(/<script[\s\S]*?<\/script>/, '');
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const theme = (name: string) => $(`button.theme[data-theme="${name}"]`);

async function openPopup() {
  document.body.innerHTML = body;
  vi.resetModules();
  await import('../src/popup/popup');
  await flush();
}

beforeEach(() => {
  installChromeMock();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});
afterEach(() => vi.unstubAllGlobals());

describe('renk teması', () => {
  it('varsayılan tema Orman’dır', async () => {
    await openPopup();
    expect(document.documentElement.dataset.theme).toBe('orman');
    expect(theme('orman').getAttribute('aria-pressed')).toBe('true');
  });

  it('seçilen tema hemen uygulanır ve yeniden açınca korunur', async () => {
    await openPopup();
    theme('okyanus').click();
    expect(document.documentElement.dataset.theme).toBe('okyanus');
    await openPopup();
    expect(document.documentElement.dataset.theme).toBe('okyanus');
    expect(theme('okyanus').getAttribute('aria-pressed')).toBe('true');
  });

  it('tanınmayan kayıtlı değer varsayılana döner', async () => {
    localStorage.setItem('theme', 'yok');
    await openPopup();
    expect(document.documentElement.dataset.theme).toBe('orman');
  });
});

describe('ayarlar menüsü', () => {
  it('açılır; dışarı tıklayınca ve Esc ile kapanır', async () => {
    await openPopup();
    expect($('#moreMenu').hidden).toBe(true);
    $('#moreBtn').click();
    expect($('#moreMenu').hidden).toBe(false);
    $('#list').click();
    expect($('#moreMenu').hidden).toBe(true);
    $('#moreBtn').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect($('#moreMenu').hidden).toBe(true);
    expect($('#moreBtn').getAttribute('aria-expanded')).toBe('false');
  });

  it('tema ve ayarlar menüsünden aynı anda yalnızca biri açıktır', async () => {
    await openPopup();
    $('#themeBtn').click();
    expect($('#themeMenu').hidden).toBe(false);
    $('#moreBtn').click();
    expect($('#themeMenu').hidden).toBe(true);
    expect($('#moreMenu').hidden).toBe(false);
  });
});

describe('açık / koyu görünüm', () => {
  const mode = () => document.documentElement.dataset.mode;
  const system = (dark: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: dark, addEventListener: () => {} }));

  it('varsayılan olarak sistemi izler', async () => {
    system(true);
    await openPopup();
    expect(mode()).toBe('dark');
    expect($('#modeBtn').getAttribute('aria-label')).toBe('Açık görünüme geç');
  });

  it('düğme görünümü değiştirir ve seçim korunur', async () => {
    system(true);
    await openPopup();
    $('#modeBtn').click();
    expect(mode()).toBe('light');
    await openPopup();
    expect(mode()).toBe('light');
  });

  it('sistemle aynı görünüme dönünce yeniden sistemi izler', async () => {
    system(false);
    await openPopup();
    $('#modeBtn').click();
    expect(localStorage.getItem('mode')).toBe('dark');
    $('#modeBtn').click();
    expect(localStorage.getItem('mode')).toBe('system');
  });
});
