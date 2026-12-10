import { useState, useMemo, useCallback, useEffect } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { Wallet, TrendingUp, TrendingDown, Banknote, Download, Printer, FileText, Building2, MapPin, RefreshCw } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area, LineChart, Line } from 'recharts';
import { usePayrollData, ProcessedPayroll } from '@/contexts/PayrollDataContext';
import { useReportExport } from '@/hooks/useReportExport';
import { stationLocations } from '@/data/stationLocations';
import { initialDepartments } from '@/data/departments';
import { exportMonthlyByStationExcel } from '@/lib/monthlyByStationExcel';
import { exportEmployeeDetailExcel, type EDRow, type EDKpi } from '@/lib/employeeDetailExcel';
import { toast } from 'sonner';
import { SalaryComparison } from '@/components/reports/SalaryComparison';
import { PayrollAttachmentReport } from '@/components/reports/PayrollAttachmentReport';
import { BonusQuarterReport } from '@/components/reports/BonusQuarterReport';
import { useQueryClient } from '@tanstack/react-query';

const COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#f97316', '#14b8a6', '#6366f1', '#84cc16', '#e11d48', '#0ea5e9', '#a855f7'];

// Link Cargo is treated as a separate company (not just a station)
const LINK_CARGO_KEYS = ['capital', 'lkcargo_alex'];
const isLinkCargo = (k?: string) => !!k && LINK_CARGO_KEYS.includes(k);

type MonthlyStationTotals = {
  count: number; basic: number; transport: number; incentives: number; stationAllowance: number;
  mobileAllowance: number; livingAllowance: number; overtimePay: number; bonuses: number; gross: number;
  insurance: number; loans: number; advances: number; leaveDeduction: number; penalty: number; mobileBill: number;
  totalDeductions: number; net: number;
  employerInsurance: number; healthInsurance: number; incomeTax: number;
};

const monthlyTotalKeys: (keyof MonthlyStationTotals)[] = [
  'count', 'basic', 'transport', 'incentives', 'stationAllowance', 'mobileAllowance', 'livingAllowance',
  'overtimePay', 'bonuses', 'gross', 'insurance', 'loans', 'advances', 'leaveDeduction', 'penalty', 'mobileBill',
  'totalDeductions', 'net',
  'employerInsurance', 'healthInsurance', 'incomeTax',
];

const createMonthlyTotals = (): MonthlyStationTotals => ({
  count: 0, basic: 0, transport: 0, incentives: 0, stationAllowance: 0, mobileAllowance: 0,
  livingAllowance: 0, overtimePay: 0, bonuses: 0, gross: 0, insurance: 0, loans: 0, advances: 0,
  leaveDeduction: 0, penalty: 0, mobileBill: 0,
  totalDeductions: 0, net: 0, employerInsurance: 0, healthInsurance: 0, incomeTax: 0,
});

const addMonthlyTotals = (target: MonthlyStationTotals, source: Partial<MonthlyStationTotals>) => {
  monthlyTotalKeys.forEach(k => { target[k] += Number(source[k] || 0); });
};

