export function timeAgo(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 1) return "just now";
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min ago` : `${h} hour${h === 1 ? "" : "s"} ago`;
}

const clockFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });

export const clock = (ms: number) => clockFmt.format(ms);
export const dayLabel = (ms: number, now: number) =>
  dayFmt.format(ms) === dayFmt.format(now) ? "Today" : "Tomorrow";
