import { describe, it, expect } from 'vitest';
import { buildBonusReport, performanceQuarter, toCairoDate, type BonusPayment } from '@/lib/bonusQuarterReport';
import { salaryCategoryId, buildSalaryStructure } from '@/lib/salaryStructure';

const pay = (kind: BonusPayment['kind'], quarter: BonusPayment['quarter'], amount: number, employeeId: string, number = 1): BonusPayment =>
  ({ kind, quarter, amount, employeeId, number, date: null });

describe('bonus percentage against the quarter average net payroll', () => {
  const payroll = [
    { month: '01', net: 100 }, { month: '01', net: 200 },
    { month: '02', net: 300 }, { month: '03', net: 600 },
    { month: '10', net: 400 }, { month: '11', net: 600 },
  ];

  it('divides by the three-month net total over three', () => {
    const r = buildBonusReport([pay('periodic', 1, 100, 'a'), pay('periodic', 1, 100, 'b')], payroll, 'total');
    expect(r.quarters[0].payroll.average).toBe(400);
    expect(r.quarters[0].percent).toBe(50);
    expect(r.quarters[0].items[0].staffCount).toBe(2);
  });

  it('averages an unfinished quarter over its saved months only', () => {
    const r = buildBonusReport([pay('eid', 4, 250, 'a')], payroll, 'total');
    expect(r.quarters[3].payroll.months).toBe(2);
    expect(r.quarters[3].percent).toBe(50);
  });

  it('gives no percentage when the quarter has no saved payroll', () => {
    const r = buildBonusReport([pay('eid', 2, 250, 'a')], payroll, 'total');
    expect(r.quarters[1].percent).toBeNull();
    expect(r.quarters[1].total).toBe(250);
  });

  it('keeps bonuses and Eid grants in separate reports and sums them in the total', () => {
    const all = [pay('periodic', 1, 100, 'a'), pay('eid', 1, 60, 'a'), pay('performance', 1, 40, 'a'), pay('non_recurring', 1, 20, 'a')];
    expect(buildBonusReport(all, payroll, 'bonuses').total).toBe(160);
    expect(buildBonusReport(all, payroll, 'eid').total).toBe(60);
    expect(buildBonusReport(all, payroll, 'total').total).toBe(220);
  });

  it('assigns a performance bonus to the quarter it evaluates', () => {
    expect(performanceQuarter('Q3')).toBe(3);
    expect(performanceQuarter('M3')).toBe(1);
    expect(performanceQuarter('x')).toBeNull();
  });

  it('dates payments in Cairo time', () => {
    expect(toCairoDate('2026-03-31T22:30:00Z')).toBe('2026-04-01');
  });
});

describe('net salary categories', () => {
  it('uses the six agreed boundaries', () => {
    expect(salaryCategoryId(7999)).toBe(1);
    expect(salaryCategoryId(7999.75)).toBe(1);
    expect(salaryCategoryId(8000)).toBe(2);
    expect(salaryCategoryId(9999)).toBe(2);
    expect(salaryCategoryId(10000)).toBe(3);
    expect(salaryCategoryId(12999)).toBe(3);
    expect(salaryCategoryId(13000)).toBe(4);
    expect(salaryCategoryId(17999)).toBe(4);
    expect(salaryCategoryId(18000)).toBe(5);
    expect(salaryCategoryId(24999)).toBe(5);
    expect(salaryCategoryId(25000)).toBe(6);
  });

  it('groups by category and job level with a cross table', () => {
    const r = buildSalaryStructure([
      { net: 5000, level: 'worker' }, { net: 9000, level: 'junior' },
      { net: 9500, level: 'junior' }, { net: 30000, level: null },
    ]);
    expect(r.count).toBe(4);
    expect(r.categories.map(c => c.count)).toEqual([1, 2, 0, 0, 0, 1]);
    expect(r.levels.map(l => [l.key, l.count])).toEqual([['worker', 1], ['junior', 2], ['unspecified', 1]]);
    expect(r.matrix.junior[2]).toBe(2);
    expect(r.levels[1].average).toBe(9250);
  });
});
