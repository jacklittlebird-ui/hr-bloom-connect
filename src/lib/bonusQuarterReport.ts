import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from '@/lib/fetchAllPages';

export type BonusKind = 'periodic' | 'performance' | 'non_recurring' | 'eid';
export type BonusReportMode = 'bonuses' | 'eid' | 'total';
export type Quarter = 1 | 2 | 3 | 4;

export interface BonusPayment {
  kind: BonusKind;
  quarter: Quarter;
  /** Bonus / grant number, or the evaluation quarter for performance bonuses. */
  number: number;
  amount: number;
  employeeId: string | null;
  /** Disbursement date as YYYY-MM-DD (Cairo), or YYYY-MM for month-only records. */
  date: string | null;
}

export interface BonusItem {
  kind: BonusKind;
  quarter: Quarter;
  number: number;
  date: string | null;
  staffCount: number;
  min: number;
  max: number;
  average: number;
  total: number;
}

export interface QuarterPayroll {
  totalNet: number;
  /** Months of the quarter that have saved payroll. */
  months: number;
  /** Average monthly net payroll of the quarter (totalNet / months); 0 when nothing is saved. */
  average: number;
}

export interface QuarterReport {
  quarter: Quarter;
  items: (BonusItem & { percent: number | null })[];
  payments: number;
  total: number;
  payroll: QuarterPayroll;
  percent: number | null;
}

export interface BonusReport {
  quarters: QuarterReport[];
  payments: number;
  total: number;
  /** Average monthly net payroll over every saved month of the year. */
  yearAverage: number;
  percent: number | null;
}

const KIND_ORDER: BonusKind[] = ['periodic', 'performance', 'non_recurring', 'eid'];
const MODE_KINDS: Record<BonusReportMode, BonusKind[]> = {
  bonuses: ['periodic', 'performance', 'non_recurring'],
  eid: ['eid'],
  total: KIND_ORDER,
};

export const quarterOfMonth = (month: number): Quarter => Math.min(4, Math.max(1, Math.ceil(month / 3))) as Quarter;

const cairoDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Timestamp → YYYY-MM-DD in Cairo, so a late-evening payment stays in its own month. */
export const toCairoDate = (iso: string): string => cairoDate.format(new Date(iso));

/** Share of an amount against the quarter's average monthly net payroll; null when no payroll is saved. */
export const percentOfAverage = (amount: number, average: number): number | null =>
  average > 0 ? (amount / average) * 100 : null;

export function quarterPayrolls(entries: { month: string; net: number }[]): Record<Quarter, QuarterPayroll> {
  const totals: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const months: Record<number, Set<string>> = { 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set() };
  for (const e of entries) {
    const m = Number(e.month);
    if (!(m >= 1 && m <= 12)) continue;
    const q = quarterOfMonth(m);
    totals[q] += Number(e.net) || 0;
    months[q].add(String(m));
  }
  const out = {} as Record<Quarter, QuarterPayroll>;
  ([1, 2, 3, 4] as Quarter[]).forEach(q => {
    const count = months[q].size;
    out[q] = { totalNet: totals[q], months: count, average: count ? totals[q] / count : 0 };
  });
  return out;
}

export function buildBonusItems(payments: BonusPayment[]): BonusItem[] {
  const groups = new Map<string, BonusPayment[]>();
  for (const p of payments) {
    const key = `${p.quarter}|${p.kind}|${p.number}`;
    const list = groups.get(key);
    if (list) list.push(p); else groups.set(key, [p]);
  }
  const items: BonusItem[] = [];
  groups.forEach(list => {
    const amounts = list.map(p => Number(p.amount) || 0);
    const total = amounts.reduce((s, a) => s + a, 0);
    const staff = new Set(list.map((p, i) => p.employeeId ?? `row-${i}`));
    const dates = list.map(p => p.date).filter(Boolean).sort() as string[];
    items.push({
      kind: list[0].kind,
      quarter: list[0].quarter,
      number: list[0].number,
      date: dates[0] ?? null,
      staffCount: staff.size,
      min: Math.min(...amounts),
      max: Math.max(...amounts),
      average: staff.size ? total / staff.size : 0,
      total,
    });
  });
  return items.sort((a, b) =>
    a.quarter - b.quarter || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.number - b.number);
}

