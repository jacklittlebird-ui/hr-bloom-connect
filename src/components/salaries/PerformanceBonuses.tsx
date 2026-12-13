import { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { getJobDegreeBadgeClass } from '@/lib/jobDegreeColors';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Play, Loader2, Award, Printer, FileText, FileSpreadsheet, Search, X, Users, Building2, Wallet, Star, ExternalLink, Calculator, Save, Landmark, Send } from 'lucide-react';
import { useReportExport } from '@/hooks/useReportExport';
import { buildStationGroupRows, buildStationSubtotalExportRows } from '@/lib/stationReportGrouping';
import { fetchAnnualBonusStatement, statementTotals, withLiveQuarter, type StatementRow, type StatementTotals } from '@/lib/annualBonusStatement';
import { useIsMobile } from '@/hooks/use-mobile';

const QUARTERS_AR = ['الأول', 'الثاني', 'الثالث', 'الرابع'];
const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
const moneyOrDash = (n?: number | null) => (n ? money(n) : '—');
const pctOrDash = (n: number | null) => (n === null ? '—' : `${n.toFixed(2)}%`);

interface Row {
  employee_id: string;
  employee_name: string;
  employee_name_en: string;
  employee_code: string;
  station_name: string;
  department_name: string;
  job_title: string;
  hire_date: string;
  bank_account_number: string;
  bank_id_number: string;
  bank_name: string;
  bank_account_type: string;
  job_level: string;
  percentage: number;
  score: number;
  gross_salary: number;
  amount: number;
  sent_to_employee?: boolean;
  sent_at?: string | null;
}

const REPORT_COLUMNS = [
  { headerAr: '#', headerEn: '#', key: '_index' },
  { headerAr: 'الاسم', headerEn: 'Name', key: 'employee_name' },
  { headerAr: 'الرقم الوظيفي', headerEn: 'ID', key: 'employee_code' },
  { headerAr: 'المحطة', headerEn: 'Station', key: 'station_name' },
  { headerAr: 'القسم', headerEn: 'Department', key: 'department_name' },
  { headerAr: 'الوظيفة', headerEn: 'Job Title', key: 'job_title' },
  { headerAr: 'الدرجة الوظيفية', headerEn: 'Job Degree', key: 'job_level' },
  { headerAr: 'تاريخ التعيين', headerEn: 'Hire Date', key: 'hire_date' },
  { headerAr: 'الراتب الإجمالي', headerEn: 'Gross Salary', key: 'gross_salary' },
  { headerAr: 'التقييم', headerEn: 'Score', key: 'score' },
  { headerAr: 'النسبة %', headerEn: 'Rate %', key: 'percentage' },
  { headerAr: 'تفاصيل الحساب', headerEn: 'Calculation', key: 'calc_details' },
  { headerAr: 'المبلغ', headerEn: 'Amount', key: 'amount' },
  { headerAr: 'رقم الحساب', headerEn: 'Account No.', key: 'bank_account_number' },
  { headerAr: 'ID البنكي', headerEn: 'Bank ID', key: 'bank_id_number' },
  { headerAr: 'اسم البنك', headerEn: 'Bank Name', key: 'bank_name' },
  { headerAr: 'نوع الحساب', headerEn: 'Account Type', key: 'bank_account_type' },
];

