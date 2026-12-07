export const VEHICLE_DOCUMENT_TYPES = ['vehicle_license', 'advertising_license', 'driver_insurance', 'tax_letter'] as const;
export const DRIVER_DOCUMENT_TYPES = ['national_id', 'driving_license'] as const;
export const MAX_DOCUMENT_BYTES = 400 * 1024;
export function canManageVehicleDocuments(roles: string[]) {
  return roles.some(r => ['admin', 'hr', 'station_vehicle_manager', 'station_manager', 'station_hr', 'area_manager'].includes(r));
}
export function canReadDriverDocuments(roles: string[]) {
  // Employee personal documents retain their existing admin/HR access.
  return roles.some(r => r === 'admin' || r === 'hr');
}