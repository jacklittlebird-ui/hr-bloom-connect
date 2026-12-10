import { useState, Suspense, useMemo, useEffect } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { PayrollProcessing } from '@/components/salaries/PayrollProcessing';
import { Button } from '@/components/ui/button';
import { RefreshCw } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useModulePermissions } from '@/hooks/useModulePermissions';
import { lazyWithRetry } from '@/lib/lazyWithRetry';

const SalarySlips = lazyWithRetry(() => import('@/components/salaries/SalarySlips').then(m => ({ default: m.SalarySlips })));
const AllowancesDeductions = lazyWithRetry(() => import('@/components/salaries/AllowancesDeductions').then(m => ({ default: m.AllowancesDeductions })));
const SalaryStructure = lazyWithRetry(() => import('@/components/salaries/SalaryStructure').then(m => ({ default: m.SalaryStructure })));
const PayrollHistory = lazyWithRetry(() => import('@/components/salaries/PayrollHistory').then(m => ({ default: m.PayrollHistory })));
const MobileBills = lazyWithRetry(() => import('@/components/salaries/MobileBills').then(m => ({ default: m.MobileBills })));
const LeaveDeductions = lazyWithRetry(() => import('@/components/salaries/LeaveDeductions').then(m => ({ default: m.LeaveDeductions })));
const PenaltyDeductionsUpload = lazyWithRetry(() => import('@/components/salaries/PenaltyDeductionsUpload').then(m => ({ default: m.PenaltyDeductions })));
const SharmAllowances = lazyWithRetry(() => import('@/components/salaries/SharmAllowances'));
const LivingAllowances = lazyWithRetry(() => import('@/components/salaries/LivingAllowances').then(m => ({ default: m.LivingAllowances })));
const SalaryTransfer = lazyWithRetry(() => import('@/components/salaries/SalaryTransfer').then(m => ({ default: m.SalaryTransfer })));
const EidBonuses = lazyWithRetry(() => import('@/components/salaries/EidBonuses').then(m => ({ default: m.EidBonuses })));
const BonusManagement = lazyWithRetry(() => import('@/components/salaries/BonusManagement').then(m => ({ default: m.BonusManagement })));
const NonRecurringBonuses = lazyWithRetry(() => import('@/components/salaries/NonRecurringBonuses').then(m => ({ default: m.NonRecurringBonuses })));
const ExtraDaysAllowance = lazyWithRetry(() => import('@/components/salaries/ExtraDaysAllowance').then(m => ({ default: m.ExtraDaysAllowance })));
const AnnualBonusStatement = lazyWithRetry(() => import('@/components/salaries/AnnualBonusStatement').then(m => ({ default: m.AnnualBonusStatement })));
const PerformanceBonuses = lazyWithRetry(() => import('@/components/salaries/PerformanceBonuses').then(m => ({ default: m.PerformanceBonuses })));


const TabFallback = () => <div className="space-y-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-64 w-full" /></div>;

