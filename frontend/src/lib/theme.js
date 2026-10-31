import { useSyncExternalStore } from 'react';

/** Light / dark / system theme. The choice lives in localStorage; public/theme-init.js applies it before paint. */
export const THEME_KEY = 'fs_theme';
export const THEME_CHOICES = ['light', 'dark', 'system'];
const META_COLORS = { light: '#f8f9fa', dark: '#0b0f19' };

const listeners = new Set();
const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

export function getThemeChoice() {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return THEME_CHOICES.includes(value) ? value : 'system';
  } catch {
    return 'system';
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
    if (choice === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    /* storage unavailable: the choice still applies to this page */
  }
  applyTheme();
  emit();
}

if (typeof window !== 'undefined') {
  media?.addEventListener?.('change', () => {
    if (getThemeChoice() === 'system') {
      applyTheme();
      emit();
    }
  });
  window.addEventListener('storage', (event) => {
    if (event.key === THEME_KEY) {
      applyTheme();
      emit();
    }
  });
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme() {
  const choice = useSyncExternalStore(subscribe, getThemeChoice, () => 'system');
  const resolved = useSyncExternalStore(subscribe, () => resolveTheme(getThemeChoice()), () => 'dark');
  return { choice, resolved, setTheme: setThemeChoice };
}
