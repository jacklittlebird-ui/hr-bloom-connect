export interface BalanceAmounts {
  total: number;
  used: number;
  remaining: number;
}

/** Q4 2026: uniform 50% base plus up to 25 points of unused annual entitlement. */
export function q4VacationBonusPercentage(balance: BalanceAmounts): number {
  const share = balance.total > 0
    ? Math.min(1, Math.max(0, balance.remaining / balance.total)) : 0;
  return Math.round((50 + 25 * share) * 100) / 100;
}

/** Q4 2026 service at 31 December; null requires a hire-date review, not assumed eligibility. */
export function q4ServiceBonusPercentage(hireDate: string | null | undefined, balance: BalanceAmounts): number | null {
  if (!hireDate || !/^\d{4}-\d{2}-\d{2}$/.test(hireDate)) return null;
  const parsed = new Date(`${hireDate}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== hireDate) return null;
  if (hireDate > '2026-09-30') return 0;
  if (hireDate > '2026-06-30') return 25;
  return q4VacationBonusPercentage(balance);
}

/** Pending quantities are separate from approved usage and never reserve balances. */
export function pendingBalanceAmounts(
  leaves: readonly { leaveType: string; status: string; days: number }[],
  permissions: readonly { permissionType: string; status: string; hours: number }[],
) {
  const totals = { annual: 0, sick: 0, casual: 0, permissions: 0 };
  for (const leave of leaves) {
    if (leave.status === 'pending' && (leave.leaveType === 'annual' || leave.leaveType === 'sick' || leave.leaveType === 'casual')) {
      totals[leave.leaveType] += Number(leave.days || 0);
    }
  }
  for (const permission of permissions) {
    if (permission.status === 'pending' && permission.permissionType !== 'no_deduction') {
      totals.permissions += Number(permission.hours || 0);
    }
  }
  return totals;
}

/** Display-only balances: annual overtime never changes other leave entitlements. */
export function employeeLeaveBalances(
  opening: { annual: number; sick: number; casual: number; permissions: number },
  used: { annual: number; sick: number; casual: number; permissions: number },
  overtimeDays: number,
): Record<keyof typeof opening, BalanceAmounts> {
  const amounts = (total: number, consumed: number): BalanceAmounts => ({
    total,
    used: consumed,
    remaining: total - consumed,
  });
  return {
    annual: amounts(opening.annual + overtimeDays, used.annual),
    sick: amounts(opening.sick, used.sick),
    casual: amounts(opening.casual, used.casual),
    permissions: amounts(opening.permissions, used.permissions),
  };
}

export const permissionBalanceHours = (startTime?: string | null, endTime?: string | null, savedHours?: number | string | null) => {
  const persisted = Number(savedHours || 0);
  if (persisted > 0) return persisted;
  if (!startTime || !endTime) return 0;

  const [startHour, startMinute] = startTime.split(':').map(Number);
  const [endHour, endMinute] = endTime.split(':').map(Number);
  if ([startHour, startMinute, endHour, endMinute].some(Number.isNaN)) return 0;

  let diffMinutes = (endHour * 60 + endMinute) - (startHour * 60 + startMinute);
  if (diffMinutes < 0) diffMinutes += 24 * 60;
  return Math.round((diffMinutes / 60) * 10) / 10;
};
