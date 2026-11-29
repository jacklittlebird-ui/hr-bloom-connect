import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PortalAttendance } from '@/components/portal/sections/PortalAttendance';

const state = vi.hoisted(() => ({ overnight: true, fail: false }));
vi.mock('@/hooks/usePortalEmployee', () => ({ usePortalEmployee: () => 'employee-a' }));
vi.mock('@/contexts/LanguageContext', () => ({ useLanguage: () => ({ language: 'en' }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => {
  const query = {
    select: () => query, eq: () => query, gte: () => query, lte: () => query, or: () => query,
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve),
  };
  return query;
} } }));
vi.mock('@/lib/monthlyAttendance', async importOriginal => {
  const original = await importOriginal<typeof import('@/lib/monthlyAttendance')>();
  return { ...original, fetchMonthlyAttendance: async () => {
    if (state.fail) throw new Error('Failed page');
    const records = [
      { id: 'day', employee_id: 'employee-a', date: '2026-11-07', check_in: '2026-11-07T08:00:00+02:00', check_out: '2026-11-07T16:00:00+02:00', status: 'present', notes: null },
      { id: 'night', employee_id: 'employee-a', date: '2026-11-07', check_in: '2026-11-07T22:00:00+02:00', check_out: state.overnight ? '2026-11-08T06:00:00+02:00' : null, status: 'present', notes: null },
    ];
    return { records, workDays: original.monthlyWorkDays(records, '2026-11-01', '2026-11-30') };
  } };
});

afterEach(() => { cleanup(); state.overnight = true; state.fail = false; });
const value = () => screen.getByText('Present', { selector: 'p' }).parentElement?.querySelector('p')?.textContent;
describe('employee monthly attendance counters', () => {
  it('displays two days for a completed same-day shift followed by overnight re-entry', async () => {
    render(<PortalAttendance />);
    await waitFor(() => expect(value()).toBe('2'));
  });
  it('displays one date rather than two sessions when the second checkout is missing', async () => {
    state.overnight = false;
    render(<PortalAttendance />);
    await waitFor(() => expect(value()).toBe('1'));
  });
  it('does not retain a partial day total when attendance loading fails', async () => {
    state.fail = true;
    render(<PortalAttendance />);
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(value()).toBe('0');
  });
});