export function buildBonusReport(
  payments: BonusPayment[],
  payrollEntries: { month: string; net: number }[],
  mode: BonusReportMode,
): BonusReport {
  const kinds = MODE_KINDS[mode];
  const items = buildBonusItems(payments.filter(p => kinds.includes(p.kind)));
  const payroll = quarterPayrolls(payrollEntries);
  const quarters = ([1, 2, 3, 4] as Quarter[]).map(quarter => {
    const qp = payroll[quarter];
    const qItems = items.filter(i => i.quarter === quarter)
      .map(i => ({ ...i, percent: percentOfAverage(i.total, qp.average) }));
    const total = qItems.reduce((s, i) => s + i.total, 0);
    return {
      quarter,
      items: qItems,
      payments: qItems.reduce((s, i) => s + i.staffCount, 0),
      total,
      payroll: qp,
      percent: percentOfAverage(total, qp.average),
    };
  });
  const total = quarters.reduce((s, q) => s + q.total, 0);
  const savedMonths = quarters.reduce((s, q) => s + q.payroll.months, 0);
  const yearAverage = savedMonths ? quarters.reduce((s, q) => s + q.payroll.totalNet, 0) / savedMonths : 0;
  return {
    quarters,
    payments: quarters.reduce((s, q) => s + q.payments, 0),
    total,
    yearAverage,
    percent: percentOfAverage(total, yearAverage),
  };
}

const quarterFromDate = (date: string | null): Quarter | null => {
  const m = date ? Number(date.slice(5, 7)) : NaN;
  return m >= 1 && m <= 12 ? quarterOfMonth(m) : null;
};

/** Performance bonuses belong to the quarter they evaluate (M3 = first quarter), not the month they were paid. */
export const performanceQuarter = (quarter: string | null): Quarter | null => {
  if (quarter === 'M3') return 1;
  const n = Number(String(quarter ?? '').replace(/\D/g, ''));
  return n >= 1 && n <= 4 ? (n as Quarter) : null;
};

export interface BonusReportData {
  payments: BonusPayment[];
  payroll: { month: string; net: number }[];
}

/** Loads every bonus payment and saved net salary of one year; all sources exceed the API page size. */
export async function fetchBonusReportData(year: string): Promise<BonusReportData> {
  const [periodic, performance, nonRecurring, eid, payroll] = await Promise.all([
    fetchAllPages<any>((from, to) => supabase.from('bonus_records')
      .select('id, employee_id, bonus_number, amount, created_at').eq('year', year).order('id').range(from, to)),
    fetchAllPages<any>((from, to) => supabase.from('performance_bonus_records')
      .select('id, employee_id, quarter, amount, created_at').eq('year', year).order('id').range(from, to)),
    fetchAllPages<any>((from, to) => supabase.from('non_recurring_bonuses')
      .select('id, employee_id, amount, bonus_month').like('bonus_month', `${year}-%`).order('id').range(from, to)),
    fetchAllPages<any>((from, to) => supabase.from('eid_bonuses')
      .select('id, employee_id, bonus_number, amount, created_at').eq('year', year).order('id').range(from, to)),
    fetchAllPages<any>((from, to) => supabase.from('payroll_entries')
      .select('id, month, net_salary').eq('year', year).order('id').range(from, to)),
  ]);

  const payments: BonusPayment[] = [];
  const push = (kind: BonusKind, quarter: Quarter | null, number: number, r: any, date: string | null) => {
    if (!quarter) return;
    payments.push({ kind, quarter, number, amount: Number(r.amount) || 0, employeeId: r.employee_id ?? null, date });
  };
  periodic.forEach(r => { const d = r.created_at ? toCairoDate(r.created_at) : null; push('periodic', quarterFromDate(d), Number(r.bonus_number) || 0, r, d); });
  performance.forEach(r => { const q = performanceQuarter(r.quarter); push('performance', q, q ?? 0, r, r.created_at ? toCairoDate(r.created_at) : null); });
  nonRecurring.forEach(r => push('non_recurring', quarterFromDate(r.bonus_month), Number(String(r.bonus_month).slice(5, 7)) || 0, r, r.bonus_month));
  eid.forEach(r => { const d = r.created_at ? toCairoDate(r.created_at) : null; push('eid', quarterFromDate(d), Number(r.bonus_number) || 0, r, d); });

  return { payments, payroll: payroll.map(p => ({ month: String(p.month), net: Number(p.net_salary) || 0 })) };
}
