import { afterEach, describe, expect, it } from 'vitest';
import { getThemeChoice, setThemeChoice, THEME_KEY } from './theme';

describe('theme', () => {
  afterEach(() => sessionStorage.clear());

  it('defaults to dark in a new tab', () => {
    expect(getThemeChoice()).toBe('dark');
  });

  it('applies and remembers an explicit choice for the tab only', () => {
    setThemeChoice('light');
    expect(sessionStorage.getItem(THEME_KEY)).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
    expect(document.documentElement.dataset.theme).toBe('light');
    setThemeChoice('system');
    expect(sessionStorage.getItem(THEME_KEY)).toBe('system');
  });

  it('forgets the stored value when switching back to dark, and ignores unknown values', () => {
    setThemeChoice('light');
    setThemeChoice('dark');
    expect(sessionStorage.getItem(THEME_KEY)).toBeNull();
    expect(document.documentElement.dataset.theme).toBe('dark');
    setThemeChoice('neon');
    expect(getThemeChoice()).toBe('dark');
  });
});
