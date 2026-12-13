import { describe, it, expect } from 'vitest';
import { rosterPeriod, rosterCode, rosterTotals, currentRosterMonth, expandRange, compareRoster, isBalanceLeave } from '@/lib/roster';

describe('roster period', () => {
  it('runs from the 26th of last month to the 25th of this month', () => {
    const p = rosterPeriod('2026-10');
    expect(p.start).toBe('2026-09-26');
    expect(p.end).toBe('2026-10-25');
    expect(p.days).toHaveLength(30);
  });
  it('crosses the year boundary for January', () => {
    const p = rosterPeriod('2027-01');
    expect(p.start).toBe('2026-12-26');
    expect(p.end).toBe('2027-01-25');
  });
  it('after day 25 the current roster month is next month', () => {
    expect(currentRosterMonth('2026-10-30')).toBe('2026-11');
    expect(currentRosterMonth('2026-12-27')).toBe('2027-01');
    expect(currentRosterMonth('2026-10-25')).toBe('2026-10');
  });
});

describe('roster codes', () => {
  const today = '2026-10-20';
  it('attendance beats mission and leave', () => {
    expect(rosterCode({ mission: true, leave: true, attended: true }, '2026-10-01', today)).toBe('W');
  });
  it('mission beats leave', () => {
    expect(rosterCode({ leave: true, mission: true }, '2026-10-01', today)).toBe('M');
  });
  it('attendance gives W, nothing gives X, future gives empty', () => {
    expect(rosterCode({ attended: true }, '2026-10-01', today)).toBe('W');
    expect(rosterCode(undefined, '2026-10-01', today)).toBe('X');
    expect(rosterCode(undefined, '2026-10-21', today)).toBe('');
  });
  it('marks a past unauthorized-absence violation as P without overriding attendance, mission or leave', () => {
    expect(rosterCode({ penalty: true }, '2026-10-01', today)).toBe('P');
    expect(rosterCode({ penalty: true, attended: true }, '2026-10-01', today)).toBe('W');
    expect(rosterCode({ penalty: true, mission: true }, '2026-10-01', today)).toBe('M');
    expect(rosterCode({ penalty: true, leave: true }, '2026-10-01', today)).toBe('H');
    expect(rosterCode({ penalty: true }, '2026-10-21', today)).toBe('');
  });
  it('counts each code', () => {
    expect(rosterTotals(['W', 'W', 'H', 'M', 'P', 'X', ''])).toEqual({ W: 2, H: 1, HB: 0, M: 1, P: 1, X: 1 });
  });
  it('shows a balance leave noted *** as HB, below attendance and mission and above the absence penalty', () => {
    expect(isBalanceLeave('***')).toBe(true);
    expect(isBalanceLeave(' *** ')).toBe(true);
    expect(isBalanceLeave('ظروف خاصة')).toBe(false);
    expect(isBalanceLeave(null)).toBe(false);
    expect(rosterCode({ balanceLeave: true }, '2026-10-01', today)).toBe('HB');
    expect(rosterCode({ balanceLeave: true, attended: true }, '2026-10-01', today)).toBe('W');
    expect(rosterCode({ balanceLeave: true, mission: true }, '2026-10-01', today)).toBe('M');
    expect(rosterCode({ balanceLeave: true, penalty: true }, '2026-10-01', today)).toBe('HB');
    expect(rosterTotals(['HB', 'HB', 'H'])).toEqual({ W: 0, H: 1, HB: 2, M: 0, P: 0, X: 0 });
  });
  it('clips leave ranges to the period', () => {
    expect(expandRange('2026-09-24', '2026-09-27', '2026-09-26', '2026-10-25')).toEqual(['2026-09-26', '2026-09-27']);
  });
});

describe('roster order for any station', () => {
  it('puts allowance before code, and code last', () => {
    const list = [
      { employeeId: 'emp0001', jobTitleAr: 'سائق' },
      { employeeId: 'emp0900', jobTitleAr: 'سائق', hasRosterAllowance: true },
      { employeeId: 'emp0005', jobTitleAr: 'مشرف' },
    ].sort(compareRoster).map(e => e.employeeId);
    expect(list).toEqual(['emp0900', 'emp0005', 'emp0001']);
  });
});
