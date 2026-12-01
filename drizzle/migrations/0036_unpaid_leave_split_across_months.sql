CREATE OR REPLACE FUNCTION public.unpaid_leave_month_split(p_start date, p_end date, p_days numeric, p_base text)
RETURNS TABLE(month text, days numeric) LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $$
DECLARE
  seg_start date; seg_end date; seg_month text; allocated numeric := 0; seg_days numeric;
  months text[] := '{}'; amounts numeric[] := '{}'; i int;
BEGIN
  IF p_days IS NULL OR p_days = 0 THEN RETURN; END IF;
  IF p_start IS NULL OR p_end IS NULL OR p_end <= p_start
     OR date_trunc('month', p_start) = date_trunc('month', p_end) THEN
    month := p_base; days := p_days; RETURN NEXT; RETURN;
  END IF;
  seg_start := p_start;
  WHILE seg_start <= p_end LOOP
    seg_end := LEAST((date_trunc('month', seg_start) + interval '1 month - 1 day')::date, p_end);
    seg_month := CASE WHEN extract(day FROM seg_start) > 27
      THEN to_char(seg_start + interval '1 month', 'YYYY-MM') ELSE to_char(seg_start, 'YYYY-MM') END;
    seg_month := GREATEST(seg_month, p_base);
    IF seg_end = p_end THEN seg_days := GREATEST(p_days - allocated, 0);
    ELSE seg_days := LEAST((seg_end - seg_start + 1)::numeric, GREATEST(p_days - allocated, 0)); END IF;
    allocated := allocated + seg_days;
    i := array_position(months, seg_month);
    IF i IS NULL THEN months := months || seg_month; amounts := amounts || seg_days;
    ELSE amounts[i] := amounts[i] + seg_days; END IF;
    seg_start := seg_end + 1;
  END LOOP;
  FOR i IN 1..coalesce(array_length(months, 1), 0) LOOP
    IF amounts[i] > 0 THEN month := months[i]; days := amounts[i]; RETURN NEXT; END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.sync_unpaid_leave_deduction()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE r record;
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') AND OLD.leave_type = 'unpaid' AND OLD.status <> 'rejected' THEN
    FOR r IN SELECT * FROM public.unpaid_leave_month_split(OLD.start_date, OLD.end_date, OLD.days, OLD.deduction_month) LOOP
      PERFORM public.apply_leave_deduction_days(OLD.employee_id, r.month, -r.days, NULL);
    END LOOP;
  END IF;
  IF TG_OP IN ('INSERT','UPDATE') AND NEW.leave_type = 'unpaid' AND NEW.status <> 'rejected' THEN
    FOR r IN SELECT * FROM public.unpaid_leave_month_split(NEW.start_date, NEW.end_date, NEW.days, NEW.deduction_month) LOOP
      PERFORM public.apply_leave_deduction_days(NEW.employee_id, r.month, r.days, auth.uid());
    END LOOP;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS trg_sync_unpaid_leave_deduction ON public.leave_requests;
CREATE TRIGGER trg_sync_unpaid_leave_deduction
AFTER INSERT OR UPDATE OF status, days, leave_type, start_date, end_date, deduction_month OR DELETE ON public.leave_requests
FOR EACH ROW EXECUTE FUNCTION public.sync_unpaid_leave_deduction();