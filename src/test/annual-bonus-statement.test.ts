import { describe, expect, it } from 'vitest';
import { buildAnnualBonusStatement, statementTotals, type StatementSources } from '@/lib/annualBonusStatement';

const base = (): StatementSources => ({
  periodic: [{ employee_id: 'a', bonus_number: 1, amount: 3000 }],
  performance: [{ employee_id: 'a', quarter: 'Q2', amount: 5000 }, { employee_id: 'a', quarter: 'Q3', amount: 7000 }],
  nonRecurring: [{ employee_id: 'a', amount: 500 }, { employee_id: 'a', amount: 250 }],
  payroll: [
    { employee_id: 'a', month: '03', bonus_amount: 1000, net_salary: 9000 },
    { employee_id: 'a', month: '11', bonus_amount: 0, net_salary: 10000, station_id: 's1', department_id: 'd1' },
    { employee_id: 'a', month: '07', bonus_amount: 250, net_salary: 20000 },
  ],
  rosterAllowance: {},
});

describe('annual bonus statement', () => {
  it('adds periodic, performance, non-recurring and monthly payroll bonuses into one total', () => {
    const { rows, periodicNumbers, performanceQuarters } = buildAnnualBonusStatement(base());
    expect(rows).toHaveLength(1);
    expect(rows[0].periodic).toEqual({ 1: 3000 });
    expect(rows[0].performance).toEqual({ 2: 5000, 3: 7000 });
    expect(rows[0].nonRecurring).toBe(750);
    expect(rows[0].payrollBonus).toBe(1250);
    expect(rows[0].total).toBe(17000);
    expect(periodicNumbers).toEqual([1]);
    expect(performanceQuarters).toEqual([2, 3]);
  });

  it('divides by the last saved net salary of the year, not the highest or the first', () => {
    const r = buildAnnualBonusStatement(base()).rows[0];
    expect(r.lastMonth).toBe('11');
    expect(r.lastNet).toBe(10000);
    expect(r.referenceSalary).toBe(10000);
    expect(r.percent).toBe(170);
    expect(r.stationId).toBe('s1');
  });

  it('adds the roster allowance to the last net salary for staff who have one', () => {
    const src = base();
    src.rosterAllowance = { a: 7000 };
    const r = buildAnnualBonusStatement(src).rows[0];
    expect(r.rosterAllowance).toBe(7000);
    expect(r.referenceSalary).toBe(17000);
    expect(r.percent).toBe(100);
  });

  it('has no source for Eid grants and lists only employees who received a bonus', () => {
    const src = base();
    src.payroll.push({ employee_id: 'b', month: '11', bonus_amount: 0, net_salary: 8000 });
    Object.assign(src, { eid: [{ employee_id: 'b', amount: 2000 }, { employee_id: 'a', amount: 2000 }] });
    expect(buildAnnualBonusStatement(src).rows[0].total).toBe(17000);
    expect(buildAnnualBonusStatement(src).rows.map(r => r.employeeId)).toEqual(['a']);
  });

  it('shows no percentage when the employee has no saved payroll in the year', () => {
    const src = base();
    src.nonRecurring.push({ employee_id: 'c', amount: 2000 });
    src.rosterAllowance = { c: 5000 };
    const { rows } = buildAnnualBonusStatement(src);
    const c = rows.find(r => r.employeeId === 'c')!;
    expect(c.total).toBe(2000);
    expect(c.referenceSalary).toBeNull();
    expect(c.percent).toBeNull();
    // Totals compare only employees that have a reference salary.
    const t = statementTotals(rows);
    expect(t.total).toBe(19000);
    expect(t.referenceSalary).toBe(10000);
    expect(t.percent).toBe(170);
  });
});
