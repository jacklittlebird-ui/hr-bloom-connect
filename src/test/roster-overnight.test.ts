import { describe, expect, it } from 'vitest';
import { rosterCode, rosterWorkDays, type RosterAttendanceRecord } from '@/lib/roster';

const record = (id: string, date: string, check_in: string | null, check_out: string | null, extra: Partial<RosterAttendanceRecord> = {}): RosterAttendanceRecord => ({ id, date, check_in, check_out, employee_id: 'emp-a', status: 'present', notes: null, ...extra });
const day = record('day', '2026-11-07', '2026-11-07T08:00:00+02:00', '2026-11-07T16:00:00+02:00');
const night = record('night', '2026-11-07', '2026-11-07T22:00:00+02:00', '2026-11-08T06:00:00+02:00');
const days = (records: RosterAttendanceRecord[]) => [...(rosterWorkDays(records, '2026-10-26', '2026-11-25').get('emp-a') || [])].sort();

describe('double-shift overnight roster', () => {
  it('marks both days W after completed day shift then overnight re-entry', () => {
    expect(days([night, day])).toEqual(['2026-11-07', '2026-11-08']);
    expect(rosterCode({ attended: days([day, night]).includes('2026-11-08'), leave: true }, '2026-11-08', '2026-11-29')).toBe('W');
  });
  it('does not give a lone overnight shift a second W', () => {
    expect(days([night])).toEqual(['2026-11-07']);
  });
  it('requires a real checkout, not an open second session', () => {
    expect(days([day, { ...night, check_out: null }])).toEqual(['2026-11-07']);
  });
  it.each([
    { status: 'auto-closed' },
    { notes: '[AUTO_CLOSED] Safety guard applied' },
  ])('does not treat automatic closures as employee checkout: %o', extra => {
    expect(days([day, { ...night, ...extra }])).toEqual(['2026-11-07']);
    expect(days([{ ...day, ...extra }, night])).toEqual(['2026-11-07']);
  });
  it('requires the first checkout to precede re-entry', () => {
    expect(days([{ ...day, check_out: '2026-11-07T23:00:00+02:00' }, night])).toEqual(['2026-11-07']);
  });
  it('uses actual Cairo days rather than stored date or UTC midnight', () => {
    const early = record('early', '2026-11-07', '2026-11-06T22:15:00Z', '2026-11-07T04:00:00Z');
    const second = record('second', '2026-11-07', '2026-11-07T18:00:00Z', '2026-11-07T23:30:00Z');
    expect(days([early, second])).toEqual(['2026-11-07', '2026-11-08']);
  });
  it('includes a qualifying shift on the day before the roster starts', () => {
    const early = record('early', '2026-10-25', '2026-10-25T06:00:00+03:00', '2026-10-25T16:00:00+03:00');
    const second = record('second', '2026-10-25', '2026-10-25T22:00:00+03:00', '2026-10-26T06:00:00+03:00');
    expect(days([early, second])).toEqual(['2026-10-26']);
  });
  it('clips the next day at the roster end and deduplicates existing attendance', () => {
    expect(days([day, night, record('next', '2026-11-08', null, null)])).toEqual(['2026-11-07', '2026-11-08']);
    const early = record('early', '2026-11-25', '2026-11-25T06:00:00+02:00', '2026-11-25T16:00:00+02:00');
    const second = record('second', '2026-11-25', '2026-11-25T22:00:00+02:00', '2026-11-26T06:00:00+02:00');
    expect(days([early, second])).toEqual(['2026-11-25']);
  });
  it('never combines shifts belonging to different employees', () => {
    expect(days([{ ...day, employee_id: 'emp-b' }, night])).toEqual(['2026-11-07']);
  });
  it('does not apply the rule to zero-duration or multiday sessions', () => {
    expect(days([{ ...day, check_out: day.check_in }, night])).toEqual(['2026-11-07']);
    expect(days([day, { ...night, check_out: '2026-11-09T06:00:00+02:00' }])).toEqual(['2026-11-07']);
  });
});