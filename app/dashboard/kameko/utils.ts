import type { DashboardTab } from "./types";

export const DASHBOARD_PATH = "/dashboard/kameko";

export function dashboardHref(
  tab: DashboardTab,
  options: { month?: string; date?: string; notice?: string; error?: string } = {}
) {
  const params = new URLSearchParams({ tab });
  if (options.month) params.set("bulan", options.month);
  if (options.date) params.set("tanggal", options.date);
  if (options.notice) params.set("notice", options.notice);
  if (options.error) params.set("error", options.error);
  return `${DASHBOARD_PATH}?${params.toString()}`;
}

export function isMonthKey(value: string | undefined): value is string {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  return year >= 2000 && year <= 2100;
}

export function currentMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

export function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function shiftMonth(month: string, amount: number) {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + amount, 1));
  return date.toISOString().slice(0, 7);
}

export function monthLabel(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthNumber - 1, 1)));
}

export function monthBounds(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return {
    first: `${month}-01`,
    next: new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10),
  };
}

export type CalendarCell = {
  date: string;
  day: number;
  inMonth: boolean;
};

export function buildCalendar(month: string): CalendarCell[] {
  const [year, monthNumber] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const start = new Date(Date.UTC(year, monthNumber - 1, 1 - mondayOffset));

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return {
      date: date.toISOString().slice(0, 10),
      day: date.getUTCDate(),
      inMonth: date.getUTCMonth() === monthNumber - 1,
    };
  });
}

export function formatShortDate(date: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export function formatDateTime(date: string) {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed);
}

export function initials(name: string, email: string) {
  const source = name.trim() || email.trim() || "K";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length > 1) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}
