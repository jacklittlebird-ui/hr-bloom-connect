import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLanguage } from '@/contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, FileText, Printer } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useReportExport } from '@/hooks/useReportExport';
import {
  buildBonusReport, fetchBonusReportData,
  type BonusItem, type BonusReportMode,
} from '@/lib/bonusQuarterReport';

const EID_NAMES: Record<number, { ar: string; en: string }> = {
  1: { ar: 'عيدية عيد الفطر', en: 'Eid al-Fitr grant' },
  2: { ar: 'عيدية عيد الأضحى', en: 'Eid al-Adha grant' },
  3: { ar: 'عيدية المولد النبوي', en: 'Mawlid grant' },
};

const TITLES: Record<BonusReportMode, { ar: string; en: string }> = {
  bonuses: { ar: 'تقرير المكافآت', en: 'Bonuses Report' },
  eid: { ar: 'تقرير العيديات', en: 'Eid Grants Report' },
  total: { ar: 'التقرير الإجمالي للمكافآت والعيديات', en: 'Bonuses & Eid Grants Total Report' },
};

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n: number | null) => (n === null ? '—' : `${n.toFixed(2)}%`);
const showDate = (d: string | null) => {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return day ? `${day}/${m}/${y}` : `${m}/${y}`;
};

export const BonusQuarterReport = ({ mode, year }: { mode: BonusReportMode; year: string }) => {
  const { language, isRTL } = useLanguage();
  const ar = language === 'ar';
  const { reportRef, handlePrint, exportBilingualCSV, exportBilingualPDF } = useReportExport();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['bonus-quarter-report', year],
    queryFn: () => fetchBonusReportData(year),
  });

  const report = useMemo(
    () => (data ? buildBonusReport(data.payments, data.payroll, mode) : null),
    [data, mode],
  );

  const itemName = (i: BonusItem) => {
    if (i.kind === 'periodic') return ar ? `المكافأة الدورية ${i.number}` : `Periodic bonus ${i.number}`;
    if (i.kind === 'performance') return ar ? `مكافأة تقييم الأداء Q${i.number}` : `Performance bonus Q${i.number}`;
    if (i.kind === 'non_recurring') return ar ? 'مكافآت غير دورية' : 'Non-recurring bonuses';
    const name = EID_NAMES[i.number];
    return name ? (ar ? name.ar : name.en) : (ar ? `العيدية ${i.number}` : `Eid grant ${i.number}`);
  };
  const quarterName = (q: number) => (ar ? `الربع ${['الأول', 'الثاني', 'الثالث', 'الرابع'][q - 1]} Q${q}` : `Quarter Q${q}`);
  const title = ar ? TITLES[mode].ar : TITLES[mode].en;

  const visibleQuarters = report?.quarters.filter(q => q.items.length > 0) ?? [];

  const cards = report ? [
    { label: ar ? 'إجمالي المنصرف (ج.م)' : 'Total paid (EGP)', value: money(report.total) },
    { label: ar ? 'عدد عمليات الصرف' : 'Payments', value: report.payments.toLocaleString('en-US') },
    { label: ar ? 'متوسط صافي الرواتب الشهري (ج.م)' : 'Average monthly net payroll (EGP)', value: money(report.yearAverage) },
    { label: ar ? 'النسبة العامة لمتوسط الرواتب' : 'Share of average payroll', value: pct(report.percent) },
  ] : [];

  const exportRows = () => {
    const rows: Record<string, unknown>[] = [];
    visibleQuarters.forEach(q => {
      q.items.forEach(i => rows.push({
        quarter: `Q${q.quarter}`, item: itemName(i), date: showDate(i.date), staff: i.staffCount,
        range: `${money(i.min)} – ${money(i.max)}`, average: money(i.average), total: money(i.total),
        payrollAverage: money(q.payroll.average), percent: pct(i.percent),
      }));
      rows.push({
        quarter: `Q${q.quarter}`, item: ar ? `إجمالي الربع Q${q.quarter}` : `Q${q.quarter} total`, date: '', staff: q.payments,
        range: '', average: '', total: money(q.total), payrollAverage: money(q.payroll.average), percent: pct(q.percent),
      });
    });
    if (report && rows.length) {
      rows.push({
        quarter: '', item: ar ? 'الإجمالي العام' : 'Grand total', date: '', staff: report.payments,
        range: '', average: '', total: money(report.total), payrollAverage: money(report.yearAverage), percent: pct(report.percent),
      });
    }
    return rows;
  };
  const exportColumns = [
    { headerAr: 'الربع', headerEn: 'Quarter', key: 'quarter' },
    { headerAr: 'البند', headerEn: 'Item', key: 'item' },
    { headerAr: 'تاريخ الصرف', headerEn: 'Paid on', key: 'date' },
    { headerAr: 'عدد الموظفين', headerEn: 'Staff', key: 'staff' },
    { headerAr: 'النطاق (أقل – أعلى)', headerEn: 'Range (min – max)', key: 'range' },
    { headerAr: 'المتوسط', headerEn: 'Average', key: 'average' },
    { headerAr: 'الإجمالي', headerEn: 'Total', key: 'total' },
    { headerAr: 'متوسط رواتب الربع', headerEn: 'Quarter average payroll', key: 'payrollAverage' },
    { headerAr: 'النسبة لمتوسط رواتب الربع', headerEn: '% of quarter average payroll', key: 'percent' },
  ];
  const exportOptions = () => ({
    titleAr: `${TITLES[mode].ar} ${year}`, titleEn: `${TITLES[mode].en} ${year}`,
    data: exportRows(), columns: exportColumns, fileName: `bonus_report_${mode}_${year}`, summaryCards: cards,
  });

  if (isLoading) return <div className="py-16 text-center text-muted-foreground">{ar ? 'جاري التحميل...' : 'Loading...'}</div>;
  if (isError || !report) {
    return (
      <div className="py-16 text-center space-y-3">
        <p className="text-destructive">{ar ? 'تعذر تحميل بيانات التقرير' : 'Could not load the report data'}</p>
        <Button variant="outline" onClick={() => refetch()}>{ar ? 'إعادة المحاولة' : 'Retry'}</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid={`bonus-report-${mode}`}>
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
        <CardHeader>
          <div className={cn('flex flex-wrap items-center justify-between gap-3', isRTL && 'flex-row-reverse')}>
            <CardTitle>{title} — {year}</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => handlePrint(`${title} ${year}`, cards)}><Printer className="w-4 h-4 mr-1" />{ar ? 'طباعة' : 'Print'}</Button>
              <Button variant="outline" size="sm" onClick={() => exportBilingualCSV(exportOptions())}><FileText className="w-4 h-4 mr-1" />Excel</Button>
              <Button variant="outline" size="sm" onClick={() => exportBilingualPDF(exportOptions())}><Download className="w-4 h-4 mr-1" />PDF</Button>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            {ar
              ? 'النسبة = إجمالي البند ÷ متوسط صافي الرواتب الشهري للربع (مجموع صافي أشهر الربع ÷ عددها). مكافأة تقييم الأداء تُحسب على ربع التقييم.'
              : 'Percentage = item total ÷ the quarter’s average monthly net payroll. Performance bonuses count in the quarter they evaluate.'}
          </p>
        </CardHeader>
        <CardContent>
          {visibleQuarters.length === 0 ? (
            <p className="py-10 text-center text-muted-foreground">{ar ? `لا توجد مبالغ مصروفة في ${year}` : `Nothing paid in ${year}`}</p>
          ) : (
            <div ref={reportRef} className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {exportColumns.filter(c => c.key !== 'payrollAverage' && c.key !== 'quarter').map(c => <TableHead key={c.key} className="text-center px-2">{ar ? c.headerAr : c.headerEn}</TableHead>)}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleQuarters.map(q => (
                    [
                      <TableRow key={`${q.quarter}-head`} className="bg-muted/30">
                        <TableCell colSpan={7} className="px-2 py-2 font-bold text-primary">{quarterName(q.quarter)}</TableCell>
                      </TableRow>,
                      ...q.items.map(i => (
                        <TableRow key={`${q.quarter}-${i.kind}-${i.number}`}>
                          <TableCell className="px-2 text-center whitespace-nowrap">{itemName(i)}</TableCell>
                          <TableCell className="px-2 text-center" dir="ltr">{showDate(i.date)}</TableCell>
                          <TableCell className="px-2 text-center">{i.staffCount.toLocaleString('en-US')}</TableCell>
                          <TableCell className="px-2 text-center whitespace-nowrap" dir="ltr">{money(i.min)} – {money(i.max)}</TableCell>
                          <TableCell className="px-2 text-center" dir="ltr">{money(i.average)}</TableCell>
                          <TableCell className="px-2 text-center font-medium" dir="ltr">{money(i.total)}</TableCell>
                          <TableCell className="px-2 text-center font-medium" dir="ltr">{pct(i.percent)}</TableCell>
                        </TableRow>
                      )),
                      <TableRow key={`${q.quarter}-total`} className="bg-muted/60 font-bold" data-testid={`quarter-total-${q.quarter}`}>
                        <TableCell className="px-2 text-center" colSpan={2}>
                          {ar ? `إجمالي الربع Q${q.quarter}` : `Q${q.quarter} total`}
                          {q.payroll.months > 0 && (
                            <span className="block text-xs font-normal text-muted-foreground">
                              {ar ? 'متوسط رواتب الربع: ' : 'Quarter average payroll: '}<span dir="ltr">{money(q.payroll.average)}</span>
                            </span>
                          )}
                          {q.payroll.months > 0 && q.payroll.months < 3 && (
                            <span className="block text-xs font-normal text-muted-foreground">
                              {ar ? `المتوسط على ${q.payroll.months} من 3 أشهر محفوظة` : `Average over ${q.payroll.months} of 3 saved months`}
                            </span>
                          )}
                          {q.payroll.months === 0 && (
                            <span className="block text-xs font-normal text-muted-foreground">
                              {ar ? 'لا توجد رواتب محفوظة لهذا الربع' : 'No saved payroll for this quarter'}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="px-2 text-center">{q.payments.toLocaleString('en-US')}</TableCell>
                        <TableCell />
                        <TableCell />
                        <TableCell className="px-2 text-center" dir="ltr">{money(q.total)}</TableCell>
                        <TableCell className="px-2 text-center" dir="ltr">{pct(q.percent)}</TableCell>
                      </TableRow>,
                    ]
                  ))}
                  <TableRow className="bg-primary/10 font-bold" data-testid="grand-total">
                    <TableCell className="px-2 text-center" colSpan={2}>{ar ? 'الإجمالي العام' : 'Grand total'}</TableCell>
                    <TableCell className="px-2 text-center">{report.payments.toLocaleString('en-US')}</TableCell>
                    <TableCell />
                    <TableCell />
                    <TableCell className="px-2 text-center" dir="ltr">{money(report.total)}</TableCell>
                    <TableCell className="px-2 text-center" dir="ltr">{pct(report.percent)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default BonusQuarterReport;
