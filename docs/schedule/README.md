# Shift Schedule

A page that shows every shift from the WellSky shift export by **week** and by **day**:
time, client, caregiver, pay rate and bill rate, with totals for billing. No server, no
build step.

## Using it

1. Open the page and click **Open schedule file** (or drop the `.xlsx` / `.csv` export on the page).
2. **Week** shows one column per day with a card per shift, then **Billing by client** (hours and
   bill amount per client, split by service and bill rate) and **Pay by caregiver**.
   Click a day's heading to open that day.
3. **Day** shows a timeline (one row per client, a bar per shift labeled with the caregiver) and
   a table of every shift with bill rate, bill amount, pay rate, estimated pay and margin.
4. ‹ › (or the arrow keys) move a week or a day; the date box jumps to any date. Filter by client or
   caregiver; choose whether weeks start on Sunday or Monday.
5. **Download shifts (CSV)** saves the shifts in view, with Mountain Time dates and times.

## The numbers

- `CLOCK_IN_DATE` / `CLOCK_OUT_DATE` in the export are UTC. The page shows them in US Mountain
  Time (`America/Denver`, so MST or MDT as the date requires), rounded to the minute
  (`06:59:59.999` → `07:00` UTC → 12:00 AM).
- Shifts are placed on the Mountain Time day they start. WellSky files the after-midnight half of an
  overnight shift under the previous day (`SHIFT_DATE`); those shifts show "WellSky shift date: …".
- Hours = clock-out − clock-in. **Bill amount** = `BILL_AMOUNT` from the export.
  **Pay (est.)** = hours × `PAY_RATE_AMOUNT` for hourly pay (salary pay shows no amount).
  **Margin (est.)** = bill amount − pay (est.).
- A shift with no clock-out is highlighted in yellow and counts 0 hours.

## Privacy

The file is read in the browser only. Nothing is uploaded and no client data is saved (the page's
Content-Security-Policy blocks all network requests). Only the Week/Day choice and the week start
day are remembered. Do not commit export files to this repository.

## Files

- `index.html`, `app.js`, `style.css`
- `vendor/xlsx.mini.min.js`: SheetJS 0.18.5 spreadsheet reader (Apache-2.0, `vendor/xlsx-LICENSE.txt`)
- `fonts/`: Inter (SIL OFL)
