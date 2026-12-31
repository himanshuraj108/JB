import type { Locale } from "./languages.ts";
import { type Line, type Category } from "./ledger.ts";
export const categories: Category[] = [
  "food",
  "fuel",
  "travel",
  "work",
  "other",
];
export const optionsFor = (kind: Line["kind"]): Category[] =>
  kind === "income" ? ["work", "other"] : ["food", "fuel", "travel", "other"];
export function shift(day: string, n: number, month = false) {
  const d = new Date(day + "T12:00:00Z");
  if (month) {
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + n);
  } else d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function displayDate(
  day: string,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  },
) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Kolkata",
    numberingSystem: "latn",
    ...options,
    ...(locale === "hi-IN" && options.month === "short"
      ? { month: "long" }
      : {}),
  }).format(new Date(day + "T12:00:00Z"));
}
const timeFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
export function timeLabel(at: string, locale: Locale) {
  const d = timeFormatter.format(new Date(at)).toLowerCase();
  if (locale === "en-IN") return d;
  const h = new Date(new Date(at).getTime() + 19800000).getUTCHours();
  return (
    (h < 5
      ? "रात "
      : h < 12
        ? "सुबह "
        : h < 16
          ? "दोपहर "
          : h < 20
            ? "शाम "
            : "रात ") + d.replace(/[^0-9:]/g, "")
  );
}
export function sum(lines: Line[]) {
  let expense = 0,
    income = 0;
  for (const line of lines) {
    if (line.kind === "income") income += line.amountPaise;
    else expense += line.amountPaise;
  }
  return { income, expense, net: income - expense, count: lines.length };
}
export function spending(lines: Line[]) {
  let total = 0;
  const totals: Record<Category, number> = {
    food: 0,
    work: 0,
    fuel: 0,
    travel: 0,
    other: 0,
  };
  for (const line of lines)
    if (line.kind === "expense") {
      total += line.amountPaise;
      totals[line.category] += line.amountPaise;
    }
  const bars = categories
    .map((k) => ({
      category: k,
      amount: totals[k],
    }))
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .map((r) => ({
      ...r,
      share: (r.amount / total) * 100,
      tenths: Math.floor((r.amount * 1000) / total),
      remainder: (r.amount * 1000) % total,
    }));
  // Allocate the rounding remainder by largest fraction so displayed shares add to 100%.
  const missing = 1000 - bars.reduce((n, r) => n + r.tenths, 0);
  for (const r of [...bars]
    .sort((a, b) => b.remainder - a.remainder)
    .slice(0, missing))
    r.tenths++;
  return bars.map(({ amount, category, share, tenths }) => ({
    amount,
    category,
    share,
    percent: tenths / 10,
  }));
}
export function groupDays<T extends { day: string }>(
  rows: T[],
  limit = Infinity,
) {
  const m = new Map<string, T[]>();
  let seen = 0;
  for (const r of rows) {
    if (seen++ >= limit && !m.has(r.day)) break;
    if (!m.has(r.day)) m.set(r.day, []);
    m.get(r.day)!.push(r);
  }
  return Array.from(m);
}
