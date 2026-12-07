import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { VEHICLE_DOCUMENT_TYPES, DRIVER_DOCUMENT_TYPES, MAX_DOCUMENT_BYTES, canManageVehicleDocuments, canReadDriverDocuments } from './permissions.ts';

const ROOT = '1hc6tCluhJArvbiUMModaxiDWGB2Gw1Lz';
const GW = 'https://connector-gateway.lovable.dev/google_drive';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const Schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('upload'), vehicle_id: z.string().uuid(), type: z.enum(VEHICLE_DOCUMENT_TYPES), file_name: z.string().min(1).max(200), mime: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']), data: z.string().min(1).max(550000) }),
  z.object({ action: z.literal('view'), vehicle_id: z.string().uuid(), id: z.string().uuid() }),
  z.object({ action: z.literal('delete'), vehicle_id: z.string().uuid(), id: z.string().uuid() }),
  z.object({ action: z.literal('set_tax_letter_required'), vehicle_id: z.string().uuid(), required: z.boolean() }),
  z.object({ action: z.literal('driver_document'), vehicle_id: z.string().uuid(), type: z.enum(DRIVER_DOCUMENT_TYPES) }),
]);
class DriveError extends Error { constructor(public status: number, public details: string) { super(`Drive [${status}]: ${details}`); } }
async function drive(path: string, init: RequestInit = {}) {
  const key = Deno.env.get('GOOGLE_DRIVE_API_KEY');
  const apiKey = Deno.env.get('LOVABLE_API_KEY');
  if (!key || !apiKey) throw new Error('drive_not_connected');
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${apiKey}`); headers.set('X-Connection-Api-Key', key);
  const response = await fetch(`${GW}${path}`, { ...init, headers });
  if (!response.ok) throw new DriveError(response.status, await response.text());
  return response;
}
async function folder(parent: string, title: string) {
  const escaped = title.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const q = encodeURIComponent(`'${parent}' in parents and name='${escaped}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const found = await (await drive(`/drive/v3/files?q=${q}&fields=files(id)&pageSize=1000`)).json();
  if (found.files?.[0]?.id) return String(found.files[0].id);
  const result = await (await drive('/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: title, mimeType: 'application/vnd.google-apps.folder', parents: [parent] }) })).json();
  if (!result.id) throw new Error('folder_creation_failed');
  return String(result.id);
}
function base64(bytes: Uint8Array) { let text = ''; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(text); }

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    const url = Deno.env.get('SUPABASE_URL'); const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    if (!url || !serviceKey || !anonKey) throw new Error('service_unavailable');
    const admin = createClient(url, serviceKey);
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) return json({ error: 'unauthorized' }, 401);
    const parsed = Schema.safeParse(await req.json());
    if (!parsed.success) return json({ error: 'invalid_request', details: parsed.error.flatten() }, 400);
    const body = parsed.data;
    const scoped = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
    // The caller's existing vehicle RLS is authoritative for station scope.
    const { data: vehicle, error: vehicleError } = await scoped.from('vehicles').select('id,vehicle_code,plate_number,driver_employee_id').eq('id', body.vehicle_id).maybeSingle();
    if (vehicleError) throw vehicleError;
    if (!vehicle) return json({ error: 'forbidden' }, 403);
    const { data: roleRows, error: roleError } = await admin.from('user_roles').select('role').eq('user_id', auth.user.id);
    if (roleError) throw roleError;
    const roles = (roleRows || []).map(r => r.role);

    if (body.action === 'driver_document') {
      if (!canReadDriverDocuments(roles)) return json({ error: 'forbidden' }, 403);
      if (!vehicle.driver_employee_id) return json({ error: 'driver_not_linked' }, 404);
      const { data: doc, error } = await admin.from('employee_documents').select('drive_file_id,mime_type,name').eq('employee_id', vehicle.driver_employee_id).eq('type', body.type).maybeSingle();
      if (error) throw error;
      if (!doc?.drive_file_id) return json({ error: 'driver_document_missing' }, 404);
      const response = await drive(`/drive/v3/files/${encodeURIComponent(doc.drive_file_id)}?alt=media`);
      return json({ mime: doc.mime_type, name: doc.name, data: base64(new Uint8Array(await response.arrayBuffer())) });
    }
    if ((body.action === 'upload' || body.action === 'delete' || body.action === 'set_tax_letter_required') && !canManageVehicleDocuments(roles)) return json({ error: 'forbidden' }, 403);
    if (body.action === 'set_tax_letter_required') {
      // Only the requirement flag is written; an uploaded letter is kept either way.
      const { error } = await admin.from('vehicles').update({ tax_letter_required: body.required }).eq('id', vehicle.id);
      if (error) throw error;
      return json({ ok: true, required: body.required });
    }
    if (body.action === 'upload') {
      let bytes: Uint8Array;
      try { bytes = Uint8Array.from(atob(body.data), c => c.charCodeAt(0)); } catch { return json({ error: 'invalid_file' }, 400); }
      if (!bytes.length || bytes.length > MAX_DOCUMENT_BYTES) return json({ error: 'file_too_large' }, 413);
      const root = await folder(ROOT, 'السيارات');
      const parent = await folder(root, `${vehicle.vehicle_code} - ${vehicle.plate_number} - ${vehicle.id}`);
      const { data: old, error: oldError } = await admin.from('vehicle_documents').select('drive_file_id').eq('vehicle_id', vehicle.id).eq('type', body.type).maybeSingle();
      if (oldError) throw oldError;
      const boundary = 'b' + crypto.randomUUID(); const enc = new TextEncoder();
      const head = enc.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: body.file_name, parents: [parent] })}\r\n--${boundary}\r\nContent-Type: ${body.mime}\r\n\r\n`);
      const tail = enc.encode(`\r\n--${boundary}--`); const multipart = new Uint8Array(head.length + bytes.length + tail.length);
      multipart.set(head); multipart.set(bytes, head.length); multipart.set(tail, head.length + bytes.length);
      const uploaded = await (await drive('/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart })).json();
      if (!uploaded.id) throw new Error('upload_failed');
      const { error } = await admin.from('vehicle_documents').upsert({ vehicle_id: vehicle.id, type: body.type, name: body.file_name, drive_file_id: uploaded.id, mime_type: body.mime, size_bytes: bytes.length, uploaded_at: new Date().toISOString() }, { onConflict: 'vehicle_id,type' });
      if (error) { await drive(`/drive/v3/files/${uploaded.id}`, { method: 'DELETE' }); throw error; }
      if (old?.drive_file_id) await drive(`/drive/v3/files/${old.drive_file_id}`, { method: 'DELETE' });
      return json({ ok: true });
    }
    const { data: doc, error } = await admin.from('vehicle_documents').select('*').eq('vehicle_id', vehicle.id).eq('id', body.id).maybeSingle();
    if (error) throw error;
    if (!doc) return json({ error: 'not_found' }, 404);
    if (body.action === 'delete') {
      try { await drive(`/drive/v3/files/${doc.drive_file_id}`, { method: 'DELETE' }); } catch (e) { if (!(e instanceof DriveError) || e.status !== 404) throw e; }
      const { error: deleted } = await admin.from('vehicle_documents').delete().eq('id', doc.id);
      if (deleted) throw deleted;
      return json({ ok: true });
    }
    const response = await drive(`/drive/v3/files/${doc.drive_file_id}?alt=media`);
    return json({ mime: doc.mime_type, name: doc.name, data: base64(new Uint8Array(await response.arrayBuffer())) });
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'vehicle_docs_error');
    if (e instanceof DriveError) return json({ error: 'drive_error', status: e.status, details: e.details }, e.status);
    return json({ error: e instanceof Error ? e.message : 'unexpected_error' }, 500);
  }
});