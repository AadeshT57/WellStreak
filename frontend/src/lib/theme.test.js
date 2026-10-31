import { afterEach, describe, expect, it } from 'vitest';
import { getThemeChoice, setThemeChoice, THEME_KEY } from './theme';

describe('theme', () => {
  afterEach(() => localStorage.clear());

  it('defaults to following the system', () => {
    expect(getThemeChoice()).toBe('system');
  });

  it('applies and remembers an explicit choice', () => {
    setThemeChoice('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    setThemeChoice('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('forgets the stored value when switching back to system, and ignores unknown values', () => {
    setThemeChoice('light');
    setThemeChoice('system');
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
    setThemeChoice('neon');
    expect(getThemeChoice()).toBe('system');
  });
});
