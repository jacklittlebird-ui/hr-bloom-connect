import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { calcFullGross } from '@/lib/salaryCalculations';
import { performanceQuarter } from '@/lib/bonusQuarterReport';

/** Annual bonus statement: every non-Eid bonus an employee received in a year, against the gross salary in their annual salary-and-allowances record. */

export interface StatementSources {
  periodic: { employee_id: string | null; bonus_number: number | null; amount: number | null }[];
  performance: { employee_id: string | null; quarter: string | null; amount: number | null }[];
  nonRecurring: { employee_id: string | null; amount: number | null }[];
  /** Evaluation bonus percentages; used only for quarters with no saved performance bonus yet. */
  reviews?: { employee_id: string | null; quarter: string | null; bonus_percentage: number | null }[];
  payroll: {
    employee_id: string | null; month: string; bonus_amount: number | null; net_salary: number | null;
    station_id?: string | null; department_id?: string | null;
  }[];
  /** Profile salary for the selected year; roster is included only for Sharm staff. */
  profileSalaries: Record<string, { gross: number; rosterAllowance: number; isSharm: boolean }>;
}

export interface StatementRow {
  employeeId: string;
  periodic: Record<number, number>;
  performance: Record<number, number>;
  nonRecurring: number;
  payrollBonus: number;
  total: number;
  /** Net salary from the selected year’s employee salary-and-allowances record. */
  profileGross: number | null;
  rosterAllowance: number;
  /** profileGross + eligible roster; null when no profile salary record exists. */
  referenceSalary: number | null;
  percent: number | null;
  /** Placement snapshot of the latest saved payroll row. */
  stationId: string | null;
  departmentId: string | null;
}

export interface StatementTotals {
  periodic: Record<number, number>;
  performance: Record<number, number>;
  nonRecurring: number;
  payrollBonus: number;
  total: number;
  referenceSalary: number;
  /** Total bonuses of employees with a reference salary ÷ the sum of those salaries. */
  percent: number | null;
}

export interface AnnualBonusStatement {
  rows: StatementRow[];
  periodicNumbers: number[];
  performanceQuarters: number[];
  /** Quarters whose amounts are evaluation % × reference salary because no bonus is saved yet. */
  estimatedQuarters: number[];
}

const num = (v: unknown) => Number(v) || 0;

/** Profile gross plus roster for Sharm staff only; undefined without a salary record. */
function referenceOf(salary?: StatementSources['profileSalaries'][string]) {
  if (!salary) return undefined;
  const gross = num(salary.gross);
  const roster = salary.isSharm ? Math.max(0, num(salary.rosterAllowance)) : 0;
  return { gross, roster, total: gross + roster };
}

