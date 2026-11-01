import { describe, expect, it } from 'vitest';
import { computeStreak, shiftDateKey } from '../src/utils/streak.js';

describe('streak calendar', () => {
  const today = '2026-11-01';

  it('starts at zero with a seven-day empty week', () => {
    const streak = computeStreak([], today);
    expect(streak).toMatchObject({ current: 0, longest: 0, loggedToday: false, atRisk: false, nextMilestone: 7, daysToMilestone: 7 });
    expect(streak.week).toHaveLength(7);
    expect(streak.week.every((day) => !day.active)).toBe(true);
    expect(streak.week.at(-1).date).toBe(today);
  });

  it('holds a streak through yesterday until something is logged today', () => {
    const streak = computeStreak(['2026-10-30', '2026-10-31'], today);
    expect(streak).toMatchObject({ current: 2, longest: 2, loggedToday: false, atRisk: true });
  });

  it('resets the current run when the last log is older than yesterday and keeps the longest', () => {
    const streak = computeStreak(['2026-10-28', '2026-10-29'], today);
    expect(streak).toMatchObject({ current: 0, longest: 2, atRisk: false });
  });

  it('counts each day once and reports the longest historical run', () => {
    const streak = computeStreak(['2026-10-01', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-20', today], today);
    expect(streak).toMatchObject({ current: 1, longest: 3, loggedToday: true, atRisk: false });
    expect(streak.week.filter((day) => day.active).map((day) => day.date)).toEqual([today]);
  });

  it('moves date keys across month and leap-year boundaries', () => {
    expect(shiftDateKey('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDateKey('2024-03-01', -1)).toBe('2024-02-29');
    expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01');
  });
});
