import { getCairoDateString } from './cairoDate';

export type RosterCode = 'W' | 'H' | 'HB' | 'M' | 'P' | 'X' | '';

/** Display order of roster codes in legends, totals and exports. */
export const ROSTER_CODES = ['W', 'H', 'HB', 'M', 'P', 'X'] as const;

/** A leave whose note is `***` was booked from the balance to complete the month; rosters show it as HB. */
export const isBalanceLeave = (reason: string | null | undefined): boolean => (reason || '').trim() === '***';

export interface RosterAttendanceRecord {
  id: string;
  employee_id: string;
  date: string;
  check_in: string | null;
  check_out: string | null;
  status: string;
  notes: string | null;
}

export function shiftRosterDate(day: string, offset: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

/** Keep recorded dates; add checkout day only for a separate second shift after a completed same-day shift. */
export function rosterWorkDays(records: RosterAttendanceRecord[], start: string, end: string): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  const add = (employee: string, day: string) => {
    if (day < start || day > end) return;
    const days = result.get(employee) || new Set<string>();
    days.add(day);
    result.set(employee, days);
  };
  const completed = new Map<string, { id: string; inDay: string; outDay: string; inTime: number; outTime: number }[]>();
  for (const record of records) {
    add(record.employee_id, record.date);
    if (!record.check_in || !record.check_out || record.status === 'auto-closed' || record.notes?.includes('[AUTO_CLOSED]')) continue;
    const inTime = Date.parse(record.check_in);
    const outTime = Date.parse(record.check_out);
    if (!Number.isFinite(inTime) || !Number.isFinite(outTime) || outTime <= inTime) continue;
    const shifts = completed.get(record.employee_id) || [];
    shifts.push({ id: record.id, inTime, outTime, inDay: getCairoDateString(new Date(inTime)), outDay: getCairoDateString(new Date(outTime)) });
    completed.set(record.employee_id, shifts);
  }
  for (const [employee, shifts] of completed) {
    for (const night of shifts) {
      if (night.outDay !== shiftRosterDate(night.inDay, 1)) continue;
      const previous = shifts.some(day => day.id !== night.id && day.inDay === night.inDay && day.outDay === night.inDay && day.outTime <= night.inTime);
      if (previous) {
        add(employee, night.inDay);
        add(employee, night.outDay);
      }
    }
  }
  return result;
}

/** Roster period for month `YYYY-MM`: 26th of previous month → 25th of this month. */
export function rosterPeriod(month: string): { start: string; end: string; days: string[] } {
  const [y, m] = month.split('-').map(Number);
  const startDate = new Date(Date.UTC(y, m - 2, 26));
  const endDate = new Date(Date.UTC(y, m - 1, 25));
  const days: string[] = [];
  for (let d = new Date(startDate); d <= endDate; d.setUTCDate(d.getUTCDate() + 1)) {
    days.push(d.toISOString().slice(0, 10));
  }
  return { start: days[0], end: days[days.length - 1], days };
}

/** Calendar month view for `YYYY-MM`: 1st → last day. Display only; allowances keep `rosterPeriod`. */
export function calendarMonthPeriod(month: string): { start: string; end: string; days: string[] } {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days = Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  return { start: days[0], end: days[days.length - 1], days };
}

/** Current roster month: after day 25 the period belongs to next month. */
export function currentRosterMonth(today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + (d > 25 ? 1 : 0), 1));
  return dt.toISOString().slice(0, 7);
}

export interface DayFlags { attended?: boolean; leave?: boolean; balanceLeave?: boolean; mission?: boolean; penalty?: boolean }

/** Priority: W, then M, then H (HB when only a balance leave covers the day), then P for unauthorized-absence penalties, otherwise X. Future days stay empty. */
export function rosterCode(flags: DayFlags | undefined, day: string, today: string): RosterCode {
  if (flags?.attended) return 'W';
  if (flags?.mission) return 'M';
  if (flags?.leave) return 'H';
  if (flags?.balanceLeave) return 'HB';
  if (day > today) return '';
  if (flags?.penalty) return 'P';
  return 'X';
}

export function rosterTotals(codes: RosterCode[]) {
  const t = { W: 0, H: 0, HB: 0, M: 0, P: 0, X: 0 };
  for (const c of codes) if (c) t[c]++;
  return t;
}

/** Expand an inclusive date range, clipped to [start, end]. */
export function expandRange(from: string, to: string | null | undefined, start: string, end: string): string[] {
  const a = from > start ? from : start;
  const bRaw = to || from;
  const b = bRaw < end ? bRaw : end;
  const out: string[] = [];
  if (a > b) return out;
  const d = new Date(a + 'T00:00:00Z');
  const last = new Date(b + 'T00:00:00Z');
  for (; d <= last; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}

/** Job-title group: 0 employee, 1 representative, 2 worker, 3 driver. */
export function rosterJobGroup(title: string | null | undefined): number {
  const t = title || '';
  if (t.includes('مندوب')) return 1;
  if (t.includes('عامل')) return 2;
  if (t.includes('سائق')) return 3;
  return 0;
}

export interface RosterSortable { employeeId?: string; jobTitle?: string; jobTitleAr?: string; hasRosterAllowance?: boolean }

/** Sharm order: roster allowance first, then employees → representatives → workers → drivers, then code. */
export function compareRoster(a: RosterSortable, b: RosterSortable): number {
  const ra = a.hasRosterAllowance ? 0 : 1, rb = b.hasRosterAllowance ? 0 : 1;
  if (ra !== rb) return ra - rb;
  const ga = rosterJobGroup(a.jobTitleAr || a.jobTitle), gb = rosterJobGroup(b.jobTitleAr || b.jobTitle);
  if (ga !== gb) return ga - gb;
  return (a.employeeId || '').localeCompare(b.employeeId || '');
}
