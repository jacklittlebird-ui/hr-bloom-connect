CREATE OR REPLACE FUNCTION public.fill_unpaid_leave_deduction_month_on_update()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.leave_type = 'unpaid' AND NEW.status <> 'rejected'
    AND (NEW.start_date IS DISTINCT FROM OLD.start_date
      OR NEW.end_date IS DISTINCT FROM OLD.end_date
      OR NEW.days IS DISTINCT FROM OLD.days
      OR NEW.leave_type IS DISTINCT FROM OLD.leave_type
      OR (OLD.status = 'rejected' AND NEW.status <> 'rejected')) THEN
    NEW.deduction_month := public.unpaid_deduction_month_for(NEW.start_date);
  END IF;
  RETURN NEW;
END $$;
ALTER TABLE public.leave_requests DISABLE TRIGGER zz_snapshot_unpaid_leave_allocations;
UPDATE public.leave_requests SET deduction_month = NULL
WHERE leave_type='unpaid' AND deduction_allocations='[]'::jsonb AND deduction_month IS NOT NULL;
ALTER TABLE public.leave_requests ENABLE TRIGGER zz_snapshot_unpaid_leave_allocations;