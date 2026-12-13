import { describe, expect, it } from 'vitest';
import { employeeLeaveBalances, q4VacationBonusPercentage } from '@/lib/employeeLeaveBalances';
import { buildAnnualBonusStatement } from '@/lib/annualBonusStatement';

const balance = (total: number, used: number) => ({ total, used, remaining: total - used });

describe('Q4 2026 unused annual vacation bonus', () => {
  it('keeps 50% when no annual days remain, without an attendance reduction', () => {
    expect(q4VacationBonusPercentage(balance(21, 21))).toBe(50);
  });
  it('adds 12.5 points for half the employee’s entitlement remaining', () => {
    expect(q4VacationBonusPercentage(balance(30, 15))).toBe(62.5);
  });
  it('adds the maximum 25 points when all annual days remain', () => {
    expect(q4VacationBonusPercentage(balance(21, 0))).toBe(75);
  });
  it('proportions the increase to days and rounds to two decimals', () => {
    expect(q4VacationBonusPercentage(balance(21, 14))).toBe(58.33);
    expect(q4VacationBonusPercentage(balance(21, 7))).toBe(66.67);
  });
  it('keeps zero or overused entitlement at the base and caps the increase', () => {
    expect(q4VacationBonusPercentage(balance(0, 0))).toBe(50);
    expect(q4VacationBonusPercentage(balance(21, 25))).toBe(50);
    expect(q4VacationBonusPercentage(balance(21, -1))).toBe(75);
  });
  it('uses displayed annual entitlement including approved added days', () => {
    const annual = employeeLeaveBalances(
      { annual: 21, sick: 5, casual: 2, permissions: 12 },
      { annual: 12, sick: 0, casual: 0, permissions: 0 }, 3,
    ).annual;
    expect(q4VacationBonusPercentage(annual)).toBe(62.5);
  });
  it('feeds the updated Q4 percentage into statement amounts, totals and salary ratio', () => {
    const statement = buildAnnualBonusStatement({
      periodic: [{ employee_id: 'a', bonus_number: 1, amount: 1000 }],
      performance: [], nonRecurring: [], payroll: [],
      reviews: [{ employee_id: 'a', quarter: 'Q4', bonus_percentage: q4VacationBonusPercentage(balance(30, 15)) }],
      profileSalaries: { a: { gross: 10000, rosterAllowance: 2000, isSharm: true } },
    });
    expect(statement.rows[0].performance[4]).toBe(7500);
    expect(statement.rows[0].total).toBe(8500);
    expect(statement.rows[0].percent).toBeCloseTo(8500 / 12000 * 100);
  });
});