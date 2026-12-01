CREATE OR REPLACE FUNCTION public.unpaid_deduction_month_for(p_start date)
RETURNS text LANGUAGE plpgsql STABLE SET search_path TO 'public' AS $$
DECLARE
  cairo_now timestamp := (now() AT TIME ZONE 'Africa/Cairo');
  min_month text := CASE WHEN extract(day FROM cairo_now) > 27
    THEN to_char(cairo_now + interval '1 month', 'YYYY-MM') ELSE to_char(cairo_now, 'YYYY-MM') END;
  leave_month text;
BEGIN
  IF p_start IS NULL THEN RETURN min_month; END IF;
  leave_month := CASE WHEN extract(day FROM p_start) > 27
    THEN to_char(p_start + interval '1 month', 'YYYY-MM') ELSE to_char(p_start, 'YYYY-MM') END;
  RETURN GREATEST(leave_month, min_month);
END $$;

CREATE OR REPLACE FUNCTION public.set_unpaid_leave_deduction_month()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.leave_type = 'unpaid' THEN
    NEW.deduction_month := public.unpaid_deduction_month_for(NEW.start_date);
  ELSE
    NEW.deduction_month := NULL;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.fill_unpaid_leave_deduction_month_on_update()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.leave_type = 'unpaid' AND NEW.status <> 'rejected'
     AND (NEW.deduction_month IS NULL OR NEW.start_date IS DISTINCT FROM OLD.start_date) THEN
    NEW.deduction_month := public.unpaid_deduction_month_for(NEW.start_date);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.validate_violation_penalty()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE
  cairo_now timestamp := (now() AT TIME ZONE 'Africa/Cairo');
  cur_month text := to_char(cairo_now, 'YYYY-MM');
  next_month text := to_char(cairo_now + interval '1 month', 'YYYY-MM');
BEGIN
  IF NEW.penalty_kind IS NULL THEN RETURN NEW; END IF;
  IF NEW.penalty_kind NOT IN ('warning','deduction') THEN
    RAISE EXCEPTION 'نوع العقوبة غير صحيح';
  END IF;
  IF NEW.penalty_kind = 'deduction' THEN
    IF NEW.penalty_days IS NULL OR NEW.penalty_days <= 0 THEN
      RAISE EXCEPTION 'يجب إدخال عدد أيام الخصم';
    END IF;
    IF NEW.deduction_month IS NULL OR NEW.deduction_month !~ '^\d{4}-\d{2}$' THEN
      RAISE EXCEPTION 'يجب اختيار شهر الخصم';
    END IF;
    IF NEW.deduction_month < cur_month THEN
      RAISE EXCEPTION 'لا يمكن اختيار شهر سابق للخصم';
    END IF;
    IF extract(day FROM cairo_now) > 27 AND NEW.deduction_month = cur_month THEN
      RAISE EXCEPTION 'بعد يوم 27 لا يمكن تسجيل الخصم على الشهر الحالي، اختر الشهر التالي %', next_month;
    END IF;
  ELSE
    NEW.penalty_days := NULL;
    NEW.deduction_month := NULL;
  END IF;
  RETURN NEW;
END $function$;