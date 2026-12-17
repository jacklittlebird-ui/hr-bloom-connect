export function isPermitEmployeeEligible(status: string, _listKey?: string): boolean {
  return status === 'active' || status === 'pending_hire';
}