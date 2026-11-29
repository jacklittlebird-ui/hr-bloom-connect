import { describe, it, expect } from 'vitest';
import {
  leaveTypeLabel,
  leaveStatusLabel,
  leaveStatusTone,
  leaveDaysInRange,
} from '@/lib/leaveReporting';

describe('leave reporting labels (type vs approval status)', () => {
  it('labels the marriage leave type in Arabic', () => {
    expect(leaveTypeLabel('marriage', true)).toBe('زواج');
  });

  it('labels leave types in English', () => {
    expect(leaveTypeLabel('annual', false)).toBe('Annual');
    expect(leaveTypeLabel('sick', false)).toBe('Sick');
  });

  it('keeps an unknown type readable instead of dropping it', () => {
    expect(leaveTypeLabel('training', true)).toBe('training');
  });

  it('shows a pending leave as not approved, in both languages', () => {
    expect(leaveStatusLabel('pending', true)).toBe('لم تُعتمد');
    expect(leaveStatusLabel('pending', false)).toBe('Not approved');
  });

  it('shows an approved leave as approved', () => {
    expect(leaveStatusLabel('approved', true)).toBe('معتمدة');
    expect(leaveStatusLabel('approved', false)).toBe('Approved');
  });

  it('shows a rejected leave as rejected', () => {
    expect(leaveStatusLabel('rejected', true)).toBe('مرفوضة');
  });

  it('gives each approval status its own badge tone', () => {
    expect(leaveStatusTone('approved')).toContain('emerald');
    expect(leaveStatusTone('pending')).toContain('amber');
    expect(leaveStatusTone('rejected')).toContain('red');
  });

  it('counts every day of a leave fully inside the range', () => {
    expect(leaveDaysInRange('2026-11-01', '2026-11-05', '2026-11-01', '2026-11-30')).toBe(5);
  });

  it('clips a leave that starts before the reported range', () => {
    expect(leaveDaysInRange('2026-10-28', '2026-11-02', '2026-11-01', '2026-11-30')).toBe(2);
  });

  it('clips a leave that ends after the reported range', () => {
    expect(leaveDaysInRange('2026-11-29', '2026-12-03', '2026-11-01', '2026-11-30')).toBe(2);
  });

  it('counts zero days when the leave does not overlap the range', () => {
    expect(leaveDaysInRange('2026-10-01', '2026-10-05', '2026-11-01', '2026-11-30')).toBe(0);
  });

  it('counts a single-day leave as one day', () => {
    expect(leaveDaysInRange('2026-11-11', '2026-11-11', '2026-11-01', '2026-11-30')).toBe(1);
  });
});
