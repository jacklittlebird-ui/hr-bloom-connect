import { describe, it, expect } from 'vitest';
import { getUnpaidDeductionMonth } from '@/lib/violationPenalty';

describe('unpaid leave deduction month', () => {
  it('uses the current month up to day 27', () => {
    expect(getUnpaidDeductionMonth(new Date('2026-10-27T12:00:00+03:00'))).toBe('2026-10');
  });
  it('moves to next month after day 27', () => {
    expect(getUnpaidDeductionMonth(new Date('2026-10-28T09:00:00+03:00'))).toBe('2026-11');
  });
  it('rolls over the year', () => {
    expect(getUnpaidDeductionMonth(new Date('2026-12-28T09:00:00+02:00'))).toBe('2027-01');
  });
  it('uses the leave start month, not the registration date', () => {
    expect(getUnpaidDeductionMonth(new Date('2026-11-10T12:00:00+02:00'), '2026-12-05')).toBe('2026-12');
  });
  it('moves a leave starting after day 27 to next month', () => {
    expect(getUnpaidDeductionMonth(new Date('2026-11-10T12:00:00+02:00'), '2026-11-28')).toBe('2026-12');
  });
  it('never uses a closed past month', () => {
    expect(getUnpaidDeductionMonth(new Date('2026-12-01T12:00:00+02:00'), '2026-11-20')).toBe('2026-12');
  });
});
