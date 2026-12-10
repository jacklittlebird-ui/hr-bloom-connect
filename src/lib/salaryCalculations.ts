/** Shared annual salary calculations; roster is separate from the profile's displayed net. */
interface SalaryComponents {
  basicSalary: number;
  transportAllowance: number;
  incentives: number;
  livingAllowance: number;
  stationAllowance: number;
  mobileAllowance: number;
  employeeInsurance: number;
}

export const calcGross = (r: SalaryComponents) =>
  r.basicSalary + r.transportAllowance + r.incentives + r.stationAllowance + r.mobileAllowance;

export const calcFullGross = (r: SalaryComponents) =>
  calcGross(r) + r.livingAllowance;

export const calcNet = (r: SalaryComponents) => calcFullGross(r) - r.employeeInsurance;
