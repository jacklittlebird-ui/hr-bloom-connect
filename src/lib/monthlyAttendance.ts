import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from './fetchAllPages';
import { rosterWorkDays, shiftRosterDate, type RosterAttendanceRecord } from './roster';

export interface MonthlyAttendanceRecord extends RosterAttendanceRecord {
  is_late: boolean | null;
  work_hours: number | null;
  work_minutes: number | null;
}

/** Count dates, not sessions; share the roster's completed second-shift rule. */
export function monthlyWorkDays(records: RosterAttendanceRecord[], start: string, end: string) {
  return rosterWorkDays(records.filter(r => {
    const status = r.status.toLowerCase().replace(/_/g, '-');
    return !!r.check_in || ['present', 'late', 'early-leave', 'auto-closed', 'mission'].includes(status);
  }), start, end);
}

/** Boundary evidence affects day counts only, never the period's hours or saved records. */
export async function fetchMonthlyAttendance(employeeIds: string[], start: string, end: string) {
  const evidence: MonthlyAttendanceRecord[] = [];
  const from = shiftRosterDate(start, -2);
  const to = shiftRosterDate(end, 2);
  for (let i = 0; i < employeeIds.length; i += 200) {
    evidence.push(...await fetchAllPages<MonthlyAttendanceRecord>((first, last) => supabase
      .from('attendance_records')
      .select('id,employee_id,date,check_in,check_out,status,notes,is_late,work_hours,work_minutes')
      .in('employee_id', employeeIds.slice(i, i + 200))
      .or(`and(date.gte.${from},date.lte.${to}),and(check_in.gte.${from}T00:00:00Z,check_in.lt.${to}T00:00:00Z)`)
      .order('id').range(first, last)));
  }
  return {
    records: evidence.filter(r => r.date >= start && r.date <= end),
    workDays: monthlyWorkDays(evidence, start, end),
  };
}