export const PerformanceBonuses = () => {
  const { isRTL, language } = useLanguage();
  const ar = language === 'ar';
  const { exportBilingualPDF, exportBilingualCSV, handlePrint, reportRef } = useReportExport();

  const currentYear = new Date().getFullYear();
  // Open on the quarter we are in now; the user can still pick any other period.
  const getDefaultPeriod = () => {
    const now = new Date();
    return { year: String(now.getFullYear()), quarter: `Q${Math.floor(now.getMonth() / 3) + 1}` };
  };
  const defaultPeriod = getDefaultPeriod();
  const [year, setYear] = useState(defaultPeriod.year);
  const [quarter, setQuarter] = useState(defaultPeriod.quarter);
  const [minMonths, setMinMonths] = useState('6');
  const [calcDate, setCalcDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [sendingReport, setSendingReport] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  const pctSavingSet = useRef<Set<string>>(new Set());
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  // Same source as the annual bonus statement, so both screens show the same yearly items.
  const { data: statementData, isError: statementError } = useQuery({
    queryKey: ['annual-bonus-statement', year],
    queryFn: () => fetchAnnualBonusStatement(year),
  });
  const refreshStatement = () => { void queryClient.invalidateQueries({ queryKey: ['annual-bonus-statement'] }); };
  const [pctDrafts, setPctDrafts] = useState<Record<string, string>>({});

  // Filters
  const [searchText, setSearchText] = useState('');
  const [filterStation, setFilterStation] = useState('all');
  const [filterDepartment, setFilterDepartment] = useState('all');
  const [filterLevel, setFilterLevel] = useState('all');
  const [filterBank, setFilterBank] = useState('all');

  const years = useMemo(() => {
    const arr: string[] = [];
    for (let y = currentYear + 1; y >= currentYear - 5; y--) arr.push(String(y));
    return arr;
  }, [currentYear]);

  const handleRun = async () => {
    setLoading(true);
    try {
      // 1) Get reviews for selected quarter/year
      const { data: reviews, error: revErr } = await supabase
        .from('performance_reviews')
        .select('employee_id, score, bonus_percentage')
        .eq('year', year)
        .eq('quarter', quarter);
      if (revErr) throw revErr;
      if (!reviews || reviews.length === 0) {
        setRows([]);
        toast.info(ar ? 'لا توجد تقييمات لهذه الفترة' : 'No reviews found for this period');
        return;
      }

      // Pick latest review per employee with a valid bonus_percentage
      const reviewMap = new Map<string, { percentage: number; score: number }>();
      reviews.forEach((r: any) => {
        const pct = r.bonus_percentage != null ? Number(r.bonus_percentage) : 0;
        if (!reviewMap.has(r.employee_id) || pct > (reviewMap.get(r.employee_id)?.percentage || 0)) {
          reviewMap.set(r.employee_id, { percentage: pct, score: Number(r.score || 0) });
        }
      });
      const empIds = Array.from(reviewMap.keys());

      // 2) Fetch employees in batches
      const BATCH = 100;
      const employees: any[] = [];
      for (let i = 0; i < empIds.length; i += BATCH) {
        const batch = empIds.slice(i, i + BATCH);
        const { data } = await supabase
          .from('employees')
          .select(`
            id, name_ar, name_en, employee_code, job_level, job_degree, job_title_ar, job_title_en, basic_salary,
            hire_date, bank_account_number, bank_id_number, bank_name, bank_account_type,
            station_id, department_id,
            stations:station_id (name_ar, name_en),
            departments:department_id (name_ar, name_en)
          `)
          .in('id', batch);
        if (data) employees.push(...data);
      }

      // 3) Fetch gross from salary_records
      const salaryGrossMap = new Map<string, number>();
      for (let i = 0; i < empIds.length; i += BATCH) {
        const batch = empIds.slice(i, i + BATCH);
        const { data: salaryData } = await supabase
          .from('salary_records')
          .select('employee_id, basic_salary, transport_allowance, incentives, station_allowance, mobile_allowance, living_allowance, roster_allowance')
          .in('employee_id', batch)
          .order('year', { ascending: false });
        (salaryData || []).forEach((s: any) => {
          if (!salaryGrossMap.has(s.employee_id)) {
            const gross = (s.basic_salary || 0) + (s.transport_allowance || 0) + (s.incentives || 0) +
              (s.station_allowance || 0) + (s.mobile_allowance || 0) + (s.living_allowance || 0) + (s.roster_allowance || 0);
            salaryGrossMap.set(s.employee_id, gross);
          }
        });
      }

      // Min-months cutoff from selected calculation date (minus 10 days grace)
      const monthsInt = parseInt(minMonths) || 0;
      let cutoffStr: string | null = null;
      if (monthsInt > 0) {
        const base = calcDate ? new Date(calcDate) : new Date();
        const cutoff = new Date(base);
        cutoff.setMonth(cutoff.getMonth() - monthsInt);
        cutoff.setDate(cutoff.getDate() + 10);
        cutoffStr = cutoff.toISOString().split('T')[0];
      }

      const out: Row[] = [];
      for (const emp of employees) {
        const review = reviewMap.get(emp.id);
        if (!review) continue;
        if (cutoffStr && emp.hire_date && emp.hire_date > cutoffStr) continue;
        const pct = review.percentage;
        if (!pct || pct <= 0) continue;

        const grossFromSalaryTab = salaryGrossMap.get(emp.id) || 0;
        const grossSalary = grossFromSalaryTab > 0 ? grossFromSalaryTab : (emp.basic_salary || 0);
        if (grossSalary <= 0) continue;

        const amount = Math.round((grossSalary * pct / 100) * 100) / 100;
        const station = emp.stations as any;
        const dept = emp.departments as any;

        out.push({
          employee_id: emp.id,
          employee_name: emp.name_ar || '',
          employee_name_en: emp.name_en || '',
          employee_code: emp.employee_code || '',
          station_name: station ? (ar ? station.name_ar : station.name_en) : '',
          department_name: dept ? (ar ? dept.name_ar : dept.name_en) : '',
          job_title: ar ? (emp.job_title_ar || '') : (emp.job_title_en || ''),
          job_level: emp.job_degree || emp.job_level || '',
          hire_date: emp.hire_date || '',
          bank_account_number: emp.bank_account_number || '',
          bank_id_number: emp.bank_id_number || '',
          bank_name: emp.bank_name || '',
          bank_account_type: emp.bank_account_type || '',
          percentage: pct,
          score: review.score,
          gross_salary: grossSalary,
          amount,
        });
      }

      setRows(out);
      toast.success(ar ? `تم احتساب ${out.length} مكافأة` : `Calculated ${out.length} bonuses`);
    } catch (err: any) {
      toast.error(err.message || 'Error');
    } finally {
      setLoading(false);
    }
  };

  // Auto-save calc date per (year, quarter) so it stays stable when switching periods
  const calcDateStorageKey = (y: string, q: string) => `perf_bonus_calc_date_${y}_${q}`;

  // Reload when period changes — prefer saved snapshot if exists, otherwise recalculate from reviews.
  // IMPORTANT: do NOT run handleRun() on mount; it would overwrite the saved snapshot with freshly
  // calculated rows from performance_reviews and lose edits made directly to the snapshot.
  useEffect(() => {
    // Load persisted calc date for this period (fallback to today)
    try {
      const saved = localStorage.getItem(calcDateStorageKey(year, quarter));
      if (saved) setCalcDate(saved);
      else setCalcDate(new Date().toISOString().split('T')[0]);
    } catch {}

    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('performance_bonus_records')
        .select('*')
        .eq('year', year).eq('quarter', quarter);
      if (cancelled) return;
      if (data && data.length > 0) {
        setRows(data.map((r: any) => ({
          employee_id: r.employee_id,
          employee_name: r.employee_name || '',
          employee_name_en: '',
          employee_code: r.employee_code || '',
          station_name: r.station_name || '',
          department_name: r.department_name || '',
          job_title: r.job_title || '',
          job_level: r.job_level || '',
          hire_date: r.hire_date || '',
          bank_account_number: r.bank_account_number || '',
          bank_id_number: r.bank_id_number || '',
          bank_name: r.bank_name || '',
          bank_account_type: r.bank_account_type || '',
          percentage: Number(r.percentage || 0),
          score: Number(r.score || 0),
          gross_salary: Number(r.gross_salary || 0),
          amount: Number(r.amount || 0),
          sent_to_employee: Boolean(r.sent_to_employee),
          sent_at: r.sent_at || null,
        })));
        setHasSaved(true);
      } else {
        setHasSaved(false);
        // No saved snapshot for this period — auto-calculate from reviews so the table isn't empty.
        handleRun();
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line
  }, [year, quarter]);

  // Persist calc date whenever it changes (scoped to year/quarter)
  useEffect(() => {
    if (!calcDate) return;
    try { localStorage.setItem(calcDateStorageKey(year, quarter), calcDate); } catch {}
  }, [calcDate, year, quarter]);

  // Format a numeric percentage for display: strip trailing zeros, max 2 decimals, no value change.
  const formatPct = (n: number): string => {
    if (!isFinite(n)) return '0';
    const rounded = Math.round(n * 100) / 100;
    return String(rounded);
  };

  // Parse a raw string from the input (handles paste of "12,5", "12.5%", spaces, RTL marks, etc.)
  const parsePctInput = (raw: string): number => {
    if (!raw) return NaN;
    const cleaned = raw
      .replace(/[\u200E\u200F\u202A-\u202E]/g, '')
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[،,]/g, '.')
      .replace(/[%\s]/g, '')
      .trim();
    if (cleaned === '' || cleaned === '.' || cleaned === '-') return NaN;
    const n = Number(cleaned);
    return isFinite(n) ? n : NaN;
  };

  // Live update during typing — recomputes amount so stats/totals reflect immediately.
  const setRowPercentageLive = (employeeId: string, pct: number) => {
    setRows(prev => prev.map(r => {
      if (r.employee_id !== employeeId) return r;
      const amount = Math.round((r.gross_salary * pct / 100) * 100) / 100;
      return { ...r, percentage: pct, amount };
    }));
  };

  // Persist a single employee's percentage to performance_reviews AND the snapshot
  // (performance_bonus_records) if a snapshot exists, so values survive reloads.
  const savePercentage = async (employeeId: string, pct: number) => {
    if (pctSavingSet.current.has(employeeId)) return;
    pctSavingSet.current.add(employeeId);
    try {
      const row = rows.find(r => r.employee_id === employeeId);
      const amount = row ? Math.round((row.gross_salary * pct / 100) * 100) / 100 : 0;

      const { error } = await supabase
        .from('performance_reviews')
        .update({ bonus_percentage: pct })
        .eq('employee_id', employeeId)
        .eq('year', year)
        .eq('quarter', quarter);
      if (error) throw error;

      if (hasSaved) {
        const { error: snapErr } = await supabase
          .from('performance_bonus_records')
          .update({ percentage: pct, amount, sent_to_employee: false, sent_at: null, sent_by: null })
          .eq('employee_id', employeeId)
          .eq('year', year)
          .eq('quarter', quarter);
        if (snapErr) throw snapErr;
        setRows(prev => prev.map(r => r.employee_id === employeeId ? { ...r, sent_to_employee: false, sent_at: null } : r));
      }
      refreshStatement();
      toast.success(ar ? 'تم حفظ النسبة' : 'Rate saved');
    } catch (err: any) {
      toast.error((ar ? 'فشل حفظ النسبة: ' : 'Failed to save rate: ') + (err.message || ''));
    } finally {
      pctSavingSet.current.delete(employeeId);
    }
  };

  // Handle typing inside the rate input — keep raw draft for display, update row live when value is valid.
  const handlePctChange = (employeeId: string, raw: string) => {
    setPctDrafts(prev => ({ ...prev, [employeeId]: raw }));
    const parsed = parsePctInput(raw);
    if (!isNaN(parsed) && parsed >= 0 && parsed <= 1000) {
      setRowPercentageLive(employeeId, parsed);
    }
  };

  // Handle blur — validate, snap formatting, save, clear draft.
  const handlePctBlur = (employeeId: string, raw: string) => {
    const hadDraft = pctDrafts[employeeId] !== undefined;
    const parsed = parsePctInput(raw);
    if (isNaN(parsed) || parsed < 0 || parsed > 1000) {
      toast.error(ar ? 'النسبة يجب أن تكون رقماً بين 0 و 1000' : 'Rate must be a number between 0 and 1000');
      setPctDrafts(prev => {
        const next = { ...prev };
        delete next[employeeId];
        return next;
      });
      return;
    }
    const normalized = Math.round(parsed * 100) / 100;
    setRowPercentageLive(employeeId, normalized);
    setPctDrafts(prev => {
      const next = { ...prev };
      delete next[employeeId];
      return next;
    });
    // Always save when the user edited the field (draft existed during this focus session).
    if (hadDraft) {
      void savePercentage(employeeId, normalized);
    }
  };

  // Save the generated report to performance_bonus_records (delete-and-replace by year+quarter)
  const handleSaveReport = async () => {
    if (rows.length === 0) {
      toast.info(ar ? 'لا توجد بيانات للحفظ' : 'No data to save');
      return;
    }
    setSavingReport(true);
    try {
      const { error: delErr } = await supabase
        .from('performance_bonus_records')
        .delete()
        .eq('year', year).eq('quarter', quarter);
      if (delErr) throw delErr;

      const payload = rows.map(r => ({
        employee_id: r.employee_id,
        year, quarter,
        percentage: r.percentage,
        score: r.score,
        gross_salary: r.gross_salary,
        amount: r.amount,
        job_level: r.job_level || null,
        employee_name: r.employee_name || null,
        employee_code: r.employee_code || null,
        station_name: r.station_name || null,
        department_name: r.department_name || null,
        job_title: r.job_title || null,
        hire_date: r.hire_date || null,
        bank_account_number: r.bank_account_number || null,
        bank_id_number: r.bank_id_number || null,
        bank_name: r.bank_name || null,
        bank_account_type: r.bank_account_type || null,
        sent_to_employee: false,
        sent_at: null,
        sent_by: null,
      }));

      const BATCH = 100;
      for (let i = 0; i < payload.length; i += BATCH) {
        const { error: insErr } = await supabase
          .from('performance_bonus_records')
          .insert(payload.slice(i, i + BATCH));
        if (insErr) throw insErr;
      }
      setHasSaved(true);
      setRows(prev => prev.map(r => ({ ...r, sent_to_employee: false, sent_at: null })));
      refreshStatement();
      toast.success(ar ? `تم حفظ التقرير (${rows.length} موظف)` : `Report saved (${rows.length} employees)`);
    } catch (err: any) {
      toast.error(err.message || 'Error');
    } finally {
      setSavingReport(false);
    }
  };

  const handleSendToEmployees = async () => {
    if (rows.length === 0) {
      toast.info(ar ? 'لا توجد بيانات للإرسال' : 'No data to send');
      return;
    }
    if (!hasSaved) {
      toast.info(ar ? 'احفظ التقرير أولاً ثم أرسله للموظفين' : 'Save the report first, then send it to employees');
      return;
    }

    setSendingReport(true);
    try {
      const sentAt = new Date().toISOString();
      const { error } = await supabase
        .from('performance_bonus_records')
        .update({ sent_to_employee: true, sent_at: sentAt })
        .eq('year', year)
        .eq('quarter', quarter);
      if (error) throw error;

      setRows(prev => prev.map(r => ({ ...r, sent_to_employee: true, sent_at: sentAt })));
      toast.success(ar ? `تم إرسال المكافآت للموظفين (${rows.length} موظف)` : `Bonuses sent to employees (${rows.length} employees)`);
    } catch (err: any) {
      toast.error((ar ? 'فشل الإرسال: ' : 'Failed to send: ') + (err.message || ''));
    } finally {
      setSendingReport(false);
    }
  };

  // Unique filter options
  const stations = useMemo(() => [...new Set(rows.map(r => r.station_name).filter(Boolean))].sort(), [rows]);
  const departments = useMemo(() => [...new Set(rows.map(r => r.department_name).filter(Boolean))].sort(), [rows]);
  const levels = useMemo(() => [...new Set(rows.map(r => r.job_level).filter(Boolean))].sort(), [rows]);
  const banks = useMemo(() => [...new Set(rows.map(r => r.bank_name).filter(Boolean))].sort(), [rows]);

  const filteredRecords = useMemo(() => {
    const filtered = rows.filter(r => {
      if (searchText) {
        const s = searchText.toLowerCase();
        if (!r.employee_name.toLowerCase().includes(s) && !r.employee_code.toLowerCase().includes(s)) return false;
      }
      if (filterStation !== 'all' && r.station_name !== filterStation) return false;
      if (filterDepartment !== 'all' && r.department_name !== filterDepartment) return false;
      if (filterLevel !== 'all' && r.job_level !== filterLevel) return false;
      if (filterBank !== 'all' && r.bank_name !== filterBank) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      const stationA = (a.station_name || '').localeCompare(b.station_name || '', 'ar');
      if (stationA !== 0) return stationA;
      return (a.employee_name || '').localeCompare(b.employee_name || '', 'ar');
    });
  }, [rows, searchText, filterStation, filterDepartment, filterLevel, filterBank]);

  const hasActiveFilters = searchText || filterStation !== 'all' || filterDepartment !== 'all' || filterLevel !== 'all' || filterBank !== 'all';
  const clearFilters = () => { setSearchText(''); setFilterStation('all'); setFilterDepartment('all'); setFilterLevel('all'); setFilterBank('all'); };

  const totalAmount = useMemo(() => filteredRecords.reduce((s, r) => s + r.amount, 0), [filteredRecords]);
  const sentCount = useMemo(() => rows.filter(r => r.sent_to_employee).length, [rows]);
  const totalGrossSalary = useMemo(() => filteredRecords.reduce((s, r) => s + (r.gross_salary || 0), 0), [filteredRecords]);
  const bonusToGrossPct = useMemo(() => totalGrossSalary > 0 ? (totalAmount / totalGrossSalary) * 100 : 0, [totalAmount, totalGrossSalary]);
  const avgScore = useMemo(() => filteredRecords.length ? (filteredRecords.reduce((s, r) => s + r.score, 0) / filteredRecords.length) : 0, [filteredRecords]);
  const uniqueStationsCount = useMemo(() => new Set(filteredRecords.map(r => r.station_name).filter(Boolean)).size, [filteredRecords]);
  const uniqueBanksCount = useMemo(() => new Set(filteredRecords.map(r => r.bank_name).filter(Boolean)).size, [filteredRecords]);

  // Yearly items from the annual bonus statement, with the shown quarter taken live from this screen.
  const quarterNumber = Number(quarter.slice(1));
  const statementRowMap = useMemo(
    () => new Map((statementData?.statement.rows ?? []).map(r => [r.employeeId, r])),
    [statementData],
  );
  const yearRows = useMemo(() => {
    const map = new Map<string, StatementRow>();
    filteredRecords.forEach(r => map.set(
      r.employee_id,
      withLiveQuarter(statementRowMap.get(r.employee_id), r.employee_id, quarterNumber, r.amount, r.gross_salary),
    ));
    return map;
  }, [filteredRecords, statementRowMap, quarterNumber]);
  const yearTotals = useMemo(() => statementTotals([...yearRows.values()]), [yearRows]);
  const stationYearTotals = useMemo(() => {
    const groups = new Map<string, StatementRow[]>();
    filteredRecords.forEach(r => {
      const key = r.station_name || '';
      const live = yearRows.get(r.employee_id);
      if (live) groups.set(key, [...(groups.get(key) ?? []), live]);
    });
    return new Map([...groups.entries()].map(([k, v]) => [k, statementTotals(v)]));
  }, [filteredRecords, yearRows]);
  const periodicNumbers = statementData?.statement.periodicNumbers ?? [];
  const otherQuarters = (statementData?.statement.performanceQuarters ?? []).filter(q => q !== quarterNumber);
  const estimatedQuarters = statementData?.statement.estimatedQuarters ?? [];
  const periodicLabel = (n: number) => (ar ? `مكافأة دورية ${n}` : `Periodic bonus ${n}`);
  const quarterLabel = (q: number) => (ar ? `تقييم الربع ${QUARTERS_AR[q - 1] ?? q}` : `Evaluation Q${q}`)
    + (estimatedQuarters.includes(q) ? (ar ? ' (تقديري)' : ' (estimated)') : '');
  const YL = {
    nonRecurring: ar ? 'مكافآت غير دورية' : 'Non-recurring',
    payroll: ar ? 'مكافآت الرواتب الشهرية' : 'Monthly payroll bonuses',
    total: ar ? 'إجمالي المكافآت' : 'Total bonuses',
    reference: ar ? 'الراتب المنسوب إليه' : 'Reference salary',
    percent: ar ? 'النسبة للراتب' : '% of salary',
  };
  const yearColumnCount = periodicNumbers.length + otherQuarters.length + 5;
  const yearHeads = [...periodicNumbers.map(periodicLabel), ...otherQuarters.map(quarterLabel),
    YL.nonRecurring, YL.payroll, YL.total, YL.reference, YL.percent];
  // Until the yearly items arrive, show a placeholder instead of a total that misses them.
  const statementReady = !!statementData;
  const pendingText = statementError ? (ar ? 'تعذر التحميل' : 'Failed to load') : '…';
  const pendingCells = () => Array.from({ length: yearColumnCount }, (_, i) => (
    <TableCell key={`pending${i}`} className="whitespace-nowrap text-muted-foreground">{pendingText}</TableCell>
  ));
  const yearCells = (y: StatementRow | undefined) => !statementReady ? <>{pendingCells()}</> : (
    <>
      {periodicNumbers.map(n => <TableCell key={`p${n}`} className="whitespace-nowrap">{moneyOrDash(y?.periodic[n])}</TableCell>)}
      {otherQuarters.map(q => <TableCell key={`q${q}`} className="whitespace-nowrap">{moneyOrDash(y?.performance[q])}</TableCell>)}
      <TableCell className="whitespace-nowrap">{moneyOrDash(y?.nonRecurring)}</TableCell>
      <TableCell className="whitespace-nowrap">{moneyOrDash(y?.payrollBonus)}</TableCell>
      <TableCell className="whitespace-nowrap font-bold bg-primary/5">{money(y?.total ?? 0)}</TableCell>
      <TableCell className="whitespace-nowrap bg-primary/5">
        {y?.referenceSalary == null ? '—' : money(y.referenceSalary)}
        {!!y && y.rosterAllowance > 0 && y.profileGross !== null && (
          <span className="block text-xs text-muted-foreground">
            {money(y.profileGross)} + {money(y.rosterAllowance)} {ar ? 'روستر' : 'roster'}
          </span>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap font-bold text-primary bg-primary/5">{pctOrDash(y?.percent ?? null)}</TableCell>
    </>
  );
  const yearTotalCells = (t: StatementTotals | undefined) => !statementReady ? <>{pendingCells()}</> : (
    <>
      {periodicNumbers.map(n => <TableCell key={`tp${n}`} className="whitespace-nowrap">{moneyOrDash(t?.periodic[n])}</TableCell>)}
      {otherQuarters.map(q => <TableCell key={`tq${q}`} className="whitespace-nowrap">{moneyOrDash(t?.performance[q])}</TableCell>)}
      <TableCell className="whitespace-nowrap">{moneyOrDash(t?.nonRecurring)}</TableCell>
      <TableCell className="whitespace-nowrap">{moneyOrDash(t?.payrollBonus)}</TableCell>
      <TableCell className="whitespace-nowrap">{money(t?.total ?? 0)}</TableCell>
      <TableCell className="whitespace-nowrap">{money(t?.referenceSalary ?? 0)}</TableCell>
      <TableCell className="whitespace-nowrap text-primary">{pctOrDash(t?.percent ?? null)}</TableCell>
    </>
  );
  const yearExportFields = (periodic: Record<number, number> | undefined, performance: Record<number, number> | undefined,
    v: { nonRecurring?: number; payrollBonus?: number; total?: number; referenceSalary?: number | null; percent?: number | null } | undefined) => ({
    ...Object.fromEntries(periodicNumbers.map(n => [`periodic_${n}`, periodic?.[n] ?? 0])),
    ...Object.fromEntries(otherQuarters.map(q => [`evaluation_q${q}`, performance?.[q] ?? 0])),
    non_recurring: v?.nonRecurring ?? 0,
    payroll_bonus: v?.payrollBonus ?? 0,
    year_total: v?.total ?? 0,
    reference_salary: v?.referenceSalary ?? '',
    salary_percent: v?.percent == null ? '' : Number(v.percent.toFixed(2)),
  });
  const exportColumns = useMemo(() => {
    const at = REPORT_COLUMNS.findIndex(c => c.key === 'amount') + 1;
    const q = quarterNumber;
    return [
      ...REPORT_COLUMNS.slice(0, at),
      ...periodicNumbers.map(n => ({ headerAr: `مكافأة دورية ${n}`, headerEn: `Periodic bonus ${n}`, key: `periodic_${n}` })),
      ...otherQuarters.map(o => ({ headerAr: `تقييم الربع ${QUARTERS_AR[o - 1] ?? o}`, headerEn: `Evaluation Q${o}`, key: `evaluation_q${o}` })),
      { headerAr: 'مكافآت غير دورية', headerEn: 'Non-recurring', key: 'non_recurring' },
      { headerAr: 'مكافآت الرواتب الشهرية', headerEn: 'Monthly payroll bonuses', key: 'payroll_bonus' },
      { headerAr: `إجمالي المكافآت (شامل الربع ${QUARTERS_AR[q - 1] ?? q})`, headerEn: `Total bonuses (incl. Q${q})`, key: 'year_total' },
      { headerAr: 'الراتب المنسوب إليه', headerEn: 'Reference salary', key: 'reference_salary' },
      { headerAr: 'النسبة للراتب %', headerEn: '% of salary', key: 'salary_percent' },
      ...REPORT_COLUMNS.slice(at),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statementData, quarterNumber]);

  const stationBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    filteredRecords.forEach(r => {
      const key = r.station_name || (ar ? 'بدون محطة' : 'No Station');
      const prev = map.get(key) || { count: 0, total: 0 };
      map.set(key, { count: prev.count + 1, total: prev.total + r.amount });
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'ar'));
  }, [filteredRecords, ar]);

  const statsCards = useMemo(() => [
    { label: ar ? 'عدد الموظفين' : 'Employees', value: String(filteredRecords.length), icon: Users, color: 'text-primary', bg: 'bg-primary/10' },
    {
      label: ar ? 'إجمالي المكافآت' : 'Total Bonuses',
      value: totalAmount.toLocaleString() + (ar ? ' ج.م' : ' EGP'),
      sub: totalGrossSalary > 0 ? `${bonusToGrossPct.toFixed(2)}% ${ar ? 'من إجمالي الرواتب' : 'of Total Salaries'}` : undefined,
      icon: Wallet, color: 'text-green-600', bg: 'bg-green-100',
    },
    {
      label: ar ? `إجمالي مكافآت ${year} (بدون العيديات)` : `${year} total bonuses (excl. Eid)`,
      value: statementReady ? money(yearTotals.total) + (ar ? ' ج.م' : ' EGP') : pendingText,
      sub: statementReady && yearTotals.percent !== null ? `${yearTotals.percent.toFixed(2)}% ${ar ? 'من الراتب المنسوب إليه' : 'of reference salary'}` : undefined,
      icon: Award, color: 'text-primary', bg: 'bg-primary/10',
    },
    { label: ar ? 'متوسط التقييم' : 'Avg Score', value: avgScore.toFixed(2) + ' / 5', icon: Star, color: 'text-amber-600', bg: 'bg-amber-100' },
    { label: ar ? 'عدد المحطات' : 'Stations', value: String(uniqueStationsCount), icon: Building2, color: 'text-blue-600', bg: 'bg-blue-100' },
    { label: ar ? 'عدد البنوك' : 'Banks', value: String(uniqueBanksCount), icon: Landmark, color: 'text-amber-600', bg: 'bg-amber-100' },
  ], [filteredRecords, totalAmount, totalGrossSalary, bonusToGrossPct, avgScore, uniqueStationsCount, uniqueBanksCount, ar, yearTotals, year, statementReady, pendingText]);

  const stationGroupedRows = useMemo(() => buildStationGroupRows(filteredRecords as any), [filteredRecords]);

  const getExportData = () => buildStationSubtotalExportRows(
    filteredRecords.map((r) => {
      const y = yearRows.get(r.employee_id);
      return {
        ...r,
        employee_name: ar ? r.employee_name : (r.employee_name_en || r.employee_name),
        calc_details: `${r.gross_salary.toLocaleString()} × ${r.percentage}% = ${r.amount.toLocaleString()}`,
        ...yearExportFields(y?.periodic, y?.performance, y),
      };
    }) as any,
    { isArabic: ar, includeGrossSalary: true },
  ).map((row: any) => {
    if (row.__rowType !== 'subtotal') return row;
    const t = stationYearTotals.get(row.station_name) ?? stationYearTotals.get('');
    return { ...row, ...yearExportFields(t?.periodic, t?.performance, t) };
  });

  const reportTitle = ar ? `مكافأة التقييم - ${quarter} ${year}` : `Performance Bonus - ${quarter} ${year}`;
  const getExportSummaryCards = () => [
    ...statsCards.map(c => ({ label: c.label, value: c.value })),
    ...stationBreakdown.map(([name, data]) => ({ label: `${name} (${data.count})`, value: data.total.toLocaleString() })),
  ];

  const yearItemsLoaded = () => {
    if (statementReady) return true;
    toast.info(ar ? 'جارٍ تحميل بنود مكافآت السنة، حاول بعد لحظات' : 'Yearly bonus items are still loading, try again shortly');
    return false;
  };
  const handleExportPDF = () => yearItemsLoaded() && exportBilingualPDF({
    titleAr: `مكافأة التقييم - ${quarter} ${year}`,
    titleEn: `Performance Bonus - ${quarter} ${year}`,
    data: getExportData(), columns: exportColumns,
    fileName: `perf_bonus_${quarter}_${year}`, summaryCards: getExportSummaryCards(),
  });
  const handleExportExcel = () => yearItemsLoaded() && exportBilingualCSV({
    titleAr: `مكافأة التقييم - ${quarter} ${year}`,
    titleEn: `Performance Bonus - ${quarter} ${year}`,
    data: getExportData(), columns: exportColumns,
    fileName: `perf_bonus_${quarter}_${year}`, summaryCards: getExportSummaryCards(),
  });
  const handlePrintReport = () => yearItemsLoaded() && handlePrint(reportTitle, getExportSummaryCards());

  const rateInput = (r: Row) => (
    <div className="relative w-24">
      <Input
        type="text"
        inputMode="decimal"
        value={pctDrafts[r.employee_id] ?? formatPct(r.percentage)}
        onChange={(e) => handlePctChange(r.employee_id, e.target.value)}
        onBlur={(e) => handlePctBlur(r.employee_id, e.target.value)}
        onFocus={(e) => e.target.select()}
        className="h-8 pe-6 text-sm"
        aria-label={ar ? 'نسبة المكافأة' : 'Bonus rate'}
      />
      <span className="absolute top-1/2 -translate-y-1/2 end-2 text-xs text-muted-foreground pointer-events-none">%</span>
    </div>
  );
  const quarterNameAr = QUARTERS_AR[quarterNumber - 1] ?? quarter;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className={cn("flex items-center justify-between flex-wrap gap-3", isRTL && "flex-row-reverse")}>
            <CardTitle className={cn("flex items-center gap-2", isRTL && "flex-row-reverse")}>
              <Award className="w-5 h-5 text-primary" />
              {ar ? 'مكافأة التقييم الدورية' : 'Periodic Performance Bonus'}
            </CardTitle>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link to="/performance">
                <ExternalLink className="w-4 h-4" />
                {ar ? 'إدارة التقييمات' : 'Manage Evaluations'}
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className={cn("grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4")}>
            <div className="space-y-2">
              <Label className={cn(isRTL && "text-right block")}>{ar ? 'السنة' : 'Year'}</Label>
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {years.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className={cn(isRTL && "text-right block")}>{ar ? 'الربع' : 'Quarter'}</Label>
              <Select value={quarter} onValueChange={setQuarter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Q1">{ar ? 'الربع الأول' : 'Q1'}</SelectItem>
                  <SelectItem value="Q2">{ar ? 'الربع الثاني' : 'Q2'}</SelectItem>
                  <SelectItem value="Q3">{ar ? 'الربع الثالث' : 'Q3'}</SelectItem>
                  <SelectItem value="Q4">{ar ? 'الربع الرابع' : 'Q4'}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className={cn(isRTL && "text-right block")}>{ar ? 'استبعاد من لم يتم' : 'Exclude employees under'}</Label>
              <Select value={minMonths} onValueChange={setMinMonths}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">{ar ? 'لا استبعاد' : 'No exclusion'}</SelectItem>
                  {[1, 2, 3, 4, 5, 6, 9, 12].map(m => (
                    <SelectItem key={m} value={String(m)}>
                      {m} {ar ? (m === 1 ? 'شهر' : 'أشهر') : (m === 1 ? 'month' : 'months')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className={cn(isRTL && "text-right block")}>{ar ? 'تاريخ الاحتساب' : 'Calculation Date'}</Label>
              <Input
                type="date"
                value={calcDate}
                onChange={(e) => setCalcDate(e.target.value)}
                dir="ltr"
              />
              <p className="text-[10px] text-muted-foreground leading-tight">
                {ar ? 'يُستبعد من لم يتم المدة المحددة إلا 10 أيام من هذا التاريخ' : 'Excludes employees who have not completed the period (minus 10 days) from this date'}
              </p>
            </div>
            <div className="flex items-end gap-2 flex-wrap">
              <Button onClick={handleRun} disabled={loading} className="gap-2 min-w-[160px]">
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {ar ? 'احتساب المكافآت' : 'Calculate Bonuses'}
              </Button>
              <Button onClick={handleSaveReport} disabled={savingReport || rows.length === 0} variant="secondary" className="gap-2 min-w-[140px]">
                {savingReport ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {ar ? 'حفظ التقرير' : 'Save Report'}
              </Button>
              <Button onClick={handleSendToEmployees} disabled={sendingReport || !hasSaved || rows.length === 0} variant="default" className="gap-2 min-w-[160px]">
                {sendingReport ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {ar ? 'إرسال للموظف' : 'Send to Employee'}
              </Button>
              {hasSaved && (
                <Badge variant="outline" className="h-9 px-2 text-xs">
                  {sentCount > 0 ? (ar ? `مرسل ${sentCount}` : `Sent ${sentCount}`) : (ar ? 'محفوظ' : 'Saved')}
                </Badge>
              )}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {ar ? 'يتم سحب نسبة المكافأة من كل تقييم معتمد للفترة المختارة، واحتساب المبلغ = الراتب الإجمالي × النسبة.' : 'Bonus percentage is taken from each review for the selected period; amount = gross salary × percentage.'}
          </p>
        </CardContent>
      </Card>

      {rows.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {statsCards.map((stat, i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <div className={cn("flex items-center gap-3", isRTL && "flex-row-reverse")}>
                  <div className={cn("p-2.5 rounded-lg", stat.bg)}>
                    <stat.icon className={cn("w-5 h-5", stat.color)} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">{stat.label}</p>
                    <p className="text-lg font-bold">{stat.value}</p>
                    {(stat as any).sub && (
                      <p className="text-[11px] font-semibold text-green-700 mt-0.5">{(stat as any).sub}</p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {rows.length > 0 && stationBreakdown.length > 1 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className={cn("text-sm flex items-center gap-2", isRTL && "flex-row-reverse")}>
              <Building2 className="w-4 h-4 text-primary" />
              {ar ? 'إجمالي كل محطة' : 'Station Totals'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {stationBreakdown.map(([name, data]) => (
                <div key={name} className="border rounded-lg p-3 bg-muted/30">
                  <p className="text-xs text-muted-foreground truncate">{name}</p>
                  <p className="text-base font-bold text-primary mt-1">{data.total.toLocaleString()}</p>
                  <p className="text-[11px] text-muted-foreground">{data.count} {ar ? 'موظف' : 'employees'}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className={cn("flex flex-col gap-4")}>
            <div className={cn("flex items-center justify-between flex-wrap gap-2", isRTL && "flex-row-reverse")}>
              <CardTitle className={cn("flex items-center gap-2", isRTL && "flex-row-reverse")}>
                {reportTitle}
                <Badge variant="secondary">{filteredRecords.length}{rows.length !== filteredRecords.length ? ` / ${rows.length}` : ''}</Badge>
              </CardTitle>
              {rows.length > 0 && (
                <div className={cn("flex items-center gap-2", isRTL && "flex-row-reverse")}>
                  <Button variant="outline" size="sm" onClick={handlePrintReport} className="gap-1.5">
                    <Printer className="w-4 h-4" />{ar ? 'طباعة' : 'Print'}
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleExportPDF} className="gap-1.5">
                    <FileText className="w-4 h-4" />{ar ? 'معاينة PDF' : 'Preview PDF'}
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleExportExcel} className="gap-1.5">
                    <FileSpreadsheet className="w-4 h-4" />Excel
                  </Button>
                  <Badge variant="outline" className="text-sm px-3 py-1">
                    {ar ? 'الإجمالي:' : 'Total:'} {totalAmount.toLocaleString()} {ar ? 'ج.م' : 'EGP'}
                  </Badge>
                </div>
              )}
            </div>

            {rows.length > 0 && (
              <div className={cn("flex flex-wrap items-end gap-3", isRTL && "flex-row-reverse")}>
                <div className="space-y-1 min-w-[200px]">
                  <Label className="text-xs text-muted-foreground">{ar ? 'بحث' : 'Search'}</Label>
                  <div className="relative">
                    <Search className={cn("absolute top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground", isRTL ? "right-2.5" : "left-2.5")} />
                    <Input placeholder={ar ? 'اسم أو رقم وظيفي...' : 'Name or ID...'} value={searchText} onChange={e => setSearchText(e.target.value)} className={cn("h-9", isRTL ? "pr-8" : "pl-8")} />
                  </div>
                </div>
                <div className="space-y-1 min-w-[150px]">
                  <Label className="text-xs text-muted-foreground">{ar ? 'المحطة' : 'Station'}</Label>
                  <Select value={filterStation} onValueChange={setFilterStation}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{ar ? 'الكل' : 'All'}</SelectItem>
                      {stations.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 min-w-[150px]">
                  <Label className="text-xs text-muted-foreground">{ar ? 'القسم' : 'Department'}</Label>
                  <Select value={filterDepartment} onValueChange={setFilterDepartment}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{ar ? 'الكل' : 'All'}</SelectItem>
                      {departments.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 min-w-[130px]">
                  <Label className="text-xs text-muted-foreground">{ar ? 'الدرجة الوظيفية' : 'Job Degree'}</Label>
                  <Select value={filterLevel} onValueChange={setFilterLevel}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{ar ? 'الكل' : 'All'}</SelectItem>
                      {levels.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 min-w-[150px]">
                  <Label className="text-xs text-muted-foreground">{ar ? 'البنك' : 'Bank'}</Label>
                  <Select value={filterBank} onValueChange={setFilterBank}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{ar ? 'الكل' : 'All'}</SelectItem>
                      {banks.map(b => <SelectItem key={b} value={b}>{b}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {hasActiveFilters && (
                  <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9 gap-1 text-destructive">
                    <X className="w-3.5 h-3.5" />{ar ? 'مسح' : 'Clear'}
                  </Button>
                )}
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : rows.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground">{ar ? 'لا توجد تقييمات مع نسبة مكافأة لهذه الفترة' : 'No reviews with bonus percentage for this period'}</div>
          ) : filteredRecords.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground">{ar ? 'لا توجد نتائج تطابق الفلاتر' : 'No results match the filters'}</div>
          ) : isMobile ? (
            <div className="space-y-3">
              {filteredRecords.map(r => {
                const y = yearRows.get(r.employee_id);
                const items: [string, string][] = [
                  ...periodicNumbers.filter(n => y?.periodic[n]).map(n => [periodicLabel(n), money(y!.periodic[n])] as [string, string]),
                  ...otherQuarters.filter(q => y?.performance[q]).map(q => [quarterLabel(q), money(y!.performance[q])] as [string, string]),
                  ...(y?.nonRecurring ? [[YL.nonRecurring, money(y.nonRecurring)] as [string, string]] : []),
                  ...(y?.payrollBonus ? [[YL.payroll, money(y.payrollBonus)] as [string, string]] : []),
                  [YL.reference, y?.referenceSalary == null ? '—' : money(y.referenceSalary)],
                ];
                return (
                  <div key={r.employee_id} className="border rounded-lg p-4 space-y-2 text-sm">
                    <div>
                      <p className="font-bold whitespace-pre-wrap break-words">{ar ? r.employee_name : (r.employee_name_en || r.employee_name)}</p>
                      <p className="text-muted-foreground whitespace-pre-wrap break-words">{r.employee_code} · {r.station_name} · {r.department_name}</p>
                    </div>
                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">{ar ? 'الإجمالي' : 'Gross'}</span><span>{r.gross_salary.toLocaleString()}</span></div>
                    <div className="flex justify-between items-center gap-3"><span className="text-muted-foreground">{ar ? 'النسبة' : 'Rate'}</span>{rateInput(r)}</div>
                    <div className="flex justify-between gap-3 font-semibold"><span>{ar ? `مبلغ الربع ${quarterNameAr}` : `${quarter} amount`}</span><span>{r.amount.toLocaleString()}</span></div>
                    {statementReady && items.map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3"><span className="text-muted-foreground">{k}</span><span>{v}</span></div>
                    ))}
                    <div className="flex justify-between gap-3 border-t pt-2 font-bold">
                      <span>{YL.total}</span>{statementReady
                        ? <span>{money(y?.total ?? 0)} · <span className="text-primary">{pctOrDash(y?.percent ?? null)}</span></span>
                        : <span className="text-muted-foreground">{pendingText}</span>}
                    </div>
                  </div>
                );
              })}
              <div className="border rounded-lg p-4 bg-muted/50 text-sm font-bold space-y-1">
                <div className="flex justify-between gap-3"><span>{ar ? `إجمالي الربع ${quarterNameAr}` : `${quarter} total`}</span><span>{totalAmount.toLocaleString()}</span></div>
                <div className="flex justify-between gap-3"><span>{YL.total}</span>{statementReady
                  ? <span>{money(yearTotals.total)} · <span className="text-primary">{pctOrDash(yearTotals.percent)}</span></span>
                  : <span className="text-muted-foreground">{pendingText}</span>}</div>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto border rounded-lg" ref={reportRef}>
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted">
                    <TableHead colSpan={8} className="text-center border-e">{ar ? 'بيانات الموظف' : 'Employee'}</TableHead>
                    <TableHead colSpan={5} className="text-center border-e">{ar ? `مكافأة الربع ${quarterNameAr} ${year}` : `${quarter} ${year} bonus`}</TableHead>
                    <TableHead colSpan={yearColumnCount} className="text-center border-e">{ar ? `مكافآت سنة ${year} (بدون العيديات)` : `${year} bonuses (excl. Eid)`}</TableHead>
                    <TableHead colSpan={4} className="text-center">{ar ? 'بيانات البنك' : 'Bank'}</TableHead>
                  </TableRow>
                  <TableRow className="bg-muted/50">
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>#</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'الاسم' : 'Name'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'الرقم الوظيفي' : 'ID'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'المحطة' : 'Station'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'القسم' : 'Department'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'الوظيفة' : 'Job Title'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'الدرجة الوظيفية' : 'Job Degree'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'تاريخ التعيين' : 'Hire Date'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'الإجمالي' : 'Gross'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'التقييم' : 'Score'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'النسبة' : 'Rate'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'تفاصيل الحساب' : 'Calculation'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'المبلغ' : 'Amount'}</TableHead>
                    {yearHeads.map(h => <TableHead key={h} className={cn("whitespace-nowrap", isRTL && "text-right")}>{h}</TableHead>)}
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'رقم الحساب' : 'Account No.'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'ID البنكي' : 'Bank ID'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'اسم البنك' : 'Bank Name'}</TableHead>
                    <TableHead className={cn("whitespace-nowrap", isRTL && "text-right")}>{ar ? 'نوع الحساب' : 'Account Type'}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(() => {
                    let detailIndex = 0;
                    return stationGroupedRows.map((row: any) => {
                      if (row.type === 'subtotal') {
                        return (
                          <TableRow key={row.key} className="bg-primary/5 font-semibold border-t-2 border-primary/20">
                            <TableCell colSpan={8} className={cn(isRTL ? 'text-right' : 'text-left')}>
                              {ar ? `مجموع ${row.stationName || 'بدون محطة'}` : `${row.stationName || 'No Station'} Subtotal`} ({row.count})
                            </TableCell>
                            <TableCell>{row.grossSalary.toLocaleString()}</TableCell>
                            <TableCell></TableCell>
                            <TableCell></TableCell>
                            <TableCell></TableCell>
                            <TableCell className="font-semibold">{row.amount.toLocaleString()}</TableCell>
                            {yearTotalCells(stationYearTotals.get(row.stationName || ''))}
                            <TableCell></TableCell>
                            <TableCell></TableCell>
                            <TableCell></TableCell>
                            <TableCell></TableCell>
                          </TableRow>
                        );
                      }
                      detailIndex += 1;
                      const r = row.record as Row;
                      return (
                        <TableRow key={row.key}>
                          <TableCell>{detailIndex}</TableCell>
                          <TableCell className="font-medium whitespace-nowrap">{ar ? r.employee_name : (r.employee_name_en || r.employee_name)}</TableCell>
                          <TableCell>{r.employee_code}</TableCell>
                          <TableCell>{r.station_name}</TableCell>
                          <TableCell>{r.department_name}</TableCell>
                          <TableCell>{r.job_title}</TableCell>
                          <TableCell>{r.job_level ? <Badge variant="outline" className={cn("font-mono text-xs font-bold", getJobDegreeBadgeClass(r.job_level))}>{r.job_level}</Badge> : '-'}</TableCell>
                          <TableCell dir="ltr">{r.hire_date}</TableCell>
                          <TableCell>{r.gross_salary.toLocaleString()}</TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-1">
                              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                              {r.score.toFixed(2)}/5
                            </span>
                          </TableCell>
                          <TableCell>
                            {rateInput(r)}
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap" dir="ltr">
                            <span className="inline-flex items-center gap-1">
                              <Calculator className="w-3 h-3 text-muted-foreground" />
                              {r.gross_salary.toLocaleString()} × {r.percentage}% = <span className="font-semibold text-primary">{r.amount.toLocaleString()}</span>
                            </span>
                          </TableCell>
                          <TableCell className="font-semibold">{r.amount.toLocaleString()}</TableCell>
                          {yearCells(yearRows.get(r.employee_id))}
                          <TableCell>{r.bank_account_number}</TableCell>
                          <TableCell>{r.bank_id_number}</TableCell>
                          <TableCell>{r.bank_name}</TableCell>
                          <TableCell>{r.bank_account_type}</TableCell>
                        </TableRow>
                      );
                    });
                  })()}
                  <TableRow className="bg-muted/70 font-bold border-t-2">
                    <TableCell colSpan={8} className={cn(isRTL ? "text-right" : "text-left")}>
                      {ar ? 'الإجمالي الكلي' : 'Grand Total'}
                    </TableCell>
                    <TableCell className="font-bold">{totalGrossSalary.toLocaleString()}</TableCell>
                    <TableCell></TableCell>
                    <TableCell className="font-bold text-green-700">{totalGrossSalary > 0 ? bonusToGrossPct.toFixed(2) + '%' : '-'}</TableCell>
                    <TableCell className="text-xs text-muted-foreground" dir="ltr">
                      {ar ? 'المكافآت / الرواتب' : 'Bonuses / Salaries'}
                    </TableCell>
                    <TableCell className="font-bold">{totalAmount.toLocaleString()}</TableCell>
                    {yearTotalCells(yearTotals)}
                    <TableCell></TableCell>
                    <TableCell></TableCell>
                    <TableCell></TableCell>
                    <TableCell></TableCell>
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
