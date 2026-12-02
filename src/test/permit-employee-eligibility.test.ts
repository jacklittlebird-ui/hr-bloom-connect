import { describe, expect, it } from 'vitest';
import { isPermitEmployeeEligible } from '@/lib/permitEmployeeEligibility';

describe('monthly permit employee selection', () => {
  it('allows active employees in monthly permits', () => {
    expect(isPermitEmployeeEligible('active', 'port_authority_monthly')).toBe(true);
  });

  it('also allows employees pending hire in monthly permits', () => {
    expect(isPermitEmployeeEligible('pending_hire', 'port_authority_monthly')).toBe(true);
  });

  it('keeps other employee statuses excluded', () => {
    for (const status of ['inactive', 'suspended', 'external_stations', 'stopped', 'absent', 'resigned', 'under_resignation']) {
      expect(isPermitEmployeeEligible(status, 'port_authority_monthly')).toBe(false);
    }
  });

  it('preserves active-only selection in other permit lists', () => {
    for (const key of ['port_authority_issue', 'port_authority_renew', 'security_airports_issue', 'security_airports_renew', 'security_cairo_issue', 'security_cairo_renew', 'ports_security_issue', 'ports_security_renew']) {
      expect(isPermitEmployeeEligible('pending_hire', key)).toBe(false);
      expect(isPermitEmployeeEligible('active', key)).toBe(true);
    }
  });
});