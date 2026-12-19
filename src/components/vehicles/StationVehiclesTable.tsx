import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { StationCombobox, type StationOption } from './StationCombobox';
import { formatDate } from '@/lib/utils';

// Keep reading even when the Data API returns fewer rows than requested.
async function readPages<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await read(rows.length, rows.length + 499);
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...data);
  }
}

export const StationVehiclesTable = () => {
  const { language, isRTL } = useLanguage();
  const isAr = language === 'ar';
  const [params, setParams] = useSearchParams();
  const search = params.get('vehicleSearch') || '';
  const stationId = params.get('vehicleStation') || null;
  const setFilter = (key: string, value: string | null) => setParams(previous => {
    const next = new URLSearchParams(previous);
    value ? next.set(key, value) : next.delete(key);
    return next;
  }, { replace: true });
  const stations = useQuery({
    queryKey: ['station-vehicles-table', 'stations'],
    queryFn: () => readPages<StationOption>((from, to) => supabase.from('stations')
      .select('id, name_ar, name_en, code').order('name_ar').order('id').range(from, to)),
  });
  const vehicles = useQuery({
    queryKey: ['station-vehicles-table', 'vehicles', stationId, search],
    queryFn: () => readPages((from, to) => {
      let query = supabase.from('vehicles').select('*').order('vehicle_code').order('id');
      if (stationId === 'unassigned') query = query.is('station_id', null);
      else if (stationId) query = query.eq('station_id', stationId);
      const text = search.replace(/[,().%_*\\"]/g, ' ').trim();
      if (text) query = query.or(['vehicle_code', 'brand', 'model', 'plate_number', 'insured_driver_name', 'vehicle_insurance_number', 'insurance_number']
        .map(field => `${field}.ilike.%${text}%`).join(','));
      return query.range(from, to);
    }),
  });
  const stationOptions = [...(stations.data || []), { id: 'unassigned', name_ar: 'غير مخصص', name_en: 'Unassigned' }];
  const stationName = (id: string | null) => {
    const station = stationOptions.find(s => s.id === (id || 'unassigned'));
    return station ? (isAr ? station.name_ar : station.name_en) : (isAr ? 'محطة غير متاحة' : 'Unavailable station');
  };
  const rows = [...(vehicles.data || [])].sort((a, b) => stationName(a.station_id).localeCompare(stationName(b.station_id), isAr ? 'ar' : 'en') || a.vehicle_code.localeCompare(b.vehicle_code));
  const columns = [
    ['station', 'المحطة', 'Station'], ['vehicle_code', 'كود السيارة', 'Vehicle code'],
    ['plate_number', 'رقم اللوحة', 'Plate number'], ['brand', 'الماركة', 'Brand'], ['model', 'الموديل', 'Model'],
    ['year', 'سنة الصنع', 'Year'], ['color', 'اللون', 'Color'], ['status', 'الحالة', 'Status'],
    ['insured_driver_name', 'السائق', 'Driver'], ['vehicle_insurance_number', 'الرقم التأميني للسيارة', 'Vehicle insurance number'],
    ['insurance_number', 'الرقم التأميني للسائق', 'Driver insurance number'],
    ['license_start_date', 'بداية رخصة السيارة', 'Vehicle license start'], ['license_end_date', 'نهاية رخصة السيارة', 'Vehicle license end'],
    ['curtains_license_start', 'بداية رخصة الإعلان', 'Advertising license start'], ['curtains_license_end', 'نهاية رخصة الإعلان', 'Advertising license end'],
    ['transport_license_start', 'بداية رخصة النقل البري', 'Transport license start'], ['transport_license_end', 'نهاية رخصة النقل البري', 'Transport license end'],
    ['engine_number', 'رقم المحرك', 'Engine number'], ['chassis_number', 'رقم الشاسيه', 'Chassis number'],
    ['engine_capacity_liters', 'سعة المحرك', 'Engine capacity'], ['cylinders_count', 'عدد الأسطوانات', 'Cylinders'],
    ['passengers_count', 'عدد الركاب', 'Passengers'], ['current_odometer', 'قراءة العداد', 'Odometer'],
    ['inspection_year', 'سنة الفحص', 'Inspection year'], ['notes', 'ملاحظات', 'Notes'],
  ];
  const value = (row: (typeof rows)[number], key: string) => {
    if (key === 'station') return stationName(row.station_id);
    if (key === 'status') return ({ active: isAr ? 'نشط' : 'Active', inactive: isAr ? 'غير نشط' : 'Inactive', maintenance: isAr ? 'صيانة' : 'Maintenance' })[row.status] || row.status;
    if (key.endsWith('_date') || key.endsWith('_start') || key.endsWith('_end')) return formatDate(row[key]);
    return String(row[key] ?? '—');
  };
  const failed = stations.isError || vehicles.isError;
  const loading = stations.isPending || vehicles.isPending;
  return (
    <Card dir={isRTL ? 'rtl' : 'ltr'}>
      <CardHeader>
        <CardTitle>{isAr ? 'جدول سيارات المحطات' : 'Station vehicles table'}</CardTitle>
        <div className="flex flex-wrap gap-3 pt-3">
          <Input className="w-full sm:w-80" aria-label={isAr ? 'بحث في تفاصيل السيارات' : 'Search vehicle details'} placeholder={isAr ? 'بحث بالكود أو اللوحة أو السيارة أو السائق...' : 'Search code, plate, vehicle or driver...'} value={search} onChange={e => setFilter('vehicleSearch', e.target.value)} />
          <StationCombobox stations={stationOptions} value={stationId} onChange={id => setFilter('vehicleStation', id)} isAr={isAr} allowAll className="w-full sm:w-64" />
        </div>
      </CardHeader>
      <CardContent>
        {failed ? <div role="alert" className="space-y-2 text-destructive"><p>{isAr ? 'تعذر تحميل جدول السيارات. حاول مرة أخرى.' : 'Could not load vehicles. Please retry.'}</p><Button variant="outline" onClick={() => { stations.refetch(); vehicles.refetch(); }}>{isAr ? 'إعادة المحاولة' : 'Retry'}</Button></div>
          : loading ? <p role="status">{isAr ? 'جاري تحميل السيارات...' : 'Loading vehicles...'}</p>
          : <>
            <p className="mb-3 text-sm text-muted-foreground" role="status">{isAr ? `عدد السيارات المعروضة: ${rows.length}` : `Vehicles shown: ${rows.length}`}</p>
            {!rows.length ? <p className="py-8 text-center text-muted-foreground">{isAr ? 'لا توجد سيارات مطابقة للبحث والفلاتر' : 'No vehicles match these filters'}</p> : <>
              <div className="hidden md:block overflow-x-auto rounded-md border">
                <Table aria-label={isAr ? 'تفاصيل سيارات المحطات' : 'Station vehicle details'}>
                  <TableHeader><TableRow>{columns.map(([key, ar, en]) => <TableHead key={key} className="min-w-36 whitespace-nowrap text-start">{isAr ? ar : en}</TableHead>)}</TableRow></TableHeader>
                  <TableBody>{rows.map(row => <TableRow key={row.id}>{columns.map(([key]) => <TableCell key={key} className="whitespace-pre-wrap break-words align-top max-w-64">{value(row, key)}</TableCell>)}</TableRow>)}</TableBody>
                </Table>
              </div>
              <div className="md:hidden space-y-3">{rows.map(row => <Card key={row.id}><CardContent className="p-4"><h3 className="font-semibold mb-3">{row.vehicle_code} — {row.plate_number}</h3><dl className="grid grid-cols-2 gap-2 text-sm">{columns.map(([key, ar, en]) => <div key={key} className="min-w-0"><dt className="text-muted-foreground">{isAr ? ar : en}</dt><dd className="whitespace-pre-wrap break-words">{value(row, key)}</dd></div>)}</dl></CardContent></Card>)}</div>
            </>}
          </>}
      </CardContent>
    </Card>
  );
};