export interface BalanceAmounts {
  total: number;
  used: number;
  remaining: number;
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