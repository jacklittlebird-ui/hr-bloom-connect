import { describe, expect, it } from 'vitest';
import { MAX_DOCUMENT_BYTES, VEHICLE_DOCUMENT_TYPES, DRIVER_DOCUMENT_TYPES, canManageVehicleDocuments, canReadDriverDocuments } from '../../supabase/functions/vehicle-docs/permissions';
describe('Vehicle documents', () => {
  it('supports each requested vehicle attachment type', () => { expect([...VEHICLE_DOCUMENT_TYPES]).toEqual(['vehicle_license', 'advertising_license', 'driver_insurance', 'tax_letter']); });
  it('limits files to the same 400 KB as employee scans', () => { expect(MAX_DOCUMENT_BYTES).toBe(409600); });
  it('allows only ID and driving license retrieval for the assigned driver', () => { expect([...DRIVER_DOCUMENT_TYPES]).toEqual(['national_id', 'driving_license']); });
  it('preserves admin/HR-only access to personal driver documents', () => {
    expect(canReadDriverDocuments(['admin'])).toBe(true); expect(canReadDriverDocuments(['hr'])).toBe(true);
    for (const role of ['employee', 'station_vehicle_manager', 'station_manager', 'station_hr', 'area_manager', 'quality', 'kiosk']) expect(canReadDriverDocuments([role])).toBe(false);
  });
  it('allows existing vehicle managers but not employee roles to manage vehicle attachments', () => {
    for (const role of ['admin', 'hr', 'station_vehicle_manager', 'station_manager', 'station_hr', 'area_manager']) expect(canManageVehicleDocuments([role])).toBe(true);
    for (const role of ['employee', 'quality', 'kiosk', 'department_manager']) expect(canManageVehicleDocuments([role])).toBe(false);
  });
});