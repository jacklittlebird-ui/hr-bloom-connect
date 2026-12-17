import { useState, useMemo, useEffect, useCallback } from 'react';
import { employeeLeaveBalances, pendingBalanceAmounts, permissionBalanceHours } from '@/lib/employeeLeaveBalances';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { recordStatusTotals, overtimeAddedDays as getAddedDays, type RecordStatusTotals } from '@/lib/recordStatusTotals';
import { Card, CardContent } from '@/components/ui/card';
import { calculateLeaveDays, isValidMarriageLeave, MARRIAGE_LEAVE_NOTICE_AR, MARRIAGE_LEAVE_NOTICE_EN } from '@/lib/leaveDays';
import { useLanguage } from '@/contexts/LanguageContext';
import { Employee } from '@/types/employee';
import { cn, formatDate } from '@/lib/utils';
import { CalendarDays, Clock, PlusCircle, Loader2, Pencil, Trash2, Palmtree, HeartPulse, Umbrella } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';

interface LeaveRecordTabProps {
  employee: Employee;
}

type SubTab = 'leaves' | 'permissions' | 'extraDays';
type RecordStatus = 'approved' | 'pending' | 'rejected';

interface LeaveRecord {
  id: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: RecordStatus;
}

interface PermissionRecord {
  id: string;
  permissionType: string;
  date: string;
  fromTime: string;
  toTime: string;
  durationHours: number;
  reason: string;
  status: RecordStatus;
}

interface OvertimeRecord {
  id: string;
  date: string;
  overtimeType?: string;
  reason: string;
  status: RecordStatus;
}

const statusConfig: Record<RecordStatus, { label: string; labelAr: string; bg: string; text: string; border: string }> = {
  approved: { label: 'Approved', labelAr: 'موافق عليه', bg: 'bg-green-100', text: 'text-green-700', border: 'border-green-300' },
  pending: { label: 'Pending', labelAr: 'قيد المراجعة', bg: 'bg-yellow-100', text: 'text-yellow-700', border: 'border-yellow-300' },
  rejected: { label: 'Rejected', labelAr: 'مرفوضة', bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-300' },
};

const StatusBadge = ({ status }: { status: RecordStatus }) => {
  const { language } = useLanguage();
  const config = statusConfig[status];
  return (
    <span className={cn('px-3 py-1 rounded-md text-xs font-semibold border', config.bg, config.text, config.border)}>
      {language === 'ar' ? config.labelAr : config.label}
    </span>
  );
};

const DeleteConfirmDialog = ({
  open, deleting, title, description, onClose, onConfirm,
}: {
  open: boolean;
  deleting: boolean;
  title: string;
  description: string;
  onClose: () => void;
  onConfirm: () => void;
}) => {
  const { isRTL, language } = useLanguage();
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !deleting && onClose()}>
      <AlertDialogContent dir={isRTL ? 'rtl' : 'ltr'}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>{language === 'ar' ? 'إلغاء' : 'Cancel'}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => { e.preventDefault(); onConfirm(); }}
            disabled={deleting}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : (language === 'ar' ? 'حذف' : 'Delete')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

const StatusSummaryCards = ({ 
  approved, pending, rejected, 
  approvedLabel, pendingLabel, rejectedLabel, unit
}: { 
  approved: number; pending: number; rejected: number;
  approvedLabel: string; pendingLabel: string; rejectedLabel: string; unit: string;
}) => {
  return (
    <div className="grid grid-cols-3 gap-4">
      <div className="rounded-xl border-2 border-yellow-200 bg-yellow-50 p-4 text-center">
        <p className="text-sm font-medium text-yellow-700 mb-1">{pendingLabel}</p>
        <p className="text-3xl font-bold text-yellow-600">{pending}</p>
        <p className="text-xs text-yellow-700">{unit}</p>
      </div>
      <div className="rounded-xl border-2 border-green-200 bg-green-50 p-4 text-center">
        <p className="text-sm font-medium text-green-700 mb-1">{approvedLabel}</p>
        <p className="text-3xl font-bold text-green-600">{approved}</p>
        <p className="text-xs text-green-700">{unit}</p>
      </div>
      <div className="rounded-xl border-2 border-red-200 bg-red-50 p-4 text-center">
        <p className="text-sm font-medium text-red-700 mb-1">{rejectedLabel}</p>
        <p className="text-3xl font-bold text-red-600">{rejected}</p>
        <p className="text-xs text-red-700">{unit}</p>
      </div>
    </div>
  );
};

