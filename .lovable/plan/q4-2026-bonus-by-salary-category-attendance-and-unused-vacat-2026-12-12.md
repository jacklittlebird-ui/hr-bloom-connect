# Q4 2026 bonus by salary category, attendance and unused vacation

Nothing has been changed yet. The figures below are calculated from the live data so you can check them before anything is applied.

## The rule

For every employee who has a Q4 2026 evaluation (830 staff):

1. **Category %** from the November 2026 saved net salary: up to 7,999 = 75%, 8,000–9,999 = 70%, 10,000–12,999 = 65%, 13,000–17,999 = 60%, 18,000–24,999 = 55%, 25,000 and above = 50%.
2. **Attendance share**, measured 1 October – 12 December 2026 against the employee's own station:
   - days share = worked days ÷ station average days (never more than 100%)
   - hours share = worked hours ÷ station average hours (never more than 100%)
   - attendance share = the average of the two
3. **Vacation points** = 10 × unused share of the 2026 annual balance (0 to 10 points). Staff who used all or more than their balance, or have no annual balance, get 0.
4. **Final %** = Category % × attendance share + vacation points.
5. **Bonus** = Final % × total salary (Employees → Salary & Allowances), plus roster allowance for Sharm El Sheikh staff.

## Samples

| Code | Station | Cat. | Total salary (+roster) | Days / station avg | Hours / station avg | Attendance | Vacation unused | Final % | Bonus (EGP) |
|---|---|---|---|---|---|---|---|---|---|
| emp1974 | Cairo | 1 (75%) | 7,100 | 57 / 46.0 | 476.7 / 362.8 | 100% | no balance | 75.00% | 5,325.00 |
| emp1740 | Cairo | 1 (75%) | 8,600 | 35 / 46.0 | 266.1 / 362.8 | 74.8% | 0 of 7 | 56.07% | 4,822.35 |
| emp1333 | Sohag | 2 (70%) | 9,100 | 54 / 53.9 | 345.4 / 322.9 | 100% | 7 of 7 (+10) | 80.00% | 7,280.00 |
| emp1039 | Cairo | 2 (70%) | 10,500 | 33 / 46.0 | 273.2 / 362.8 | 73.6% | 0 of 7 | 51.50% | 5,407.31 |
| emp1493 | Sharm El Sheikh | 3 (65%) | 3,950 + 8,050 | 59 / 54.5 | 487.3 / 445.6 | 100% | 7 of 7 (+10) | 75.00% | 9,000.00 |
| emp0700 | Sharm El Sheikh | 4 (60%) | 9,600 + 8,050 | 42 / 54.5 | 324.4 / 445.6 | 74.9% | 1 of 7 (+1.43) | 46.38% | 8,186.41 |
| emp0337 | Marsa Alam | 4 (60%) | 18,000 | 63 / 56.1 | 375.4 / 369.4 | 100% | 0 of 14 | 60.00% | 10,800.00 |
| emp1884 | Alexandria | 5 (55%) | 20,000 | 51 / 43.5 | 323.2 / 331.3 | 98.8% | 4 of 4 (+10) | 64.33% | 12,865.67 |
| emp0309 | Link Cargo | 5 (55%) | 23,000 | 38 / 43.8 | 217.7 / 322.3 | 77.2% | 6 of 21 (+2.86) | 45.31% | 10,422.43 |
| emp0174 | Int'l Ground Services | 6 (50%) | 29,000 | 43 / 39.6 | 349.2 / 310.3 | 100% | 0 of 21 | 50.00% | 14,500.00 |

## Overall result with this rule

- Total Q4 bonus: about **6,658,396 EGP** for 830 staff (the flat 40% would be 4,443,900; the category % with no attendance reduction would be 6,946,480).
- 393 staff get their full category %; 13 fall below half attendance; 250 earn vacation points.
- Station averages used (days / hours): Cairo 46.0 / 362.8, Hurghada 54.9 / 447.9, Sharm El Sheikh 54.5 / 445.6, Luxor 56.8 / 394.0, Marsa Alam 56.1 / 369.4, Alexandria 43.5 / 331.3, Head Office 1 44.4 / 364.5, Head Office 2 40.1 / 321.7, Aswan 35.3 / 330.4, Assiut 50.5 / 272.9, Sohag 53.9 / 322.9.

## Two points that need your attention

1. **Nine staff have no attendance records at all** in the period, so the rule gives them almost nothing: emp0304 (Chairman), emp0637 (Board member), emp0966, emp2024, emp1144, emp0062, emp0133, emp1048, emp1830. The plan treats staff with no attendance records as full attendance (they do not clock in), which adds roughly 120,000 EGP. Reject the plan and tell me if they should instead get zero or be excluded.
2. **The 74 evaluations entered by managers** currently have no percentage; the plan gives them the same rule as everyone else.

## Steps

1. Calculate the Final % for all 830 Q4 2026 evaluations with the rule above and send you the full list as an Excel sheet (code, name, station, category, days, hours, station averages, vacation, final %, bonus).
2. Save each employee's Final % as the bonus percentage on their Q4 2026 evaluation, replacing the current 40%. Evaluations stay as drafts and no notifications are sent.
3. Confirm in Salaries → Annual Bonus Statement that the Q4 column, the total bonuses and the percentage of salary now reflect the new amounts.

## Technical details

- Data-only change: update `performance_reviews.bonus_percentage` for year 2026, quarter Q4; no schema or screen changes.
- Category from `payroll_entries` (2026, month 11) `net_salary`; base from `salary_records` 2026 full gross plus `roster_allowance` for the Sharm station; attendance from `attendance_records` (distinct dates and summed `work_hours`); vacation from `leave_balances` 2026 `annual_total` / `annual_used`.
- Station averages are taken over the evaluated staff of each station who have attendance records.
- The annual bonus statement already estimates Q4 as evaluation % × reference salary, so it picks up the new percentages without code changes. Saved payroll and saved bonuses are not touched.
