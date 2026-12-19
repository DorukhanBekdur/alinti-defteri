export const THEMES = ['orman', 'indigo', 'kehribar', 'okyanus', 'gul'] as const;
export type Theme = (typeof THEMES)[number];

const KEY = 'theme';
const isTheme = (v: unknown): v is Theme => THEMES.includes(v as Theme);

/**
 * Seçim localStorage'da tutulur: eşzamanlı okunduğu için popup ilk çizimden önce
 * doğru renkle açılır (chrome.storage kullanılsaydı bir an varsayılan renk görünürdü).
 */
export function loadTheme(): Theme {
  const saved = localStorage.getItem(KEY);
  return isTheme(saved) ? saved : 'orman';
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  for (const b of document.querySelectorAll<HTMLButtonElement>('button.theme')) {
    b.setAttribute('aria-pressed', String(b.dataset.theme === theme));
  }
}

export function saveTheme(theme: string | undefined): void {
  if (!isTheme(theme)) return;
  localStorage.setItem(KEY, theme);
  applyTheme(theme);
}

export const MODES = ['system', 'light', 'dark'] as const;
export type Mode = (typeof MODES)[number];

const MODE_KEY = 'mode';
const isMode = (v: unknown): v is Mode => MODES.includes(v as Mode);
const darkQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)');

export function loadMode(): Mode {
  const saved = localStorage.getItem(MODE_KEY);
  return isMode(saved) ? saved : 'system';
}

const systemMode = () => (darkQuery()?.matches ? 'dark' : 'light');

/** Seçimi açık/koyuya çözüp <html data-mode> olarak yazar; "system" işletim sistemini izler. */
export function applyMode(mode: Mode): void {
  const resolved = mode === 'system' ? systemMode() : mode;
  document.documentElement.dataset.mode = resolved;
  const btn = document.getElementById('modeBtn');
  const label = resolved === 'dark' ? 'Açık görünüme geç' : 'Koyu görünüme geç';
  btn?.setAttribute('aria-label', label);
  if (btn) btn.title = label;
}

/**
 * Açık ↔ koyu geçişi. Yeni görünüm sistemle aynıysa seçim saklanmaz ("system"),
 * böylece kullanıcı ayrı bir düğme olmadan sistem ayarını izlemeye döner.
 */
export function toggleMode(): void {
  const next = document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark';
  const mode: Mode = next === systemMode() ? 'system' : next;
  localStorage.setItem(MODE_KEY, mode);
  applyMode(mode);
}

/** Popup açıkken sistem görünümü değişirse yeniden uygular. */
export function watchSystemMode(): void {
  darkQuery()?.addEventListener('change', () => applyMode(loadMode()));
}