const leaveTypeLabels: Record<string, { en: string; ar: string }> = {
  annual: { en: 'Annual Leave', ar: 'إجازة سنوية' },
  sick: { en: 'Sick Leave', ar: 'إجازة مرضية' },
  casual: { en: 'Casual Leave', ar: 'إجازة عارضة' },
  unpaid: { en: 'Unpaid Leave', ar: 'إجازة بدون راتب' },
  marriage: { en: 'Marriage Leave', ar: 'إجازة زواج' },
};

const permissionTypeLabels: Record<string, { en: string; ar: string }> = {
  early_leave: { en: 'Early Leave', ar: 'خروج مبكر' },
  late_arrival: { en: 'Late Arrival', ar: 'حضور متأخر' },
  personal: { en: 'Personal', ar: 'شخصي' },
  medical: { en: 'Medical', ar: 'طبي' },
  no_deduction: { en: 'No-Deduction Permission', ar: 'إذن بدون خصم' },
};

// NOTE: leave_balances is now opening-balance only (manual yearly input).
// Used / added days are computed live from leave_requests, permission_requests,
// and overtime_requests — never written back to leave_balances.
const recalcLeaveBalances = async (_employeeId: string) => {
  // No-op: kept for backward compatibility with call sites.
  return;
};

export const LeaveRecordTab = ({ employee }: LeaveRecordTabProps) => {
  const { t, isRTL, language } = useLanguage();
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('leaves');
  const [loading, setLoading] = useState(true);
  const [employeeLeaves, setEmployeeLeaves] = useState<LeaveRecord[]>([]);
  const [employeePermissions, setEmployeePermissions] = useState<PermissionRecord[]>([]);
  const [employeeOvertime, setEmployeeOvertime] = useState<OvertimeRecord[]>([]);

  // Opening balance only (manual yearly input). Used values are IGNORED here.
  const [dbBalance, setDbBalance] = useState<{
    annualTotal: number;
    sickTotal: number;
    casualTotal: number;
    permissionsTotal: number;
  } | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const employeeUuid = employee.id;
    const currentYear = new Date().getFullYear();

    try {
    const [leaveRows, permissionRows, overtimeRes, balanceRes] = await Promise.all([
      fetchAllPages((from, to) => supabase.from('leave_requests').select('*').eq('employee_id', employeeUuid).order('created_at', { ascending: false }).order('id').range(from, to)),
      fetchAllPages((from, to) => supabase.from('permission_requests').select('*').eq('employee_id', employeeUuid).order('created_at', { ascending: false }).order('id').range(from, to)),
      supabase.from('overtime_requests').select('*').eq('employee_id', employeeUuid).order('created_at', { ascending: false }),
      supabase.from('leave_balances').select('*').eq('employee_id', employeeUuid).eq('year', currentYear).maybeSingle(),
    ]);

    if (leaveRows) {
      setEmployeeLeaves(leaveRows.map(r => ({
        id: r.id, leaveType: r.leave_type, startDate: r.start_date, endDate: r.end_date,
        days: r.days, reason: r.reason || '', status: r.status as RecordStatus,
      })));
    }

    if (permissionRows) {
      setEmployeePermissions(permissionRows.map(r => ({
        id: r.id, permissionType: r.permission_type, date: r.date,
        fromTime: r.start_time, toTime: r.end_time, durationHours: r.hours || 0,
        reason: r.reason || '', status: r.status as RecordStatus,
      })));
    }

    if (overtimeRes.data) {
      setEmployeeOvertime(overtimeRes.data.map(r => ({
        id: r.id,
        date: r.date,
        overtimeType: r.overtime_type || 'regular',
        reason: r.reason || '',
        status: r.status as RecordStatus,
      })));
    }

    if (balanceRes.data) {
      setDbBalance({
        annualTotal: Number(balanceRes.data.annual_total ?? 21),
        sickTotal: Number(balanceRes.data.sick_total ?? 5),
        casualTotal: Number(balanceRes.data.casual_total ?? 2),
        permissionsTotal: Number(balanceRes.data.permissions_total ?? 12),
      });
    }

    } catch (error) {
      console.error('Error loading employee leave records:', error);
      toast.error('تعذر تحميل سجل الإجازات والأذونات كاملاً');
    } finally {
      setLoading(false);
    }
  }, [employee.id]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const currentYear = new Date().getFullYear();

  // Live computations from actual records (leave_transactions equivalent).
  const annualUsedLive = useMemo(() =>
    employeeLeaves
      .filter(r => r.status === 'approved' && r.leaveType === 'annual' && new Date(r.startDate).getFullYear() === currentYear)
      .reduce((s, r) => s + Number(r.days || 0), 0),
    [employeeLeaves, currentYear]
  );
  const casualUsedLive = useMemo(() =>
    employeeLeaves
      .filter(r => r.status === 'approved' && r.leaveType === 'casual' && new Date(r.startDate).getFullYear() === currentYear)
      .reduce((s, r) => s + Number(r.days || 0), 0),
    [employeeLeaves, currentYear]
  );
  const sickUsedLive = useMemo(() =>
    employeeLeaves
      .filter(r => r.status === 'approved' && r.leaveType === 'sick' && new Date(r.startDate).getFullYear() === currentYear)
      .reduce((s, r) => s + Number(r.days || 0), 0),
    [employeeLeaves, currentYear]
  );
  const permissionsUsedLive = useMemo(() =>
    employeePermissions
      .filter(r => r.status === 'approved' && r.permissionType !== 'no_deduction' && new Date(r.date).getFullYear() === currentYear)
      .reduce((s, r) => s + Number(r.durationHours || 0), 0),
    [employeePermissions, currentYear]
  );
  const overtimeAddedLive = useMemo(() =>
    employeeOvertime
      .filter(r => r.status === 'approved' && new Date(r.date).getFullYear() === currentYear)
      .reduce((s, r) => s + getAddedDays(r.overtimeType), 0),
    [employeeOvertime, currentYear]
  );

  const balances = employeeLeaveBalances(
    {
      annual: dbBalance?.annualTotal ?? employee.annualLeaveBalance ?? 21,
      sick: dbBalance?.sickTotal ?? 5,
      casual: dbBalance?.casualTotal ?? 0,
      permissions: dbBalance?.permissionsTotal ?? 12,
    },
    { annual: annualUsedLive, sick: sickUsedLive, casual: casualUsedLive, permissions: permissionsUsedLive },
    overtimeAddedLive,
  );

  const pendingBalances = useMemo(() => pendingBalanceAmounts(
    employeeLeaves.filter(r => new Date(r.startDate).getFullYear() === currentYear),
    employeePermissions.filter(r => new Date(r.date).getFullYear() === currentYear)
      .map(r => ({ ...r, hours: permissionBalanceHours(r.fromTime, r.toTime, r.durationHours) })),
  ), [employeeLeaves, employeePermissions, currentYear]);

  const permissionSummary = useMemo(() =>
    recordStatusTotals(employeePermissions, r => r.durationHours), [employeePermissions]);

  const overtimeSummary = useMemo(() =>
    recordStatusTotals(employeeOvertime.filter(r => new Date(r.date).getFullYear() === currentYear),
      r => getAddedDays(r.overtimeType)), [employeeOvertime, currentYear]);

  const subTabs = [
    { id: 'leaves' as SubTab, icon: CalendarDays, label: t('leaveRecord.leaves'), count: employeeLeaves.length },
    { id: 'permissions' as SubTab, icon: Clock, label: t('leaveRecord.permissions'), count: employeePermissions.length },
    { id: 'extraDays' as SubTab, icon: PlusCircle, label: t('leaveRecord.extraDays'), count: overtimeSummary.approved },
  ];

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[200px]">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" dir={isRTL ? 'rtl' : 'ltr'}>
        {([
          { key: 'annual', ar: 'سنوية', en: 'Annual', icon: Palmtree, tone: 'bg-primary/10 text-primary' },
          { key: 'sick', ar: 'مرضية', en: 'Sick', icon: HeartPulse, tone: 'bg-destructive/10 text-destructive' },
          { key: 'casual', ar: 'عارضة', en: 'Casual', icon: Umbrella, tone: 'bg-warning/10 text-warning' },
          { key: 'permissions', ar: 'الأذونات', en: 'Permissions', icon: Clock, tone: 'bg-success/10 text-success' },
        ] as const).map(({ key, ar, en, icon: Icon, tone }) => (
          <Card key={key} className="rounded-lg border-border shadow-sm min-w-0">
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center gap-3">
                <div className={cn('w-9 h-9 shrink-0 rounded-lg flex items-center justify-center', tone)}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-semibold text-lg whitespace-pre-wrap break-words">{language === 'ar' ? ar : en}</h3>
                <span className="text-xs text-muted-foreground ms-auto">{key === 'permissions' ? (language === 'ar' ? 'ساعة' : 'hours') : (language === 'ar' ? 'يوم' : 'days')}</span>
              </div>
              <dl className="grid grid-cols-3 gap-2 text-sm">
                {([
                  { field: 'total', ar: 'الإجمالي', en: 'Total', tone: 'text-muted-foreground' },
                  { field: 'used', ar: 'مستخدم', en: 'Used', tone: 'text-destructive' },
                  { field: 'remaining', ar: 'متبقي', en: 'Remaining', tone: 'text-success' },
                ] as const).map(metric => (
                  <div key={metric.field} className={cn('min-w-0 whitespace-pre-wrap break-words', metric.tone)}>
                    <dt>{language === 'ar' ? metric.ar : metric.en}</dt>
                    <dd className="text-xl font-bold tabular-nums">{balances[key][metric.field]}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-sm text-warning whitespace-pre-wrap break-words">
                {language === 'ar' ? 'قيد المراجعة' : 'Pending'}: <strong className="tabular-nums">{pendingBalances[key]}</strong>
              </p>
              {key === 'annual' && <p className="text-xs text-muted-foreground">{language === 'ar' ? `أيام العمل الإضافي: ${overtimeAddedLive}` : `Overtime days: ${overtimeAddedLive}`}</p>}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className={cn("flex items-center gap-2 justify-end", !isRTL && "justify-start")}>
        {subTabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button key={tab.id} onClick={() => setActiveSubTab(tab.id)}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-medium transition-all",
                isActive ? "bg-primary text-primary-foreground border-primary shadow-md"
                  : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:bg-muted/50",
                isRTL && "flex-row-reverse"
              )}>
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              <span className={cn("min-w-[22px] h-[22px] flex items-center justify-center rounded-full text-xs font-bold",
                isActive ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground"
              )}>{tab.count}</span>
            </button>
          );
        })}
      </div>

      {activeSubTab === 'leaves' && (
        <LeavesContent leaves={employeeLeaves} employeeId={employee.id} onRefresh={fetchData} />
      )}
      {activeSubTab === 'permissions' && (
        <PermissionsContent permissions={employeePermissions} summary={permissionSummary} employeeId={employee.id} onRefresh={fetchData} />
      )}
      {activeSubTab === 'extraDays' && (
        <OvertimeContent overtime={employeeOvertime} summary={overtimeSummary} employeeId={employee.id} onRefresh={fetchData} />
      )}
    </div>
  );
};

