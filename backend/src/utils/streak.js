/** Streaks are calendar days, not stored counters. A day counts once, however many logs it has. */

const MILESTONES = [7, 14, 30, 60, 100, 365];

/** Moves a "YYYY-MM-DD" key by whole calendar days, independent of the server timezone. */
export function shiftDateKey(key, days) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${month}-${day}`;
}

/**
 * `activeDays` are "YYYY-MM-DD" keys in the user's timezone. The current run includes today when
 * it is already logged, and otherwise stays alive through yesterday so a streak does not break
 * at midnight before the person has logged anything.
 */
export function computeStreak(activeDays, todayKey) {
  const days = new Set(activeDays);
  const loggedToday = days.has(todayKey);

  let current = 0;
  let cursor = loggedToday ? todayKey : shiftDateKey(todayKey, -1);
  while (days.has(cursor) && current < 20000) {
    current += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  const sorted = [...days].sort();
  let longest = 0;
  let run = 0;
  let prev = null;
  for (const day of sorted) {
    run = prev && shiftDateKey(prev, 1) === day ? run + 1 : 1;
    prev = day;
    if (run > longest) longest = run;
  }
  longest = Math.max(longest, current);

  const week = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = shiftDateKey(todayKey, -i);
    week.push({ date, active: days.has(date) });
  }

  const nextMilestone = MILESTONES.find((n) => n > current) ?? null;
  return {
    current,
    longest,
    loggedToday,
    atRisk: current > 0 && !loggedToday,
    today: todayKey,
    week,
    nextMilestone,
    daysToMilestone: nextMilestone == null ? null : nextMilestone - current,
  };
}
