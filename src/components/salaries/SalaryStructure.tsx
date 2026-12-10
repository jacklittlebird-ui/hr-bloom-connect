import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { writeXlsxRtl } from '@/lib/xlsxRtl';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  JOB_LEVELS, SALARY_CATEGORIES, UNSPECIFIED_LEVEL, buildSalaryStructure, type SalaryGroup,
} from '@/lib/salaryStructure';

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const SalaryStructure = () => {
  const { language, isRTL } = useLanguage();
  const ar = language === 'ar';
  const [picked, setPicked] = useState<{ year: string; month: string } | null>(null);

  // Latest saved payroll month is the default period.
  const latest = useQuery({
    queryKey: ['salary-structure-latest'],
    queryFn: async () => {
      const { data, error } = await supabase.from('payroll_entries').select('year, month')
        .order('year', { ascending: false }).order('month', { ascending: false }).limit(1);
      if (error) throw error;
      return data?.[0] ? { year: String(data[0].year), month: String(data[0].month).padStart(2, '0') } : null;
    },
  });

  const period = picked ?? latest.data ?? null;

  const structure = useQuery({
    queryKey: ['salary-structure', period?.year, period?.month],
    enabled: !!period,
    queryFn: async () => {
      const [entries, employees] = await Promise.all([
        fetchAllPages<any>((from, to) => supabase.from('payroll_entries')
          .select('id, employee_id, net_salary').eq('year', period!.year).eq('month', period!.month).order('id').range(from, to)),
        fetchAllPages<any>((from, to) => supabase.from('employees').select('id, job_level').order('id').range(from, to)),
      ]);
      const levelOf = new Map<string, string | null>(employees.map(e => [e.id, e.job_level]));
      return buildSalaryStructure(entries.map(e => ({ net: Number(e.net_salary) || 0, level: levelOf.get(e.employee_id) ?? null })));
    },
  });

  const result = structure.data;
  const years = useMemo(() => {
    const now = new Date().getFullYear();
    return Array.from({ length: now - 2025 + 2 }, (_, i) => String(2025 + i));
  }, []);

  const categoryLabel = (id: number) => {
    const c = SALARY_CATEGORIES.find(x => x.id === id)!;
    return ar ? c.labelAr : c.labelEn;
  };
  const levelLabel = (key: string) => {
    if (key === UNSPECIFIED_LEVEL) return ar ? 'غير محدد' : 'Unspecified';
    const l = JOB_LEVELS.find(x => x.value === key);
    return l ? (ar ? l.labelAr : l.labelEn) : key;
  };
  const periodLabel = period ? `${(ar ? MONTHS_AR : MONTHS_EN)[Number(period.month) - 1]} ${period.year}` : '';

  const groupHeads = [
    ar ? 'عدد الموظفين' : 'Employees', ar ? 'النسبة' : 'Share',
    ar ? 'أقل صافي' : 'Min net', ar ? 'أعلى صافي' : 'Max net',
    ar ? 'متوسط الصافي' : 'Average net', ar ? 'إجمالي الصافي' : 'Total net',
  ];

  const renderGroupRow = (g: SalaryGroup, label: string, prefix?: string) => (
    <TableRow key={g.key}>
      {prefix !== undefined && <TableCell className="text-center font-medium">{prefix}</TableCell>}
      <TableCell className="text-center font-medium whitespace-nowrap">{label}</TableCell>
      <TableCell className="text-center">{g.count.toLocaleString('en-US')}</TableCell>
      <TableCell className="text-center" dir="ltr">{g.percent.toFixed(1)}%</TableCell>
      <TableCell className="text-center" dir="ltr">{g.count ? money(g.min) : '—'}</TableCell>
      <TableCell className="text-center" dir="ltr">{g.count ? money(g.max) : '—'}</TableCell>
      <TableCell className="text-center" dir="ltr">{g.count ? money(g.average) : '—'}</TableCell>
      <TableCell className="text-center font-medium" dir="ltr">{money(g.total)}</TableCell>
    </TableRow>
  );

  const exportExcel = async () => {
    if (!result || !period) return;
    const wb = XLSX.utils.book_new();
    const groupRow = (label: string, g: SalaryGroup) => [label, g.count, Number(g.percent.toFixed(1)), g.min, g.max, Number(g.average.toFixed(2)), g.total];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      [ar ? 'الفئة' : 'Category', ...groupHeads],
      ...result.categories.map(c => groupRow(categoryLabel(Number(c.key)), c)),
      [ar ? 'الإجمالي' : 'Total', result.count, 100, result.min, result.max, result.count ? Number((result.total / result.count).toFixed(2)) : 0, result.total],
    ]), ar ? 'فئات صافي الراتب' : 'Net categories');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      [ar ? 'المستوى الوظيفي' : 'Job level', ...groupHeads],
      ...result.levels.map(l => groupRow(levelLabel(l.key), l)),
    ]), ar ? 'المستويات الوظيفية' : 'Job levels');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
      [ar ? 'المستوى الوظيفي' : 'Job level', ...SALARY_CATEGORIES.map(c => categoryLabel(c.id)), ar ? 'الإجمالي' : 'Total'],
      ...result.levels.map(l => [levelLabel(l.key), ...SALARY_CATEGORIES.map(c => result.matrix[l.key]?.[c.id] ?? 0), l.count]),
      [ar ? 'الإجمالي' : 'Total', ...result.categories.map(c => c.count), result.count],
    ]), ar ? 'المستويات × الفئات' : 'Levels x categories');
    await writeXlsxRtl(wb, `salary_structure_${period.year}_${period.month}.xlsx`);
  };

  const cards = result ? [
    { label: ar ? 'عدد الموظفين' : 'Employees', value: result.count.toLocaleString('en-US') },
    { label: ar ? 'إجمالي صافي الرواتب (ج.م)' : 'Total net (EGP)', value: money(result.total) },
    { label: ar ? 'أقل صافي راتب' : 'Lowest net', value: result.count ? money(result.min) : '—' },
    { label: ar ? 'أعلى صافي راتب' : 'Highest net', value: result.count ? money(result.max) : '—' },
  ] : [];

  return (
    <div className="space-y-6" data-testid="salary-structure">
      <Card>
        <CardContent className="p-4">
          <div className={cn('flex flex-wrap items-center justify-between gap-3', isRTL && 'flex-row-reverse')}>
            <div className="flex flex-wrap items-center gap-3">
              <Select value={period?.year ?? ''} onValueChange={y => setPicked({ year: y, month: period?.month ?? '01' })}>
                <SelectTrigger className="w-28" aria-label={ar ? 'السنة' : 'Year'}><SelectValue placeholder={ar ? 'السنة' : 'Year'} /></SelectTrigger>
                <SelectContent>{years.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={period?.month ?? ''} onValueChange={m => setPicked({ year: period?.year ?? String(new Date().getFullYear()), month: m })}>
                <SelectTrigger className="w-36" aria-label={ar ? 'الشهر' : 'Month'}><SelectValue placeholder={ar ? 'الشهر' : 'Month'} /></SelectTrigger>
                <SelectContent>
                  {(ar ? MONTHS_AR : MONTHS_EN).map((name, i) => <SelectItem key={i} value={String(i + 1).padStart(2, '0')}>{name}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-sm text-muted-foreground">
                {ar ? 'محسوب من صافي الرواتب المحفوظة للشهر المختار' : 'Based on the saved net salaries of the selected month'}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={exportExcel} disabled={!result || result.count === 0}>
              <FileText className="w-4 h-4 mr-1" />Excel
            </Button>
          </div>
        </CardContent>
      </Card>

      {(latest.isLoading || structure.isLoading) && (
        <div className="py-16 text-center text-muted-foreground">{ar ? 'جاري التحميل...' : 'Loading...'}</div>
      )}
      {(latest.isError || structure.isError) && (
        <div className="py-16 text-center space-y-3">
          <p className="text-destructive">{ar ? 'تعذر تحميل هيكل الرواتب' : 'Could not load the salary structure'}</p>
          <Button variant="outline" onClick={() => { latest.refetch(); structure.refetch(); }}>{ar ? 'إعادة المحاولة' : 'Retry'}</Button>
        </div>
      )}
      {!latest.isLoading && !latest.isError && !period && (
        <p className="py-16 text-center text-muted-foreground">{ar ? 'لا توجد رواتب محفوظة بعد' : 'No saved payroll yet'}</p>
      )}
      {result && result.count === 0 && (
        <p className="py-16 text-center text-muted-foreground">{ar ? `لا توجد رواتب محفوظة لشهر ${periodLabel}` : `No saved payroll for ${periodLabel}`}</p>
      )}

      {result && result.count > 0 && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {cards.map(c => (
              <Card key={c.label}>
                <CardContent className="p-4 text-center">
                  <p className="text-xl font-bold text-primary" dir="ltr">{c.value}</p>
                  <p className="text-xs text-muted-foreground mt-1">{c.label}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader><CardTitle>{ar ? `فئات صافي الراتب — ${periodLabel}` : `Net salary categories — ${periodLabel}`}</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <Table data-testid="salary-categories">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-center">{ar ? 'الفئة' : 'Category'}</TableHead>
                    <TableHead className="text-center">{ar ? 'النطاق (ج.م)' : 'Range (EGP)'}</TableHead>
                    {groupHeads.map(h => <TableHead key={h} className="text-center whitespace-nowrap">{h}</TableHead>)}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.categories.map(c => renderGroupRow(c, categoryLabel(Number(c.key)), c.key))}
                  <TableRow className="bg-muted/60 font-bold">
                    <TableCell className="text-center" colSpan={2}>{ar ? 'الإجمالي' : 'Total'}</TableCell>
                    <TableCell className="text-center">{result.count.toLocaleString('en-US')}</TableCell>
                    <TableCell className="text-center" dir="ltr">100.0%</TableCell>
                    <TableCell className="text-center" dir="ltr">{money(result.min)}</TableCell>
                    <TableCell className="text-center" dir="ltr">{money(result.max)}</TableCell>
                    <TableCell className="text-center" dir="ltr">{money(result.total / result.count)}</TableCell>
                    <TableCell className="text-center" dir="ltr">{money(result.total)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{ar ? 'المستويات الوظيفية' : 'Job levels'}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {ar ? 'المستوى مأخوذ من ملف الموظف الحالي، والمبالغ من رواتب الشهر المختار.' : 'Level comes from the current employee file; amounts from the selected month.'}
              </p>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table data-testid="salary-levels">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-center">{ar ? 'المستوى الوظيفي' : 'Job level'}</TableHead>
                    {groupHeads.map(h => <TableHead key={h} className="text-center whitespace-nowrap">{h}</TableHead>)}
                  </TableRow>
                </TableHeader>
                <TableBody>{result.levels.map(l => renderGroupRow(l, levelLabel(l.key)))}</TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{ar ? 'توزيع المستويات الوظيفية على الفئات (عدد الموظفين)' : 'Job levels by category (employees)'}</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <Table data-testid="salary-matrix">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-center">{ar ? 'المستوى الوظيفي' : 'Job level'}</TableHead>
                    {SALARY_CATEGORIES.map(c => <TableHead key={c.id} className="text-center whitespace-nowrap" dir="ltr">{categoryLabel(c.id)}</TableHead>)}
                    <TableHead className="text-center">{ar ? 'الإجمالي' : 'Total'}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.levels.map(l => (
                    <TableRow key={l.key}>
                      <TableCell className="text-center font-medium whitespace-nowrap">{levelLabel(l.key)}</TableCell>
                      {SALARY_CATEGORIES.map(c => {
                        const n = result.matrix[l.key]?.[c.id] ?? 0;
                        return <TableCell key={c.id} className={cn('text-center', !n && 'text-muted-foreground')}>{n || '—'}</TableCell>;
                      })}
                      <TableCell className="text-center font-bold">{l.count}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-muted/60 font-bold">
                    <TableCell className="text-center">{ar ? 'الإجمالي' : 'Total'}</TableCell>
                    {result.categories.map(c => <TableCell key={c.key} className="text-center">{c.count}</TableCell>)}
                    <TableCell className="text-center">{result.count}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};
