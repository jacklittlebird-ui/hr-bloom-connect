import { describe, expect, it } from 'vitest';
import { employeeLeaveBalances, pendingBalanceAmounts } from '@/lib/employeeLeaveBalances';

const opening = { annual: 21, sick: 5, casual: 7, permissions: 12 };
const used = { annual: 10, sick: 2, casual: 3, permissions: 4 };

describe('employee leave history balances', () => {
  it('adds overtime days to annual total without merging casual leave', () => {
    expect(employeeLeaveBalances(opening, used, 3).annual).toEqual({ total: 24, used: 10, remaining: 14 });
  });
  it('shows separate sick total, used and remaining', () => {
    expect(employeeLeaveBalances(opening, used, 3).sick).toEqual({ total: 5, used: 2, remaining: 3 });
  });
  it('shows separate casual total, used and remaining', () => {
    expect(employeeLeaveBalances(opening, used, 3).casual).toEqual({ total: 7, used: 3, remaining: 4 });
  });
  it('shows permission total, used and remaining in hours', () => {
    expect(employeeLeaveBalances(opening, used, 3).permissions).toEqual({ total: 12, used: 4, remaining: 8 });
  });
  it('preserves zero entitlements and negative remaining balances', () => {
    expect(employeeLeaveBalances({ ...opening, annual: 0 }, used, 0).annual).toEqual({ total: 0, used: 10, remaining: -10 });
  });
});

describe('pending entitlement quantities', () => {
  for (const type of ['annual', 'casual', 'sick'] as const) {
    it(`sums pending ${type} days rather than record counts`, () => {
      expect(pendingBalanceAmounts([
        { leaveType: type, status: 'pending', days: 3 },
        { leaveType: type, status: 'pending', days: 2 },
        { leaveType: type, status: 'approved', days: 7 },
        { leaveType: type, status: 'rejected', days: 9 },
        { leaveType: 'unpaid', status: 'pending', days: 20 },
      ], [])[type]).toBe(5);
    });
  }
  it('sums permission hours separately and excludes permissions without deduction', () => {
    expect(pendingBalanceAmounts([], [
      { permissionType: 'personal', status: 'pending', hours: 1 },
      { permissionType: 'late_arrival', status: 'pending', hours: 2 },
      { permissionType: 'no_deduction', status: 'pending', hours: 2 },
      { permissionType: 'personal', status: 'approved', hours: 2 },
      { permissionType: 'personal', status: 'rejected', hours: 1 },
    ])).toEqual({ annual: 0, sick: 0, casual: 0, permissions: 3 });
  });
  it('does not mutate approved balances when pending days exist', () => {
    const balances = employeeLeaveBalances(opening, used, 3);
    pendingBalanceAmounts([{ leaveType: 'annual', status: 'pending', days: 8 }], []);
    expect(balances.annual).toEqual({ total: 24, used: 10, remaining: 14 });
  });
});