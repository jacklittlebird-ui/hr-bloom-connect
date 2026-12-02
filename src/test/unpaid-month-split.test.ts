import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

// These read-only integration tests exercise the deployed calculation, not a copy of it.
const env = process.env;
const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;
if (!url || !key) throw new Error('Cloud configuration is required for deduction integration tests');
const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function split(start: string, end: string, days: number, base: string) {
  const result = await client.rpc('unpaid_leave_month_split', {
    p_start: start, p_end: end, p_days: days, p_base: base,
  });
  if (result.error) throw result.error;
  return result.data;
}

describe('Cloud unpaid leave monthly allocation', () => {
  it('keeps every November day, including 28–30, in November when starting on 20', async () => {
    expect(await split('2026-11-20', '2026-12-05', 16, '2026-11')).toEqual([
      { month: '2026-11', days: 11 }, { month: '2026-12', days: 5 },
    ]);
  });
  it('keeps day 27 and the rest of that month in the first month', async () => {
    expect(await split('2026-11-27', '2026-12-05', 9, '2026-11')).toEqual([
      { month: '2026-11', days: 4 }, { month: '2026-12', days: 5 },
    ]);
  });
  it('merges the first month into the next when the leave starts after day 27', async () => {
    expect(await split('2026-11-28', '2026-12-05', 8, '2026-12')).toEqual([
      { month: '2026-12', days: 8 },
    ]);
  });
  it('does not allocate deductions to an already closed month', async () => {
    expect(await split('2026-11-20', '2026-12-05', 16, '2026-12')).toEqual([
      { month: '2026-12', days: 16 },
    ]);
  });
  it('retains Walid’s seven December days', async () => {
    expect(await split('2026-12-05', '2026-12-11', 7, '2026-12')).toEqual([
      { month: '2026-12', days: 7 },
    ]);
  });
  it('splits correctly over the year boundary', async () => {
    expect(await split('2026-12-20', '2027-01-05', 17, '2026-12')).toEqual([
      { month: '2026-12', days: 12 }, { month: '2027-01', days: 5 },
    ]);
  });
  it('counts leap-year February inclusively', async () => {
    expect(await split('2028-02-27', '2028-03-02', 5, '2028-02')).toEqual([
      { month: '2028-02', days: 3 }, { month: '2028-03', days: 2 },
    ]);
  });
  it('preserves fractional one-day unpaid permissions', async () => {
    expect(await split('2026-12-05', '2026-12-05', 0.125, '2026-12')).toEqual([
      { month: '2026-12', days: 0.125 },
    ]);
  });
});