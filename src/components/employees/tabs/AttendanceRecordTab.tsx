import { useState, useMemo, useEffect } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { Employee } from '@/types/employee';
import { cn, formatDate } from '@/lib/utils';
import { Clock, LogIn, LogOut, Loader2 } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { classifyAttendance } from '@/lib/attendanceClassification';
import { fetchMonthlyAttendance } from '@/lib/monthlyAttendance';

interface AttendanceRecordTabProps {
  employee: Employee;
}

interface AttendanceLog {
  id: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  status: string;
  workHours: number;
  workMinutes: number;
  holidayNameAr?: string;
  holidayNameEn?: string;
}

const formatTime = (ts: string | null): string | null => {
  if (!ts) return null;
  try {
    const d = new Date(ts);
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  } catch { return null; }
};

export const AttendanceRecordTab = ({ employee }: AttendanceRecordTabProps) => {
  const { language, isRTL } = useLanguage();
  const ar = language === 'ar';
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];
  const firstOfMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const [dateFrom, setDateFrom] = useState(firstOfMonth);
  const [dateTo, setDateTo] = useState(todayStr);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [workDates, setWorkDates] = useState<Set<string>>(new Set());
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const fetchLogs = async () => {
      setLoading(true);
      setLoadError(false);
      try {
      const startDate = dateFrom;
      const endDate = dateTo;

      const [attendance, holRes] = await Promise.all([
        fetchMonthlyAttendance([employee.id], startDate, endDate),
        supabase
          .from('official_holidays')
          .select('id, name_ar, name_en, holiday_date, station_ids')
          .gte('holiday_date', startDate)
          .lte('holiday_date', endDate),
      ]);

      const attRes = { data: attendance.records };
      setWorkDates(attendance.workDays.get(employee.id) || new Set());

      const attLogs: AttendanceLog[] = (attRes.data || []).map(r => {
        const audit = classifyAttendance(r as any);
        return {
          id: r.id,
          date: r.date,
          checkIn: formatTime(r.check_in),
          checkOut: formatTime(r.check_out),
          status: audit.status,
          workHours: Math.floor(audit.totalMinutes / 60),
          workMinutes: audit.totalMinutes % 60,
        };
      });

      // Add official holidays for days where employee has no attendance record
      const stationId = (employee as any).stationId;
      const datesWithRecords = new Set(attLogs.map(l => l.date));
      const holidayLogs: AttendanceLog[] = (holRes.data || [])
        .filter((h: any) => !stationId || (h.station_ids || []).includes(stationId))
        .filter((h: any) => !datesWithRecords.has(h.holiday_date))
        .map((h: any) => ({
          id: `holiday-${h.id}`,
          date: h.holiday_date,
          checkIn: null,
          checkOut: null,
          status: 'official-holiday',
          workHours: 0,
          workMinutes: 0,
          holidayNameAr: h.name_ar,
          holidayNameEn: h.name_en,
        }));

      const combined = [...attLogs, ...holidayLogs].sort((a, b) => b.date.localeCompare(a.date));
      setLogs(combined);
      } catch (error) {
        console.error('Error fetching attendance:', error);
        setLogs([]);
        setWorkDates(new Set());
        setLoadError(true);
      }
      setLoading(false);
    };

    fetchLogs();
  }, [employee.id, dateFrom, dateTo]);

  const summary = useMemo(() => {
    const present = workDates.size;
    const late = logs.filter(l => l.status === 'late').length;
    return { present, late, absent: 0 };
  }, [logs, workDates]);

  return (
    <div className="p-6 space-y-6">
      {loadError && <p role="alert" className="text-destructive">{ar ? 'تعذر تحميل أيام العمل، يرجى المحاولة مجددًا.' : 'Unable to load work days. Please try again.'}</p>}
      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-xl border-2 border-green-200 bg-green-50 p-4 text-center">
          <p className="text-sm font-medium text-green-700 mb-1">{ar ? 'أيام الحضور' : 'Present Days'}</p>
          <p className="text-3xl font-bold text-green-600">{summary.present}</p>
        </div>
        <div className="rounded-xl border-2 border-yellow-200 bg-yellow-50 p-4 text-center">
          <p className="text-sm font-medium text-yellow-700 mb-1">{ar ? 'تأخير' : 'Late'}</p>
          <p className="text-3xl font-bold text-yellow-600">{summary.late}</p>
        </div>
        <div className="rounded-xl border-2 border-red-200 bg-red-50 p-4 text-center">
          <p className="text-sm font-medium text-red-700 mb-1">{ar ? 'غياب' : 'Absent'}</p>
          <p className="text-3xl font-bold text-red-600">{summary.absent}</p>
        </div>
      </div>

      {/* Filters */}
      <div className={cn("flex items-center gap-3 flex-wrap", isRTL && "flex-row-reverse")}>
        <div className="flex items-center gap-2">
          <label className="text-sm text-muted-foreground whitespace-nowrap">{ar ? 'من' : 'From'}</label>
          <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-[160px]" />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-muted-foreground whitespace-nowrap">{ar ? 'إلى' : 'To'}</label>
          <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-[160px]" />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl overflow-hidden border border-border/30">
        <Table>
          <TableHeader>
            <TableRow className="bg-primary text-primary-foreground">
              <TableHead className="text-primary-foreground">{ar ? 'التاريخ' : 'Date'}</TableHead>
              <TableHead className="text-primary-foreground">{ar ? 'وقت الحضور' : 'Check In'}</TableHead>
              <TableHead className="text-primary-foreground">{ar ? 'وقت الانصراف' : 'Check Out'}</TableHead>
              <TableHead className="text-primary-foreground">{ar ? 'ساعات العمل' : 'Work Hours'}</TableHead>
              <TableHead className="text-primary-foreground">{ar ? 'الحالة' : 'Status'}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8">
                  <Loader2 className="w-6 h-6 mx-auto animate-spin text-muted-foreground" />
                </TableCell>
              </TableRow>
            ) : logs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  <Clock className="w-8 h-8 mx-auto mb-2 opacity-30" />
                  {ar ? 'لا توجد سجلات حضور' : 'No attendance records'}
                </TableCell>
              </TableRow>
            ) : (
              logs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell>{formatDate(log.date)}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-1">
                      <LogIn className="w-3 h-3 text-green-500" />
                      {log.checkIn || '-'}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="flex items-center gap-1">
                      <LogOut className="w-3 h-3 text-red-500" />
                      {log.checkOut || '-'}
                    </span>
                  </TableCell>
                  <TableCell>
                    {(log.workHours > 0 || log.workMinutes > 0)
                      ? `${String(log.workHours).padStart(2, '0')}:${String(log.workMinutes).padStart(2, '0')}`
                      : '-'}
                  </TableCell>
                  <TableCell>
                    {log.status === 'official-holiday' ? (
                      <span className="px-2 py-1 rounded-md text-xs font-semibold bg-purple-100 text-purple-700 border border-purple-300">
                        {ar ? `إجازة رسمية: ${log.holidayNameAr || ''}` : `Official Holiday: ${log.holidayNameEn || ''}`}
                      </span>
                    ) : log.status === 'late' ? (
                      <span className="px-2 py-1 rounded-md text-xs font-semibold bg-yellow-100 text-yellow-700 border border-yellow-300">
                        {ar ? 'متأخر' : 'Late'}
                      </span>
                    ) : log.status === 'mission' ? (
                      <span className="px-2 py-1 rounded-md text-xs font-semibold bg-blue-100 text-blue-700 border border-blue-300">
                        {ar ? 'مأمورية' : 'Mission'}
                      </span>
                    ) : log.status === 'auto-closed' ? (
                      <span className="px-2 py-1 rounded-md text-xs font-semibold bg-orange-100 text-orange-700 border border-orange-300">
                        {ar ? 'إغلاق بدون ختم' : 'Closed without checkout'}
                      </span>
                    ) : (
                      <span className="px-2 py-1 rounded-md text-xs font-semibold bg-green-100 text-green-700 border border-green-300">
                        {ar ? 'في الموعد' : 'On Time'}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};
