export function isPermitEmployeeEligible(status: string, listKey: string): boolean {
  return status === 'active'
    || (listKey === 'port_authority_monthly' && status === 'pending_hire');
}