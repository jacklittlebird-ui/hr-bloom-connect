ALTER TABLE public.vehicles ADD COLUMN vehicle_insurance_number text, ADD COLUMN driver_employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL;
CREATE INDEX vehicles_driver_employee_id_idx ON public.vehicles(driver_employee_id);
WITH matches AS (SELECT v.id, (array_agg(e.id))[1] AS employee_id FROM public.vehicles v JOIN public.employees e ON e.name_ar=v.insured_driver_name AND (nullif(trim(v.insurance_number),'') IS NULL OR trim(e.social_insurance_no)=trim(v.insurance_number)) GROUP BY v.id HAVING count(*)=1) UPDATE public.vehicles v SET driver_employee_id=m.employee_id FROM matches m WHERE v.id=m.id;
COMMENT ON COLUMN public.vehicles.insurance_number IS 'Existing insured driver insurance number; distinct from vehicle_insurance_number.';
CREATE TABLE public.vehicle_documents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE, type text NOT NULL CHECK(type IN ('vehicle_license','advertising_license','driver_insurance')), name text NOT NULL, drive_file_id text NOT NULL, mime_type text NOT NULL, size_bytes integer NOT NULL CHECK(size_bytes>0 AND size_bytes<=409600), uploaded_at timestamptz NOT NULL DEFAULT now(), UNIQUE(vehicle_id,type));
GRANT SELECT ON public.vehicle_documents TO authenticated;
GRANT ALL ON public.vehicle_documents TO service_role;
ALTER TABLE public.vehicle_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY vehicle_documents_select ON public.vehicle_documents FOR SELECT TO authenticated USING (vehicle_id IN (SELECT id FROM public.vehicles));