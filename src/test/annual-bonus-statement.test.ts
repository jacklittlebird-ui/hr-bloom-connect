import { describe, expect, it } from 'vitest';
import { calcFullGross, calcNet } from '@/lib/salaryCalculations';
import { buildAnnualBonusStatement, statementTotals, withLiveQuarter, type StatementSources } from '@/lib/annualBonusStatement';

const base = (): StatementSources => ({
  periodic: [{ employee_id: 'a', bonus_number: 1, amount: 3000 }],
  performance: [{ employee_id: 'a', quarter: 'Q2', amount: 5000 }, { employee_id: 'a', quarter: 'Q3', amount: 7000 }],
  nonRecurring: [{ employee_id: 'a', amount: 500 }, { employee_id: 'a', amount: 250 }],
  payroll: [
    { employee_id: 'a', month: '03', bonus_amount: 1000, net_salary: 9000 },
    { employee_id: 'a', month: '11', bonus_amount: 0, net_salary: 10000, station_id: 's1', department_id: 'd1' },
    { employee_id: 'a', month: '07', bonus_amount: 250, net_salary: 20000 },
  ],
  profileSalaries: { a: { gross: 13906, rosterAllowance: 0, isSharm: false } },
});

describe('annual bonus statement', () => {
  it('uses full gross without deducting employee insurance or adding roster', () => {
    const components = { basicSalary: 10000, transportAllowance: 1000, incentives: 2000,
      livingAllowance: 500, stationAllowance: 300, mobileAllowance: 200, employeeInsurance: 94 };
    expect(calcFullGross(components)).toBe(14000);
    expect(calcNet(components)).toBe(13906);
    const src = base();
    src.profileSalaries.a.gross = calcFullGross(components);
    expect(buildAnnualBonusStatement(src).rows[0].referenceSalary).toBe(14000);
  });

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

  it('divides by the employee salary-and-allowances gross, not monthly payroll net', () => {
    const r = buildAnnualBonusStatement(base()).rows[0];
    expect(r.profileGross).toBe(13906);
    expect(r.referenceSalary).toBe(13906);
    expect(r.percent).toBeCloseTo(17000 / 13906 * 100);
    expect(r.stationId).toBe('s1');
  });

  it('adds roster once to profile gross for eligible Sharm staff', () => {
    const src = base();
    src.profileSalaries.a = { gross: 10000, rosterAllowance: 7000, isSharm: true };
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

  it('shows no percentage when no salary-and-allowances record exists', () => {
    const src = base();
    src.nonRecurring.push({ employee_id: 'c', amount: 2000 });
    src.payroll.push({ employee_id: 'c', month: '11', bonus_amount: 0, net_salary: 5000 });
    const { rows } = buildAnnualBonusStatement(src);
    const c = rows.find(r => r.employeeId === 'c')!;
    expect(c.total).toBe(2000);
    expect(c.referenceSalary).toBeNull();
    expect(c.percent).toBeNull();
    // Totals compare only employees that have a reference salary.
    const t = statementTotals(rows);
    expect(t.total).toBe(19000);
    expect(t.referenceSalary).toBe(13906);
    expect(t.percent).toBeCloseTo(17000 / 13906 * 100);
  });
  it('does not add roster outside Sharm', () => {
    const src = base();
    src.profileSalaries.a.rosterAllowance = 7000;
    const r = buildAnnualBonusStatement(src).rows[0];
    expect(r.rosterAllowance).toBe(0);
    expect(r.referenceSalary).toBe(13906);
  });

  it('shows no percentage for a zero profile salary, without using payroll net', () => {
    const src = base();
    src.profileSalaries.a.gross = 0;
    const r = buildAnnualBonusStatement(src).rows[0];
    expect(r.referenceSalary).toBe(0);
    expect(r.percent).toBeNull();
  });

  it('estimates an unsaved evaluation quarter as bonus % × reference salary and adds it to total and percent', () => {
    const src = base();
    src.profileSalaries.a = { gross: 10000, rosterAllowance: 0, isSharm: false };
    src.reviews = [
      { employee_id: 'a', quarter: 'Q4', bonus_percentage: 40 },
      { employee_id: 'a', quarter: 'Q3', bonus_percentage: 90 }, // saved quarter: the saved amount wins
      { employee_id: 'a', quarter: 'M3', bonus_percentage: 20 }, // probation review pays no bonus
      { employee_id: 'b', quarter: 'Q4', bonus_percentage: null }, // no percentage yet
    ];
    const s = buildAnnualBonusStatement(src);
    const r = s.rows[0];
    expect(s.rows).toHaveLength(1);
    expect(r.performance).toEqual({ 2: 5000, 3: 7000, 4: 4000 });
    expect(s.performanceQuarters).toEqual([2, 3, 4]);
    expect(s.estimatedQuarters).toEqual([4]);
    expect(r.total).toBe(21000);
    expect(r.percent).toBe(210);
  });

  it('uses profile salary even without any saved monthly payroll', () => {
    const src = base();
    src.payroll = [];
    const r = buildAnnualBonusStatement(src).rows[0];
    expect(r.referenceSalary).toBe(13906);
    expect(r.percent).toBeCloseTo(15750 / 13906 * 100);
  });

});

describe('evaluation quarter edited live on the evaluation-bonus screen', () => {
  const src = (): StatementSources => ({
    ...base(),
    performance: [{ employee_id: 'a', quarter: 'Q3', amount: 7000 }, { employee_id: 'a', quarter: 'Q4', amount: 5000 }],
    profileSalaries: { a: { gross: 10000, rosterAllowance: 0, isSharm: false } },
  });

  it('changing the quarter rate changes the yearly total and the % of salary', () => {
    const row = buildAnnualBonusStatement(src()).rows[0];
    expect(row.total).toBe(17000);
    // 50% of 10,000 -> 60% of 10,000
    const live = withLiveQuarter(row, 'a', 4, 6000);
    expect(live.performance[4]).toBe(6000);
    expect(live.total).toBe(18000);
    expect(live.percent).toBeCloseTo(180, 5);
  });

  it('counts the shown quarter once, not saved amount plus live amount', () => {
    const row = buildAnnualBonusStatement(src()).rows[0];
    expect(withLiveQuarter(row, 'a', 4, 5000).total).toBe(row.total);
    expect(withLiveQuarter(row, 'a', 4, 0).total).toBe(12000);
  });

  it('an employee with no other bonus still gets a total against the screen salary', () => {
    const live = withLiveQuarter(undefined, 'z', 4, 2500, 10000);
    expect(live.total).toBe(2500);
    expect(live.percent).toBeCloseTo(25, 5);
  });

  it('totals follow the live rows', () => {
    const row = buildAnnualBonusStatement(src()).rows[0];
    const t = statementTotals([withLiveQuarter(row, 'a', 4, 6000), withLiveQuarter(undefined, 'z', 4, 2000, 10000)]);
    expect(t.total).toBe(20000);
    expect(t.percent).toBeCloseTo(100, 5);
  });
});