const SalaryReports = () => {
  const { language, isRTL } = useLanguage();
  const ar = language === 'ar';
  const { payrollEntries, refreshPayroll } = usePayrollData();
  const queryClient = useQueryClient();
  const { reportRef, handlePrint, exportToCSV, exportToPDF, exportBilingualPDF, exportBilingualCSV } = useReportExport();

  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [selectedMonth, setSelectedMonth] = useState(String(new Date().getMonth() + 1).padStart(2, '0'));
  const [station, setStation] = useState('all');
  const [department, setDepartment] = useState('all');
  const [activeTab, setActiveTab] = useState('overview');
  const [empCompanyTab, setEmpCompanyTab] = useState<'aero' | 'cargo'>('aero');
  const [stationCompanyTab, setStationCompanyTab] = useState<'aero' | 'cargo'>('aero');

  // Always fetch fresh data on mount
  useEffect(() => {
    refreshPayroll();
  }, []);

  const monthNamesAr = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  const monthNamesEn = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const monthNames = ar ? monthNamesAr : monthNamesEn;

  // Filter payroll entries
  const filtered = useMemo(() =>
    payrollEntries.filter(e =>
      e.year === selectedYear &&
      (selectedMonth === 'all' || e.month === selectedMonth) &&
      (station === 'all' || e.stationLocation === station) &&
      (department === 'all' || e.department === department)
    ), [payrollEntries, selectedYear, selectedMonth, station, department]
  );

  // Unique departments from data
  const departments = useMemo(() => {
    const set = new Set(payrollEntries.map(e => e.department));
    return Array.from(set);
  }, [payrollEntries]);

  // Monthly aggregates
  const monthlySalaries = useMemo(() =>
    monthNamesAr.map((_, i) => {
      const m = String(i + 1).padStart(2, '0');
      const me = filtered.filter(e => e.month === m);
      return {
        month: monthNames[i],
        monthNum: m,
        basic: me.reduce((s, e) => s + e.basicSalary, 0),
        transport: me.reduce((s, e) => s + e.transportAllowance, 0),
        incentives: me.reduce((s, e) => s + e.incentives, 0),
        stationAllowance: me.reduce((s, e) => s + e.stationAllowance, 0),
        mobileAllowance: me.reduce((s, e) => s + e.mobileAllowance, 0),
        livingAllowance: me.reduce((s, e) => s + e.livingAllowance, 0),
        overtimePay: me.reduce((s, e) => s + e.overtimePay, 0),
        bonuses: me.reduce((s, e) => s + e.bonusAmount, 0),
        gross: me.reduce((s, e) => s + e.gross, 0),
        insurance: me.reduce((s, e) => s + e.employeeInsurance, 0),
        loans: me.reduce((s, e) => s + e.loanPayment, 0),
        advances: me.reduce((s, e) => s + e.advanceAmount, 0),
        mobileBill: me.reduce((s, e) => s + e.mobileBill, 0),
        leaveDeduction: me.reduce((s, e) => s + e.leaveDeduction, 0),
        penalty: me.reduce((s, e) => s + e.penaltyAmount, 0),
        totalDeductions: me.reduce((s, e) => s + e.totalDeductions, 0),
        net: me.reduce((s, e) => s + e.netSalary, 0),
        employerInsurance: me.reduce((s, e) => s + e.employerSocialInsurance, 0),
        healthInsurance: me.reduce((s, e) => s + e.healthInsurance, 0),
        incomeTax: me.reduce((s, e) => s + e.incomeTax, 0),
        count: me.length,
      };
    }), [filtered, monthNames]
  );

  const activeMonths = monthlySalaries.filter(m => m.count > 0);

  // KPIs
  const totalNet = filtered.reduce((s, e) => s + e.netSalary, 0);
  const totalGross = filtered.reduce((s, e) => s + e.gross, 0);
  const totalDeductions = filtered.reduce((s, e) => s + e.totalDeductions, 0);
  const totalEmployer = filtered.reduce((s, e) => s + e.employerSocialInsurance + e.healthInsurance + e.incomeTax, 0);
  const uniqueEmps = new Set(filtered.map(e => e.employeeId)).size;
  const avgSalary = uniqueEmps > 0 ? Math.round(totalNet / uniqueEmps) : 0;

  const computeStats = (entries: typeof filtered) => {
    const tNet = entries.reduce((s, e) => s + e.netSalary, 0);
    const tGross = entries.reduce((s, e) => s + e.gross, 0);
    const tDed = entries.reduce((s, e) => s + e.totalDeductions, 0);
    const tEmp = entries.reduce((s, e) => s + e.employerSocialInsurance + e.healthInsurance + e.incomeTax, 0);
    const emps = new Set(entries.map(e => e.employeeId)).size;
    const avg = emps > 0 ? Math.round(tNet / emps) : 0;
    return [
      { label: ar ? 'إجمالي الصافي' : 'Total Net', value: tNet.toLocaleString(), icon: Wallet, color: 'text-primary', bg: 'bg-primary/10' },
      { label: ar ? 'إجمالي الإجمالي' : 'Total Gross', value: tGross.toLocaleString(), icon: Banknote, color: 'text-green-600', bg: 'bg-green-100' },
      { label: ar ? 'إجمالي الخصومات' : 'Total Deductions', value: tDed.toLocaleString(), icon: TrendingDown, color: 'text-destructive', bg: 'bg-destructive/10' },
      { label: ar ? 'مساهمات الشركة' : 'Company Cost', value: tEmp.toLocaleString(), icon: TrendingUp, color: 'text-blue-600', bg: 'bg-blue-100' },
      { label: ar ? 'متوسط الراتب' : 'Avg Salary', value: avg.toLocaleString(), icon: Banknote, color: 'text-amber-600', bg: 'bg-amber-100' },
      { label: ar ? 'عدد الموظفين' : 'Employees', value: String(emps), icon: Building2, color: 'text-purple-600', bg: 'bg-purple-100' },
    ];
  };
  const stats = computeStats(filtered);
  const aeroFiltered = useMemo(() => filtered.filter(e => !isLinkCargo(e.stationLocation)), [filtered]);
  const cargoFiltered = useMemo(() => filtered.filter(e => isLinkCargo(e.stationLocation)), [filtered]);
  const aeroStats = useMemo(() => computeStats(aeroFiltered), [aeroFiltered, ar]);
  const cargoStats = useMemo(() => computeStats(cargoFiltered), [cargoFiltered, ar]);

  const renderStatsGrid = (s: ReturnType<typeof computeStats>) => (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
      {s.map((stat, i) => (
        <Card key={i}><CardContent className="p-4">
          <div className={cn("flex items-center gap-3", isRTL && "flex-row-reverse")}>
            <div className={cn("p-2 rounded-lg", stat.bg)}><stat.icon className={cn("w-5 h-5", stat.color)} /></div>
            <div><p className="text-xs text-muted-foreground">{stat.label}</p><p className="text-lg font-bold">{stat.value}</p></div>
          </div>
        </CardContent></Card>
      ))}
    </div>
  );


  // By station
  const stationData = useMemo(() => {
    const map = new Map<string, { count: number; basic: number; gross: number; deductions: number; net: number; employer: number }>();
    filtered.forEach(e => {
      if (!map.has(e.stationLocation)) map.set(e.stationLocation, { count: 0, basic: 0, gross: 0, deductions: 0, net: 0, employer: 0 });
      const s = map.get(e.stationLocation)!;
      s.count++;
      s.basic += e.basicSalary;
      s.gross += e.gross;
      s.deductions += e.totalDeductions;
      s.net += e.netSalary;
      s.employer += e.employerSocialInsurance + e.healthInsurance + e.incomeTax;
    });
    return Array.from(map.entries()).map(([key, v], i) => {
      const st = stationLocations.find(s => s.value === key);
      return { key, name: st ? (ar ? st.labelAr : st.labelEn) : key, ...v, color: COLORS[i % COLORS.length] };
    });
  }, [filtered, ar]);

  // By department
  const deptData = useMemo(() => {
    const map = new Map<string, { count: number; gross: number; net: number; deductions: number }>();
    filtered.forEach(e => {
      if (!map.has(e.department)) map.set(e.department, { count: 0, gross: 0, net: 0, deductions: 0 });
      const s = map.get(e.department)!;
      s.count++;
      s.gross += e.gross;
      s.net += e.netSalary;
      s.deductions += e.totalDeductions;
    });
    return Array.from(map.entries()).map(([name, v], i) => ({ name, ...v, color: COLORS[i % COLORS.length] }));
  }, [filtered]);

  // Allowance/deduction breakdown
  const allowanceBreakdown = useMemo(() => [
    { name: ar ? 'بدل مواصلات' : 'Transport', value: filtered.reduce((s, e) => s + e.transportAllowance, 0), color: '#3b82f6' },
    { name: ar ? 'حوافز' : 'Incentives', value: filtered.reduce((s, e) => s + e.incentives, 0), color: '#22c55e' },
    { name: ar ? 'بدل محطة' : 'Station', value: filtered.reduce((s, e) => s + e.stationAllowance, 0), color: '#f59e0b' },
    { name: ar ? 'بدل محمول' : 'Mobile', value: filtered.reduce((s, e) => s + e.mobileAllowance, 0), color: '#8b5cf6' },
    { name: ar ? 'بدل معيشة' : 'Living', value: filtered.reduce((s, e) => s + e.livingAllowance, 0), color: '#06b6d4' },
    { name: ar ? 'أجر إضافي' : 'Overtime', value: filtered.reduce((s, e) => s + e.overtimePay, 0), color: '#ec4899' },
    { name: ar ? 'مكافآت' : 'Bonuses', value: filtered.reduce((s, e) => s + e.bonusAmount, 0), color: '#f97316' },
  ].filter(a => a.value > 0), [filtered, ar]);

  // Monthly by station aggregate
  const monthlyByStation = useMemo(() => {
    const result: Array<{ stationKey: string; stationName: string; month: string; monthNum: string; count: number; basic: number; transport: number; incentives: number; stationAllowance: number; mobileAllowance: number; livingAllowance: number; overtimePay: number; bonuses: number; gross: number; insurance: number; loans: number; advances: number; mobileBill: number; leaveDeduction: number; penalty: number; totalDeductions: number; net: number; employerInsurance: number; healthInsurance: number; incomeTax: number }> = [];
    const yearFiltered = payrollEntries.filter(e => e.year === selectedYear && (selectedMonth === 'all' || e.month === selectedMonth) && (department === 'all' || e.department === department));
    const stationsInData = new Set(yearFiltered.map(e => e.stationLocation));
    stationsInData.forEach(stKey => {
      const stObj = stationLocations.find(s => s.value === stKey);
      const stLabel = stObj ? (ar ? stObj.labelAr : stObj.labelEn) : stKey;
      monthNamesAr.forEach((_, i) => {
        const m = String(i + 1).padStart(2, '0');
        const me = yearFiltered.filter(e => e.stationLocation === stKey && e.month === m);
        if (me.length === 0) return;
        result.push({
          stationKey: stKey, stationName: stLabel, month: monthNames[i], monthNum: m, count: me.length,
          basic: me.reduce((s, e) => s + e.basicSalary, 0), transport: me.reduce((s, e) => s + e.transportAllowance, 0),
          incentives: me.reduce((s, e) => s + e.incentives, 0), stationAllowance: me.reduce((s, e) => s + e.stationAllowance, 0),
          mobileAllowance: me.reduce((s, e) => s + e.mobileAllowance, 0), livingAllowance: me.reduce((s, e) => s + e.livingAllowance, 0),
          overtimePay: me.reduce((s, e) => s + e.overtimePay, 0), bonuses: me.reduce((s, e) => s + e.bonusAmount, 0),
          gross: me.reduce((s, e) => s + e.gross, 0), insurance: me.reduce((s, e) => s + e.employeeInsurance, 0),
          loans: me.reduce((s, e) => s + e.loanPayment, 0), advances: me.reduce((s, e) => s + e.advanceAmount, 0),
          mobileBill: me.reduce((s, e) => s + e.mobileBill, 0), leaveDeduction: me.reduce((s, e) => s + e.leaveDeduction, 0),
          penalty: me.reduce((s, e) => s + e.penaltyAmount, 0), totalDeductions: me.reduce((s, e) => s + e.totalDeductions, 0),
          net: me.reduce((s, e) => s + e.netSalary, 0), employerInsurance: me.reduce((s, e) => s + e.employerSocialInsurance, 0),
          healthInsurance: me.reduce((s, e) => s + e.healthInsurance, 0), incomeTax: me.reduce((s, e) => s + e.incomeTax, 0),
        });
      });
    });
    return result;
  }, [payrollEntries, selectedYear, selectedMonth, department, monthNames, ar]);

  // Group monthlyByStation by station for printing
  const handlePrintMonthlyByStation = useCallback((companyTab?: 'aero' | 'cargo') => {
    const monthLabel = selectedMonth !== 'all' ? (ar ? monthNamesAr : monthNamesEn)[parseInt(selectedMonth) - 1] : (ar ? 'كل السنة' : 'Full Year');
    const companyLabel = companyTab === 'aero' ? (ar ? 'لينك إيرو' : 'Link Aero') : companyTab === 'cargo' ? (ar ? 'لينك كارجو' : 'Link Cargo') : '';
    const titleBase = ar ? `تقرير إجمالي بالمحطات - ${monthLabel} ${selectedYear}` : `Stations Total Report - ${monthLabel} ${selectedYear}`;
    const title = companyLabel ? `${titleBase} - ${companyLabel}` : titleBase;
    const filteredMBS = companyTab
      ? monthlyByStation.filter(r => companyTab === 'cargo' ? isLinkCargo(r.stationKey) : !isLinkCargo(r.stationKey))
      : monthlyByStation;
    const stationGroups = new Map<string, typeof monthlyByStation>();
    filteredMBS.forEach(row => {
      if (!stationGroups.has(row.stationKey)) stationGroups.set(row.stationKey, []);
      stationGroups.get(row.stationKey)!.push(row);
    });
    const headerLabels = ar
      ? ['الشهر','العدد','الأساسي','مواصلات','حوافز','بدل محطة','بدل محمول','بدل معيشة','أجر إضافي','مكافآت','الإجمالي','تأمينات','قروض','سلف','فاتورة','إجازات','جزاءات','إجمالي خصومات','الصافي','تأمينات ص.ع','صحي','ضريبة','إجمالي مساهمات ص.ع']
      : ['Month','Count','Basic','Trans.','Incent.','St.All.','Mob.All.','Living','OT','Bonus','Gross','Ins.','Loans','Adv.','Bill','Leave','Pen.','Tot.Ded','Net','Emp.Ins','Health','Tax','Total Employer'];

    let pages = '';
    const sortedStationGroupEntries = Array.from(stationGroups.entries()).sort(([a], [b]) => Number(isLinkCargo(a)) - Number(isLinkCargo(b)));
    sortedStationGroupEntries.forEach(([stKey, rows]) => {
      const stName = getStationLabel(stKey);
      const totals = { count: 0, basic: 0, transport: 0, incentives: 0, stationAllowance: 0, mobileAllowance: 0, livingAllowance: 0, overtimePay: 0, bonuses: 0, gross: 0, insurance: 0, loans: 0, advances: 0, mobileBill: 0, leaveDeduction: 0, penalty: 0, totalDeductions: 0, net: 0, employerInsurance: 0, healthInsurance: 0, incomeTax: 0 };
      rows.forEach(r => { Object.keys(totals).forEach(k => { (totals as any)[k] += (r as any)[k]; }); });
      const trs = rows.map(r => `<tr>
        <td style="font-weight:600">${r.month}</td><td>${r.count}</td>
        <td>${r.basic.toLocaleString()}</td><td>${r.transport.toLocaleString()}</td><td>${r.incentives.toLocaleString()}</td>
        <td>${r.stationAllowance.toLocaleString()}</td><td>${r.mobileAllowance.toLocaleString()}</td><td>${r.livingAllowance.toLocaleString()}</td>
        <td>${r.overtimePay.toLocaleString()}</td><td>${r.bonuses.toLocaleString()}</td>
        <td style="font-weight:bold;background:#f0fdf4">${r.gross.toLocaleString()}</td>
        <td>${r.insurance.toLocaleString()}</td><td>${r.loans.toLocaleString()}</td><td>${r.advances.toLocaleString()}</td>
        <td>${r.mobileBill.toLocaleString()}</td><td>${r.leaveDeduction.toLocaleString()}</td><td>${r.penalty.toLocaleString()}</td>
        <td style="color:#dc2626">${r.totalDeductions.toLocaleString()}</td>
        <td style="font-weight:bold;background:#eff6ff">${r.net.toLocaleString()}</td>
        <td>${r.employerInsurance.toLocaleString()}</td><td>${r.healthInsurance.toLocaleString()}</td><td>${r.incomeTax.toLocaleString()}</td>
        <td style="font-weight:bold;color:#1e40af">${(r.employerInsurance + r.healthInsurance + r.incomeTax).toLocaleString()}</td>
      </tr>`).join('');
      const totalRow = `<tr style="font-weight:bold;background:#f3f4f6">
        <td>${ar ? 'الإجمالي' : 'Total'}</td><td>${totals.count}</td>
        <td>${totals.basic.toLocaleString()}</td><td>${totals.transport.toLocaleString()}</td><td>${totals.incentives.toLocaleString()}</td>
        <td>${totals.stationAllowance.toLocaleString()}</td><td>${totals.mobileAllowance.toLocaleString()}</td><td>${totals.livingAllowance.toLocaleString()}</td>
        <td>${totals.overtimePay.toLocaleString()}</td><td>${totals.bonuses.toLocaleString()}</td>
        <td style="background:#dcfce7">${totals.gross.toLocaleString()}</td>
        <td>${totals.insurance.toLocaleString()}</td><td>${totals.loans.toLocaleString()}</td><td>${totals.advances.toLocaleString()}</td>
        <td>${totals.mobileBill.toLocaleString()}</td><td>${totals.leaveDeduction.toLocaleString()}</td><td>${totals.penalty.toLocaleString()}</td>
        <td style="color:#dc2626">${totals.totalDeductions.toLocaleString()}</td>
        <td style="background:#dbeafe">${totals.net.toLocaleString()}</td>
        <td>${totals.employerInsurance.toLocaleString()}</td><td>${totals.healthInsurance.toLocaleString()}</td><td>${totals.incomeTax.toLocaleString()}</td>
        <td style="font-weight:bold;color:#1e40af">${(totals.employerInsurance + totals.healthInsurance + totals.incomeTax).toLocaleString()}</td>
       </tr>`;
      pages += `<div class="station-page"><h2>${stName}</h2>
        <table><thead><tr>${headerLabels.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${trs}${totalRow}</tbody></table></div>`;
    });

    // Grand total table at the end - split by company
    const linkAeroGrandTotals = { count: 0, basic: 0, transport: 0, incentives: 0, stationAllowance: 0, mobileAllowance: 0, livingAllowance: 0, overtimePay: 0, bonuses: 0, gross: 0, insurance: 0, loans: 0, advances: 0, mobileBill: 0, leaveDeduction: 0, penalty: 0, totalDeductions: 0, net: 0, employerInsurance: 0, healthInsurance: 0, incomeTax: 0 };
    const linkCargoGrandTotals = { ...linkAeroGrandTotals };
    const buildStationSummaryRow = (stKey: string, rows: typeof monthlyByStation) => {
      const st = getStationLabel(stKey);
      const t = { count: 0, basic: 0, transport: 0, incentives: 0, stationAllowance: 0, mobileAllowance: 0, livingAllowance: 0, overtimePay: 0, bonuses: 0, gross: 0, insurance: 0, loans: 0, advances: 0, mobileBill: 0, leaveDeduction: 0, penalty: 0, totalDeductions: 0, net: 0, employerInsurance: 0, healthInsurance: 0, incomeTax: 0 };
      rows.forEach(r => { Object.keys(t).forEach(k => { (t as any)[k] += (r as any)[k]; }); });
      Object.keys(t).forEach(k => { ((isLinkCargo(stKey) ? linkCargoGrandTotals : linkAeroGrandTotals) as any)[k] += (t as any)[k]; });
      return `<tr>
          <td style="font-weight:600">${st}</td><td>${t.count}</td>
          <td>${t.basic.toLocaleString()}</td><td>${t.transport.toLocaleString()}</td><td>${t.incentives.toLocaleString()}</td>
          <td>${t.stationAllowance.toLocaleString()}</td><td>${t.mobileAllowance.toLocaleString()}</td><td>${t.livingAllowance.toLocaleString()}</td>
          <td>${t.overtimePay.toLocaleString()}</td><td>${t.bonuses.toLocaleString()}</td>
          <td style="font-weight:bold;background:#f0fdf4">${t.gross.toLocaleString()}</td>
          <td>${t.insurance.toLocaleString()}</td><td>${t.loans.toLocaleString()}</td><td>${t.advances.toLocaleString()}</td>
          <td>${t.mobileBill.toLocaleString()}</td><td>${t.leaveDeduction.toLocaleString()}</td><td>${t.penalty.toLocaleString()}</td>
          <td style="color:#dc2626">${t.totalDeductions.toLocaleString()}</td>
          <td style="font-weight:bold;background:#eff6ff">${t.net.toLocaleString()}</td>
          <td>${t.employerInsurance.toLocaleString()}</td><td>${t.healthInsurance.toLocaleString()}</td><td>${t.incomeTax.toLocaleString()}</td>
          <td style="font-weight:bold;color:#1e40af">${(t.employerInsurance + t.healthInsurance + t.incomeTax).toLocaleString()}</td>
        </tr>`;
    };
    const allStationGroupEntries = Array.from(stationGroups.entries());
    const aeroSummaryRows = allStationGroupEntries.filter(([k]) => !isLinkCargo(k)).map(([k, r]) => buildStationSummaryRow(k, r)).join('');
    const cargoSummaryRows = allStationGroupEntries.filter(([k]) => isLinkCargo(k)).map(([k, r]) => buildStationSummaryRow(k, r)).join('');
    const buildCompanyGrandRow = (label: string, t: typeof linkAeroGrandTotals) => t.count > 0 ? `<tr style="font-weight:bold;background:#d1fae5;font-size:11px">
        <td>${label}</td><td>${t.count}</td>
        <td>${t.basic.toLocaleString()}</td><td>${t.transport.toLocaleString()}</td><td>${t.incentives.toLocaleString()}</td>
        <td>${t.stationAllowance.toLocaleString()}</td><td>${t.mobileAllowance.toLocaleString()}</td><td>${t.livingAllowance.toLocaleString()}</td>
        <td>${t.overtimePay.toLocaleString()}</td><td>${t.bonuses.toLocaleString()}</td>
        <td style="background:#bbf7d0">${t.gross.toLocaleString()}</td>
        <td>${t.insurance.toLocaleString()}</td><td>${t.loans.toLocaleString()}</td><td>${t.advances.toLocaleString()}</td>
        <td>${t.mobileBill.toLocaleString()}</td><td>${t.leaveDeduction.toLocaleString()}</td><td>${t.penalty.toLocaleString()}</td>
        <td style="color:#dc2626">${t.totalDeductions.toLocaleString()}</td>
        <td style="background:#93c5fd">${t.net.toLocaleString()}</td>
        <td>${t.employerInsurance.toLocaleString()}</td><td>${t.healthInsurance.toLocaleString()}</td><td>${t.incomeTax.toLocaleString()}</td>
        <td style="font-weight:bold;color:#1e40af">${(t.employerInsurance + t.healthInsurance + t.incomeTax).toLocaleString()}</td>
      </tr>` : '';
    const grandTotalPage = `<div class="station-page"><h2 style="background:#059669">${ar ? 'الإجمالي العام لجميع المحطات' : 'Grand Total - All Stations'}</h2>
      <table><thead><tr>${headerLabels.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>
      ${aeroSummaryRows}
      ${buildCompanyGrandRow(ar ? 'إجمالي عام لينك إيرو' : 'Link Aero Grand Total', linkAeroGrandTotals)}
      ${cargoSummaryRows}
      ${buildCompanyGrandRow(ar ? 'إجمالي عام لينك كارجو' : 'Link Cargo Grand Total', linkCargoGrandTotals)}
      </tbody></table></div>`;

    // Compute overall totals for summary cards
    const overallTotals = { count: 0, basic: 0, gross: 0, totalDeductions: 0, net: 0, empIns: 0, health: 0, tax: 0 };
    filteredMBS.forEach(r => {
      overallTotals.count += r.count;
      overallTotals.basic += r.basic;
      overallTotals.gross += r.gross;
      overallTotals.totalDeductions += r.totalDeductions;
      overallTotals.net += r.net;
      overallTotals.empIns += r.employerInsurance;
      overallTotals.health += r.healthInsurance;
      overallTotals.tax += r.incomeTax;
    });
    const stationCount = stationGroups.size;

    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!DOCTYPE html><html dir="${ar ? 'rtl' : 'ltr'}"><head><title>${title}</title>
      <link href="https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@400;600;700&display=swap" rel="stylesheet">
      <style>
        body { font-family: 'Baloo Bhaijaan 2', sans-serif; padding: 15px; font-size: 10px; }
        h1 { text-align: center; font-size: 18px; margin-bottom: 4px; }
        .subtitle { text-align: center; color: #666; font-size: 11px; margin-bottom: 12px; }
        .summary { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 15px; }
        .summary-card { border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px; text-align: center; }
        .summary-card .val { font-size: 16px; font-weight: 700; }
        .summary-card .lbl { font-size: 9px; color: #6b7280; }
        h2 { font-size: 15px; margin: 8px 0; padding: 6px 10px; background: #1e40af; color: white; border-radius: 4px; }
        table { width: 100%; border-collapse: collapse; font-size: 9px; margin-bottom: 10px; }
        th { background: #374151; color: white; padding: 4px 3px; font-size: 8px; white-space: nowrap; }
        td { border: 1px solid #d1d5db; padding: 3px 4px; text-align: center; }
        tr:nth-child(even) { background: #f9fafb; }
        .station-page { page-break-after: always; }
        .station-page:last-child { page-break-after: auto; }
        @media print { @page { size: landscape; margin: 8mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
      </style></head><body>
      <h1>${title}</h1>
      <p class="subtitle">${new Date().toLocaleDateString(ar ? 'ar-SA' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
      <div class="summary">
        <div class="summary-card"><div class="val">${overallTotals.gross.toLocaleString()}</div><div class="lbl">${ar ? 'إجمالي الإجمالي' : 'Total Gross'}</div></div>
        <div class="summary-card"><div class="val">${overallTotals.totalDeductions.toLocaleString()}</div><div class="lbl">${ar ? 'إجمالي الخصومات' : 'Total Deductions'}</div></div>
        <div class="summary-card"><div class="val">${overallTotals.net.toLocaleString()}</div><div class="lbl">${ar ? 'إجمالي الصافي' : 'Total Net'}</div></div>
        <div class="summary-card"><div class="val">${(overallTotals.empIns + overallTotals.health + overallTotals.tax).toLocaleString()}</div><div class="lbl">${ar ? 'مساهمات الشركة' : 'Company Cost'}</div></div>
        <div class="summary-card"><div class="val">${overallTotals.count}</div><div class="lbl">${ar ? 'عدد السجلات' : 'Records'}</div></div>
        <div class="summary-card"><div class="val">${stationCount}</div><div class="lbl">${ar ? 'عدد المحطات' : 'Stations'}</div></div>
      </div>
      ${pages}
      ${grandTotalPage}
      </body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 600);
  }, [monthlyByStation, ar, selectedYear]);

  const deductionBreakdown = useMemo(() => [
    { name: ar ? 'تأمينات الموظف' : 'Insurance', value: filtered.reduce((s, e) => s + e.employeeInsurance, 0), color: '#ef4444' },
    { name: ar ? 'أقساط قروض' : 'Loans', value: filtered.reduce((s, e) => s + e.loanPayment, 0), color: '#f59e0b' },
    { name: ar ? 'سلف' : 'Advances', value: filtered.reduce((s, e) => s + e.advanceAmount, 0), color: '#8b5cf6' },
    { name: ar ? 'فاتورة محمول' : 'Mobile Bill', value: filtered.reduce((s, e) => s + e.mobileBill, 0), color: '#06b6d4' },
    { name: ar ? 'خصم إجازات' : 'Leave Ded.', value: filtered.reduce((s, e) => s + e.leaveDeduction, 0), color: '#ec4899' },
    { name: ar ? 'جزاءات' : 'Penalties', value: filtered.reduce((s, e) => s + e.penaltyAmount, 0), color: '#6b7280' },
  ].filter(d => d.value > 0), [filtered, ar]);

  const getStationLabel = (val: string) => {
    const st = stationLocations.find(s => s.value === val);
    return st ? (ar ? st.labelAr : st.labelEn) : val;
  };

  const compareDisplayText = useCallback(
    (a: string, b: string) => a.localeCompare(b, ar ? 'ar' : 'en', { numeric: true, sensitivity: 'base' }),
    [ar],
  );

  const detailedSortedRecords = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const stationOrder = compareDisplayText(getStationLabel(a.stationLocation || ''), getStationLabel(b.stationLocation || ''));
      if (stationOrder !== 0) return stationOrder;

      const nameA = (ar ? a.employeeName : (a.employeeNameEn || a.employeeName) || '').trim();
      const nameB = (ar ? b.employeeName : (b.employeeNameEn || b.employeeName) || '').trim();
      const nameOrder = compareDisplayText(nameA, nameB);
      if (nameOrder !== 0) return nameOrder;

      const monthOrder = compareDisplayText(a.month || '', b.month || '');
      if (monthOrder !== 0) return monthOrder;

      return compareDisplayText(a.employeeCode || a.employeeId || '', b.employeeCode || b.employeeId || '');
    });
  }, [filtered, compareDisplayText, ar]);

  // Group sorted records by station for subtotals
  const detailedByStation = useMemo(() => {
    const groups = new Map<string, ProcessedPayroll[]>();
    detailedSortedRecords.forEach(r => {
      const key = r.stationLocation || '__none__';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(r);
    });
    return groups;
  }, [detailedSortedRecords]);

  const calcStationTotals = (records: ProcessedPayroll[]) => ({
    count: records.length,
    basic: records.reduce((s, e) => s + e.basicSalary, 0),
    transport: records.reduce((s, e) => s + e.transportAllowance, 0),
    incentives: records.reduce((s, e) => s + e.incentives, 0),
    stationAllow: records.reduce((s, e) => s + e.stationAllowance, 0),
    mobileAllow: records.reduce((s, e) => s + e.mobileAllowance, 0),
    living: records.reduce((s, e) => s + e.livingAllowance, 0),
    overtime: records.reduce((s, e) => s + e.overtimePay, 0),
    bonus: records.reduce((s, e) => s + e.bonusAmount, 0),
    gross: records.reduce((s, e) => s + e.gross, 0),
    insurance: records.reduce((s, e) => s + e.employeeInsurance, 0),
    loans: records.reduce((s, e) => s + e.loanPayment, 0),
    advances: records.reduce((s, e) => s + e.advanceAmount, 0),
    mobileBill: records.reduce((s, e) => s + e.mobileBill, 0),
    leaveDed: records.reduce((s, e) => s + e.leaveDeduction, 0),
    penalty: records.reduce((s, e) => s + e.penaltyAmount, 0),
    totalDed: records.reduce((s, e) => s + e.totalDeductions, 0),
    net: records.reduce((s, e) => s + e.netSalary, 0),
    empIns: records.reduce((s, e) => s + e.employerSocialInsurance, 0),
    health: records.reduce((s, e) => s + e.healthInsurance, 0),
    tax: records.reduce((s, e) => s + e.incomeTax, 0),
  });

  // Print detailed monthly report
  const handlePrintMonthlyDetail = useCallback((companyTab?: 'aero' | 'cargo') => {
    const monthLabel = selectedMonth !== 'all' ? (ar ? monthNamesAr : monthNamesEn)[parseInt(selectedMonth) - 1] : (ar ? 'السنة' : 'Year');
    const companyLabel = companyTab === 'aero' ? (ar ? 'لينك إيرو' : 'Link Aero') : companyTab === 'cargo' ? (ar ? 'لينك كارجو' : 'Link Cargo') : '';
    const titleBase = ar
      ? `تقرير مسير الرواتب التفصيلي - ${monthLabel} ${selectedYear}`
      : `Detailed Payroll Report - ${monthLabel} ${selectedYear}`;
    const title = companyLabel ? `${titleBase} - ${companyLabel}` : titleBase;

    const filteredRecords = companyTab
      ? detailedSortedRecords.filter(r => companyTab === 'cargo' ? isLinkCargo(r.stationLocation) : !isLinkCargo(r.stationLocation))
      : detailedSortedRecords;
    const filteredByStation = new Map<string, ProcessedPayroll[]>();
    filteredRecords.forEach(r => {
      const key = r.stationLocation || '__none__';
      if (!filteredByStation.has(key)) filteredByStation.set(key, []);
      filteredByStation.get(key)!.push(r);
    });

    const grandTotals = calcStationTotals(filteredRecords);
    const allDetailEntries = Array.from(filteredByStation.entries());
    const linkAeroDetailTotals = calcStationTotals(allDetailEntries.filter(([k]) => !isLinkCargo(k)).flatMap(([, records]) => records));
    const linkCargoDetailTotals = calcStationTotals(allDetailEntries.filter(([k]) => isLinkCargo(k)).flatMap(([, records]) => records));

    const headerLabels = ar
      ? ['الكود','الاسم','القسم','المحطة','الأساسي','مواصلات','حوافز','بدل محطة','بدل محمول','بدل معيشة','أجر إضافي','مكافآت','الإجمالي','تأمينات','قروض','سلف','فاتورة محمول','خصم إجازات','جزاءات','إجمالي الخصومات','الصافي','تأمينات الشركة','تأمين صحي','ضريبة دخل','إجمالي مساهمات الشركة']
      : ['ID','Name','Dept','Station','Basic','Transport','Incentives','Station All.','Mobile All.','Living All.','Overtime','Bonus','Gross','Insurance','Loans','Advances','Mobile Bill','Leave Ded.','Penalty','Total Ded.','Net','Emp. Ins.','Health Ins.','Income Tax','Total Employer'];

    const buildEmployeeRow = (e: ProcessedPayroll) => `
      <tr>
        <td>${e.employeeCode || e.employeeId}</td>
        <td>${ar ? e.employeeName : e.employeeNameEn}</td>
        <td>${e.department}</td>
        <td>${getStationLabel(e.stationLocation)}</td>
        <td>${e.basicSalary.toLocaleString()}</td>
        <td>${e.transportAllowance.toLocaleString()}</td>
        <td>${e.incentives.toLocaleString()}</td>
        <td>${e.stationAllowance.toLocaleString()}</td>
        <td>${e.mobileAllowance.toLocaleString()}</td>
        <td>${e.livingAllowance.toLocaleString()}</td>
        <td>${e.overtimePay.toLocaleString()}</td>
        <td>${e.bonusAmount.toLocaleString()}</td>
        <td style="font-weight:bold;background:#f0fdf4">${e.gross.toLocaleString()}</td>
        <td>${e.employeeInsurance.toLocaleString()}</td>
        <td>${e.loanPayment.toLocaleString()}</td>
        <td>${e.advanceAmount.toLocaleString()}</td>
        <td>${e.mobileBill.toLocaleString()}</td>
        <td>${e.leaveDeduction.toLocaleString()}</td>
        <td>${e.penaltyAmount.toLocaleString()}</td>
        <td style="color:#dc2626">${e.totalDeductions.toLocaleString()}</td>
        <td style="font-weight:bold;background:#eff6ff">${e.netSalary.toLocaleString()}</td>
        <td>${e.employerSocialInsurance.toLocaleString()}</td>
        <td>${e.healthInsurance.toLocaleString()}</td>
        <td>${e.incomeTax.toLocaleString()}</td>
        <td style="font-weight:bold;color:#1e40af">${(e.employerSocialInsurance + e.healthInsurance + e.incomeTax).toLocaleString()}</td>
      </tr>`;

    const buildTotalRow = (label: string, t: ReturnType<typeof calcStationTotals>, bgClass: string) => `
      <tr style="font-weight:bold;${bgClass}">
        <td colspan="4">${label} (${t.count})</td>
        <td>${t.basic.toLocaleString()}</td><td>${t.transport.toLocaleString()}</td><td>${t.incentives.toLocaleString()}</td>
        <td>${t.stationAllow.toLocaleString()}</td><td>${t.mobileAllow.toLocaleString()}</td><td>${t.living.toLocaleString()}</td>
        <td>${t.overtime.toLocaleString()}</td><td>${t.bonus.toLocaleString()}</td>
        <td style="background:#dcfce7">${t.gross.toLocaleString()}</td>
        <td>${t.insurance.toLocaleString()}</td><td>${t.loans.toLocaleString()}</td><td>${t.advances.toLocaleString()}</td>
        <td>${t.mobileBill.toLocaleString()}</td><td>${t.leaveDed.toLocaleString()}</td><td>${t.penalty.toLocaleString()}</td>
        <td style="color:#dc2626">${t.totalDed.toLocaleString()}</td>
        <td style="background:#dbeafe">${t.net.toLocaleString()}</td>
        <td>${t.empIns.toLocaleString()}</td><td>${t.health.toLocaleString()}</td><td>${t.tax.toLocaleString()}</td>
        <td style="font-weight:bold;color:#1e40af">${(t.empIns + t.health + t.tax).toLocaleString()}</td>
      </tr>`;

    // Build pages - each station on a separate page (Link Aero stations first, then Link Cargo)
    let pages = '';
    const sortedDetailedEntries = Array.from(filteredByStation.entries()).sort(([a], [b]) => Number(isLinkCargo(a)) - Number(isLinkCargo(b)));
    sortedDetailedEntries.forEach(([stKey, records]) => {
      const stName = getStationLabel(stKey);
      const stTotals = calcStationTotals(records);
      const trs = records.map(buildEmployeeRow).join('');
      const subtotalRow = buildTotalRow(ar ? `إجمالي ${stName}` : `${stName} Total`, stTotals, 'background:#f3f4f6');
      pages += `<div class="station-page">
        <h2>${stName}</h2>
        <table><thead><tr>${headerLabels.map(h => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${trs}${subtotalRow}</tbody></table>
      </div>`;
    });

    // Grand total page - Link Aero stations + grand, then Link Cargo stations + grand
    const buildStSummaryRow = (stKey: string, records: ProcessedPayroll[]) => {
      const stTotals = calcStationTotals(records);
      return `<tr>
        <td colspan="4" style="font-weight:600">${getStationLabel(stKey)} (${stTotals.count})</td>
        <td>${stTotals.basic.toLocaleString()}</td><td>${stTotals.transport.toLocaleString()}</td><td>${stTotals.incentives.toLocaleString()}</td>
        <td>${stTotals.stationAllow.toLocaleString()}</td><td>${stTotals.mobileAllow.toLocaleString()}</td><td>${stTotals.living.toLocaleString()}</td>
        <td>${stTotals.overtime.toLocaleString()}</td><td>${stTotals.bonus.toLocaleString()}</td>
        <td style="font-weight:bold;background:#f0fdf4">${stTotals.gross.toLocaleString()}</td>
        <td>${stTotals.insurance.toLocaleString()}</td><td>${stTotals.loans.toLocaleString()}</td><td>${stTotals.advances.toLocaleString()}</td>
        <td>${stTotals.mobileBill.toLocaleString()}</td><td>${stTotals.leaveDed.toLocaleString()}</td><td>${stTotals.penalty.toLocaleString()}</td>
        <td style="color:#dc2626">${stTotals.totalDed.toLocaleString()}</td>
        <td style="font-weight:bold;background:#eff6ff">${stTotals.net.toLocaleString()}</td>
        <td>${stTotals.empIns.toLocaleString()}</td><td>${stTotals.health.toLocaleString()}</td><td>${stTotals.tax.toLocaleString()}</td>
        <td style="font-weight:bold;color:#1e40af">${(stTotals.empIns + stTotals.health + stTotals.tax).toLocaleString()}</td>
      </tr>`;
    };
    const aeroStEntries = sortedDetailedEntries.filter(([k]) => !isLinkCargo(k));
    const cargoStEntries = sortedDetailedEntries.filter(([k]) => isLinkCargo(k));
    const aeroStRows = aeroStEntries.map(([k, r]) => buildStSummaryRow(k, r)).join('');
    const cargoStRows = cargoStEntries.map(([k, r]) => buildStSummaryRow(k, r)).join('');
    const aeroGrandRow = linkAeroDetailTotals.count > 0 ? buildTotalRow(ar ? 'إجمالي عام لينك إيرو' : 'Link Aero Grand Total', linkAeroDetailTotals, 'background:#d1fae5') : '';
    const cargoGrandRow = linkCargoDetailTotals.count > 0 ? buildTotalRow(ar ? 'إجمالي عام لينك كارجو' : 'Link Cargo Grand Total', linkCargoDetailTotals, 'background:#d1fae5') : '';
    const grandTotalPage = `<div class="station-page">
      <h2 style="background:#059669">${ar ? 'الإجمالي العام لجميع المحطات' : 'Grand Total - All Stations'}</h2>
      <table><thead><tr>${headerLabels.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>
      ${aeroStRows}
      ${aeroGrandRow}
      ${cargoStRows}
      ${cargoGrandRow}
      </tbody></table>
    </div>`;

    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!DOCTYPE html><html dir="${ar ? 'rtl' : 'ltr'}"><head><title>${title}</title>
      <link href="https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@400;600;700&display=swap" rel="stylesheet">
      <style>
        * { box-sizing: border-box; }
        body { font-family: 'Baloo Bhaijaan 2', sans-serif; padding: 15px; font-size: 10px; }
        h1 { text-align: center; font-size: 18px; margin-bottom: 4px; }
        .subtitle { text-align: center; color: #666; margin-bottom: 15px; font-size: 12px; }
        .summary { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 15px; }
        .summary-card { border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px; text-align: center; }
        .summary-card .val { font-size: 16px; font-weight: 700; }
        .summary-card .lbl { font-size: 9px; color: #6b7280; }
        h2 { font-size: 15px; margin: 8px 0; padding: 6px 10px; background: #1e40af; color: white; border-radius: 4px; }
        table { width: 100%; border-collapse: collapse; font-size: 9px; }
        th { background: #374151; color: white; padding: 4px 3px; font-size: 8px; white-space: nowrap; }
        td { border: 1px solid #d1d5db; padding: 3px 4px; text-align: center; }
        tr:nth-child(even) { background: #f9fafb; }
        .station-page { page-break-after: always; }
        .station-page:last-child { page-break-after: auto; }
        @media print { @page { size: landscape; margin: 8mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
      </style></head><body>
      <h1>${title}</h1>
      <p class="subtitle">${new Date().toLocaleDateString(ar ? 'ar-SA' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
      <div class="summary">
        <div class="summary-card"><div class="val">${grandTotals.gross.toLocaleString()}</div><div class="lbl">${ar ? 'إجمالي الإجمالي' : 'Total Gross'}</div></div>
        <div class="summary-card"><div class="val">${grandTotals.totalDed.toLocaleString()}</div><div class="lbl">${ar ? 'إجمالي الخصومات' : 'Total Deductions'}</div></div>
        <div class="summary-card"><div class="val">${grandTotals.net.toLocaleString()}</div><div class="lbl">${ar ? 'إجمالي الصافي' : 'Total Net'}</div></div>
        <div class="summary-card"><div class="val">${(grandTotals.empIns + grandTotals.health + grandTotals.tax).toLocaleString()}</div><div class="lbl">${ar ? 'مساهمات الشركة' : 'Company Cost'}</div></div>
        <div class="summary-card"><div class="val">${filteredRecords.length}</div><div class="lbl">${ar ? 'عدد السجلات' : 'Records'}</div></div>
        <div class="summary-card"><div class="val">${filteredByStation.size}</div><div class="lbl">${ar ? 'عدد المحطات' : 'Stations'}</div></div>
      </div>
      ${pages}
      ${grandTotalPage}
      </body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 600);
  }, [detailedSortedRecords, detailedByStation, ar, selectedMonth, selectedYear]);

  // Print monthly summary (totals per month)
  const handlePrintMonthlySummary = useCallback(() => {
    const title = ar ? `ملخص الرواتب الشهري - ${selectedYear}` : `Monthly Payroll Summary - ${selectedYear}`;
    const months = activeMonths;

    const headerLabels = ar
      ? ['الشهر','عدد الموظفين','الأساسي','مواصلات','حوافز','بدل محطة','بدل محمول','بدل معيشة','أجر إضافي','مكافآت','الإجمالي','تأمينات','قروض','سلف','فاتورة محمول','خصم إجازات','جزاءات','إجمالي الخصومات','الصافي','تأمينات الشركة','تأمين صحي','ضريبة دخل','إجمالي مساهمات الشركة']
      : ['Month','Employees','Basic','Transport','Incentives','Station','Mobile','Living','Overtime','Bonus','Gross','Insurance','Loans','Advances','Mobile Bill','Leave Ded.','Penalty','Total Ded.','Net','Emp. Ins.','Health Ins.','Income Tax','Total Employer'];

    const rows = months.map(m => `<tr>
      <td style="font-weight:600">${m.month}</td><td>${m.count}</td>
      <td>${m.basic.toLocaleString()}</td><td>${m.transport.toLocaleString()}</td>
      <td>${m.incentives.toLocaleString()}</td><td>${m.stationAllowance.toLocaleString()}</td>
      <td>${m.mobileAllowance.toLocaleString()}</td><td>${m.livingAllowance.toLocaleString()}</td>
      <td>${m.overtimePay.toLocaleString()}</td><td>${m.bonuses.toLocaleString()}</td>
      <td style="font-weight:bold;background:#f0fdf4">${m.gross.toLocaleString()}</td>
      <td>${m.insurance.toLocaleString()}</td><td>${m.loans.toLocaleString()}</td>
      <td>${m.advances.toLocaleString()}</td><td>${m.mobileBill.toLocaleString()}</td>
      <td>${m.leaveDeduction.toLocaleString()}</td><td>${m.penalty.toLocaleString()}</td>
      <td style="color:#dc2626">${m.totalDeductions.toLocaleString()}</td>
      <td style="font-weight:bold;background:#eff6ff">${m.net.toLocaleString()}</td>
      <td>${m.employerInsurance.toLocaleString()}</td><td>${m.healthInsurance.toLocaleString()}</td>
      <td>${m.incomeTax.toLocaleString()}</td>
      <td style="font-weight:bold;color:#1e40af">${(m.employerInsurance + m.healthInsurance + m.incomeTax).toLocaleString()}</td>
    </tr>`).join('');

    const monthTotals = {
      basic: months.reduce((s, m) => s + m.basic, 0),
      gross: months.reduce((s, m) => s + m.gross, 0),
      totalDed: months.reduce((s, m) => s + m.totalDeductions, 0),
      net: months.reduce((s, m) => s + m.net, 0),
      empIns: months.reduce((s, m) => s + m.employerInsurance, 0),
      health: months.reduce((s, m) => s + m.healthInsurance, 0),
      tax: months.reduce((s, m) => s + m.incomeTax, 0),
      count: months.reduce((s, m) => s + m.count, 0),
    };

    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!DOCTYPE html><html dir="${ar ? 'rtl' : 'ltr'}"><head><title>${title}</title>
      <link href="https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@400;600;700&display=swap" rel="stylesheet">
      <style>
        body { font-family: 'Baloo Bhaijaan 2', sans-serif; padding: 20px; font-size: 11px; }
        h1 { text-align: center; font-size: 20px; margin-bottom: 4px; }
        .subtitle { text-align: center; color: #666; margin-bottom: 15px; font-size: 12px; }
        .summary { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 15px; }
        .summary-card { border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px; text-align: center; }
        .summary-card .val { font-size: 16px; font-weight: 700; }
        .summary-card .lbl { font-size: 9px; color: #6b7280; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #1e40af; color: white; padding: 6px 4px; font-size: 9px; white-space: nowrap; }
        td { border: 1px solid #d1d5db; padding: 4px 5px; text-align: center; }
        tr:nth-child(even) { background: #f9fafb; }
        @media print { @page { size: landscape; margin: 10mm; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
      </style></head><body>
      <h1>${title}</h1>
      <p class="subtitle">${new Date().toLocaleDateString(ar ? 'ar-SA' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
      <div class="summary">
        <div class="summary-card"><div class="val">${monthTotals.gross.toLocaleString()}</div><div class="lbl">${ar ? 'إجمالي الإجمالي' : 'Total Gross'}</div></div>
        <div class="summary-card"><div class="val">${monthTotals.totalDed.toLocaleString()}</div><div class="lbl">${ar ? 'إجمالي الخصومات' : 'Total Deductions'}</div></div>
        <div class="summary-card"><div class="val">${monthTotals.net.toLocaleString()}</div><div class="lbl">${ar ? 'إجمالي الصافي' : 'Total Net'}</div></div>
        <div class="summary-card"><div class="val">${(monthTotals.empIns + monthTotals.health + monthTotals.tax).toLocaleString()}</div><div class="lbl">${ar ? 'مساهمات الشركة' : 'Company Cost'}</div></div>
        <div class="summary-card"><div class="val">${monthTotals.count}</div><div class="lbl">${ar ? 'عدد السجلات' : 'Records'}</div></div>
        <div class="summary-card"><div class="val">${months.length}</div><div class="lbl">${ar ? 'عدد الأشهر' : 'Months'}</div></div>
      </div>
      <table><thead><tr>${headerLabels.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
      </body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 600);
  }, [activeMonths, ar, selectedYear]);

  // KPI cards for Excel export — filtered by selected company
  const getExcelKpis = (companyTab?: 'aero' | 'cargo'): EDKpi[] => {
    const entries = companyTab === 'aero' ? aeroFiltered : companyTab === 'cargo' ? cargoFiltered : filtered;
    const sum = (fn: (e: typeof filtered[number]) => number) => entries.reduce((s, e) => s + fn(e), 0);
    const tNet = sum(e => e.netSalary);
    const tGross = sum(e => e.gross);
    const tDed = sum(e => e.totalDeductions);
    const tEmp = sum(e => e.employerSocialInsurance + e.healthInsurance + e.incomeTax);
    const emps = new Set(entries.map(e => e.employeeId)).size;
    const avg = emps > 0 ? Math.round(tNet / emps) : 0;
    return [
      { label: ar ? 'إجمالي الصافي' : 'Total Net', value: tNet.toLocaleString(), color: 'primary' },
      { label: ar ? 'إجمالي الإجمالي' : 'Total Gross', value: tGross.toLocaleString(), color: 'green' },
      { label: ar ? 'إجمالي الخصومات' : 'Total Deductions', value: tDed.toLocaleString(), color: 'red' },
      { label: ar ? 'مساهمات الشركة' : 'Company Cost', value: tEmp.toLocaleString(), color: 'blue' },
      { label: ar ? 'متوسط الراتب' : 'Avg Salary', value: avg.toLocaleString(), color: 'amber' },
      { label: ar ? 'عدد الموظفين' : 'Employees', value: String(emps), color: 'purple' },
    ];
  };

  // Export helpers
  const getDetailExportData = () => detailedSortedRecords.map(e => ({
    id: e.employeeCode || e.employeeId,
    name: ar ? e.employeeName : e.employeeNameEn,
    dept: e.department,
    station: getStationLabel(e.stationLocation),
    basic: e.basicSalary, transport: e.transportAllowance, incentives: e.incentives,
    stationAllow: e.stationAllowance, mobileAllow: e.mobileAllowance, living: e.livingAllowance,
    overtime: e.overtimePay, bonus: e.bonusAmount, gross: e.gross,
    insurance: e.employeeInsurance, loans: e.loanPayment, advances: e.advanceAmount,
    mobileBill: e.mobileBill, leaveDed: e.leaveDeduction, penalty: e.penaltyAmount,
    totalDed: e.totalDeductions, net: e.netSalary,
    empIns: e.employerSocialInsurance, health: e.healthInsurance, tax: e.incomeTax,
  }));

  const getDetailColumns = () => [
    { header: ar ? 'الكود' : 'ID', key: 'id' },
    { header: ar ? 'الاسم' : 'Name', key: 'name' },
    { header: ar ? 'القسم' : 'Dept', key: 'dept' },
    { header: ar ? 'المحطة' : 'Station', key: 'station' },
    { header: ar ? 'الأساسي' : 'Basic', key: 'basic' },
    { header: ar ? 'مواصلات' : 'Transport', key: 'transport' },
    { header: ar ? 'حوافز' : 'Incentives', key: 'incentives' },
    { header: ar ? 'بدل محطة' : 'Station All.', key: 'stationAllow' },
    { header: ar ? 'بدل محمول' : 'Mobile All.', key: 'mobileAllow' },
    { header: ar ? 'بدل معيشة' : 'Living', key: 'living' },
    { header: ar ? 'أجر إضافي' : 'Overtime', key: 'overtime' },
    { header: ar ? 'مكافآت' : 'Bonus', key: 'bonus' },
    { header: ar ? 'الإجمالي' : 'Gross', key: 'gross' },
    { header: ar ? 'تأمينات' : 'Insurance', key: 'insurance' },
    { header: ar ? 'قروض' : 'Loans', key: 'loans' },
    { header: ar ? 'سلف' : 'Advances', key: 'advances' },
    { header: ar ? 'فاتورة محمول' : 'Mobile Bill', key: 'mobileBill' },
    { header: ar ? 'خصم إجازات' : 'Leave Ded.', key: 'leaveDed' },
    { header: ar ? 'جزاءات' : 'Penalty', key: 'penalty' },
    { header: ar ? 'إجمالي الخصومات' : 'Total Ded.', key: 'totalDed' },
    { header: ar ? 'الصافي' : 'Net', key: 'net' },
    { header: ar ? 'تأمينات الشركة' : 'Emp. Ins.', key: 'empIns' },
    { header: ar ? 'تأمين صحي' : 'Health Ins.', key: 'health' },
    { header: ar ? 'ضريبة دخل' : 'Income Tax', key: 'tax' },
    { header: ar ? 'إجمالي مساهمات ص.ع' : 'Total Employer', key: 'totalEmployer' },
  ];

  const getDetailExportDataFull = (companyTab?: 'aero' | 'cargo') => {
    const result: Record<string, unknown>[] = [];

    const buildEmployeeRow = (e: ProcessedPayroll) => ({
      id: e.employeeCode || e.employeeId,
      name: ar ? e.employeeName : e.employeeNameEn,
      dept: e.department,
      station: getStationLabel(e.stationLocation),
      stationKey: e.stationLocation,
      basic: e.basicSalary, transport: e.transportAllowance, incentives: e.incentives,
      stationAllow: e.stationAllowance, mobileAllow: e.mobileAllowance, living: e.livingAllowance,
      overtime: e.overtimePay, bonus: e.bonusAmount, gross: e.gross,
      insurance: e.employeeInsurance, loans: e.loanPayment, advances: e.advanceAmount,
      mobileBill: e.mobileBill, leaveDed: e.leaveDeduction, penalty: e.penaltyAmount,
      totalDed: e.totalDeductions, net: e.netSalary,
      empIns: e.employerSocialInsurance, health: e.healthInsurance, tax: e.incomeTax,
      totalEmployer: e.employerSocialInsurance + e.healthInsurance + e.incomeTax,
    });

    const buildTotalsRow = (label: string, t: ReturnType<typeof calcStationTotals>, kind: 'subtotal' | 'grand') => ({
      id: '', name: label, dept: `(${t.count})`, station: '', stationKey: '',
      basic: t.basic, transport: t.transport, incentives: t.incentives,
      stationAllow: t.stationAllow, mobileAllow: t.mobileAllow, living: t.living,
      overtime: t.overtime, bonus: t.bonus, gross: t.gross,
      insurance: t.insurance, loans: t.loans, advances: t.advances,
      mobileBill: t.mobileBill, leaveDed: t.leaveDed, penalty: t.penalty,
      totalDed: t.totalDed, net: t.net,
      empIns: t.empIns, health: t.health, tax: t.tax,
      totalEmployer: t.empIns + t.health + t.tax,
      kind,
    });

    const renderGroup = (entries: Array<[string, ProcessedPayroll[]]>, groupLabel: string) => {
      if (entries.length === 0) return;
      // Group banner row
      result.push({
        id: '', name: groupLabel, dept: '', station: '', stationKey: '',
        basic: 0, transport: 0, incentives: 0, stationAllow: 0, mobileAllow: 0, living: 0,
        overtime: 0, bonus: 0, gross: 0, insurance: 0, loans: 0, advances: 0,
        mobileBill: 0, leaveDed: 0, penalty: 0, totalDed: 0, net: 0,
        empIns: 0, health: 0, tax: 0, totalEmployer: 0,
        kind: 'banner',
      });
      const allRecords: ProcessedPayroll[] = [];
      entries.forEach(([stKey, records]) => {
        const stTotals = calcStationTotals(records);
        records.forEach(e => result.push(buildEmployeeRow(e)));
        result.push(buildTotalsRow(ar ? `إجمالي ${getStationLabel(stKey)}` : `${getStationLabel(stKey)} Total`, stTotals, 'subtotal'));
        allRecords.push(...records);
      });
      const groupTotals = calcStationTotals(allRecords);
      result.push(buildTotalsRow(ar ? `إجمالي عام ${groupLabel}` : `${groupLabel} Grand Total`, groupTotals, 'grand'));
    };

    const allEntries = Array.from(detailedByStation.entries());
    const mainEntries = allEntries.filter(([k]) => !isLinkCargo(k));
    const lkEntries = allEntries.filter(([k]) => isLinkCargo(k));

    const renderFlat = (entries: typeof allEntries) => {
      const allRecs = entries.flatMap(([, r]) => r);
      const grandTotals = calcStationTotals(allRecs);
      entries.forEach(([stKey, records]) => {
        const stTotals = calcStationTotals(records);
        records.forEach(e => result.push(buildEmployeeRow(e)));
        result.push(buildTotalsRow(ar ? `إجمالي ${getStationLabel(stKey)}` : `${getStationLabel(stKey)} Total`, stTotals, 'subtotal'));
      });
      result.push(buildTotalsRow(ar ? 'الإجمالي العام' : 'Grand Total', grandTotals, 'grand'));
    };

    if (companyTab === 'aero') {
      renderFlat(mainEntries);
    } else if (companyTab === 'cargo') {
      renderFlat(lkEntries);
    } else if (lkEntries.length > 0) {
      renderGroup(mainEntries, ar ? 'لينك إيرو' : 'Link Aero');
      renderGroup(lkEntries, ar ? 'لينك كارجو' : 'Link Cargo');
    } else {
      renderFlat(mainEntries);
    }

    return result;
  };

  const getMonthlyExportColumns = () => [
    { header: ar ? 'الشهر' : 'Month', key: 'month' },
    { header: ar ? 'العدد' : 'Count', key: 'count' },
    { header: ar ? 'الأساسي' : 'Basic', key: 'basic' },
    { header: ar ? 'مواصلات' : 'Transport', key: 'transport' },
    { header: ar ? 'حوافز' : 'Incentives', key: 'incentives' },
    { header: ar ? 'بدل محطة' : 'Station', key: 'stationAllowance' },
    { header: ar ? 'بدل محمول' : 'Mobile', key: 'mobileAllowance' },
    { header: ar ? 'بدل معيشة' : 'Living', key: 'livingAllowance' },
    { header: ar ? 'أجر إضافي' : 'OT', key: 'overtimePay' },
    { header: ar ? 'مكافآت' : 'Bonus', key: 'bonuses' },
    { header: ar ? 'الإجمالي' : 'Gross', key: 'gross' },
    { header: ar ? 'تأمينات' : 'Insurance', key: 'insurance' },
    { header: ar ? 'قروض' : 'Loans', key: 'loans' },
    { header: ar ? 'سلف' : 'Advances', key: 'advances' },
    { header: ar ? 'فاتورة' : 'Bill', key: 'mobileBill' },
    { header: ar ? 'إجازات' : 'Leave', key: 'leaveDeduction' },
    { header: ar ? 'جزاءات' : 'Penalty', key: 'penalty' },
    { header: ar ? 'إجمالي خصومات' : 'Tot.Ded', key: 'totalDeductions' },
    { header: ar ? 'الصافي' : 'Net', key: 'net' },
    { header: ar ? 'تأمينات الشركة' : 'Emp. Ins.', key: 'employerInsurance' },
    { header: ar ? 'تأمين صحي' : 'Health', key: 'healthInsurance' },
    { header: ar ? 'ضريبة دخل' : 'Tax', key: 'incomeTax' },
    { header: ar ? 'إجمالي مساهمات ص.ع' : 'Total Employer', key: 'totalEmployer' },
  ];

  const getMonthlyExportData = () => activeMonths.map(m => ({
    ...m,
    totalEmployer: m.employerInsurance + m.healthInsurance + m.incomeTax,
  }));

  const getStationExportColumns = () => [
    { header: ar ? 'المحطة' : 'Station', key: 'stationName' },
    { header: ar ? 'الشهر' : 'Month', key: 'month' },
    { header: ar ? 'العدد' : 'Count', key: 'count' },
    { header: ar ? 'الأساسي' : 'Basic', key: 'basic' },
    { header: ar ? 'مواصلات' : 'Trans.', key: 'transport' },
    { header: ar ? 'حوافز' : 'Incent.', key: 'incentives' },
    { header: ar ? 'بدل محطة' : 'St.All.', key: 'stationAllowance' },
    { header: ar ? 'بدل محمول' : 'Mob.', key: 'mobileAllowance' },
    { header: ar ? 'بدل معيشة' : 'Living', key: 'livingAllowance' },
    { header: ar ? 'أجر إضافي' : 'OT', key: 'overtimePay' },
    { header: ar ? 'مكافآت' : 'Bonus', key: 'bonuses' },
    { header: ar ? 'الإجمالي' : 'Gross', key: 'gross' },
    { header: ar ? 'تأمينات' : 'Ins.', key: 'insurance' },
    { header: ar ? 'قروض' : 'Loans', key: 'loans' },
    { header: ar ? 'إجمالي خصومات' : 'Tot.Ded', key: 'totalDeductions' },
    { header: ar ? 'الصافي' : 'Net', key: 'net' },
    { header: ar ? 'تأمينات الشركة' : 'Emp. Ins.', key: 'employerInsurance' },
    { header: ar ? 'تأمين صحي' : 'Health', key: 'healthInsurance' },
    { header: ar ? 'ضريبة دخل' : 'Tax', key: 'incomeTax' },
    { header: ar ? 'إجمالي مساهمات ص.ع' : 'Total Employer', key: 'totalEmployer' },
  ];

  const getStationExportData = (companyTab?: 'aero' | 'cargo') => {
    const stationGroups = new Map<string, typeof monthlyByStation>();
    monthlyByStation.forEach(row => {
      if (!stationGroups.has(row.stationKey)) stationGroups.set(row.stationKey, []);
      stationGroups.get(row.stationKey)!.push(row);
    });
    const result: any[] = [];
    const linkAeroTotals: any = { stationName: ar ? 'إجمالي عام لينك إيرو' : 'Link Aero Grand Total', month: '', ...createMonthlyTotals(), totalEmployer: 0 };
    const linkCargoTotals: any = { stationName: ar ? 'إجمالي عام لينك كارجو' : 'Link Cargo Grand Total', month: '', ...createMonthlyTotals(), totalEmployer: 0 };
    const allEntries = Array.from(stationGroups.entries());
    const aeroEntries = allEntries.filter(([k]) => !isLinkCargo(k));
    const cargoEntries = allEntries.filter(([k]) => isLinkCargo(k));

    const renderEntries = (entries: typeof allEntries, companyTotals: any) => {
      entries.forEach(([, rows]) => {
        const stTotals: any = { stationName: ar ? `إجمالي ${rows[0].stationName}` : `${rows[0].stationName} Total`, month: '', count: 0, basic: 0, transport: 0, incentives: 0, stationAllowance: 0, mobileAllowance: 0, livingAllowance: 0, overtimePay: 0, bonuses: 0, gross: 0, insurance: 0, loans: 0, totalDeductions: 0, net: 0, employerInsurance: 0, healthInsurance: 0, incomeTax: 0, totalEmployer: 0 };
        rows.forEach(r => {
          result.push({ ...r, totalEmployer: r.employerInsurance + r.healthInsurance + r.incomeTax });
          ['count','basic','transport','incentives','stationAllowance','mobileAllowance','livingAllowance','overtimePay','bonuses','gross','insurance','loans','totalDeductions','net','employerInsurance','healthInsurance','incomeTax'].forEach(k => { stTotals[k] += (r as any)[k]; });
        });
        stTotals.totalEmployer = stTotals.employerInsurance + stTotals.healthInsurance + stTotals.incomeTax;
        result.push(stTotals);
        monthlyTotalKeys.forEach(k => { companyTotals[k] += stTotals[k]; });
      });
    };

    if (companyTab !== 'cargo') {
      renderEntries(aeroEntries, linkAeroTotals);
      linkAeroTotals.totalEmployer = linkAeroTotals.employerInsurance + linkAeroTotals.healthInsurance + linkAeroTotals.incomeTax;
      if (linkAeroTotals.count > 0) result.push(linkAeroTotals);
    }

    if (companyTab !== 'aero') {
      renderEntries(cargoEntries, linkCargoTotals);
      linkCargoTotals.totalEmployer = linkCargoTotals.employerInsurance + linkCargoTotals.healthInsurance + linkCargoTotals.incomeTax;
      if (linkCargoTotals.count > 0) result.push(linkCargoTotals);
    }

    return result;
  };

  const tabs = [
    { id: 'overview', label: ar ? 'نظرة عامة' : 'Overview' },
    { id: 'stations', label: ar ? 'حسب المحطة' : 'By Station' },
    { id: 'departments', label: ar ? 'حسب القسم' : 'By Department' },
    { id: 'monthly-station', label: ar ? 'تقرير إجمالي بالمحطات' : 'Stations Total Report' },
    { id: 'employee-detail', label: ar ? 'تفصيل رواتب الموظفين' : 'Employee Salary Detail' },
    { id: 'allowances', label: ar ? 'تحليل البدلات والخصومات' : 'Allowances & Deductions' },
    { id: 'compare', label: ar ? 'مقارنة المرتبات' : 'Salary Comparison' },
    { id: 'attachment', label: ar ? 'مرفق المرتبات' : 'Payroll Attachment' },
    { id: 'bonus-report', label: ar ? 'تقرير المكافآت' : 'Bonuses Report' },
    { id: 'eid-report', label: ar ? 'تقرير العيديات' : 'Eid Grants Report' },
    { id: 'bonus-total', label: ar ? 'إجمالي المكافآت والعيديات' : 'Bonuses & Eid Total' },
  ];

  return (
    <DashboardLayout>
      <div className={cn("flex items-center justify-between mb-6", isRTL && "flex-row-reverse")}>
        <div>
          <h1 className="text-2xl font-bold text-foreground">{ar ? 'تقارير الرواتب التحليلية' : 'Salary Analytics Reports'}</h1>
          <p className="text-muted-foreground mt-1">{ar ? 'تقارير وتحليلات تفصيلية لمسير الرواتب' : 'Detailed payroll analytics and reports'}</p>
        </div>
        <Button variant="outline" size="icon" onClick={() => { refreshPayroll(); queryClient.invalidateQueries({ queryKey: ['bonus-quarter-report'] }); }}>
          <RefreshCw className="w-4 h-4" />
        </Button>
      </div>

      <Card className="mb-6">
        <CardContent className="p-4">
          <div className={cn("flex flex-wrap gap-3 items-center justify-between", isRTL && "flex-row-reverse")}>
            <div className={cn("flex flex-wrap gap-3", isRTL && "flex-row-reverse")}>
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                <SelectContent>{Array.from({ length: 11 }, (_, i) => String(2025 + i)).map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger className="w-36"><SelectValue placeholder={ar ? 'الشهر' : 'Month'} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{ar ? 'كل الأشهر' : 'All Months'}</SelectItem>
                  {monthNames.map((name, i) => <SelectItem key={i} value={String(i + 1).padStart(2, '0')}>{name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={station} onValueChange={setStation}>
                <SelectTrigger className="w-40"><SelectValue placeholder={ar ? 'المحطة' : 'Station'} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{ar ? 'جميع المحطات' : 'All Stations'}</SelectItem>
                  {stationLocations.map(s => <SelectItem key={s.value} value={s.value}>{ar ? s.labelAr : s.labelEn}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={department} onValueChange={setDepartment}>
                <SelectTrigger className="w-40"><SelectValue placeholder={ar ? 'القسم' : 'Department'} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{ar ? 'جميع الأقسام' : 'All Departments'}</SelectItem>
                  {departments.filter(d => d && d.trim() !== '').map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className={cn("flex gap-2 flex-wrap", isRTL && "flex-row-reverse")}>
              <Button variant="outline" size="sm" onClick={() => handlePrintMonthlyDetail()}><Printer className="w-4 h-4 mr-1" />{ar ? 'طباعة تفصيلي' : 'Print Detail'}</Button>
              <Button variant="outline" size="sm" onClick={handlePrintMonthlySummary}><Printer className="w-4 h-4 mr-1" />{ar ? 'طباعة ملخص' : 'Print Summary'}</Button>
              <Button variant="outline" size="sm" onClick={async () => { try { await exportEmployeeDetailExcel({ title: ar ? 'تقرير الرواتب' : 'Salary Report', ar, rows: getDetailExportDataFull() as unknown as EDRow[], kpis: getExcelKpis(), fileName: 'salary_report' }); } catch (e) { toast.error(ar ? 'فشل التصدير' : 'Export failed'); } }}><FileText className="w-4 h-4 mr-1" />Excel</Button>
              <Button variant="outline" size="sm" onClick={() => exportToPDF({ title: ar ? 'تقرير الرواتب' : 'Salary Report', data: getDetailExportDataFull(), columns: getDetailColumns() })}><Download className="w-4 h-4 mr-1" />PDF</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPIs */}
      {renderStatsGrid(stats)}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full" dir={isRTL ? 'rtl' : 'ltr'}>
        <TabsList className="w-full justify-start mb-6 flex-wrap h-auto gap-1 bg-muted/50 p-1">
          {tabs.map(tab => (
            <TabsTrigger key={tab.id} value={tab.id} className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">{tab.label}</TabsTrigger>
          ))}
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview">
          <div ref={reportRef} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle>{ar ? 'اتجاه الرواتب الشهري' : 'Monthly Payroll Trend'}</CardTitle></CardHeader>
              <CardContent><div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={activeMonths}>
                    <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" fontSize={12} /><YAxis fontSize={12} tickFormatter={v => `${(v/1000).toFixed(0)}K`} />
                    <Tooltip formatter={(v: number) => v.toLocaleString()} /><Legend />
                    <Area type="monotone" dataKey="net" name={ar ? 'الصافي' : 'Net'} stroke="#22c55e" fill="#22c55e" fillOpacity={0.3} />
                    <Area type="monotone" dataKey="gross" name={ar ? 'الإجمالي' : 'Gross'} stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} />
                    <Area type="monotone" dataKey="totalDeductions" name={ar ? 'الخصومات' : 'Deductions'} stroke="#ef4444" fill="#ef4444" fillOpacity={0.1} />
                  </AreaChart>
                </ResponsiveContainer>
              </div></CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>{ar ? 'الرواتب حسب المحطة' : 'Salary by Station'}</CardTitle></CardHeader>
              <CardContent><div className="h-[300px]">
                {stationData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart><Pie data={stationData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={5} dataKey="net"
                      label={({ name, percent }) => `${name} (${(percent*100).toFixed(0)}%)`}>
                      {stationData.map((e, i) => <Cell key={i} fill={e.color} />)}
                    </Pie><Tooltip formatter={(v: number) => v.toLocaleString()} /></PieChart>
                  </ResponsiveContainer>
                ) : <div className="flex items-center justify-center h-full text-muted-foreground">{ar ? 'لا توجد بيانات' : 'No data'}</div>}
              </div></CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>{ar ? 'الرواتب حسب القسم' : 'Salary by Department'}</CardTitle></CardHeader>
              <CardContent><div className="h-[300px]">
                {deptData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart><Pie data={deptData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={5} dataKey="net"
                      label={({ name, percent }) => `${name} (${(percent*100).toFixed(0)}%)`}>
                      {deptData.map((e, i) => <Cell key={i} fill={e.color} />)}
                    </Pie><Tooltip formatter={(v: number) => v.toLocaleString()} /></PieChart>
                  </ResponsiveContainer>
                ) : <div className="flex items-center justify-center h-full text-muted-foreground">{ar ? 'لا توجد بيانات' : 'No data'}</div>}
              </div></CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* By Station */}
        <TabsContent value="stations">
          <div className="space-y-6">
            <Card>
              <CardHeader><CardTitle>{ar ? 'مقارنة تكاليف المحطات' : 'Station Cost Comparison'}</CardTitle></CardHeader>
              <CardContent><div className="h-[350px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stationData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" /><XAxis type="number" fontSize={12} tickFormatter={v => `${(v/1000).toFixed(0)}K`} />
                    <YAxis type="category" dataKey="name" fontSize={11} width={100} /><Tooltip formatter={(v: number) => v.toLocaleString()} /><Legend />
                    <Bar dataKey="gross" name={ar ? 'الإجمالي' : 'Gross'} fill="#3b82f6" />
                    <Bar dataKey="net" name={ar ? 'الصافي' : 'Net'} fill="#22c55e" />
                    <Bar dataKey="deductions" name={ar ? 'الخصومات' : 'Deductions'} fill="#ef4444" />
                  </BarChart>
                </ResponsiveContainer>
              </div></CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>{ar ? 'تفصيل المحطات' : 'Station Details'}</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'المحطة' : 'Station'}</TableHead>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'السجلات' : 'Records'}</TableHead>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'الأساسي' : 'Basic'}</TableHead>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'الإجمالي' : 'Gross'}</TableHead>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'الخصومات' : 'Deductions'}</TableHead>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'الصافي' : 'Net'}</TableHead>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'مساهمات الشركة' : 'Company'}</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {stationData.map(s => (
                      <TableRow key={s.key}>
                        <TableCell className={cn("font-medium", isRTL && "text-right")}><div className={cn("flex items-center gap-2", isRTL && "flex-row-reverse")}><div className="w-3 h-3 rounded-full" style={{ backgroundColor: s.color }} />{s.name}</div></TableCell>
                        <TableCell className={cn(isRTL && "text-right")}>{s.count}</TableCell>
                        <TableCell className={cn(isRTL && "text-right")}>{s.basic.toLocaleString()}</TableCell>
                        <TableCell className={cn(isRTL && "text-right")}>{s.gross.toLocaleString()}</TableCell>
                        <TableCell className={cn("text-destructive", isRTL && "text-right")}>{s.deductions.toLocaleString()}</TableCell>
                        <TableCell className={cn("font-bold", isRTL && "text-right")}>{s.net.toLocaleString()}</TableCell>
                        <TableCell className={cn("text-blue-600", isRTL && "text-right")}>{s.employer.toLocaleString()}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* By Department */}
        <TabsContent value="departments">
          <div className="space-y-6">
            <Card>
              <CardHeader><CardTitle>{ar ? 'مقارنة تكاليف الأقسام' : 'Department Cost Comparison'}</CardTitle></CardHeader>
              <CardContent><div className="h-[350px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptData}>
                    <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" fontSize={11} /><YAxis fontSize={12} tickFormatter={v => `${(v/1000).toFixed(0)}K`} />
                    <Tooltip formatter={(v: number) => v.toLocaleString()} /><Legend />
                    <Bar dataKey="gross" name={ar ? 'الإجمالي' : 'Gross'} fill="#3b82f6" radius={[4,4,0,0]} />
                    <Bar dataKey="net" name={ar ? 'الصافي' : 'Net'} fill="#22c55e" radius={[4,4,0,0]} />
                    <Bar dataKey="deductions" name={ar ? 'الخصومات' : 'Deductions'} fill="#ef4444" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div></CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>{ar ? 'ملخص الأقسام' : 'Department Summary'}</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'القسم' : 'Department'}</TableHead>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'السجلات' : 'Records'}</TableHead>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'الإجمالي' : 'Gross'}</TableHead>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'الخصومات' : 'Deductions'}</TableHead>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'الصافي' : 'Net'}</TableHead>
                    <TableHead className={cn(isRTL && "text-right")}>{ar ? 'النسبة' : '%'}</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {deptData.map((d, i) => (
                      <TableRow key={i}>
                        <TableCell className={cn("font-medium", isRTL && "text-right")}><div className={cn("flex items-center gap-2", isRTL && "flex-row-reverse")}><div className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />{d.name}</div></TableCell>
                        <TableCell className={cn(isRTL && "text-right")}>{d.count}</TableCell>
                        <TableCell className={cn(isRTL && "text-right")}>{d.gross.toLocaleString()}</TableCell>
                        <TableCell className={cn("text-destructive", isRTL && "text-right")}>{d.deductions.toLocaleString()}</TableCell>
                        <TableCell className={cn("font-bold", isRTL && "text-right")}>{d.net.toLocaleString()}</TableCell>
                        <TableCell className={cn(isRTL && "text-right")}><Badge variant="outline">{totalNet > 0 ? ((d.net / totalNet) * 100).toFixed(1) : 0}%</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Monthly Detail removed - merged into Monthly by Station */}

        {/* Employee Detail */}
        <TabsContent value="employee-detail">
          <Card>
            <CardHeader>
              <div className={cn("flex justify-between items-center", isRTL && "flex-row-reverse")}>
                <CardTitle>{ar ? `بيانات الموظفين التفصيلية - ${selectedMonth !== 'all' ? monthNamesAr[parseInt(selectedMonth) - 1] : 'كل السنة'} ${selectedYear}` : `Employee Detailed Data - ${selectedMonth !== 'all' ? monthNamesEn[parseInt(selectedMonth) - 1] : 'Full Year'} ${selectedYear}`}</CardTitle>
                <div className={cn("flex gap-2", isRTL && "flex-row-reverse")}>
                  <Button variant="outline" size="sm" onClick={() => handlePrintMonthlyDetail(empCompanyTab)}><Printer className="w-4 h-4 mr-1" />{ar ? 'طباعة' : 'Print'}</Button>
                  <Button variant="outline" size="sm" onClick={async () => { try { const monthLbl = selectedMonth !== 'all' ? (ar ? monthNamesAr : monthNamesEn)[parseInt(selectedMonth) - 1] : (ar ? 'كل السنة' : 'Full Year'); const compLbl = empCompanyTab === 'aero' ? (ar ? 'لينك إيرو' : 'Link Aero') : (ar ? 'لينك كارجو' : 'Link Cargo'); await exportEmployeeDetailExcel({ title: ar ? `تفصيل الموظفين - ${compLbl} - ${monthLbl} ${selectedYear}` : `Employee Detail - ${compLbl} - ${monthLbl} ${selectedYear}`, ar, rows: getDetailExportDataFull(empCompanyTab) as unknown as EDRow[], kpis: getExcelKpis(empCompanyTab), fileName: `employee_detail_${empCompanyTab}` }); } catch (e) { toast.error(ar ? 'فشل التصدير' : 'Export failed'); } }}><FileText className="w-4 h-4 mr-1" />Excel</Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="overflow-auto">
              <Tabs value={empCompanyTab} onValueChange={(v) => setEmpCompanyTab(v as 'aero' | 'cargo')} className="w-full mb-4" dir={isRTL ? 'rtl' : 'ltr'}>
                <TabsList className="grid grid-cols-2 w-full max-w-md mb-4">
                  <TabsTrigger value="aero">{ar ? 'لينك إيرو' : 'Link Aero'}</TabsTrigger>
                  <TabsTrigger value="cargo">{ar ? 'لينك كارجو' : 'Link Cargo'}</TabsTrigger>
                </TabsList>
              </Tabs>
              {renderStatsGrid(empCompanyTab === 'aero' ? aeroStats : cargoStats)}
              {(empCompanyTab === 'aero' ? aeroFiltered : cargoFiltered).length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">{ar ? 'لا توجد بيانات للفترة المحددة' : 'No data for selected period'}</div>
              ) : (
                <Table>
                  <TableHeader><TableRow>
                    {[ar?'الكود':'ID', ar?'الاسم':'Name', ar?'القسم':'Dept', ar?'المحطة':'Station', ar?'الشهر':'Month', ar?'الأساسي':'Basic', ar?'مواصلات':'Trans.', ar?'حوافز':'Incent.', ar?'بدل محطة':'St.All.', ar?'بدل محمول':'Mob.All.', ar?'بدل معيشة':'Living', ar?'أجر إضافي':'OT', ar?'مكافآت':'Bonus', ar?'الإجمالي':'Gross', ar?'تأمينات':'Ins.', ar?'قروض':'Loans', ar?'سلف':'Adv.', ar?'خصم إجازة':'Leave Ded.', ar?'جزاءات':'Penalty', ar?'المحمول الشخصي':'Personal Mob.', ar?'خصومات':'Tot.Ded', ar?'الصافي':'Net', ar?'تأمينات ص.ع':'Emp.Ins', ar?'صحي':'Health', ar?'ضريبة':'Tax', ar?'إجمالي مساهمات ص.ع':'Total Employer'].map((h, i) => (
                      <TableHead key={i} className={cn("whitespace-nowrap text-xs", isRTL && "text-right")}>{h}</TableHead>
                    ))}
                  </TableRow></TableHeader>
                  <TableBody>
                    {(() => {
                      const rows: React.ReactNode[] = [];
                      const allStationEntries = Array.from(detailedByStation.entries());
                      const aeroEntries = allStationEntries.filter(([k]) => !isLinkCargo(k));
                      const cargoEntries = allStationEntries.filter(([k]) => isLinkCargo(k));

                      const renderStationBlock = (stKey: string, records: typeof allStationEntries[number][1]) => {
                        const stTotals = calcStationTotals(records);
                        const stName = getStationLabel(stKey);
                        rows.push(
                          <TableRow key={`hdr-${stKey}`} className="bg-primary/10 border-t-2 border-primary/30">
                            <TableCell colSpan={26} className={cn("font-bold text-base", isRTL && "text-right")}>
                              <div className={cn("flex items-center gap-2", isRTL && "flex-row-reverse")}>
                                <MapPin className="w-4 h-4" />
                                {stName} ({records.length})
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                        records.forEach((e, i) => {
                          rows.push(
                            <TableRow key={`${stKey}-${i}`}>
                              <TableCell className={cn("font-mono text-xs", isRTL && "text-right")}>{e.employeeCode || e.employeeId}</TableCell>
                              <TableCell className={cn("font-medium whitespace-nowrap", isRTL && "text-right")}>{ar ? e.employeeName : e.employeeNameEn}</TableCell>
                              <TableCell className={cn("text-xs", isRTL && "text-right")}>{e.department}</TableCell>
                              <TableCell className={cn("text-xs", isRTL && "text-right")}>{stName}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{monthNames[parseInt(e.month) - 1]}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.basicSalary.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.transportAllowance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.incentives.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.stationAllowance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.mobileAllowance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.livingAllowance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.overtimePay.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.bonusAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn("font-bold text-green-700", isRTL && "text-right")}>{e.gross.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.employeeInsurance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.loanPayment.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.advanceAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn("text-destructive", isRTL && "text-right")}>{e.leaveDeduction.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn("text-destructive", isRTL && "text-right")}>{e.penaltyAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn("text-destructive", isRTL && "text-right")}>{e.mobileBill.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn("text-destructive", isRTL && "text-right")}>{e.totalDeductions.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn("font-bold text-blue-700", isRTL && "text-right")}>{e.netSalary.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.employerSocialInsurance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.healthInsurance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{e.incomeTax.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                              <TableCell className={cn("font-bold text-blue-600", isRTL && "text-right")}>{(e.employerSocialInsurance + e.healthInsurance + e.incomeTax).toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            </TableRow>
                          );
                        });
                        rows.push(
                          <TableRow key={`sub-${stKey}`} className="bg-muted/60 font-bold border-b-2 border-primary/20">
                            <TableCell colSpan={5} className={cn(isRTL && "text-right")}>{ar ? `إجمالي ${stName}` : `${stName} Total`} ({stTotals.count})</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.basic.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.transport.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.incentives.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.stationAllow.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.mobileAllow.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.living.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.overtime.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.bonus.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-green-700", isRTL && "text-right")}>{stTotals.gross.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.insurance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.loans.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.advances.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{stTotals.leaveDed.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{stTotals.penalty.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{stTotals.mobileBill.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{stTotals.totalDed.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-blue-700", isRTL && "text-right")}>{stTotals.net.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.empIns.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.health.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{stTotals.tax.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-blue-600", isRTL && "text-right")}>{(stTotals.empIns + stTotals.health + stTotals.tax).toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                          </TableRow>
                        );
                      };

                      const pushGrandRow = (key: string, label: string, totals: ReturnType<typeof calcStationTotals>) => {
                        if (totals.count === 0) return;
                        rows.push(
                          <TableRow key={`grand-total-${key}`} className="bg-primary/10 font-bold text-base border-t-4 border-primary">
                            <TableCell colSpan={5} className={cn(isRTL && "text-right")}>{label} ({totals.count})</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.basic.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.transport.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.incentives.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.stationAllow.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.mobileAllow.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.living.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.overtime.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.bonus.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-green-700", isRTL && "text-right")}>{totals.gross.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.insurance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.loans.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.advances.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{totals.leaveDed.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{totals.penalty.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{totals.mobileBill.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{totals.totalDed.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-blue-700", isRTL && "text-right")}>{totals.net.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.empIns.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.health.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.tax.toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                            <TableCell className={cn("text-blue-600", isRTL && "text-right")}>{(totals.empIns + totals.health + totals.tax).toLocaleString(undefined, { maximumFractionDigits: 2 })}</TableCell>
                          </TableRow>
                        );
                      };

                      if (empCompanyTab === 'aero') {
                        aeroEntries.forEach(([stKey, records]) => renderStationBlock(stKey, records));
                        pushGrandRow('link-aero', ar ? 'إجمالي عام لينك إيرو' : 'Link Aero Grand Total', calcStationTotals(aeroEntries.flatMap(([, r]) => r)));
                      } else {
                        cargoEntries.forEach(([stKey, records]) => renderStationBlock(stKey, records));
                        pushGrandRow('link-cargo', ar ? 'إجمالي عام لينك كارجو' : 'Link Cargo Grand Total', calcStationTotals(cargoEntries.flatMap(([, r]) => r)));
                      }
                      return rows;
                      return rows;
                    })()}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Monthly by Station - with station subtotals and grand totals */}
        <TabsContent value="monthly-station">
          <Card>
            <CardHeader>
              <div className={cn("flex justify-between items-center", isRTL && "flex-row-reverse")}>
                <CardTitle>{ar ? `تقرير إجمالي بالمحطات - ${selectedMonth !== 'all' ? monthNamesAr[parseInt(selectedMonth) - 1] : 'كل السنة'} ${selectedYear}` : `Stations Total Report - ${selectedMonth !== 'all' ? monthNamesEn[parseInt(selectedMonth) - 1] : 'Full Year'} ${selectedYear}`}</CardTitle>
                <div className={cn("flex gap-2 flex-wrap", isRTL && "flex-row-reverse")}>
                  <Button variant="outline" size="sm" onClick={() => handlePrintMonthlyByStation(stationCompanyTab)}><Printer className="w-4 h-4 mr-1" />{ar ? 'طباعة بالمحطة' : 'Print by Station'}</Button>
                  <Button variant="outline" size="sm" onClick={handlePrintMonthlySummary}><Printer className="w-4 h-4 mr-1" />{ar ? 'طباعة ملخص شهري' : 'Print Monthly Summary'}</Button>
                  <Button variant="outline" size="sm" onClick={() => { const mLbl = selectedMonth !== 'all' ? (ar ? monthNamesAr : monthNamesEn)[parseInt(selectedMonth) - 1] : (ar ? 'كل السنة' : 'Full Year'); const cLbl = stationCompanyTab === 'aero' ? (ar ? 'لينك إيرو' : 'Link Aero') : (ar ? 'لينك كارجو' : 'Link Cargo'); exportToPDF({ title: ar ? `تقرير إجمالي بالمحطات - ${cLbl} - ${mLbl} ${selectedYear}` : `Stations Total Report - ${cLbl} - ${mLbl} ${selectedYear}`, data: getStationExportData(stationCompanyTab), columns: getStationExportColumns(), fileName: `monthly_by_station_${stationCompanyTab}` }); }}><Download className="w-4 h-4 mr-1" />PDF</Button>
                  <Button variant="outline" size="sm" onClick={async () => {
                    const filteredRows = monthlyByStation.filter(r => stationCompanyTab === 'cargo' ? isLinkCargo(r.stationKey) : !isLinkCargo(r.stationKey));
                    if (filteredRows.length === 0) { toast.error(ar ? 'لا توجد بيانات للتصدير' : 'No data to export'); return; }
                    try {
                      const mLbl = selectedMonth !== 'all' ? (ar ? monthNamesAr : monthNamesEn)[parseInt(selectedMonth) - 1] : (ar ? 'كل السنة' : 'Full Year');
                      const cLbl = stationCompanyTab === 'aero' ? (ar ? 'لينك إيرو' : 'Link Aero') : (ar ? 'لينك كارجو' : 'Link Cargo');
                      await exportMonthlyByStationExcel({
                        title: ar ? `تقرير إجمالي بالمحطات - ${cLbl} - ${mLbl} ${selectedYear}` : `Stations Total Report - ${cLbl} - ${mLbl} ${selectedYear}`,
                        ar,
                        rows: filteredRows,
                        kpis: getExcelKpis(stationCompanyTab),
                        fileName: `monthly_by_station_${stationCompanyTab}_${selectedYear}`,
                      });
                      toast.success(ar ? 'تم تصدير الملف' : 'Exported');
                    } catch (e) { console.error(e); toast.error(ar ? 'فشل التصدير' : 'Export failed'); }
                  }}><FileText className="w-4 h-4 mr-1" />Excel</Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="overflow-auto">
              <Tabs value={stationCompanyTab} onValueChange={(v) => setStationCompanyTab(v as 'aero' | 'cargo')} className="w-full mb-4" dir={isRTL ? 'rtl' : 'ltr'}>
                <TabsList className="grid grid-cols-2 w-full max-w-md mb-4">
                  <TabsTrigger value="aero">{ar ? 'لينك إيرو' : 'Link Aero'}</TabsTrigger>
                  <TabsTrigger value="cargo">{ar ? 'لينك كارجو' : 'Link Cargo'}</TabsTrigger>
                </TabsList>
              </Tabs>
              {renderStatsGrid(stationCompanyTab === 'aero' ? aeroStats : cargoStats)}
              {(stationCompanyTab === 'aero' ? aeroFiltered : cargoFiltered).length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">{ar ? 'لا توجد بيانات' : 'No data'}</div>
              ) : (
                <Table>
                  <TableHeader><TableRow>
                    {[ar?'المحطة':'Station', ar?'الشهر':'Month', ar?'العدد':'Count', ar?'الأساسي':'Basic', ar?'مواصلات':'Trans.', ar?'حوافز':'Incent.', ar?'بدل محطة':'St.All.', ar?'بدل محمول':'Mob.', ar?'بدل معيشة':'Living', ar?'أجر إضافي':'OT', ar?'مكافآت':'Bonus', ar?'الإجمالي':'Gross', ar?'تأمينات':'Ins.', ar?'قروض':'Loans', ar?'سلف':'Adv.', ar?'خصم إجازة':'Leave Ded.', ar?'جزاءات':'Penalty', ar?'المحمول الشخصي':'Personal Mob.', ar?'إجمالي خصومات':'Tot.Ded', ar?'الصافي':'Net', ar?'تأمينات ص.ع':'Emp.Ins', ar?'صحي':'Health', ar?'ضريبة':'Tax', ar?'إجمالي مساهمات ص.ع':'Total Employer'].map((h, i) => (
                      <TableHead key={i} className={cn("whitespace-nowrap text-xs", isRTL && "text-right")}>{h}</TableHead>
                    ))}
                  </TableRow></TableHeader>
                  <TableBody>
                    {(() => {
                      const stationGroups = new Map<string, typeof monthlyByStation>();
                      monthlyByStation.forEach(row => {
                        if (!stationGroups.has(row.stationKey)) stationGroups.set(row.stationKey, []);
                        stationGroups.get(row.stationKey)!.push(row);
                      });
                      const allEntries = Array.from(stationGroups.entries());
                      const aeroEntries = allEntries.filter(([k]) => !isLinkCargo(k));
                      const cargoEntries = allEntries.filter(([k]) => isLinkCargo(k));
                      const rows: React.ReactNode[] = [];

                      const renderStationEntries = (entries: typeof allEntries, groupTotals: ReturnType<typeof createMonthlyTotals>) => {
                        entries.forEach(([stKey, stRows]) => {
                          const stTotals = { count: 0, basic: 0, transport: 0, incentives: 0, stationAllowance: 0, mobileAllowance: 0, livingAllowance: 0, overtimePay: 0, bonuses: 0, gross: 0, insurance: 0, loans: 0, advances: 0, leaveDeduction: 0, penalty: 0, mobileBill: 0, totalDeductions: 0, net: 0, employerInsurance: 0, healthInsurance: 0, incomeTax: 0 };
                          stRows.forEach((r, i) => {
                            stTotals.count += r.count; stTotals.basic += r.basic; stTotals.transport += r.transport;
                            stTotals.incentives += r.incentives; stTotals.stationAllowance += r.stationAllowance;
                            stTotals.mobileAllowance += r.mobileAllowance; stTotals.livingAllowance += r.livingAllowance;
                            stTotals.overtimePay += r.overtimePay; stTotals.bonuses += r.bonuses; stTotals.gross += r.gross;
                            stTotals.insurance += r.insurance; stTotals.loans += r.loans; stTotals.advances += r.advances;
                            stTotals.leaveDeduction += r.leaveDeduction; stTotals.penalty += r.penalty; stTotals.mobileBill += r.mobileBill;
                            stTotals.totalDeductions += r.totalDeductions; stTotals.net += r.net;
                            stTotals.employerInsurance += r.employerInsurance; stTotals.healthInsurance += r.healthInsurance;
                            stTotals.incomeTax += r.incomeTax;
                            rows.push(
                              <TableRow key={`${stKey}-${i}`} className={i === 0 ? 'border-t-2 border-primary/30' : ''}>
                                <TableCell className={cn("font-medium whitespace-nowrap", isRTL && "text-right")}>{i === 0 ? r.stationName : ''}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.month}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.count}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.basic.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.transport.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.incentives.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.stationAllowance.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.mobileAllowance.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.livingAllowance.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.overtimePay.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.bonuses.toLocaleString()}</TableCell>
                                <TableCell className={cn("font-bold", isRTL && "text-right")}>{r.gross.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.insurance.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.loans.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.advances.toLocaleString()}</TableCell>
                                <TableCell className={cn("text-destructive", isRTL && "text-right")}>{r.leaveDeduction.toLocaleString()}</TableCell>
                                <TableCell className={cn("text-destructive", isRTL && "text-right")}>{r.penalty.toLocaleString()}</TableCell>
                                <TableCell className={cn("text-destructive", isRTL && "text-right")}>{r.mobileBill.toLocaleString()}</TableCell>
                                <TableCell className={cn("text-destructive", isRTL && "text-right")}>{r.totalDeductions.toLocaleString()}</TableCell>
                                <TableCell className={cn("font-bold", isRTL && "text-right")}>{r.net.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.employerInsurance.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.healthInsurance.toLocaleString()}</TableCell>
                                <TableCell className={cn(isRTL && "text-right")}>{r.incomeTax.toLocaleString()}</TableCell>
                                <TableCell className={cn("font-bold text-blue-600", isRTL && "text-right")}>{(r.employerInsurance + r.healthInsurance + r.incomeTax).toLocaleString()}</TableCell>
                              </TableRow>
                            );
                          });
                          addMonthlyTotals(groupTotals, stTotals);
                          rows.push(
                            <TableRow key={`${stKey}-total`} className="bg-muted/60 font-bold border-b-2 border-primary/20">
                              <TableCell className={cn(isRTL && "text-right")} colSpan={2}>{ar ? `إجمالي ${stRows[0].stationName}` : `${stRows[0].stationName} Total`}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.count}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.basic.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.transport.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.incentives.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.stationAllowance.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.mobileAllowance.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.livingAllowance.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.overtimePay.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.bonuses.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.gross.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.insurance.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.loans.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.advances.toLocaleString()}</TableCell>
                              <TableCell className={cn("text-destructive", isRTL && "text-right")}>{stTotals.leaveDeduction.toLocaleString()}</TableCell>
                              <TableCell className={cn("text-destructive", isRTL && "text-right")}>{stTotals.penalty.toLocaleString()}</TableCell>
                              <TableCell className={cn("text-destructive", isRTL && "text-right")}>{stTotals.mobileBill.toLocaleString()}</TableCell>
                              <TableCell className={cn("text-destructive", isRTL && "text-right")}>{stTotals.totalDeductions.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.net.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.employerInsurance.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.healthInsurance.toLocaleString()}</TableCell>
                              <TableCell className={cn(isRTL && "text-right")}>{stTotals.incomeTax.toLocaleString()}</TableCell>
                              <TableCell className={cn("text-blue-600", isRTL && "text-right")}>{(stTotals.employerInsurance + stTotals.healthInsurance + stTotals.incomeTax).toLocaleString()}</TableCell>
                            </TableRow>
                          );
                        });
                      };

                      const pushGrandRow = (key: string, label: string, totals: ReturnType<typeof createMonthlyTotals>) => {
                        if (totals.count === 0) return;
                        rows.push(
                          <TableRow key={`grand-total-${key}`} className="bg-primary/10 font-bold text-base border-t-4 border-primary">
                            <TableCell className={cn(isRTL && "text-right")} colSpan={2}>{label}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.count}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.basic.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.transport.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.incentives.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.stationAllowance.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.mobileAllowance.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.livingAllowance.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.overtimePay.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.bonuses.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.gross.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.insurance.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.loans.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.advances.toLocaleString()}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{totals.leaveDeduction.toLocaleString()}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{totals.penalty.toLocaleString()}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{totals.mobileBill.toLocaleString()}</TableCell>
                            <TableCell className={cn("text-destructive", isRTL && "text-right")}>{totals.totalDeductions.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.net.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.employerInsurance.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.healthInsurance.toLocaleString()}</TableCell>
                            <TableCell className={cn(isRTL && "text-right")}>{totals.incomeTax.toLocaleString()}</TableCell>
                            <TableCell className={cn("text-blue-600", isRTL && "text-right")}>{(totals.employerInsurance + totals.healthInsurance + totals.incomeTax).toLocaleString()}</TableCell>
                          </TableRow>
                        );
                      };

                      const linkAeroTotals = createMonthlyTotals();
                      const linkCargoTotals = createMonthlyTotals();
                      if (stationCompanyTab === 'aero') {
                        renderStationEntries(aeroEntries, linkAeroTotals);
                        pushGrandRow('link-aero', ar ? 'إجمالي عام لينك إيرو' : 'Link Aero Grand Total', linkAeroTotals);
                      } else {
                        renderStationEntries(cargoEntries, linkCargoTotals);
                        pushGrandRow('link-cargo', ar ? 'إجمالي عام لينك كارجو' : 'Link Cargo Grand Total', linkCargoTotals);
                      }

                      return rows;
                    })()}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Station comparison chart */}
          <Card className="mt-6">
            <CardHeader><CardTitle>{ar ? 'مقارنة صافي الرواتب الشهري بالمحطة' : 'Monthly Net Salary by Station'}</CardTitle></CardHeader>
            <CardContent><div className="h-[350px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={(() => {
                  const stationsInData = [...new Set(monthlyByStation.map(r => r.stationKey))];
                  return monthNamesAr.map((_, i) => {
                    const m = String(i + 1).padStart(2, '0');
                    const row: any = { month: monthNames[i] };
                    stationsInData.forEach(stKey => {
                      const match = monthlyByStation.find(r => r.stationKey === stKey && r.monthNum === m);
                      row[getStationLabel(stKey)] = match ? match.net : 0;
                    });
                    return row;
                  }).filter(r => Object.values(r).some((v, idx) => idx > 0 && (v as number) > 0));
                })()}>
                  <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" fontSize={11} /><YAxis fontSize={12} tickFormatter={v => `${(v/1000).toFixed(0)}K`} />
                  <Tooltip formatter={(v: number) => v.toLocaleString()} /><Legend />
                  {[...new Set(monthlyByStation.map(r => r.stationKey))].map((stKey, i) => (
                    <Bar key={stKey} dataKey={getStationLabel(stKey)} fill={COLORS[i % COLORS.length]} radius={[2,2,0,0]} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div></CardContent>
          </Card>
        </TabsContent>

        {/* Allowances & Deductions */}
        <TabsContent value="allowances">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>{ar ? 'تحليل البدلات' : 'Allowance Breakdown'}</CardTitle></CardHeader>
              <CardContent><div className="h-[350px]">
                {allowanceBreakdown.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart><Pie data={allowanceBreakdown} cx="50%" cy="50%" innerRadius={70} outerRadius={110} paddingAngle={3} dataKey="value"
                      label={({ name, percent }) => `${name} (${(percent*100).toFixed(0)}%)`}>
                      {allowanceBreakdown.map((e, i) => <Cell key={i} fill={e.color} />)}
                    </Pie><Tooltip formatter={(v: number) => v.toLocaleString()} /></PieChart>
                  </ResponsiveContainer>
                ) : <div className="flex items-center justify-center h-full text-muted-foreground">{ar ? 'لا توجد بيانات' : 'No data'}</div>}
              </div></CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>{ar ? 'تحليل الخصومات' : 'Deduction Breakdown'}</CardTitle></CardHeader>
              <CardContent><div className="h-[350px]">
                {deductionBreakdown.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart><Pie data={deductionBreakdown} cx="50%" cy="50%" innerRadius={70} outerRadius={110} paddingAngle={3} dataKey="value"
                      label={({ name, percent }) => `${name} (${(percent*100).toFixed(0)}%)`}>
                      {deductionBreakdown.map((e, i) => <Cell key={i} fill={e.color} />)}
                    </Pie><Tooltip formatter={(v: number) => v.toLocaleString()} /></PieChart>
                  </ResponsiveContainer>
                ) : <div className="flex items-center justify-center h-full text-muted-foreground">{ar ? 'لا توجد بيانات' : 'No data'}</div>}
              </div></CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader><CardTitle>{ar ? 'مقارنة البدلات والخصومات الشهرية' : 'Monthly Allowances vs Deductions'}</CardTitle></CardHeader>
              <CardContent><div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeMonths}>
                    <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" fontSize={12} /><YAxis fontSize={12} tickFormatter={v => `${(v/1000).toFixed(0)}K`} />
                    <Tooltip formatter={(v: number) => v.toLocaleString()} /><Legend />
                    <Bar dataKey="transport" name={ar ? 'مواصلات' : 'Transport'} stackId="a" fill="#3b82f6" />
                    <Bar dataKey="incentives" name={ar ? 'حوافز' : 'Incentives'} stackId="a" fill="#22c55e" />
                    <Bar dataKey="bonuses" name={ar ? 'مكافآت' : 'Bonuses'} stackId="a" fill="#8b5cf6" />
                    <Bar dataKey="totalDeductions" name={ar ? 'الخصومات' : 'Deductions'} fill="#ef4444" />
                  </BarChart>
                </ResponsiveContainer>
              </div></CardContent>
            </Card>

            {/* Employer contributions */}
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle>{ar ? 'مساهمات الشركة الشهرية' : 'Monthly Company Contributions'}</CardTitle></CardHeader>
              <CardContent><div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeMonths}>
                    <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" fontSize={12} /><YAxis fontSize={12} />
                    <Tooltip formatter={(v: number) => v.toLocaleString()} /><Legend />
                    <Bar dataKey="employerInsurance" name={ar ? 'تأمينات الشركة' : 'Company Insurance'} fill="#3b82f6" radius={[4,4,0,0]} />
                    <Bar dataKey="healthInsurance" name={ar ? 'تأمين صحي' : 'Health Insurance'} fill="#22c55e" radius={[4,4,0,0]} />
                    <Bar dataKey="incomeTax" name={ar ? 'ضريبة دخل' : 'Income Tax'} fill="#f59e0b" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div></CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="compare">
          <SalaryComparison />
        </TabsContent>

        <TabsContent value="attachment">
          <PayrollAttachmentReport />
        </TabsContent>

        <TabsContent value="bonus-report">
          {activeTab === 'bonus-report' && <BonusQuarterReport mode="bonuses" year={selectedYear} />}
        </TabsContent>

        <TabsContent value="eid-report">
          {activeTab === 'eid-report' && <BonusQuarterReport mode="eid" year={selectedYear} />}
        </TabsContent>

        <TabsContent value="bonus-total">
          {activeTab === 'bonus-total' && <BonusQuarterReport mode="total" year={selectedYear} />}
        </TabsContent>
      </Tabs>
    </DashboardLayout>
  );
};

export default SalaryReports;
