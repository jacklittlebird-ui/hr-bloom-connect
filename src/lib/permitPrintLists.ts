export interface PermitPrintList {
  key: string;
  label: string;
  employeeIds: string[];
}

/** Linked permit lists may contain the same employee; print one page per employee. */
export function permitPrintEmployeeIds(lists: PermitPrintList[], key: string): string[] {
  const selected = key === 'all' ? lists : lists.filter(list => list.key === key);
  return [...new Set(selected.flatMap(list => list.employeeIds))];
}