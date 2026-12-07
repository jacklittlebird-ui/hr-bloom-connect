import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, Eye, Printer, Trash2, Loader2, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PrintStudio } from '@/components/employees/docs/PrintStudio';
import { supabase } from '@/integrations/supabase/client';
import { compressDocument } from '@/lib/compressDocument';
import { formatDate } from '@/lib/utils';
import { VEHICLE_DOCUMENT_LABELS, invokeVehicleDocuments, vehicleDocumentBlob, blobBase64 } from '@/lib/vehicleDocuments';
import { useAuth } from '@/contexts/AuthContext';

interface Props { vehicle: { id: string; vehicle_code: string; plate_number: string }; isAr: boolean }
interface DocumentRow { id: string; type: string; name: string; uploaded_at: string; size_bytes: number }
export function VehicleDocuments({ vehicle, isAr }: Props) {
  const { user } = useAuth();
  const canUpload = user && ['admin', 'hr', 'station_vehicle_manager', 'station_manager', 'station_hr', 'area_manager'].includes(user.role);
  const [docs, setDocs] = useState<DocumentRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; mime: string; title: string } | null>(null);
  const [printing, setPrinting] = useState(false);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('vehicle_documents').select('id,type,name,uploaded_at,size_bytes').eq('vehicle_id', vehicle.id).order('type');
    if (error) throw error;
    setDocs(data || []);
  }, [vehicle.id]);
  useEffect(() => { load().catch(() => toast.error(isAr ? 'تعذر تحميل المستندات' : 'Could not load documents')); }, [load, isAr]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  const upload = async (type: string, label: string, file: File) => {
    setBusy(type);
    try {
      const { blob, mime, ext } = await compressDocument(file);
      await invokeVehicleDocuments({ action: 'upload', vehicle_id: vehicle.id, type, mime, file_name: `${label} - ${vehicle.vehicle_code}.${ext}`, data: await blobBase64(blob) });
      await load(); toast.success(isAr ? 'تم رفع المستند' : 'Document uploaded');
    } catch (e) { toast.error((e as Error).message === 'too_large' ? 'تعذر ضغط الملف لأقل من 400 كيلو' : (e as Error).message === 'unsupported' ? 'يُقبل PDF أو صور فقط' : (e as Error).message); }
    finally { setBusy(null); }
  };
  const open = async (doc: DocumentRow, title: string, print: boolean) => {
    setBusy(doc.type);
    try {
      const response = await invokeVehicleDocuments({ action: 'view', vehicle_id: vehicle.id, id: doc.id });
      setPreview({ url: URL.createObjectURL(vehicleDocumentBlob(response.data, response.mime)), mime: response.mime, title }); setPrinting(print);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };
  const remove = async (doc: DocumentRow) => {
    if (!window.confirm(isAr ? 'حذف هذا المستند؟' : 'Delete this document?')) return;
    setBusy(doc.type);
    try { await invokeVehicleDocuments({ action: 'delete', vehicle_id: vehicle.id, id: doc.id }); await load(); toast.success(isAr ? 'تم الحذف' : 'Deleted'); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };
  return <div className="space-y-3">
    {VEHICLE_DOCUMENT_LABELS.map(t => {
      const doc = docs.find(d => d.type === t.type); const label = isAr ? t.ar : t.en;
      return <div key={t.type} className="border-b border-border py-3 space-y-2">
        <h3 className="font-semibold flex gap-2 items-center"><FileText className="h-4 w-4 text-primary" />{label}</h3>
        <p className="text-xs text-muted-foreground whitespace-pre-wrap break-words">{doc ? `${formatDate(doc.uploaded_at)} — ${Math.round(doc.size_bytes / 1024)} KB` : (isAr ? 'لم يُرفع بعد' : 'Not uploaded')}</p>
        <input type="file" accept="application/pdf,image/*" className="hidden" aria-label={isAr ? `رفع ${label}` : `Upload ${label}`} ref={el => { inputs.current[t.type] = el; }} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) upload(t.type, label, file); }} />
        <div className="flex gap-2 flex-wrap">
          {canUpload && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => inputs.current[t.type]?.click()}>{busy === t.type ? <Loader2 className="h-4 w-4 me-1 animate-spin" /> : <Upload className="h-4 w-4 me-1" />}{doc ? (isAr ? 'استبدال' : 'Replace') : (isAr ? `رفع ${label}` : `Upload ${label}`)}</Button>}
          {doc && <><Button size="sm" variant="outline" disabled={busy !== null} onClick={() => open(doc, label, false)}><Eye className="h-4 w-4 me-1" />{isAr ? 'معاينة' : 'Preview'}</Button><Button size="sm" variant="outline" disabled={busy !== null} onClick={() => open(doc, label, true)}><Printer className="h-4 w-4 me-1" />{isAr ? 'طباعة' : 'Print'}</Button>{canUpload && <Button size="icon" variant="ghost" disabled={busy !== null} aria-label={isAr ? `حذف ${label}` : `Delete ${label}`} onClick={() => remove(doc)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}</>}
        </div>
      </div>;
    })}
    <Dialog open={!!preview && !printing} onOpenChange={o => { if (!o) setPreview(null); }}><DialogContent className="max-w-3xl"><DialogHeader><DialogTitle>{preview?.title}</DialogTitle></DialogHeader>{preview?.mime === 'application/pdf' ? <iframe title={preview.title} src={preview.url} className="w-full h-[65vh]" /> : preview && <img src={preview.url} alt={preview.title} className="max-h-[65vh] mx-auto object-contain" />}</DialogContent></Dialog>
    {preview && printing && <PrintStudio open onOpenChange={o => { if (!o) { setPreview(null); setPrinting(false); } }} url={preview.url} mime={preview.mime} title={preview.title} employeeName={vehicle.plate_number} employeeCode={vehicle.vehicle_code} />}
  </div>;
}