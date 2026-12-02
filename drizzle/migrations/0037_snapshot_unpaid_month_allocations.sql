ALTER TABLE public.leave_requests ADD COLUMN deduction_allocations jsonb;
COMMENT ON COLUMN public.leave_requests.deduction_allocations IS 'Server-owned snapshot of monthly unpaid leave deductions; legacy rows retain their previously applied allocation.';
UPDATE public.leave_requests SET deduction_allocations = CASE WHEN leave_type = 'unpaid' AND deduction_month IS NOT NULL THEN jsonb_build_array(jsonb_build_object('month', deduction_month, 'days', COALESCE(days,0))) ELSE '[]'::jsonb END;

CREATE OR REPLACE FUNCTION public.snapshot_unpaid_leave_allocations()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.leave_type IS NOT DISTINCT FROM OLD.leave_type
       AND NEW.start_date IS NOT DISTINCT FROM OLD.start_date
       AND NEW.end_date IS NOT DISTINCT FROM OLD.end_date
       AND NEW.days IS NOT DISTINCT FROM OLD.days
       AND NEW.employee_id IS NOT DISTINCT FROM OLD.employee_id
       AND NEW.deduction_month IS NOT DISTINCT FROM OLD.deduction_month
       AND NOT (OLD.status = 'rejected' AND NEW.status <> 'rejected') THEN
      NEW.deduction_allocations := OLD.deduction_allocations;
      RETURN NEW;
    END IF;
  END IF;
  IF NEW.leave_type = 'unpaid' THEN
    NEW.deduction_month := public.unpaid_deduction_month_for(NEW.start_date);
    SELECT COALESCE(jsonb_agg(jsonb_build_object('month', s.month, 'days', s.days) ORDER BY s.month),'[]'::jsonb)
      INTO NEW.deduction_allocations
      FROM public.unpaid_leave_month_split(NEW.start_date, NEW.end_date, NEW.days, NEW.deduction_month) s;
  ELSE
    NEW.deduction_allocations := '[]'::jsonb;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER zz_snapshot_unpaid_leave_allocations BEFORE INSERT OR UPDATE ON public.leave_requests FOR EACH ROW EXECUTE FUNCTION public.snapshot_unpaid_leave_allocations();

CREATE OR REPLACE FUNCTION public.sync_unpaid_leave_deduction()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE old_items jsonb := '[]'::jsonb; new_items jsonb := '[]'::jsonb; old_emp uuid; new_emp uuid; r record;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    old_emp := OLD.employee_id;
    IF OLD.leave_type = 'unpaid' AND OLD.status <> 'rejected' THEN old_items := COALESCE(OLD.deduction_allocations,'[]'::jsonb); END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    new_emp := NEW.employee_id;
    IF NEW.leave_type = 'unpaid' AND NEW.status <> 'rejected' THEN new_items := COALESCE(NEW.deduction_allocations,'[]'::jsonb); END IF;
  END IF;
  FOR r IN
    SELECT emp, m, sum(d) AS delta FROM (
      SELECT old_emp AS emp, x.month AS m, -x.days AS d FROM jsonb_to_recordset(old_items) AS x(month text, days numeric)
      UNION ALL
      SELECT new_emp AS emp, x.month AS m, x.days AS d FROM jsonb_to_recordset(new_items) AS x(month text, days numeric)
    ) a GROUP BY emp, m HAVING sum(d) <> 0
  LOOP
    PERFORM public.apply_leave_deduction_days(r.emp, r.m, r.delta, auth.uid());
  END LOOP;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;