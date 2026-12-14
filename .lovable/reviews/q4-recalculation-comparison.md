# Q4 2026 recalculation comparison

Approved scope: the same 830 saved bonuses and reviews; saved salary bases remain unchanged.

| Check | Before | After |
| --- | ---: | ---: |
| Saved staff | 830 | 830 |
| Total EGP | 6,194,224.77 | 6,108,397.66 |
| Difference EGP | | -85,827.11 |
| Changed saved bonus percentages/amounts | | 602 |
| Changed review percentages | | 605 |
| 25% tier | | 85 |
| 50% tier | | 130 |
| Above 50% tier | | 615 |
| Formula mismatches | | 0 |
| Review/snapshot mismatches | | 0 |
| Sent bonuses | 0 | 0 |
| Notification rows | 174736 | 174736 |

Unchanged before/after fingerprints:
- Other saved performance bonus records: `64a14fc0148cda3ec197a10fee0de5bc`
- Q4 bonus fields excluding percentage, amount and updated_at: `b1f2f76408b7364fb9813d6f5cbe8dc7`
- Q4 review fields excluding bonus_percentage: `b79904d1230dd201314cd54f102f4fcd`

Detailed per-employee pre-update JSON was staged under /tmp and became unavailable after updating the data; no full individual before/after export can be reconstructed from this run. The aggregate comparison and field-preservation fingerprints above were independently read both before and after the update.

Browser verification using a temporary test admin (role removed): saved Q4 total 6,108,397.66; emp0054 rate 66.67%, amount 17,100.86; annual statement Q4 17,100.86, annual total 67,205.86, reference 25,650 and ratio 262.01%. All 38 existing bonus/annual-balance/statement tests passed.