export function buildAnnualBonusStatement(src: StatementSources): AnnualBonusStatement {
  const rows = new Map<string, StatementRow>();
  const row = (id: string): StatementRow => {
    let r = rows.get(id);
    if (!r) {
      r = {
        employeeId: id, periodic: {}, performance: {}, nonRecurring: 0, payrollBonus: 0, total: 0,
        profileGross: null, rosterAllowance: 0, referenceSalary: null, percent: null,
        stationId: null, departmentId: null,
      };
      rows.set(id, r);
    }
    return r;
  };
  const periodicNumbers = new Set<number>();
  const performanceQuarters = new Set<number>();

  for (const p of src.periodic) {
    if (!p.employee_id || !num(p.amount)) continue;
    const n = num(p.bonus_number);
    periodicNumbers.add(n);
    const r = row(p.employee_id);
    r.periodic[n] = (r.periodic[n] ?? 0) + num(p.amount);
  }
  for (const p of src.performance) {
    if (!p.employee_id || !num(p.amount)) continue;
    const q = performanceQuarter(p.quarter) ?? 0;
    performanceQuarters.add(q);
    const r = row(p.employee_id);
    r.performance[q] = (r.performance[q] ?? 0) + num(p.amount);
  }
  // A quarter with saved bonus rows always wins; otherwise estimate from the evaluation percentage.
  const savedQuarters = new Set<number>(src.performance.map(p => performanceQuarter(p.quarter) ?? 0));
  const estimatedQuarters = new Set<number>();
  const bestPct = new Map<string, number>();
  for (const v of src.reviews ?? []) {
    const m = /^Q([1-4])$/.exec(String(v.quarter ?? '').trim().toUpperCase());
    if (!v.employee_id || !m || savedQuarters.has(+m[1]) || num(v.bonus_percentage) <= 0) continue;
    const key = `${v.employee_id}|${m[1]}`;
    bestPct.set(key, Math.max(bestPct.get(key) ?? 0, num(v.bonus_percentage)));
  }
  bestPct.forEach((pct, key) => {
    const [id, q] = key.split('|');
    const reference = referenceOf(src.profileSalaries[id]);
    if (!reference || reference.total <= 0) return;
    estimatedQuarters.add(+q);
    performanceQuarters.add(+q);
    row(id).performance[+q] = Math.round(reference.total * pct) / 100;
  });
  for (const p of src.nonRecurring) {
    if (!p.employee_id || !num(p.amount)) continue;
    row(p.employee_id).nonRecurring += num(p.amount);
  }
  for (const p of src.payroll) {
    if (!p.employee_id || !num(p.bonus_amount)) continue;
    row(p.employee_id).payrollBonus += num(p.bonus_amount);
  }

  // Latest saved payroll month per employee (only employees that have a bonus row).
  const latest = new Map<string, StatementSources['payroll'][number]>();
  for (const p of src.payroll) {
    if (!p.employee_id || !rows.has(p.employee_id)) continue;
    const cur = latest.get(p.employee_id);
    if (!cur || Number(p.month) > Number(cur.month)) latest.set(p.employee_id, p);
  }

  rows.forEach(r => {
    r.total = Object.values(r.periodic).reduce((s, a) => s + a, 0)
      + Object.values(r.performance).reduce((s, a) => s + a, 0) + r.nonRecurring + r.payrollBonus;
    const last = latest.get(r.employeeId);
    if (last) {
      r.stationId = last.station_id ?? null;
      r.departmentId = last.department_id ?? null;
    }
    const reference = referenceOf(src.profileSalaries[r.employeeId]);
    if (reference) {
      r.profileGross = reference.gross;
      r.rosterAllowance = reference.roster;
      r.referenceSalary = reference.total;
      r.percent = r.referenceSalary > 0 ? (r.total / r.referenceSalary) * 100 : null;
    }
  });

  return {
    rows: [...rows.values()],
    periodicNumbers: [...periodicNumbers].sort((a, b) => a - b),
    performanceQuarters: [...performanceQuarters].sort((a, b) => a - b),
    estimatedQuarters: [...estimatedQuarters].sort((a, b) => a - b),
  };
}

