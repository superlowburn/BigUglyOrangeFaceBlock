export const pauseKey = "paused-until";
export const weekKey = "weekly-count";
export const siteKey = (host: string) => `disabled:${host}`;

export function weekStart(now = new Date()): number {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  return monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
}

export function weeklyCount(value: unknown, start = weekStart()): number {
  if (!value || typeof value !== "object" || !("start" in value) || value.start !== start) return 0;
  return "count" in value && typeof value.count === "number" ? value.count : 0;
}
