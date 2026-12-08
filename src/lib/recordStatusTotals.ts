export type RecordStatusTotals = { approved: number; pending: number; rejected: number };

/** Display quantities for each status, without changing requests or entitlements. */
export function recordStatusTotals<T extends { status: string }>(
  records: readonly T[], quantity: (record: T) => number,
): RecordStatusTotals {
  return records.reduce((totals, record) => {
    if (record.status === 'approved' || record.status === 'pending' || record.status === 'rejected') {
      totals[record.status] += Number(quantity(record) || 0);
    }
    return totals;
  }, { approved: 0, pending: 0, rejected: 0 });
}

export const overtimeAddedDays = (type?: string | null) =>
  type === 'eid_first_day' || type === 'eid_first_day_adha_fitr' ? 2 : 1;