export function statementTotals(rows: StatementRow[]): StatementTotals {
  const t: StatementTotals = { periodic: {}, performance: {}, nonRecurring: 0, payrollBonus: 0, total: 0, referenceSalary: 0, percent: null };
  let comparable = 0;
  for (const r of rows) {
    Object.entries(r.periodic).forEach(([k, v]) => { t.periodic[+k] = (t.periodic[+k] ?? 0) + v; });
    Object.entries(r.performance).forEach(([k, v]) => { t.performance[+k] = (t.performance[+k] ?? 0) + v; });
    t.nonRecurring += r.nonRecurring;
    t.payrollBonus += r.payrollBonus;
    t.total += r.total;
    if (r.referenceSalary && r.referenceSalary > 0) { t.referenceSalary += r.referenceSalary; comparable += r.total; }
  }
  t.percent = t.referenceSalary > 0 ? (comparable / t.referenceSalary) * 100 : null;
  return t;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The statement row of one employee with one evaluation quarter replaced by the amount
 * currently shown on the evaluation-bonus screen, so the yearly total and % of salary
 * follow an edited rate without counting that quarter twice.
 */
export function withLiveQuarter(
  row: StatementRow | undefined, employeeId: string, quarter: number, liveAmount: number,
  fallbackReference: number | null = null,
): StatementRow {
  const base: StatementRow = row ?? {
    employeeId, periodic: {}, performance: {}, nonRecurring: 0, payrollBonus: 0, total: 0,
    profileGross: null, rosterAllowance: 0, referenceSalary: null, percent: null,
    stationId: null, departmentId: null,
  };
  const performance = { ...base.performance };
  if (num(liveAmount)) performance[quarter] = num(liveAmount); else delete performance[quarter];
  const total = round2(Object.values(base.periodic).reduce((s, a) => s + a, 0)
    + Object.values(performance).reduce((s, a) => s + a, 0) + base.nonRecurring + base.payrollBonus);
  const fallback = num(fallbackReference) > 0 ? num(fallbackReference) : null;
  const referenceSalary = base.referenceSalary ?? fallback;
  return {
    ...base, performance, total, referenceSalary,
    profileGross: base.profileGross ?? fallback,
    percent: referenceSalary && referenceSalary > 0 ? (total / referenceSalary) * 100 : null,
  };
}

export interface StatementEmployee {
  id: string; employee_code: string | null; name_ar: string | null; name_en: string | null;
  station_id: string | null; department_id: string | null; job_title_ar: string | null; job_title_en: string | null;
}
export interface NamedRef { id: string; name_ar: string | null; name_en: string | null }

export interface AnnualBonusStatementData {
  statement: AnnualBonusStatement;
  employees: Record<string, StatementEmployee>;
  stations: NamedRef[];
  departments: NamedRef[];
}

/** Loads one year's bonus sources page by page; every table can exceed the API row limit. */
export async function fetchAnnualBonusStatement(year: string): Promise<AnnualBonusStatementData> {
  const [periodic, performance, reviews, nonRecurring, payroll, salaries, employees, stations, departments] = await Promise.all([
    fetchAllPages<any>((f, t) => supabase.from('bonus_records')
      .select('id, employee_id, bonus_number, amount').eq('year', year).order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('performance_bonus_records')
      .select('id, employee_id, quarter, amount').eq('year', year).order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('performance_reviews')
      .select('id, employee_id, quarter, bonus_percentage').eq('year', year).order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('non_recurring_bonuses')
      .select('id, employee_id, amount').like('bonus_month', `${year}-%`).order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('payroll_entries')
      .select('id, employee_id, month, bonus_amount, net_salary, station_id, department_id').eq('year', year).order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('salary_records')
      .select('id, employee_id, year, basic_salary, transport_allowance, incentives, living_allowance, station_allowance, mobile_allowance, employee_insurance, roster_allowance').eq('year', year).order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('employees')
      .select('id, employee_code, name_ar, name_en, station_id, department_id, job_title_ar, job_title_en').order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('stations').select('id, name_ar, name_en').order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('departments').select('id, name_ar, name_en').order('id').range(f, t)),
  ]);

  const employeeMap: Record<string, StatementEmployee> = {};
  employees.forEach(e => { employeeMap[e.id] = e; });

  // Compare by the configured station UUID, never by employee display text or allowance presence.
  const sharmStationId = stations.find(s => s.name_ar === 'شرم الشيخ' || s.name_en === 'Sharm El Sheikh')?.id;
  const profileSalaries: StatementSources['profileSalaries'] = {};
  salaries.forEach(s => {
    if (!s.employee_id) return;
    profileSalaries[s.employee_id] = {
      gross: calcFullGross({
        basicSalary: num(s.basic_salary), transportAllowance: num(s.transport_allowance),
        incentives: num(s.incentives), livingAllowance: num(s.living_allowance),
        stationAllowance: num(s.station_allowance), mobileAllowance: num(s.mobile_allowance),
        employeeInsurance: num(s.employee_insurance),
      }),
      rosterAllowance: num(s.roster_allowance),
      isSharm: !!sharmStationId && employeeMap[s.employee_id]?.station_id === sharmStationId,
    };
  });

  return {
    statement: buildAnnualBonusStatement({ periodic, performance, reviews, nonRecurring, payroll, profileSalaries }),
    employees: employeeMap,
    stations,
    departments,
  };
}
