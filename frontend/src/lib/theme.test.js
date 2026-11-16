import { afterEach, describe, expect, it } from 'vitest';
import { getThemeChoice, setThemeChoice, THEME_KEY } from './theme';

describe('theme', () => {
  afterEach(() => sessionStorage.clear());

  it('defaults to light in a new tab', () => {
    expect(getThemeChoice()).toBe('light');
  });

  it('applies and remembers an explicit choice for the tab only', () => {
    setThemeChoice('dark');
    expect(sessionStorage.getItem(THEME_KEY)).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
    expect(document.documentElement.dataset.theme).toBe('dark');
    setThemeChoice('system');
    expect(sessionStorage.getItem(THEME_KEY)).toBe('system');
  });

  it('forgets the stored value when switching back to light, and ignores unknown values', () => {
    setThemeChoice('dark');
    setThemeChoice('light');
    expect(sessionStorage.getItem(THEME_KEY)).toBeNull();
    expect(document.documentElement.dataset.theme).toBe('light');
    setThemeChoice('neon');
    expect(getThemeChoice()).toBe('light');
  });
});
