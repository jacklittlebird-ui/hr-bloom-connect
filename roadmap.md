# Roadmap
- [ ] Recalculate saved Q4 2026 bonuses and review rates for the existing 830 staff from updated displayed annual balances; preserve salary snapshots, other quarters and sending states; verify before/after and both salary screens.
- [x] Upper Egypt stations (Luxor, Aswan, Sohag, Asyut): 67 active staff set to 14 annual + 7 casual, one 21 → 23, 20 under six months left at zero; 240 approved `***` leaves (724 annual + 373 casual days) fill March–November 2026 months toward 24 days. Checks: none on an attendance day, no month above 24, no balance exceeded, no notifications; 11 roster tests passed, build OK. HB on the roster screen not checked in a browser (no sign-in available).
- [x] Apply Q4 2026 year-end service eligibility: 85 current reviews set to 25% without vacation points; 745 six-plus-month percentages unchanged by before/after hash; no current reviews below three months or missing hire dates; all 830 remain drafts. 34 tests passed, build OK, live statement checked emp2035 Q4/total 2,400 on salary 9,600 (25%) and emp0054 unchanged Q4 19,237.50 with Sharm roster. Q4 estimate 6,197,149.77; temporary test role removed; independent review clean.
- [x] Apply confirmed Q4 2026 50% base plus up to 25 unused-annual-balance points: all 830 saved evaluation percentages matched; 252 at 50%, 578 increased (95 at 75%); 27 calculation/statement regression tests passed. Evaluations remain drafts; no payroll or other quarters changed. Screen display not checked.
- [x] Correct annual bonus reference to the selected year’s employee salary-and-allowances gross plus eligible Sharm roster; 9 tests passed, build OK, temporary-admin check matched emp0015 gross 14,500 and Excel reference, and emp0054 gross 17,600 + roster 8,050 = 25,650. Temporary role removed.
- [x] Add annual employee bonus statement excluding Eid grants; 13 tests passed, temporary-admin check matched 2026 total 14,827,503.15 and 854 staff, individual ratio, filters/reload, Excel 854 rows + totals, Sharm and mobile cards.
- [x] Add bonus, Eid and total quarter reports (percent of quarter average net payroll) to Salary Reports and rebuild Salary Structure from saved payroll (six net categories + job levels); 8 tests passed, signed-in temporary-admin check matched 2026 totals (17,877,553.15; Q1 32.74%) and November categories (916 employees). Exports, print and phone layout not exercised.
- [x] Show separate annual, sick, casual and permission total/used/remaining balances in employee leave history; annual total includes approved overtime days. 23 tests passed; temporary-admin check on emp0001 matched all four triplets to saved records, desktop/mobile cards verified, build OK; no employee records changed.
- [x] Display the Arabic permit title instead of the job title in permit reports, permit lists and both permit forms, including print/export values; signed-in report/print and Port Authority heading verified, 7 permit regression tests passed, build OK.
- [x] Add independent Port Authority monthly permits with issuance wording in matching exports and list-based printing for both permit forms; 5 tests passed, signed-in save/reload/export/print verified with a temporary entry removed afterwards, build OK. Phone verification did not reach the permit tabs in the existing mobile session flow.
- [x] Split new/edited unpaid leave deductions across calendar months with the existing cutoff, preserve legacy allocations, and verify 17 calculation tests plus rollback-only trigger insert/edit/approve/reject/delete checks; no residual probe deductions or changed legacy allocations. Existing leaves were not retroactively redistributed.
- [x] Apply the shared overnight second-shift rule to monthly attendance counters in the employee dashboard, attendance view, employee profile and monthly station report; unique dates and boundary evidence preserve period hours. Signed-in temporary-admin check on emp2001 confirmed November increases from 15 to 17 days; employee-session UI remains blocked by no matching account, covered by counter tests.
- [x] Apply shared double-shift overnight W counting to admin, station, employee rosters and allowance day counts without changing attendance evidence or saved payroll; automatic closures do not prove checkout, and incomplete attendance queries fail visibly.
- [x] Audit November roster (26 October–25 November 2026): 79 missing W dates for 60 active employees, all verified through the real admin roster using a temporary test account; 32 tests passed, build OK, and employee codes/dates supplied in an Excel report. Employee-portal source/privacy tests checked; an actual employee session remains unverified as noted below.
- [x] Check reported use-mobile TypeScript error against current diagnostics — current build OK; no hook modification needed.
- [x] Verify 430 matching employees from CAI.xlsx and ALY.xlsx have Crédit Agricole disabled and National Bank of Egypt active for salary transfers (429 updated, one already correct); checked all saved records and signed-in profile switches.
- [ ] Update emp2016 bank activation — awaiting confirmation that the spreadsheet and saved names identify the same employee.
- [x] Restore Google Drive connection in this workspace; new connection approved and verified with real document upload/read/delete on 07/12/2026.
- [x] Complete BLE failure/cancellation cleanup and adapter availability handling; 10 regression tests passed, build OK, signed-in desktop/mobile unsupported status and clean reopen verified without simulated hardware.
- [x] Add an isolated BLE Central testing module in Site Settings; 7 logic tests passed, signed-in desktop/mobile capability reporting and clean reopen verified, build OK; attendance and routing unchanged.
- [ ] Verify BLE discovery, GATT read/write and notifications with physical hardware and any installed Android APK — blocked by absence of a Bluetooth adapter/device and installed APK in the test environment.
- [ ] Check Web Bluetooth support in the user's Android APK — awaiting the APK or its source link; browser support does not establish installed-app support.
- [x] Correct data-update overprint horizontal direction; verified signed-in preview and print window coordinates.
- [x] Allow Sharm allowance runs for closed past months while retaining the bulk-payroll prerequisite; 9 tests passed and signed-in October selection verified without modifying live payroll.
- [x] Move the employee Roster beside Attendance; 11 Roster and personal-record isolation tests passed, build OK.
- [ ] Verify the Roster in the live employee portal — blocked because the requesting user has no matching employee account; requires employee sign-in in the preview.
- [x] Correct Form 1 and Form 6 PDF text and digit alignment; locally downloaded both actual templates with test data and visually verified boxed digits, labels, logos and two-page output against preview (tests passed; build OK).
- [ ] Recheck insurance PDF downloads in the signed-in app — blocked by Cloud connection pooler unavailable and failed session restoration.
- [x] Add direct PDF downloads for every employee form in Documents and employee profiles, named after the form and employee; verified all nine downloads and multipage PDFs in the signed-in preview (2 tests passed; build OK).
- [x] Move the PDF download button next to the print button in all nine forms (Documents and employee profile); verified adjacent in the signed-in preview as admin and HR (9 tests passed; build OK).
- [x] Ensure employee marriage leave persists as marriage, never falls back to annual, and verify persistence regression tests (26 tests passed; build OK).
- [x] Enforce marriage leave maximum excluding Fridays across creation/editing and database, show employee notice, and verify tests (26 passed).
- [ ] Verify marriage leave submission/readback in the live employee portal — blocked until the user signs in; no managed auth account matches the requesting user.

