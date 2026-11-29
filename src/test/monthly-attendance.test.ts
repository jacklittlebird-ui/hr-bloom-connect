import { describe, expect, it, vi } from 'vitest';
import { monthlyWorkDays, fetchMonthlyAttendance, type MonthlyAttendanceRecord } from '@/lib/monthlyAttendance';

const state = vi.hoisted(() => ({ pages: [] as unknown[][], filters: [] as unknown[], failPage: -1 }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => {
  const query = {
    select: () => query, order: () => query,
    in: (key: string, value: unknown) => { state.filters.push([key, value]); return query; },
    or: (value: string) => { state.filters.push(value); return query; },
    range: (first: number) => Promise.resolve({ data: state.pages[first / 1000] || [], error: state.failPage === first / 1000 ? new Error('Incomplete load') : null }),
  };
  return query;
} } }));

const row = (id: string, date: string, check_in: string | null, check_out: string | null): MonthlyAttendanceRecord => ({
  id, employee_id: 'employee-a', date, check_in, check_out, status: 'present', notes: null,
  is_late: false, work_hours: 8, work_minutes: 480,
});
const day = row('day', '2026-11-07', '2026-11-07T08:00:00+02:00', '2026-11-07T16:00:00+02:00');
const night = row('night', '2026-11-07', '2026-11-07T22:00:00+02:00', '2026-11-08T06:00:00+02:00');
const count = (records: MonthlyAttendanceRecord[], start = '2026-11-01', end = '2026-11-30') => monthlyWorkDays(records, start, end).get('employee-a')?.size || 0;

describe('monthly work day counting', () => {
  it('counts two work dates for completed daytime shift and same-evening overnight re-entry', () => {
    expect(count([day, night])).toBe(2);
  });
  it('counts a lone overnight shift as one day', () => {
    expect(count([night])).toBe(1);
  });
  it('counts repeated sessions and a next-day attendance only once per date', () => {
    expect(count([day, night, row('next', '2026-11-08', '2026-11-08T10:00:00+02:00', null)])).toBe(2);
  });
  it('does not award a second day for an open or automatically closed re-entry', () => {
    expect(count([day, { ...night, check_out: null }])).toBe(1);
    expect(count([day, { ...night, notes: '[AUTO_CLOSED]' }])).toBe(1);
  });
  it('does not treat absence-only rows as worked days', () => {
    expect(count([{ ...day, status: 'absent', check_in: null, check_out: null }])).toBe(0);
  });
  it('includes the next Cairo date at a month boundary but excludes it from the previous month', async () => {
    const first = row('first', '2026-10-31', '2026-10-31T08:00:00+02:00', '2026-10-31T16:00:00+02:00');
    const second = row('second', '2026-10-31', '2026-10-31T22:00:00+02:00', '2026-11-01T06:00:00+02:00');
    expect(count([first, second])).toBe(1);
    expect(count([first, second], '2026-10-01', '2026-10-31')).toBe(1);
    state.pages = [[first, second, day, night]]; state.failPage = -1; state.filters = [];
    const result = await fetchMonthlyAttendance(['employee-a'], '2026-11-01', '2026-11-30');
    expect(result.workDays.get('employee-a')?.size).toBe(3);
    expect(result.records.map(r => r.id)).toEqual(['day', 'night']);
    expect(result.records.reduce((sum, r) => sum + (r.work_minutes || 0), 0)).toBe(960);
    expect(state.filters).toContainEqual(['employee_id', ['employee-a']]);
  });
  it('loads subsequent pages and rejects incomplete results', async () => {
    state.pages = [Array.from({ length: 1000 }, (_, i) => ({ ...day, id: String(i) })), [night]];
    state.failPage = -1;
    expect((await fetchMonthlyAttendance(['employee-a'], '2026-11-01', '2026-11-30')).workDays.get('employee-a')?.size).toBe(2);
    state.failPage = 1;
    await expect(fetchMonthlyAttendance(['employee-a'], '2026-11-01', '2026-11-30')).rejects.toThrow('Incomplete load');
    state.failPage = -1;
  });
});