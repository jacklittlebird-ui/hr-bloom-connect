import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export const VEHICLE_DOCUMENT_LABELS = [
  { type: 'vehicle_license', ar: 'رخصة السيارة', en: 'Vehicle license' },
  { type: 'advertising_license', ar: 'رخصة الإعلان', en: 'Advertising license' },
  { type: 'driver_insurance', ar: 'تأمينات السائق', en: 'Driver insurance' },
  { type: 'tax_letter', ar: 'خطاب ضرائب', en: 'Tax letter' },
] as const;
export async function invokeVehicleDocuments(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('vehicle-docs', { body });
  if (error) {
    const text = error instanceof FunctionsHttpError ? await error.context.text() : error.message;
    let code = text;
    try { const result = JSON.parse(text); code = typeof result.error === 'string' ? result.error : text; } catch { /* plain error */ }
    const messages: Record<string, string> = {
      driver_not_linked: 'اختر السائق من قائمة الموظفين في تعديل السيارة أولاً',
      driver_document_missing: 'لم يتم رفع هذا المستند في ملف السائق',
      forbidden: 'ليست لديك صلاحية الوصول لهذا المستند',
      unauthorized: 'انتهت جلسة الدخول؛ سجّل الدخول مجددًا',
      drive_not_connected: 'يجب ربط جوجل درايف أولاً',
      file_too_large: 'حجم الملف أكبر من 400 كيلو',
    };
    throw new Error(messages[code] || text);
  }
  return data;
}
export function vehicleDocumentBlob(data: string, mime: string) {
  return new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: mime });
}
export const blobBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = reject; reader.readAsDataURL(blob);
});