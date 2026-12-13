import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { writeXlsxRtl } from '@/lib/xlsxRtl';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { Employee } from '@/types/employee';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { getCairoDateString } from '@/lib/cairoDate';
import { fetchRosterWorkDays } from '@/lib/fetchRosterAttendance';
import { compareRoster, rosterPeriod, calendarMonthPeriod, rosterCode, rosterTotals, currentRosterMonth, expandRange, isBalanceLeave, ROSTER_CODES, RosterCode, DayFlags } from '@/lib/roster';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Download, Loader2, Printer, CalendarRange } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';

interface Props {
  employees: Employee[];
  /** Optional station picker values (admin view). */
  stations?: string[];
}

const CODE_CLASS: Record<string, string> = {
  W: 'bg-primary/15 text-primary',
  H: 'bg-warning/20 text-warning-foreground',
  HB: 'bg-warning text-warning-foreground',
  M: 'bg-accent text-accent-foreground',
  P: 'bg-destructive text-destructive-foreground',
  X: 'bg-destructive/15 text-destructive',
};

const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

export function RosterGrid({ employees, stations }: Props) {
  const { language, isRTL } = useLanguage();
  const ar = language === 'ar';
  const today = getCairoDateString();
  const [month, setMonth] = useState(currentRosterMonth(today));
  const [station, setStation] = useState<string>(stations?.[0] || '');
  const [depts_, setDepts] = useState<string[]>([]);
  const [calendarView, setCalendarView] = useState(false);
  const [search, setSearch] = useState('');
  const [flags, setFlags] = useState<Record<string, Record<string, DayFlags>>>({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => { if (stations && !stations.includes(station)) setStation(stations[0] || ''); }, [stations, station]);

  const period = useMemo(() => (calendarView ? calendarMonthPeriod(month) : rosterPeriod(month)), [month, calendarView]);
  const scoped = useMemo(() => stations ? employees.filter(e => e.stationLocation === station) : employees, [employees, stations, station]);
  const idsKey = scoped.map(e => e.id).join(',');
  const ids = useMemo(() => (idsKey ? idsKey.split(',') : []), [idsKey]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!ids.length) { setFlags({}); return; }
      setLoading(true);
      setLoadError(false);
      const map: Record<string, Record<string, DayFlags>> = {};
      const set = (emp: string, day: string, k: keyof DayFlags) => { ((map[emp] ||= {})[day] ||= {})[k] = true; };
      try {
        for (const part of chunk(ids, 200)) {
          const [att, lv, ms, penalties] = await Promise.all([
            fetchRosterWorkDays(part, period.start, period.end),
            fetchAllPages<any>((f, t) => supabase.from('leave_requests').select('id,employee_id,start_date,end_date,status,reason').in('employee_id', part).lte('start_date', period.end).gte('end_date', period.start).neq('status', 'rejected').order('id').range(f, t)),
            fetchAllPages<any>((f, t) => supabase.from('missions').select('id,employee_id,date,start_date,end_date,status').in('employee_id', part).neq('status', 'rejected').order('id').range(f, t)),
            fetchAllPages<any>((f, t) => supabase.from('violations').select('id,employee_id,date,status').in('employee_id', part).eq('type', 'absence').neq('status', 'rejected').gte('date', period.start).lte('date', period.end).order('id').range(f, t)),
          ]);
          att.forEach((days, employee) => days.forEach(day => set(employee, day, 'attended')));
          lv.forEach(r => expandRange(r.start_date, r.end_date, period.start, period.end).forEach(d => set(r.employee_id, d, isBalanceLeave(r.reason) ? 'balanceLeave' : 'leave')));
          ms.forEach(r => {
            const from = r.start_date || r.date; if (!from) return;
            expandRange(from, r.end_date || r.date, period.start, period.end).forEach(d => set(r.employee_id, d, 'mission'));
          });
          penalties.forEach(r => set(r.employee_id, r.date, 'penalty'));
        }
        if (!cancelled) setFlags(map);
      } catch {
        if (!cancelled) { setFlags({}); setLoadError(true); }
      } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [ids, period]);

  const [allowanceIds, setAllowanceIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    let cancelled = false;
    if (!ids.length) { setAllowanceIds(new Set()); return; }
    (async () => {
      const out = new Set<string>();
      for (const part of chunk(ids, 200)) {
        const { data } = await supabase.rpc('roster_allowance_employee_ids', { p_ids: part });
        (data as any[] || []).forEach((r: any) => out.add(typeof r === 'string' ? r : r.roster_allowance_employee_ids));
      }
      if (!cancelled) setAllowanceIds(out);
    })();
    return () => { cancelled = true; };
  }, [ids]);

  const depts = useMemo(() => Array.from(new Set(scoped.map(e => e.department).filter(Boolean))).sort(), [scoped]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scoped
      .filter(e => !depts_.length || depts_.includes(e.department))
      .filter(e => !q || [e.nameAr, e.nameEn, e.employeeId].some(v => (v || '').toLowerCase().includes(q)))
      .filter(e => e.status === 'active')
      .sort((a, b) => compareRoster({ ...a, hasRosterAllowance: allowanceIds.has(a.id) }, { ...b, hasRosterAllowance: allowanceIds.has(b.id) }))
      .map(e => {
        const codes: RosterCode[] = period.days.map(d => rosterCode(flags[e.id]?.[d], d, today));
        return { e, codes, totals: rosterTotals(codes) };
      });
  }, [scoped, depts_, search, flags, period, today, allowanceIds]);

  const dayTotals = useMemo(() => period.days.map((_, i) => rosterTotals(rows.map(r => r.codes[i]))), [rows, period]);
  const grand = useMemo(() => rows.reduce((a, r) => ({ W: a.W + r.totals.W, H: a.H + r.totals.H, HB: a.HB + r.totals.HB, M: a.M + r.totals.M, P: a.P + r.totals.P, X: a.X + r.totals.X }), { W: 0, H: 0, HB: 0, M: 0, P: 0, X: 0 }), [rows]);

  const months = useMemo(() => {
    const base = currentRosterMonth(today);
    const [y, m] = base.split('-').map(Number);
    return Array.from({ length: 13 }, (_, i) => new Date(Date.UTC(y, m - 1 - i + 1, 1)).toISOString().slice(0, 7));
  }, [today]);

  const dd = (d: string) => d.slice(8, 10);
  const name = (e: Employee) => (ar ? e.nameAr : e.nameEn) || e.nameAr || e.nameEn;

  const exportExcel = () => {
    const header = [ar ? 'الكود' : 'Code', ar ? 'الاسم' : 'Name', ar ? 'المسمى' : 'Title', ...period.days.map(d => `${dd(d)}/${d.slice(5, 7)}`), ...ROSTER_CODES];
    const data = rows.map(r => [r.e.employeeId, name(r.e), r.e.jobTitleAr || r.e.jobTitle, ...r.codes, ...ROSTER_CODES.map(c => r.totals[c])]);
    const ws = XLSX.utils.aoa_to_sheet([header, ...data, ['', ar ? 'المجموع' : 'Total', '', ...dayTotals.map(t => ROSTER_CODES.map(c => `${c}${t[c]}`).join(' ')), ...ROSTER_CODES.map(c => grand[c])]]);
    if (isRTL) ws['!views'] = [{ RTL: true } as any];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Roster');
    void writeXlsxRtl(wb, `Roster-${station || 'station'}-${month}${calendarView ? '-monthly' : ''}.xlsx`);
  };

  return (
    <Card dir={isRTL ? 'rtl' : 'ltr'} className="print:shadow-none">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><CalendarRange className="h-5 w-5 text-primary" />Roster</CardTitle>
        <p className="text-sm text-muted-foreground">
          {ar ? `الفترة من ${period.start.split('-').reverse().join('/')} إلى ${period.end.split('-').reverse().join('/')}` : `Period ${period.start.split('-').reverse().join('/')} → ${period.end.split('-').reverse().join('/')}`}
        </p>
        <div className="flex flex-wrap gap-2 pt-2 print:hidden">
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>{months.map(m => <SelectItem key={m} value={m}>{m.split('-').reverse().join('/')}</SelectItem>)}</SelectContent>
          </Select>
          {stations && (
            <Select value={station} onValueChange={setStation}>
              <SelectTrigger className="w-48"><SelectValue placeholder={ar ? 'المحطة' : 'Station'} /></SelectTrigger>
              <SelectContent>{stations.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          )}
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={cn('w-48 justify-between', depts_.length > 0 && 'border-primary')}>
                <span className="truncate">{depts_.length === 0 ? (ar ? 'كل الأقسام' : 'All departments') : depts_.length === 1 ? depts_[0] : (ar ? `${depts_.length} أقسام` : `${depts_.length} departments`)}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 max-w-[90vw] p-2" align={isRTL ? 'end' : 'start'}>
              <div className="flex items-center justify-between pb-2 border-b mb-1">
                <span className="text-xs text-muted-foreground">{ar ? 'الأقسام' : 'Departments'}</span>
                {depts_.length > 0 && <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => setDepts([])}>{ar ? 'مسح' : 'Clear'}</Button>}
              </div>
              <div className="max-h-72 overflow-y-auto">
                {depts.map(d => (
                  <label key={d} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm cursor-pointer hover:bg-muted">
                    <Checkbox checked={depts_.includes(d)} onCheckedChange={() => setDepts(l => l.includes(d) ? l.filter(x => x !== d) : [...l, d])} />
                    <span className="whitespace-pre-wrap break-words">{d}</span>
                  </label>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <Button variant={calendarView ? 'default' : 'outline'} className="gap-2" onClick={() => setCalendarView(v => !v)}>
            <CalendarRange className="h-4 w-4" />{calendarView ? (ar ? 'عرض الروستر العادي' : 'Standard roster') : (ar ? 'عرض شهري' : 'Monthly view')}
          </Button>
          <Input className="w-56" value={search} onChange={e => setSearch(e.target.value)} placeholder={ar ? 'بحث بالاسم أو الكود' : 'Search name or code'} />
          <Button variant="outline" className="gap-2" onClick={exportExcel} disabled={!rows.length || loading || loadError}><Download className="h-4 w-4" />Excel</Button>
          <Button variant="outline" className="gap-2" onClick={() => window.print()} disabled={loading || loadError}><Printer className="h-4 w-4" />{ar ? 'طباعة' : 'Print'}</Button>
        </div>
        <div className="flex flex-wrap gap-3 text-xs pt-2">
          {ROSTER_CODES.map(c => (
            <span key={c} className="flex items-center gap-1">
              <span className={cn('inline-flex min-w-6 h-6 px-1 items-center justify-center rounded font-bold', CODE_CLASS[c])}>{c}</span>
              {{ W: ar ? 'حضور' : 'Worked', H: ar ? 'إجازة' : 'Leave', HB: ar ? 'إجازة من الرصيد' : 'Balance leave', M: ar ? 'مأمورية' : 'Mission', P: ar ? 'مخالفة غياب' : 'Absence penalty', X: ar ? 'لا شيء' : 'None' }[c]}: <b>{grand[c]}</b>
            </span>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center p-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : loadError ? (
          <p role="alert" className="text-center text-destructive p-8">{ar ? 'تعذر تحميل الروستر كاملاً. يرجى إعادة المحاولة.' : 'The complete roster could not be loaded. Please try again.'}</p>
        ) : !rows.length ? (
          <p className="text-center text-muted-foreground p-8">{ar ? 'لا يوجد موظفون' : 'No employees'}</p>
        ) : (
          <div className="overflow-auto max-h-[70vh] border rounded">
            <table className="text-xs border-collapse w-max">
              <thead className="sticky top-0 bg-muted z-10">
                <tr>
                  <th className="p-1 border sticky start-0 bg-muted min-w-[70px]">{ar ? 'الكود' : 'Code'}</th>
                  <th className="p-1 border min-w-[160px]">{ar ? 'الاسم' : 'Name'}</th>
                  {period.days.map(d => <th key={d} className="p-1 border w-7">{dd(d)}</th>)}
                  {ROSTER_CODES.map(c => <th key={c} className="p-1 border w-8">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.e.id}>
                    <td className="p-1 border sticky start-0 bg-background">{r.e.employeeId}</td>
                    <td className="p-1 border whitespace-pre-wrap break-words">{name(r.e)}</td>
                    {r.codes.map((c, i) => <td key={i} className={cn('p-1 border text-center font-bold', c && CODE_CLASS[c])}>{c}</td>)}
                    {ROSTER_CODES.map(c => <td key={c} className="p-1 border text-center font-bold">{r.totals[c]}</td>)}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-muted font-bold">
                {ROSTER_CODES.map(c => (
                  <tr key={c}>
                    <td className="p-1 border sticky start-0 bg-muted">{c}</td>
                    <td className="p-1 border">{ar ? 'المجموع' : 'Total'}</td>
                    {dayTotals.map((t, i) => <td key={i} className="p-1 border text-center">{t[c]}</td>)}
                    <td colSpan={ROSTER_CODES.length} className="p-1 border text-center">{grand[c]}</td>
                  </tr>
                ))}
              </tfoot>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
