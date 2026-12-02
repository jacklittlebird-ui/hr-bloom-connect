import { describe, expect, it } from 'vitest';
import { permitPrintEmployeeIds } from '@/lib/permitPrintLists';

const lists = [
  { key: 'port_authority_monthly', label: 'monthly', employeeIds: ['monthly-employee'] },
  { key: 'port_authority_renew', label: 'renew', employeeIds: ['renew-employee'] },
  { key: 'security_cairo_renew', label: 'linked', employeeIds: ['renew-employee', 'other-employee'] },
];

describe('permit form print selection', () => {
  it('keeps monthly permits independent from issuance and renewal lists', () => {
    expect(permitPrintEmployeeIds(lists, 'port_authority_monthly')).toEqual(['monthly-employee']);
    expect(permitPrintEmployeeIds(lists, 'port_authority_renew')).toEqual(['renew-employee']);
  });

  it('prints each employee once when selecting all linked lists', () => {
    expect(permitPrintEmployeeIds(lists, 'all')).toEqual(['monthly-employee', 'renew-employee', 'other-employee']);
  });

  it('does not fall back to other lists when the chosen list is empty', () => {
    expect(permitPrintEmployeeIds(lists, 'port_authority_issue')).toEqual([]);
  });
});