const Salaries = () => {
  const { t, isRTL } = useLanguage();
  const { allowedModules } = useModulePermissions();
  // Users that have ONLY sub-permissions see only the matching tabs
  const evalOnly = useMemo(
    () => !allowedModules.includes('salaries')
      && (allowedModules.includes('salaries-performance-bonus')
        || allowedModules.includes('salaries-non-recurring-bonus')),
    [allowedModules]
  );
  const allowedSubTabs = useMemo(() => {
    const ids: string[] = [];
    if (allowedModules.includes('salaries-performance-bonus')) ids.push('performance-bonus');
    if (allowedModules.includes('salaries-non-recurring-bonus')) { ids.push('non-recurring-bonuses'); ids.push('extra-days'); }
    return ids;
  }, [allowedModules]);
  const defaultTab = evalOnly ? (allowedSubTabs[0] ?? 'performance-bonus') : 'payroll';
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (evalOnly && !allowedSubTabs.includes(activeTab)) {
      setActiveTab(allowedSubTabs[0] ?? 'performance-bonus');
    }
  }, [evalOnly, activeTab, allowedSubTabs]);

  const allTabs = [
    { id: 'payroll', label: t('salaries.tabs.payroll') },
    { id: 'slips', label: t('salaries.tabs.slips') },
    { id: 'allowances', label: t('salaries.tabs.allowances') },
    { id: 'structure', label: t('salaries.tabs.structure') },
    { id: 'history', label: t('salaries.tabs.history') },
    { id: 'mobile-bills', label: isRTL ? 'فواتير الموبايل' : 'Mobile Bills' },
    { id: 'sharm-allowances', label: isRTL ? 'بدلات شرم الشيخ' : 'Sharm Allowances' },
    { id: 'leave-deductions', label: isRTL ? 'الإجازات' : 'Leaves' },

    { id: 'penalty-deductions', label: isRTL ? 'الخصومات' : 'Deductions' },
    { id: 'living-allowances', label: isRTL ? 'بدلات المعيشة' : 'Living Allowances' },
    { id: 'transfer', label: isRTL ? 'تحويل الرواتب' : 'Salary Transfer' },
    { id: 'eid-bonuses', label: isRTL ? 'العيديات' : 'Eid Bonuses' },
    { id: 'bonus', label: isRTL ? 'المكافأة' : 'Bonus' },
    { id: 'performance-bonus', label: isRTL ? 'مكافآت دورية (تقييم)' : 'Periodic Bonus (Eval)' },
    { id: 'non-recurring-bonuses', label: isRTL ? 'مكافآت غير دورية' : 'Non-Recurring Bonuses' },
    { id: 'annual-bonus-statement', label: isRTL ? 'بيان المكافآت السنوية' : 'Annual Bonus Statement' },
    { id: 'extra-days', label: isRTL ? 'بدل عمل أيام إضافية' : 'Extra Days Allowance' },
  ];

  const tabs = evalOnly ? allTabs.filter(t => allowedSubTabs.includes(t.id)) : allTabs;

  return (
    <DashboardLayout>
      <div className={cn("flex items-center justify-between mb-6", isRTL && "flex-row-reverse")}>
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t('salaries.title')}</h1>
          <p className="text-muted-foreground mt-1">{t('salaries.subtitle')}</p>
        </div>
        <Button variant="outline" size="icon" onClick={() => setRefreshKey(k => k + 1)}>
          <RefreshCw className="w-4 h-4" />
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full" dir={isRTL ? 'rtl' : 'ltr'}>
        <TabsList className="w-full justify-start mb-6 flex-wrap h-auto gap-1 bg-muted/50 p-1 overflow-x-auto">
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {!evalOnly && (
          <TabsContent value="payroll">
            <PayrollProcessing />
          </TabsContent>
        )}

        {!evalOnly && activeTab === 'slips' && (
          <TabsContent value="slips"><Suspense fallback={<TabFallback />}><SalarySlips /></Suspense></TabsContent>
        )}
        {!evalOnly && activeTab === 'allowances' && (
          <TabsContent value="allowances"><Suspense fallback={<TabFallback />}><AllowancesDeductions /></Suspense></TabsContent>
        )}
        {!evalOnly && activeTab === 'structure' && (
          <TabsContent value="structure"><Suspense fallback={<TabFallback />}><SalaryStructure /></Suspense></TabsContent>
        )}
        {!evalOnly && activeTab === 'history' && (
          <TabsContent value="history"><Suspense fallback={<TabFallback />}><PayrollHistory /></Suspense></TabsContent>
        )}
        {!evalOnly && activeTab === 'mobile-bills' && (
          <TabsContent value="mobile-bills"><Suspense fallback={<TabFallback />}><MobileBills /></Suspense></TabsContent>
        )}
        {!evalOnly && activeTab === 'leave-deductions' && (
          <TabsContent value="leave-deductions"><Suspense fallback={<TabFallback />}><LeaveDeductions /></Suspense></TabsContent>
        )}
        {!evalOnly && activeTab === 'penalty-deductions' && (
          <TabsContent value="penalty-deductions"><Suspense fallback={<TabFallback />}><PenaltyDeductionsUpload /></Suspense></TabsContent>
        )}
        {!evalOnly && activeTab === 'living-allowances' && (
          <TabsContent value="living-allowances"><Suspense fallback={<TabFallback />}><LivingAllowances /></Suspense></TabsContent>
        )}
        {!evalOnly && activeTab === 'transfer' && (
          <TabsContent value="transfer"><Suspense fallback={<TabFallback />}><SalaryTransfer /></Suspense></TabsContent>
        )}
        {!evalOnly && activeTab === 'eid-bonuses' && (
          <TabsContent value="eid-bonuses"><Suspense fallback={<TabFallback />}><EidBonuses /></Suspense></TabsContent>
        )}
        {!evalOnly && activeTab === 'bonus' && (
          <TabsContent value="bonus"><Suspense fallback={<TabFallback />}><BonusManagement /></Suspense></TabsContent>
        )}
        {activeTab === 'performance-bonus' && (
          <TabsContent value="performance-bonus"><Suspense fallback={<TabFallback />}><PerformanceBonuses /></Suspense></TabsContent>
        )}
        {activeTab === 'non-recurring-bonuses' && (!evalOnly || allowedSubTabs.includes('non-recurring-bonuses')) && (
          <TabsContent value="non-recurring-bonuses"><Suspense fallback={<TabFallback />}><NonRecurringBonuses /></Suspense></TabsContent>
        )}
        {!evalOnly && activeTab === 'annual-bonus-statement' && (
          <TabsContent value="annual-bonus-statement"><Suspense fallback={<TabFallback />}><AnnualBonusStatement /></Suspense></TabsContent>
        )}
        {activeTab === 'extra-days' && (!evalOnly || allowedSubTabs.includes('extra-days')) && (
          <TabsContent value="extra-days"><Suspense fallback={<TabFallback />}><ExtraDaysAllowance /></Suspense></TabsContent>
        )}
        {activeTab === 'sharm-allowances' && !evalOnly && (
          <TabsContent value="sharm-allowances"><Suspense fallback={<TabFallback />}><SharmAllowances /></Suspense></TabsContent>
        )}
      </Tabs>
    </DashboardLayout>
  );
};

export default Salaries;
