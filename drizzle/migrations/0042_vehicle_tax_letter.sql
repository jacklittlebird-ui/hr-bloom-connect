ALTER TABLE public.vehicles ADD COLUMN IF NOT EXISTS tax_letter_required boolean NOT NULL DEFAULT false;
ALTER TABLE public.vehicle_documents DROP CONSTRAINT vehicle_documents_type_check;
ALTER TABLE public.vehicle_documents ADD CONSTRAINT vehicle_documents_type_check CHECK (type = ANY (ARRAY['vehicle_license'::text, 'advertising_license'::text, 'driver_insurance'::text, 'tax_letter'::text]));