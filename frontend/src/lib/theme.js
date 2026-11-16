import { useSyncExternalStore } from 'react';

/**
 * Light / dark / system theme. Every new tab opens in light; a choice made in a tab lives in sessionStorage,
 * so it survives refreshes of that tab only. public/theme-init.js applies it before paint.
 */
export const THEME_KEY = 'fs_theme';
export const THEME_CHOICES = ['light', 'dark', 'system'];
export const DEFAULT_THEME = 'light';
const META_COLORS = { light: '#f8f9fa', dark: '#0b0f19' };

const listeners = new Set();
const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

export function getThemeChoice() {
  try {
    const value = sessionStorage.getItem(THEME_KEY);
    return THEME_CHOICES.includes(value) ? value : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export const resolveTheme = (choice) => (choice === 'system' ? (media?.matches ? 'light' : 'dark') : choice);

function applyTheme() {
  const theme = resolveTheme(getThemeChoice());
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLORS[theme]);
}

const emit = () => listeners.forEach((listener) => listener());

export function setThemeChoice(choice) {
  if (!THEME_CHOICES.includes(choice)) return;
  try {
    if (choice === DEFAULT_THEME) sessionStorage.removeItem(THEME_KEY);
    else sessionStorage.setItem(THEME_KEY, choice);
  } catch {
    /* storage unavailable: the choice still applies to this page */
  }
  applyTheme();
  emit();
}

media?.addEventListener?.('change', () => {
  if (getThemeChoice() === 'system') {
    applyTheme();
    emit();
  }
});

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme() {
  const choice = useSyncExternalStore(subscribe, getThemeChoice, () => DEFAULT_THEME);
  const resolved = useSyncExternalStore(subscribe, () => resolveTheme(getThemeChoice()), () => DEFAULT_THEME);
  return { choice, resolved, setTheme: setThemeChoice };
}