- [x] Normalize requested Arabic job titles and spelling in primary and saved business records, then verify no variants remain.

- [x] Replace the mutual termination template with a dynamic two-page A4 version using the uploaded Ministry of Labour logo.
- [x] Add a dynamic A4 final settlement tab based on the uploaded document.
- [x] Add a multi-select Employment Status filter to the Training Qualification Record report, with bilingual labels and tests (4 passed; build OK).

- [x] Show leave type and its approval status in clearly separate columns in the daily attendance report, its Excel export, and a dedicated leave details table/export, with tests (12 passed; build OK).
- [x] Show P on unauthorized-absence violation dates in admin, station and employee rosters, including totals and exports; preserve attendance, missions and leave priority. 23 tests passed; signed-in temporary-admin UI and Excel checks confirmed emp1557 shows P on 23 November with three P totals, without runtime errors. Employee-session UI remains unverified because no employee account matches the requesting user.
- [x] Add employee leave-type filter without altering balances; signed-in annual/casual test verified.
- [x] Add independent vehicle insurance number, driver/insurance license columns and private Drive vehicle attachments; signed-in save/reload and three uploads/preview/delete verified.
- [x] Print assigned driver's uploaded ID/license in vehicle letters via UUID linkage; both real test scans loaded and print invoked; 22 regression tests passed. Mobile verification blocked by existing session reset on narrow viewports; desktop verified.
- [x] Confirm fresh Google Drive workspace connection requested during vehicle changes; linked new connection and verified folder access, real uploads/read/delete with the new credentials.

- [x] Vehicle documents: tax letter (خطاب ضرائب) with required / not required toggle, default not required; signed-in toggle, upload, reload and delete verified on ALY001 then restored, 5 tests passed, build OK.
- [x] Connect Google Drive in the new workspace and redeploy document functions; real upload/delete verified on 07/12/2026.

- [x] Update employee history status cards to separate leave-day, permission-hour and overtime-day totals; 10 tests passed, signed-in emp0082 cards verified (17 approved leave days, 4 permission hours, 7 overtime days) including rejected totals and reload. Build OK; saved balances unchanged.

- [x] Add pending days/hours to annual, casual, sick and permission balance cards in employee history and the employee portal; approved usage and remaining balances unchanged. 22 tests passed; signed-in employee history and reload checked; portal calculations tested, but an actual employee portal session and phone display were not checked.

- [x] Fix logout that signed back in on reload inside the preview (session also held by the editor): sign-out is awaited and every stored copy cleared before redirect. 4 tests passed; the in-editor preview itself could not be exercised from the sandbox browser, awaiting user confirmation.

- [x] Evaluation-bonus tab opens on the current quarter and shows the annual statement yearly items with live total and % of salary; 14 tests passed; test-admin browser check on Q4 2026: emp1032 rate +10 points moved total 21,643.29 → 22,653.29 and 214.29% → 224.29%, then restored. Phone cards and exports not exercised.
