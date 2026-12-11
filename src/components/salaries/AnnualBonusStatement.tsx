import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { Download, Search, Check, ChevronsUpDown } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PaginationControls } from '@/components/ui/pagination-controls';
import { usePagination } from '@/hooks/usePagination';
import { writeXlsxRtl } from '@/lib/xlsxRtl';
import { fetchAnnualBonusStatement, statementTotals, type StatementRow } from '@/lib/annualBonusStatement';

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cell = (n: number | undefined | null) => (n ? money(n) : '—');
const pct = (n: number | null) => (n === null ? '—' : `${n.toFixed(2)}%`);
const QUARTERS_AR = ['الأول', 'الثاني', 'الثالث', 'الرابع'];

export const AnnualBonusStatement = () => {
  const { language, isRTL } = useLanguage();
  const ar = language === 'ar';
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, i) => String(thisYear - i));
  const [params, setParams] = useSearchParams();
  const year = params.get('bonusYear') || String(thisYear);
  const search = params.get('bonusSearch') || '';
  const station = params.get('bonusStation') || 'all';
  const department = params.get('bonusDepartment') || 'all';
  const setFilter = (key: string, value: string) => setParams(prev => {
    const next = new URLSearchParams(prev);
    next.set(key, value);
    next.delete('bonusPage');
    return next;
  }, { replace: true });
  const setYear = (v: string) => setFilter('bonusYear', v);
  const setSearch = (v: string) => setFilter('bonusSearch', v);
  const setStation = (v: string) => setFilter('bonusStation', v);
  const setDepartment = (v: string) => setFilter('bonusDepartment', v);


  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['annual-bonus-statement', year],
    queryFn: () => fetchAnnualBonusStatement(year),
  });

  const name = (r?: { name_ar: string | null; name_en: string | null } | null) =>
    (r ? (ar ? r.name_ar || r.name_en : r.name_en || r.name_ar) : null) || '—';
  const stationMap = useMemo(() => new Map((data?.stations ?? []).map(s => [s.id, s])), [data]);
  const departmentMap = useMemo(() => new Map((data?.departments ?? []).map(d => [d.id, d])), [data]);

  const info = (r: StatementRow) => {
    const e = data?.employees[r.employeeId];
    const stationId = r.stationId ?? e?.station_id ?? null;
    const departmentId = r.departmentId ?? e?.department_id ?? null;
    return {
      code: e?.employee_code ?? '—',
      name: name(e),
      job: (ar ? e?.job_title_ar || e?.job_title_en : e?.job_title_en || e?.job_title_ar) || '—',
      stationId, departmentId,
      station: name(stationId ? stationMap.get(stationId) : null),
      department: name(departmentId ? departmentMap.get(departmentId) : null),
    };
  };

  const rows = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.statement.rows
      .map(r => ({ r, i: info(r) }))
      .filter(({ i }) =>
        (station === 'all' || i.stationId === station)
        && (department === 'all' || i.departmentId === department)
        && (!q || i.name.toLowerCase().includes(q) || String(i.code).toLowerCase().includes(q)))
      .sort((a, b) => String(a.i.code).localeCompare(String(b.i.code), 'en', { numeric: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, search, station, department, ar]);

  const totals = useMemo(() => statementTotals(rows.map(x => x.r)), [rows]);
  const { paginatedItems, currentPage, totalPages, totalItems, startIndex, endIndex, setCurrentPage } = usePagination(rows, 30);

  const periodicNumbers = data?.statement.periodicNumbers ?? [];
  const performanceQuarters = data?.statement.performanceQuarters ?? [];
  const periodicLabel = (n: number) => (ar ? `مكافأة دورية ${n}` : `Periodic bonus ${n}`);
  const estimatedQuarters = data?.statement.estimatedQuarters ?? [];
  const performanceLabel = (q: number) => (ar ? `تقييم الربع ${QUARTERS_AR[q - 1] ?? q}` : `Evaluation Q${q}`)
    + (estimatedQuarters.includes(q) ? (ar ? ' (تقديري)' : ' (estimated)') : '');
  const L = {
    code: ar ? 'الكود' : 'Code', name: ar ? 'الاسم' : 'Name', station: ar ? 'المحطة' : 'Station',
    department: ar ? 'القسم' : 'Department', job: ar ? 'الوظيفة' : 'Job title',
    nonRecurring: ar ? 'مكافآت غير دورية' : 'Non-recurring', payroll: ar ? 'مكافآت الرواتب الشهرية' : 'Monthly payroll bonuses',
    total: ar ? 'إجمالي المكافآت' : 'Total bonuses', profileGross: ar ? 'إجمالي الراتب والبدلات' : 'Salary and allowances gross',
    roster: ar ? 'بدل الروستر' : 'Roster allowance', reference: ar ? 'الراتب المنسوب إليه' : 'Reference salary',
    percent: ar ? 'النسبة للراتب' : '% of salary', grand: ar ? 'الإجمالي' : 'Total',
  };

  const exportExcel = () => {
    const header = [L.code, L.name, L.station, L.department, L.job,
      ...periodicNumbers.map(periodicLabel), ...performanceQuarters.map(performanceLabel),
      L.nonRecurring, L.payroll, L.total, L.reference, L.percent];
    const body = rows.map(({ r, i }) => [i.code, i.name, i.station, i.department, i.job,
      ...periodicNumbers.map(n => r.periodic[n] ?? 0), ...performanceQuarters.map(q => r.performance[q] ?? 0),
      r.nonRecurring, r.payrollBonus, r.total, r.referenceSalary ?? '',
      r.percent === null ? '' : Number(r.percent.toFixed(2))]);
    const footer = [L.grand, '', '', '', '',
      ...periodicNumbers.map(n => totals.periodic[n] ?? 0), ...performanceQuarters.map(q => totals.performance[q] ?? 0),
      totals.nonRecurring, totals.payrollBonus, totals.total, totals.referenceSalary,
      totals.percent === null ? '' : Number(totals.percent.toFixed(2))];
    const ws = XLSX.utils.aoa_to_sheet([header, ...body, footer]);
    ws['!cols'] = header.map((_, i) => ({ wch: i === 1 ? 32 : 18 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, year);
    void writeXlsxRtl(wb, `annual_bonus_statement_${year}.xlsx`);
  };

  const filterSelect = (value: string, onChange: (v: string) => void, all: string, items: { id: string; name_ar: string | null; name_en: string | null }[], label: string) => (
    <StatementPicker value={value} onChange={onChange} label={label} searchLabel={ar ? 'بحث...' : 'Search...'}
      options={[{ value: 'all', label: all }, ...items.map(s => ({ value: s.id, label: name(s) }))]} />
  );

  return (
    <div className="space-y-4" dir={isRTL ? 'rtl' : 'ltr'}>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">{ar ? 'بيان المكافآت السنوية' : 'Annual Bonus Statement'}</CardTitle>
          <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words">
            {ar
              ? 'كل المكافآت التي حصل عليها الموظف خلال السنة عدا العيديات. النسبة = إجمالي المكافآت ÷ (إجمالي الموظفين ← الراتب والبدلات لسنة البيان + بدل الروستر لموظفي شرم الشيخ).'
              : 'Every bonus an employee received in the year, excluding Eid grants. % = total bonuses ÷ (gross salary from Employees → Salary and allowances for the selected year + roster allowance for eligible Sharm El Sheikh staff).'}
          </p>
          {estimatedQuarters.length > 0 && (
            <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words">
              {ar
                ? 'الأعمدة «تقديري» لم تُحفظ مكافأتها بعد: المبلغ = نسبة المكافأة في تقييم الأداء × الراتب المنسوب إليه، ويُستبدل بالمبلغ المحفوظ عند حفظ مكافأة الربع.'
                : 'Columns marked "estimated" have no saved bonus yet: amount = evaluation bonus % × reference salary, replaced by the saved amount once the quarter bonus is saved.'}
            </p>
          )}
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row flex-wrap gap-2">
          <StatementPicker value={year} onChange={setYear} label={ar ? 'السنة' : 'Year'}
            searchLabel={ar ? 'بحث...' : 'Search...'} options={years.map(y => ({ value: y, label: y }))} />
          {filterSelect(station, setStation, ar ? 'كل المحطات' : 'All stations', data?.stations ?? [], L.station)}
          {filterSelect(department, setDepartment, ar ? 'كل الأقسام' : 'All departments', data?.departments ?? [], L.department)}
          <div className="relative flex-1 min-w-[12rem]">
            <Search className="absolute top-1/2 -translate-y-1/2 start-3 w-4 h-4 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)} className="ps-9"
              placeholder={ar ? 'بحث بالاسم أو الكود' : 'Search by name or code'} />
          </div>
          <Button variant="outline" onClick={exportExcel} disabled={!rows.length}>
            <Download className="w-4 h-4 me-2" />{ar ? 'تصدير Excel' : 'Export Excel'}
          </Button>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-64 w-full" /></div>
      ) : isError ? (
        <Card><CardContent className="py-8 text-center space-y-3">
          <p className="text-destructive">{ar ? 'تعذر تحميل بيان المكافآت.' : 'Could not load the bonus statement.'}</p>
          <Button variant="outline" onClick={() => refetch()}>{ar ? 'إعادة المحاولة' : 'Retry'}</Button>
        </CardContent></Card>
      ) : !rows.length ? (
        <Card><CardContent className="py-10 text-center text-muted-foreground">
          {ar ? 'لا توجد مكافآت مطابقة في هذه السنة.' : 'No matching bonuses in this year.'}
        </CardContent></Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: ar ? 'عدد الموظفين' : 'Employees', value: rows.length.toLocaleString('en-US') },
              { label: L.total, value: money(totals.total) },
              { label: ar ? 'نسبة الإجمالي للرواتب' : 'Total % of salaries', value: pct(totals.percent) },
            ].map(c => (
              <Card key={c.label}><CardContent className="p-4">
                <p className="text-sm text-muted-foreground">{c.label}</p>
                <p className="text-2xl font-bold mt-1" dir="ltr" style={{ textAlign: isRTL ? 'right' : 'left' }}>{c.value}</p>
              </CardContent></Card>
            ))}
          </div>

          {/* Desktop table */}
          <Card className="hidden md:block">
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {[L.code, L.name, L.station, L.department, L.job,
                      ...periodicNumbers.map(periodicLabel), ...performanceQuarters.map(performanceLabel),
                      L.nonRecurring, L.payroll, L.total, L.reference, L.percent].map(h => (
                      <TableHead key={h} className="whitespace-nowrap text-start">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedItems.map(({ r, i }) => (
                    <TableRow key={r.employeeId}>
                      <TableCell className="whitespace-nowrap">{i.code}</TableCell>
                      <TableCell className="min-w-[12rem] whitespace-pre-wrap break-words font-medium">{i.name}</TableCell>
                      <TableCell className="whitespace-nowrap">{i.station}</TableCell>
                      <TableCell className="whitespace-nowrap">{i.department}</TableCell>
                      <TableCell className="min-w-[10rem] whitespace-pre-wrap break-words">{i.job}</TableCell>
                      {periodicNumbers.map(n => <TableCell key={`p${n}`} className="whitespace-nowrap">{cell(r.periodic[n])}</TableCell>)}
                      {performanceQuarters.map(q => <TableCell key={`q${q}`} className="whitespace-nowrap">{cell(r.performance[q])}</TableCell>)}
                      <TableCell className="whitespace-nowrap">{cell(r.nonRecurring)}</TableCell>
                      <TableCell className="whitespace-nowrap">{cell(r.payrollBonus)}</TableCell>
                      <TableCell className="whitespace-nowrap font-bold">{money(r.total)}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {r.referenceSalary === null ? '—' : money(r.referenceSalary)}
                        {r.rosterAllowance > 0 && r.profileGross !== null && (
                          <span className="block text-xs text-muted-foreground">
                            {money(r.profileGross)} + {money(r.rosterAllowance)} {ar ? 'روستر' : 'roster'}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-bold text-primary">{pct(r.percent)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={5} className="font-bold">{L.grand}</TableCell>
                    {periodicNumbers.map(n => <TableCell key={`tp${n}`} className="whitespace-nowrap font-bold">{cell(totals.periodic[n])}</TableCell>)}
                    {performanceQuarters.map(q => <TableCell key={`tq${q}`} className="whitespace-nowrap font-bold">{cell(totals.performance[q])}</TableCell>)}
                    <TableCell className="whitespace-nowrap font-bold">{cell(totals.nonRecurring)}</TableCell>
                    <TableCell className="whitespace-nowrap font-bold">{cell(totals.payrollBonus)}</TableCell>
                    <TableCell className="whitespace-nowrap font-bold">{money(totals.total)}</TableCell>
                    <TableCell className="whitespace-nowrap font-bold">{money(totals.referenceSalary)}</TableCell>
                    <TableCell className="whitespace-nowrap font-bold">{pct(totals.percent)}</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
          </Card>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {paginatedItems.map(({ r, i }) => (
              <Card key={r.employeeId}><CardContent className="p-4 space-y-2 text-sm">
                <div>
                  <p className="font-bold whitespace-pre-wrap break-words">{i.name}</p>
                  <p className="text-muted-foreground whitespace-pre-wrap break-words">{i.code} · {i.station} · {i.department}</p>
                  <p className="text-muted-foreground whitespace-pre-wrap break-words">{i.job}</p>
                </div>
                {[
                  ...periodicNumbers.filter(n => r.periodic[n]).map(n => [periodicLabel(n), money(r.periodic[n])]),
                  ...performanceQuarters.filter(q => r.performance[q]).map(q => [performanceLabel(q), money(r.performance[q])]),
                  ...(r.nonRecurring ? [[L.nonRecurring, money(r.nonRecurring)]] : []),
                  ...(r.payrollBonus ? [[L.payroll, money(r.payrollBonus)]] : []),
                  [L.profileGross, r.profileGross === null ? '—' : money(r.profileGross)],
                  ...(r.rosterAllowance > 0 ? [[L.roster, money(r.rosterAllowance)]] : []),
                  [L.reference, r.referenceSalary === null ? '—' : money(r.referenceSalary)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3"><span className="text-muted-foreground">{k}</span><span>{v}</span></div>
                ))}
                <div className="flex justify-between gap-3 border-t pt-2 font-bold">
                  <span>{L.total}</span><span>{money(r.total)} · <span className="text-primary">{pct(r.percent)}</span></span>
                </div>
              </CardContent></Card>
            ))}
          </div>

          <PaginationControls currentPage={currentPage} totalPages={totalPages} totalItems={totalItems}
            startIndex={startIndex} endIndex={endIndex} onPageChange={setCurrentPage} />
        </>
      )}
    </div>
  );
};

function StatementPicker({ value, onChange, label, searchLabel, options }: {
  value: string; onChange: (v: string) => void; label: string; searchLabel: string;
  options: { value: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild>
      <Button variant="outline" role="combobox" aria-label={label} aria-expanded={open}
        className="w-full sm:w-48 justify-between font-normal">
        <span className="whitespace-pre-wrap break-words">{options.find(o => o.value === value)?.label ?? value}</span>
        <ChevronsUpDown className="ms-2 w-4 h-4 shrink-0 opacity-50" />
      </Button>
    </PopoverTrigger>
    <PopoverContent className="w-80 p-0" align="start">
      <Command><CommandInput placeholder={searchLabel} /><CommandList>
        <CommandEmpty>—</CommandEmpty><CommandGroup>
          {options.map(o => <CommandItem key={o.value} value={o.label} onSelect={() => { onChange(o.value); setOpen(false); }}>
            <Check className={`me-2 w-4 h-4 shrink-0 ${o.value === value ? 'opacity-100' : 'opacity-0'}`} />
            <span className="whitespace-pre-wrap break-words">{o.label}</span>
          </CommandItem>)}
        </CommandGroup>
      </CommandList></Command>
    </PopoverContent>
  </Popover>;
}
