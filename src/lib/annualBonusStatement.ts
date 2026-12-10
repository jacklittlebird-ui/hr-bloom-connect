import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { performanceQuarter } from '@/lib/bonusQuarterReport';

/** Annual bonus statement: every non-Eid bonus an employee received in a year, against their last saved net salary. */

export interface StatementSources {
  periodic: { employee_id: string | null; bonus_number: number | null; amount: number | null }[];
  performance: { employee_id: string | null; quarter: string | null; amount: number | null }[];
  nonRecurring: { employee_id: string | null; amount: number | null }[];
  payroll: {
    employee_id: string | null; month: string; bonus_amount: number | null; net_salary: number | null;
    station_id?: string | null; department_id?: string | null;
  }[];
  /** Roster allowance per employee (Sharm El Sheikh staff with a roster); zero or missing means none. */
  rosterAllowance: Record<string, number>;
}

export interface StatementRow {
  employeeId: string;
  periodic: Record<number, number>;
  performance: Record<number, number>;
  nonRecurring: number;
  payrollBonus: number;
  total: number;
  /** Net salary of the latest saved month of the year; null when no payroll is saved. */
  lastNet: number | null;
  lastMonth: string | null;
  rosterAllowance: number;
  /** lastNet + rosterAllowance; null when no payroll is saved. */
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
}

const num = (v: unknown) => Number(v) || 0;

export function buildAnnualBonusStatement(src: StatementSources): AnnualBonusStatement {
  const rows = new Map<string, StatementRow>();
  const row = (id: string): StatementRow => {
    let r = rows.get(id);
    if (!r) {
      r = {
        employeeId: id, periodic: {}, performance: {}, nonRecurring: 0, payrollBonus: 0, total: 0,
        lastNet: null, lastMonth: null, rosterAllowance: 0, referenceSalary: null, percent: null,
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
      r.lastNet = num(last.net_salary);
      r.lastMonth = String(last.month);
      r.stationId = last.station_id ?? null;
      r.departmentId = last.department_id ?? null;
      r.rosterAllowance = Math.max(0, num(src.rosterAllowance[r.employeeId]));
      r.referenceSalary = r.lastNet + r.rosterAllowance;
      r.percent = r.referenceSalary > 0 ? (r.total / r.referenceSalary) * 100 : null;
    }
  });

  return {
    rows: [...rows.values()],
    periodicNumbers: [...periodicNumbers].sort((a, b) => a - b),
    performanceQuarters: [...performanceQuarters].sort((a, b) => a - b),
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
  const [periodic, performance, nonRecurring, payroll, salaries, employees, stations, departments] = await Promise.all([
    fetchAllPages<any>((f, t) => supabase.from('bonus_records')
      .select('id, employee_id, bonus_number, amount').eq('year', year).order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('performance_bonus_records')
      .select('id, employee_id, quarter, amount').eq('year', year).order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('non_recurring_bonuses')
      .select('id, employee_id, amount').like('bonus_month', `${year}-%`).order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('payroll_entries')
      .select('id, employee_id, month, bonus_amount, net_salary, station_id, department_id').eq('year', year).order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('salary_records')
      .select('id, employee_id, year, roster_allowance').gt('roster_allowance', 0).order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('employees')
      .select('id, employee_code, name_ar, name_en, station_id, department_id, job_title_ar, job_title_en').order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('stations').select('id, name_ar, name_en').order('id').range(f, t)),
    fetchAllPages<any>((f, t) => supabase.from('departments').select('id, name_ar, name_en').order('id').range(f, t)),
  ]);

  // Roster allowance of the selected year; otherwise the employee's most recent salary record.
  const rosterAllowance: Record<string, number> = {};
  const rosterYear: Record<string, string> = {};
  for (const s of salaries) {
    if (!s.employee_id) continue;
    const prev = rosterYear[s.employee_id];
    const y = String(s.year);
    if (prev === year) continue;
    if (y === year || !prev || y > prev) { rosterAllowance[s.employee_id] = num(s.roster_allowance); rosterYear[s.employee_id] = y; }
  }

  const employeeMap: Record<string, StatementEmployee> = {};
  employees.forEach(e => { employeeMap[e.id] = e; });

  return {
    statement: buildAnnualBonusStatement({ periodic, performance, nonRecurring, payroll, rosterAllowance }),
    employees: employeeMap,
    stations,
    departments,
  };
}