// ========== Leaves Sub-Tab ==========
const LeavesContent = ({ leaves, employeeId, onRefresh }: {
  leaves: LeaveRecord[];
  employeeId: string;
  onRefresh: () => void;
}) => {
  const { t, isRTL, language } = useLanguage();
  const [editData, setEditData] = useState<LeaveRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LeaveRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const visibleLeaves = useMemo(() => leaves.filter(r => leaveTypeFilter === 'all' || r.leaveType === leaveTypeFilter), [leaves, leaveTypeFilter]);
  const filteredSummary = useMemo(() => recordStatusTotals(visibleLeaves, r => r.days), [visibleLeaves]);

  const handleSave = async () => {
    if (!editData) return;
    if (editData.leaveType === 'marriage' && !isValidMarriageLeave(editData.startDate, editData.endDate)) {
      toast.error(language === 'ar' ? MARRIAGE_LEAVE_NOTICE_AR : MARRIAGE_LEAVE_NOTICE_EN);
      return;
    }
    setSaving(true);
    const { error } = await supabase.from('leave_requests').update({
      leave_type: editData.leaveType,
      start_date: editData.startDate,
      end_date: editData.endDate,
      days: editData.leaveType === 'marriage' ? calculateLeaveDays('marriage', editData.startDate, editData.endDate) : editData.days,
      reason: editData.reason,
      status: editData.status,
    }).eq('id', editData.id);

    if (error) {
      toast.error(language === 'ar' ? 'فشل التعديل' : 'Update failed');
    } else {
      await recalcLeaveBalances(employeeId);
      toast.success(language === 'ar' ? 'تم التعديل بنجاح' : 'Updated successfully');
      setEditData(null);
      onRefresh();
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from('leave_requests').delete().eq('id', deleteTarget.id);
    if (error) {
      toast.error(language === 'ar' ? 'فشل الحذف' : 'Delete failed');
    } else {
      await recalcLeaveBalances(employeeId);
      toast.success(language === 'ar' ? 'تم الحذف بنجاح' : 'Deleted successfully');
      setDeleteTarget(null);
      onRefresh();
    }
    setDeleting(false);
  };

  return (
    <div className="space-y-5">
      <Popover open={filterOpen} onOpenChange={setFilterOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" role="combobox" aria-label={language === 'ar' ? 'نوع الإجازة' : 'Leave type'} aria-expanded={filterOpen} className="w-72 max-w-full justify-between">
            {leaveTypeFilter === 'all' ? (language === 'ar' ? 'كل أنواع الإجازات' : 'All leave types') : leaveTypeLabels[leaveTypeFilter]?.[language === 'ar' ? 'ar' : 'en']}
            <ChevronsUpDown className="h-4 w-4 shrink-0" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 max-w-[90vw] p-0" align="start">
          <Command>
            <CommandInput placeholder={language === 'ar' ? 'نوع الإجازة' : 'Leave type'} />
            <CommandList><CommandEmpty>{language === 'ar' ? 'لا توجد نتائج' : 'No results'}</CommandEmpty><CommandGroup>
              {[['all', language === 'ar' ? 'كل أنواع الإجازات' : 'All leave types'], ...Object.entries(leaveTypeLabels).map(([key, label]) => [key, language === 'ar' ? label.ar : label.en])].map(([key, label]) => (
                <CommandItem key={key} value={label} onSelect={() => { setLeaveTypeFilter(key); setFilterOpen(false); }}>
                  <Check className={cn('me-2 h-4 w-4', leaveTypeFilter === key ? 'opacity-100' : 'opacity-0')} />{label}
                </CommandItem>
              ))}
            </CommandGroup></CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <StatusSummaryCards
        approved={filteredSummary.approved} pending={filteredSummary.pending} rejected={filteredSummary.rejected}
        unit={language === 'ar' ? 'يوم' : 'days'}
        approvedLabel={t('leaveRecord.approvedLeaves')} pendingLabel={t('leaveRecord.pendingLeaves')} rejectedLabel={t('leaveRecord.rejectedLeaves')}
      />
      <div className="rounded-xl overflow-hidden border border-border/30">
        <table className="w-full">
          <thead>
            <tr className="bg-purple-600 text-white">
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.leaveType')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.startDate')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.endDate')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.days')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.status')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.reason')}</th>
              <th className="px-4 py-3 w-20"></th>
            </tr>
          </thead>
          <tbody>
            {visibleLeaves.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">{language === 'ar' ? 'لا توجد إجازات مسجلة' : 'No leaves recorded'}</td></tr>
            ) : (
              visibleLeaves.map((record, idx) => {
                const typeLabel = leaveTypeLabels[record.leaveType];
                return (
                  <tr key={record.id} className={cn("border-b border-border/20", idx % 2 === 0 ? "bg-card" : "bg-muted/30")}>
                    <td className="px-4 py-3 text-sm text-foreground">{language === 'ar' ? typeLabel?.ar : typeLabel?.en}</td>
                    <td className="px-4 py-3 text-sm text-foreground">{formatDate(record.startDate)}</td>
                    <td className="px-4 py-3 text-sm text-foreground">{formatDate(record.endDate)}</td>
                    <td className="px-4 py-3 text-sm text-foreground font-medium">{record.days}</td>
                    <td className="px-4 py-3"><StatusBadge status={record.status} /></td>
                    <td className="px-4 py-3 text-sm text-foreground">{record.reason}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-primary" aria-label={language === 'ar' ? 'تعديل' : 'Edit'} onClick={() => setEditData({ ...record })}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" aria-label={language === 'ar' ? 'حذف' : 'Delete'} onClick={() => setDeleteTarget(record)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!editData} onOpenChange={(o) => !o && setEditData(null)}>
        <DialogContent className="sm:max-w-[480px]" dir={isRTL ? 'rtl' : 'ltr'}>
          <DialogHeader><DialogTitle>{language === 'ar' ? 'تعديل الإجازة' : 'Edit Leave'}</DialogTitle></DialogHeader>
          {editData && (
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'النوع' : 'Type'}</Label>
                <Select value={editData.leaveType} onValueChange={(v) => setEditData({ ...editData, leaveType: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="annual">{language === 'ar' ? 'سنوية' : 'Annual'}</SelectItem>
                    <SelectItem value="sick">{language === 'ar' ? 'مرضية' : 'Sick'}</SelectItem>
                    <SelectItem value="casual">{language === 'ar' ? 'عارضة' : 'Casual'}</SelectItem>
                    <SelectItem value="unpaid">{language === 'ar' ? 'بدون راتب' : 'Unpaid'}</SelectItem>
                    <SelectItem value="marriage">{language === 'ar' ? 'زواج' : 'Marriage'}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{language === 'ar' ? 'من تاريخ' : 'Start Date'}</Label>
                  <Input type="date" value={editData.startDate} onChange={(e) => setEditData({ ...editData, startDate: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>{language === 'ar' ? 'إلى تاريخ' : 'End Date'}</Label>
                  <Input type="date" value={editData.endDate} onChange={(e) => setEditData({ ...editData, endDate: e.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'عدد الأيام' : 'Days'}</Label>
                <Input type="number" step="0.5" min="0.5" readOnly={editData.leaveType === 'marriage'} value={editData.leaveType === 'marriage' ? calculateLeaveDays('marriage', editData.startDate, editData.endDate) : editData.days} onChange={(e) => setEditData({ ...editData, days: parseFloat(e.target.value) || 0 })} />
                {editData.leaveType === 'marriage' && <p role="status" className="text-sm text-primary whitespace-pre-wrap break-words">{language === 'ar' ? MARRIAGE_LEAVE_NOTICE_AR : MARRIAGE_LEAVE_NOTICE_EN}</p>}
              </div>
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'الحالة' : 'Status'}</Label>
                <Select value={editData.status} onValueChange={(v) => setEditData({ ...editData, status: v as RecordStatus })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">{language === 'ar' ? 'معلق' : 'Pending'}</SelectItem>
                    <SelectItem value="approved">{language === 'ar' ? 'معتمد' : 'Approved'}</SelectItem>
                    <SelectItem value="rejected">{language === 'ar' ? 'مرفوض' : 'Rejected'}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'السبب' : 'Reason'}</Label>
                <Input value={editData.reason} onChange={(e) => setEditData({ ...editData, reason: e.target.value })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditData(null)}>{language === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : (language === 'ar' ? 'حفظ' : 'Save')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={!!deleteTarget}
        deleting={deleting}
        title={language === 'ar' ? 'حذف الإجازة' : 'Delete Leave'}
        description={language === 'ar'
          ? `هل أنت متأكد من حذف الإجازة (${deleteTarget ? `${leaveTypeLabels[deleteTarget.leaveType]?.ar || deleteTarget.leaveType} — ${formatDate(deleteTarget.startDate)}` : ''})؟`
          : `Are you sure you want to delete this leave (${deleteTarget ? `${leaveTypeLabels[deleteTarget.leaveType]?.en || deleteTarget.leaveType} — ${formatDate(deleteTarget.startDate)}` : ''})?`}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};

// ========== Permissions Sub-Tab ==========
const PermissionsContent = ({ permissions, summary, employeeId, onRefresh }: { 
  permissions: PermissionRecord[];
  summary: RecordStatusTotals;
  employeeId: string;
  onRefresh: () => void;
}) => {
  const { t, isRTL, language } = useLanguage();
  const [editData, setEditData] = useState<PermissionRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PermissionRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleSave = async () => {
    if (!editData) return;
    setSaving(true);
    const { error } = await supabase.from('permission_requests').update({
      permission_type: editData.permissionType,
      date: editData.date,
      start_time: editData.fromTime,
      end_time: editData.toTime,
      hours: editData.durationHours,
      reason: editData.reason,
      status: editData.status,
    }).eq('id', editData.id);

    if (error) {
      toast.error(language === 'ar' ? 'فشل التعديل' : 'Update failed');
    } else {
      await recalcLeaveBalances(employeeId);
      toast.success(language === 'ar' ? 'تم التعديل بنجاح' : 'Updated successfully');
      setEditData(null);
      onRefresh();
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from('permission_requests').delete().eq('id', deleteTarget.id);
    if (error) {
      toast.error(language === 'ar' ? 'فشل الحذف' : 'Delete failed');
    } else {
      await recalcLeaveBalances(employeeId);
      toast.success(language === 'ar' ? 'تم الحذف بنجاح' : 'Deleted successfully');
      setDeleteTarget(null);
      onRefresh();
    }
    setDeleting(false);
  };

  return (
    <div className="space-y-5">
      <StatusSummaryCards
        approved={summary.approved} pending={summary.pending} rejected={summary.rejected}
        unit={language === 'ar' ? 'ساعة' : 'hours'}
        approvedLabel={t('leaveRecord.approvedLabel')} pendingLabel={t('leaveRecord.pendingLabel')} rejectedLabel={t('leaveRecord.rejectedLabel')}
      />

      <div className="rounded-xl overflow-hidden border border-border/30">
        <table className="w-full">
          <thead>
            <tr className="bg-purple-600 text-white">
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.permType')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.date')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.time')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.duration')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.status')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.reason')}</th>
              <th className="px-4 py-3 w-20"></th>
            </tr>
          </thead>
          <tbody>
            {permissions.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">{language === 'ar' ? 'لا توجد أذونات مسجلة' : 'No permissions recorded'}</td></tr>
            ) : (
              permissions.map((record, idx) => {
                const typeLabel = permissionTypeLabels[record.permissionType];
                return (
                  <tr key={record.id} className={cn("border-b border-border/20", idx % 2 === 0 ? "bg-card" : "bg-muted/30")}>
                    <td className="px-4 py-3 text-sm text-foreground">{language === 'ar' ? typeLabel?.ar : typeLabel?.en}</td>
                    <td className="px-4 py-3 text-sm text-foreground">{formatDate(record.date)}</td>
                    <td className="px-4 py-3 text-sm text-foreground">{record.fromTime} - {record.toTime}</td>
                    <td className="px-4 py-3 text-sm text-foreground">{record.durationHours} {language === 'ar' ? 'ساعة' : 'hrs'}</td>
                    <td className="px-4 py-3"><StatusBadge status={record.status} /></td>
                    <td className="px-4 py-3 text-sm text-foreground">{record.reason}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-primary" aria-label={language === 'ar' ? 'تعديل' : 'Edit'} onClick={() => setEditData({ ...record })}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" aria-label={language === 'ar' ? 'حذف' : 'Delete'} onClick={() => setDeleteTarget(record)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!editData} onOpenChange={(o) => !o && setEditData(null)}>
        <DialogContent className="sm:max-w-[480px]" dir={isRTL ? 'rtl' : 'ltr'}>
          <DialogHeader><DialogTitle>{language === 'ar' ? 'تعديل الإذن' : 'Edit Permission'}</DialogTitle></DialogHeader>
          {editData && (
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'النوع' : 'Type'}</Label>
                <Select value={editData.permissionType} onValueChange={(v) => setEditData({ ...editData, permissionType: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="early_leave">{language === 'ar' ? 'خروج مبكر' : 'Early Leave'}</SelectItem>
                    <SelectItem value="late_arrival">{language === 'ar' ? 'حضور متأخر' : 'Late Arrival'}</SelectItem>
                    <SelectItem value="personal">{language === 'ar' ? 'شخصي' : 'Personal'}</SelectItem>
                    <SelectItem value="medical">{language === 'ar' ? 'طبي' : 'Medical'}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'التاريخ' : 'Date'}</Label>
                <Input type="date" value={editData.date} onChange={(e) => setEditData({ ...editData, date: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{language === 'ar' ? 'من' : 'From'}</Label>
                  <Input type="time" value={editData.fromTime} onChange={(e) => setEditData({ ...editData, fromTime: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>{language === 'ar' ? 'إلى' : 'To'}</Label>
                  <Input type="time" value={editData.toTime} onChange={(e) => setEditData({ ...editData, toTime: e.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'عدد الساعات' : 'Hours'}</Label>
                <Input type="number" step="0.5" min="0" value={editData.durationHours} onChange={(e) => setEditData({ ...editData, durationHours: parseFloat(e.target.value) || 0 })} />
              </div>
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'الحالة' : 'Status'}</Label>
                <Select value={editData.status} onValueChange={(v) => setEditData({ ...editData, status: v as RecordStatus })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">{language === 'ar' ? 'معلق' : 'Pending'}</SelectItem>
                    <SelectItem value="approved">{language === 'ar' ? 'معتمد' : 'Approved'}</SelectItem>
                    <SelectItem value="rejected">{language === 'ar' ? 'مرفوض' : 'Rejected'}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'السبب' : 'Reason'}</Label>
                <Input value={editData.reason} onChange={(e) => setEditData({ ...editData, reason: e.target.value })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditData(null)}>{language === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : (language === 'ar' ? 'حفظ' : 'Save')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={!!deleteTarget}
        deleting={deleting}
        title={language === 'ar' ? 'حذف الإذن' : 'Delete Permission'}
        description={language === 'ar'
          ? `هل أنت متأكد من حذف الإذن (${deleteTarget ? `${permissionTypeLabels[deleteTarget.permissionType]?.ar || deleteTarget.permissionType} — ${formatDate(deleteTarget.date)}` : ''})؟`
          : `Are you sure you want to delete this permission (${deleteTarget ? `${permissionTypeLabels[deleteTarget.permissionType]?.en || deleteTarget.permissionType} — ${formatDate(deleteTarget.date)}` : ''})?`}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};

// ========== Overtime/Additions Sub-Tab ==========
const OvertimeContent = ({ overtime, summary, employeeId, onRefresh }: { 
  overtime: OvertimeRecord[];
  summary: RecordStatusTotals;
  employeeId: string;
  onRefresh: () => void;
}) => {
  const { t, isRTL, language } = useLanguage();
  const [editData, setEditData] = useState<OvertimeRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OvertimeRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleSave = async () => {
    if (!editData) return;
    setSaving(true);
    const { error } = await supabase.from('overtime_requests').update({
      date: editData.date,
      reason: editData.reason,
      status: editData.status,
      hours: 1, // each extra day = 1 day, stored as 1
    }).eq('id', editData.id);

    if (error) {
      toast.error(language === 'ar' ? 'فشل التعديل' : 'Update failed');
    } else {
      toast.success(language === 'ar' ? 'تم التعديل بنجاح' : 'Updated successfully');
      setEditData(null);
      onRefresh();
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from('overtime_requests').delete().eq('id', deleteTarget.id);
    if (error) {
      toast.error(language === 'ar' ? 'فشل الحذف' : 'Delete failed');
    } else {
      toast.success(language === 'ar' ? 'تم الحذف بنجاح' : 'Deleted successfully');
      setDeleteTarget(null);
      onRefresh();
    }
    setDeleting(false);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl p-4 text-center text-white font-semibold flex items-center justify-center gap-2"
        style={{ background: 'linear-gradient(135deg, #ec4899, #f97316)' }}>
        <PlusCircle className="w-5 h-5" />
        {t('leaveRecord.extraDaysCurrentYear')}
      </div>

      <StatusSummaryCards
        approved={summary.approved} pending={summary.pending} rejected={summary.rejected}
        unit={language === 'ar' ? 'يوم' : 'days'}
        approvedLabel={t('leaveRecord.approvedLabel')} pendingLabel={t('leaveRecord.pendingLabel')} rejectedLabel={t('leaveRecord.rejectedLabel')}
      />

      <div className="rounded-xl overflow-hidden border border-border/30">
        <table className="w-full">
          <thead>
            <tr className="bg-muted/80">
              <th className={cn("px-4 py-3 text-sm font-semibold text-foreground", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.date')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold text-foreground", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.reason')}</th>
              <th className={cn("px-4 py-3 text-sm font-semibold text-foreground", isRTL ? "text-right" : "text-left")}>{t('leaveRecord.status')}</th>
              <th className="px-4 py-3 w-20"></th>
            </tr>
          </thead>
          <tbody>
            {overtime.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">{language === 'ar' ? 'لا توجد إضافات مسجلة' : 'No overtime recorded'}</td></tr>
            ) : (
              overtime.map((record, idx) => (
                <tr key={record.id} className={cn("border-b border-border/20", idx % 2 === 0 ? "bg-card" : "bg-muted/30")}>
                  <td className="px-4 py-3 text-sm text-foreground">{formatDate(record.date)}</td>
                  <td className="px-4 py-3 text-sm text-foreground">{record.reason}</td>
                  <td className="px-4 py-3"><StatusBadge status={record.status} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-primary" aria-label={language === 'ar' ? 'تعديل' : 'Edit'} onClick={() => setEditData({ ...record })}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" aria-label={language === 'ar' ? 'حذف' : 'Delete'} onClick={() => setDeleteTarget(record)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!editData} onOpenChange={(o) => !o && setEditData(null)}>
        <DialogContent className="sm:max-w-[400px]" dir={isRTL ? 'rtl' : 'ltr'}>
          <DialogHeader><DialogTitle>{language === 'ar' ? 'تعديل يوم إضافي' : 'Edit Extra Day'}</DialogTitle></DialogHeader>
          {editData && (
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'التاريخ' : 'Date'}</Label>
                <Input type="date" value={editData.date} onChange={(e) => setEditData({ ...editData, date: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'الحالة' : 'Status'}</Label>
                <Select value={editData.status} onValueChange={(v) => setEditData({ ...editData, status: v as RecordStatus })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">{language === 'ar' ? 'معلق' : 'Pending'}</SelectItem>
                    <SelectItem value="approved">{language === 'ar' ? 'معتمد' : 'Approved'}</SelectItem>
                    <SelectItem value="rejected">{language === 'ar' ? 'مرفوض' : 'Rejected'}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{language === 'ar' ? 'السبب' : 'Reason'}</Label>
                <Input value={editData.reason} onChange={(e) => setEditData({ ...editData, reason: e.target.value })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditData(null)}>{language === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : (language === 'ar' ? 'حفظ' : 'Save')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={!!deleteTarget}
        deleting={deleting}
        title={language === 'ar' ? 'حذف اليوم الإضافي' : 'Delete Extra Day'}
        description={language === 'ar'
          ? `هل أنت متأكد من حذف اليوم الإضافي بتاريخ ${deleteTarget ? formatDate(deleteTarget.date) : ''}؟`
          : `Are you sure you want to delete the extra day on ${deleteTarget ? formatDate(deleteTarget.date) : ''}?`}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
};
