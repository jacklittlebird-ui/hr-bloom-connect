// Shared labels/tones for showing a leave request's TYPE and its APPROVAL STATUS
// as two clearly separate values (used by the attendance reports and their exports).

export const LEAVE_TYPE_LABEL_AR: Record<string, string> = {
  annual: 'سنوية',
  sick: 'مرضية',
  casual: 'عارضة',
  unpaid: 'بدون أجر',
  marriage: 'زواج',
};

export const LEAVE_TYPE_LABEL_EN: Record<string, string> = {
  annual: 'Annual',
  sick: 'Sick',
  casual: 'Casual',
  unpaid: 'Unpaid',
  marriage: 'Marriage',
};

export const leaveTypeLabel = (type: string | null | undefined, ar: boolean): string => {
  const key = String(type || '');
  if (!key) return '';
  return (ar ? LEAVE_TYPE_LABEL_AR[key] : LEAVE_TYPE_LABEL_EN[key]) || key;
};

const STATUS_AR: Record<string, string> = {
  approved: 'معتمدة',
  pending: 'لم تُعتمد',
  rejected: 'مرفوضة',
};

const STATUS_EN: Record<string, string> = {
  approved: 'Approved',
  pending: 'Not approved',
  rejected: 'Rejected',
};

export const leaveStatusLabel = (status: string | null | undefined, ar: boolean): string => {
  const key = String(status || '').toLowerCase();
  if (!key) return ar ? 'غير محدد' : 'Unknown';
  return (ar ? STATUS_AR[key] : STATUS_EN[key]) || key;
};

// Tailwind classes for the approval-status badge (approved = green, pending = amber, rejected = red).
export const leaveStatusTone = (status: string | null | undefined): string => {
  const key = String(status || '').toLowerCase();
  if (key === 'approved') return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (key === 'rejected') return 'bg-red-100 text-red-800 border-red-300';
  return 'bg-amber-100 text-amber-800 border-amber-300';
};

// Number of leave days falling inside the reported range (inclusive on both ends).
// Dates are plain YYYY-MM-DD strings, so lexicographic clamping is safe.
export const leaveDaysInRange = (
  start: string,
  end: string,
  rangeStart: string,
  rangeEnd: string,
): number => {
  const s = new Date(`${start > rangeStart ? start : rangeStart}T00:00:00`);
  const e = new Date(`${end < rangeEnd ? end : rangeEnd}T00:00:00`);
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e.getTime() < s.getTime()) return 0;
  return Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
};
