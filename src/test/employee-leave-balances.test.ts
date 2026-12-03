import { describe, expect, it } from 'vitest';
import { employeeLeaveBalances } from '@/lib/employeeLeaveBalances';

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