import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from './fetchAllPages';
import { rosterWorkDays, shiftRosterDate, type RosterAttendanceRecord } from './roster';

/** Include boundary shifts and rows whose stored date differs from their Cairo check-in date. */
export async function fetchRosterWorkDays(employeeIds: string[], start: string, end: string): Promise<Map<string, Set<string>>> {
  if (!employeeIds.length) return new Map();
  const from = shiftRosterDate(start, -2);
  const to = shiftRosterDate(end, 2);
  const records = await fetchAllPages<RosterAttendanceRecord>((first, last) => supabase
    .from('attendance_records')
    .select('id,employee_id,date,check_in,check_out,status,notes')
    .in('employee_id', employeeIds)
    .or(`and(date.gte.${from},date.lte.${to}),and(check_in.gte.${from}T00:00:00Z,check_in.lt.${to}T00:00:00Z)`)
    .order('id').range(first, last));
  return rosterWorkDays(records, start, end);
}