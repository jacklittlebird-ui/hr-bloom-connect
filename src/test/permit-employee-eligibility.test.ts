import { describe, expect, it } from 'vitest';
import { isPermitEmployeeEligible } from '@/lib/permitEmployeeEligibility';

describe('permit employee selection', () => {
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

  it('allows active and pending-hire employees in all other permit lists', () => {
    for (const key of ['port_authority_issue', 'port_authority_renew', 'security_airports_issue', 'security_airports_renew', 'security_cairo_issue', 'security_cairo_renew', 'ports_security_issue', 'ports_security_renew']) {
      expect(isPermitEmployeeEligible('pending_hire', key)).toBe(true);
      expect(isPermitEmployeeEligible('active', key)).toBe(true);
      for (const status of ['inactive', 'suspended', 'external_stations', 'stopped', 'absent', 'resigned', 'under_resignation']) {
        expect(isPermitEmployeeEligible(status, key)).toBe(false);
      }
    }
  });
  it('uses the same eligibility for permit form employee pickers', () => {
    expect(isPermitEmployeeEligible('pending_hire')).toBe(true);
    expect(isPermitEmployeeEligible('active')).toBe(true);
    expect(isPermitEmployeeEligible('inactive')).toBe(false);
  });
});