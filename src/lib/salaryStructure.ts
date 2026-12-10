/** Net-salary categories chosen by the business; `min` is inclusive and `max` exclusive. */
export const SALARY_CATEGORIES = [
  { id: 1, min: 0, max: 8000, labelAr: 'حتى 7,999', labelEn: 'Up to 7,999' },
  { id: 2, min: 8000, max: 10000, labelAr: '8,000 – 9,999', labelEn: '8,000 – 9,999' },
  { id: 3, min: 10000, max: 13000, labelAr: '10,000 – 12,999', labelEn: '10,000 – 12,999' },
  { id: 4, min: 13000, max: 18000, labelAr: '13,000 – 17,999', labelEn: '13,000 – 17,999' },
  { id: 5, min: 18000, max: 25000, labelAr: '18,000 – 24,999', labelEn: '18,000 – 24,999' },
  { id: 6, min: 25000, max: Infinity, labelAr: '25,000 فأكثر', labelEn: '25,000 and above' },
] as const;

export const JOB_LEVELS = [
  { value: 'worker', labelAr: 'عامل', labelEn: 'Worker' },
  { value: 'driver', labelAr: 'سائق', labelEn: 'Driver' },
  { value: 'messenger', labelAr: 'مراسل', labelEn: 'Messenger' },
  { value: 'junior', labelAr: 'Junior', labelEn: 'Junior' },
  { value: 'mid', labelAr: 'Mid Level', labelEn: 'Mid Level' },
  { value: 'senior', labelAr: 'Senior', labelEn: 'Senior' },
  { value: 'shiftLeader', labelAr: 'قائد وردية', labelEn: 'Shift Leader' },
  { value: 'supervisor', labelAr: 'مشرف', labelEn: 'Supervisor' },
  { value: 'manager', labelAr: 'مدير', labelEn: 'Manager' },
  { value: 'director', labelAr: 'مدير عام', labelEn: 'Director' },
] as const;

export const UNSPECIFIED_LEVEL = 'unspecified';

export const salaryCategoryId = (net: number): number =>
  (SALARY_CATEGORIES.find(c => net < c.max) ?? SALARY_CATEGORIES[SALARY_CATEGORIES.length - 1]).id;

export interface SalaryGroup {
  key: string;
  count: number;
  percent: number;
  min: number;
  max: number;
  average: number;
  total: number;
}

export interface SalaryStructureResult {
  count: number;
  total: number;
  min: number;
  max: number;
  categories: SalaryGroup[];
  levels: SalaryGroup[];
  /** matrix[levelKey][categoryId] = number of employees */
  matrix: Record<string, Record<number, number>>;
}

const summarize = (key: string, nets: number[], overall: number): SalaryGroup => {
  const total = nets.reduce((s, n) => s + n, 0);
  return {
    key,
    count: nets.length,
    percent: overall ? (nets.length / overall) * 100 : 0,
    min: nets.length ? Math.min(...nets) : 0,
    max: nets.length ? Math.max(...nets) : 0,
    average: nets.length ? total / nets.length : 0,
    total,
  };
};

export function buildSalaryStructure(rows: { net: number; level: string | null }[]): SalaryStructureResult {
  const known = new Set<string>(JOB_LEVELS.map(l => l.value));
  const byCategory = new Map<number, number[]>();
  const byLevel = new Map<string, number[]>();
  const matrix: Record<string, Record<number, number>> = {};
  for (const r of rows) {
    const net = Number(r.net) || 0;
    const cat = salaryCategoryId(net);
    const level = r.level && known.has(r.level) ? r.level : UNSPECIFIED_LEVEL;
    byCategory.set(cat, [...(byCategory.get(cat) ?? []), net]);
    byLevel.set(level, [...(byLevel.get(level) ?? []), net]);
    matrix[level] = matrix[level] ?? {};
    matrix[level][cat] = (matrix[level][cat] ?? 0) + 1;
  }
  const nets = rows.map(r => Number(r.net) || 0);
  const levelKeys = [...JOB_LEVELS.map(l => l.value as string), UNSPECIFIED_LEVEL].filter(k => byLevel.has(k));
  return {
    count: rows.length,
    total: nets.reduce((s, n) => s + n, 0),
    min: nets.length ? Math.min(...nets) : 0,
    max: nets.length ? Math.max(...nets) : 0,
    categories: SALARY_CATEGORIES.map(c => summarize(String(c.id), byCategory.get(c.id) ?? [], rows.length)),
    levels: levelKeys.map(k => summarize(k, byLevel.get(k) ?? [], rows.length)),
    matrix,
  };
}
