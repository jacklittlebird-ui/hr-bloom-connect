DROP TRIGGER IF EXISTS trg_sync_unpaid_leave_deduction ON public.leave_requests;
CREATE TRIGGER trg_sync_unpaid_leave_deduction AFTER INSERT OR UPDATE OF employee_id, status, days, leave_type, start_date, end_date, deduction_month OR DELETE ON public.leave_requests FOR EACH ROW EXECUTE FUNCTION public.sync_unpaid_leave_deduction();
DO $$
DECLARE emp uuid; probe uuid := gen_random_uuid(); jan numeric; feb numeric;
BEGIN
 SELECT id INTO emp FROM public.employees ORDER BY id LIMIT 1;
 IF emp IS NULL THEN RAISE EXCEPTION 'An employee is required for the trigger probe'; END IF;
 SELECT coalesce(sum(days),0) INTO jan FROM public.leave_deductions WHERE employee_id=emp AND deduction_month='2099-01';
 SELECT coalesce(sum(days),0) INTO feb FROM public.leave_deductions WHERE employee_id=emp AND deduction_month='2099-02';
 BEGIN
 CREATE TEMP TABLE unpaid_split_probe (LIKE public.leave_requests INCLUDING DEFAULTS);
 CREATE TRIGGER probe_before BEFORE INSERT OR UPDATE ON unpaid_split_probe FOR EACH ROW EXECUTE FUNCTION public.snapshot_unpaid_leave_allocations();
 CREATE TRIGGER probe_after AFTER INSERT OR UPDATE OR DELETE ON unpaid_split_probe FOR EACH ROW EXECUTE FUNCTION public.sync_unpaid_leave_deduction();
 INSERT INTO unpaid_split_probe(id,employee_id,leave_type,start_date,end_date,days,status) VALUES(probe,emp,'unpaid','2099-01-20','2099-02-05',17,'pending');
 IF (SELECT coalesce(sum(days),0) FROM public.leave_deductions WHERE employee_id=emp AND deduction_month='2099-01') <> jan+12 OR (SELECT coalesce(sum(days),0) FROM public.leave_deductions WHERE employee_id=emp AND deduction_month='2099-02') <> feb+5 THEN RAISE EXCEPTION 'Insert did not distribute 12 January days and 5 February days'; END IF;
 UPDATE unpaid_split_probe SET status='approved' WHERE id=probe;
 IF (SELECT coalesce(sum(days),0) FROM public.leave_deductions WHERE employee_id=emp AND deduction_month='2099-01') <> jan+12 THEN RAISE EXCEPTION 'Approval duplicated an existing deduction'; END IF;
 UPDATE unpaid_split_probe SET end_date='2099-02-02',days=14 WHERE id=probe;
 IF (SELECT coalesce(sum(days),0) FROM public.leave_deductions WHERE employee_id=emp AND deduction_month='2099-01') <> jan+12 OR (SELECT coalesce(sum(days),0) FROM public.leave_deductions WHERE employee_id=emp AND deduction_month='2099-02') <> feb+2 THEN RAISE EXCEPTION 'Date edit did not reverse the previous February allocation'; END IF;
 UPDATE unpaid_split_probe SET status='rejected' WHERE id=probe;
 IF (SELECT coalesce(sum(days),0) FROM public.leave_deductions WHERE employee_id=emp AND deduction_month='2099-01') <> jan OR (SELECT coalesce(sum(days),0) FROM public.leave_deductions WHERE employee_id=emp AND deduction_month='2099-02') <> feb THEN RAISE EXCEPTION 'Rejection did not reverse both months'; END IF;
 UPDATE unpaid_split_probe SET status='approved' WHERE id=probe;
 DELETE FROM unpaid_split_probe WHERE id=probe;
 IF (SELECT coalesce(sum(days),0) FROM public.leave_deductions WHERE employee_id=emp AND deduction_month='2099-01') <> jan OR (SELECT coalesce(sum(days),0) FROM public.leave_deductions WHERE employee_id=emp AND deduction_month='2099-02') <> feb THEN RAISE EXCEPTION 'Deletion did not reverse both months'; END IF;
 RAISE EXCEPTION 'Rollback successful probe' USING ERRCODE='Z0001';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
END $$;