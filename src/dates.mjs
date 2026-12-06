export const DAY = 86_400_000;
const KST = 9 * 60 * 60 * 1000;

export function kstDate(time = Date.now()) {
  return new Date(time + KST).toISOString().slice(0, 10);
}

export function dateRange(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const start = Date.parse(`${date}T00:00:00+09:00`);
  if (!Number.isFinite(start) || kstDate(start) !== date) return null;
  return [start, start + DAY];
}

export function recentDates(now = Date.now()) {
  return Array.from({ length: 7 }, (_, index) => kstDate(now - index * DAY));
}
