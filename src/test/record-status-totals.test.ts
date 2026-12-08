import { describe, expect, it } from 'vitest';
import { recordStatusTotals, overtimeAddedDays } from '@/lib/recordStatusTotals';

describe('employee record status quantities', () => {
  it('sums leave days independently for every status, not request counts', () => {
    const records = [
      { status: 'approved', days: 10 }, { status: 'approved', days: 7 },
      { status: 'pending', days: 3 }, { status: 'pending', days: 0.5 },
      { status: 'rejected', days: 4 },
    ];
    expect(recordStatusTotals(records, r => r.days)).toEqual({ approved: 17, pending: 3.5, rejected: 4 });
  });
  it('sums permission hours including no-deduction records, not leave days or record counts', () => {
    const records = [
      { status: 'approved', hours: 1, type: 'personal' },
      { status: 'approved', hours: 2, type: 'personal' },
      { status: 'approved', hours: 1, type: 'no_deduction' },
      { status: 'pending', hours: 2, type: 'personal' },
      { status: 'rejected', hours: 1, type: 'personal' },
    ];
    expect(recordStatusTotals(records, r => r.hours)).toEqual({ approved: 4, pending: 2, rejected: 1 });
  });
  it('sums overtime added days with both existing first-Eid-day multipliers and a rejected total', () => {
    const records = [
      { status: 'approved', type: 'regular' }, { status: 'approved', type: 'eid_first_day' },
      { status: 'pending', type: 'eid_first_day_adha_fitr' },
      { status: 'rejected', type: 'eid_first_day' }, { status: 'rejected', type: 'regular' },
    ];
    expect(recordStatusTotals(records, r => overtimeAddedDays(r.type))).toEqual({ approved: 3, pending: 2, rejected: 3 });
  });
  it('keeps a leave-type filtered summary limited to visible records', () => {
    const records = [{ status: 'approved', type: 'annual', days: 5 }, { status: 'approved', type: 'sick', days: 9 }];
    expect(recordStatusTotals(records.filter(r => r.type === 'annual'), r => r.days).approved).toBe(5);
  });
  it('returns zero totals for an empty section', () => {
    expect(recordStatusTotals([], () => 1)).toEqual({ approved: 0, pending: 0, rejected: 0 });
  });
});