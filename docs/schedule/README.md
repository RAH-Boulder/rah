# Shift Schedule

Shows the WellSky scheduling export as a schedule: every shift by day and time, with the
client, the caregiver, the caregiver's pay rate and the client's bill rate. No server, no
build step.

## Using it

1. Export the scheduling data from WellSky as **.xlsx** (or .csv).
2. Open this page and click **Open schedule file** (or drag the file onto the page).
3. Switch between **Week** and **Day**. Use ‹ › (or the arrow keys), **Today**, or the date
   box to move around. Click a day's heading in the week view to open that day.

- **Week view**: seven columns, each shift as a card: time, client, caregiver, service and
  hours, **Pay** rate (amber) and **Bill** rate (green). Each day shows its shift count,
  hours and billed total.
- **Day view**: a timeline (one row per caregiver), then a table of every shift by start
  time with hours, pay rate, pay, bill rate and bill amount, with totals.
- **Billing by client**: for the week or day on screen: each client's hours and amount
  per service and rate, client totals and a grand total. **Download CSV** saves it.
  On-call and training shifts aren't included.
- **Pay by caregiver**: the same for caregiver pay.
- **Filter** by client or caregiver name; untick **On-call & training** to hide the
  agency's internal shifts.

## Times

The export's `CLOCK_IN_DATE` / `CLOCK_OUT_DATE` are UTC. The page converts them to US
Mountain Time (`America/Denver`), which handles MST/MDT automatically, and lists each shift
on the Mountain Time day it starts. A shift ending after midnight shows "(+1 day)". Shifts
with no clock-out yet have a dashed outline.

## Amounts

- **Bill amount**: the file's `BILL_AMOUNT` (when it's missing: hourly rate × hours, or the
  per-visit rate).
- **Pay amount**: hourly pay rate × `SERVICE_HOURS`; a per-visit rate counts once; salaried
  shifts show "Salary" and no amount.

## Privacy

This repository is public, so **no schedule data is stored in it**. The file is read inside
your browser and never uploaded (the page's security policy blocks it from contacting any
server). It is kept only for the open tab, so a refresh doesn't lose it, and it's gone when the
tab is closed.

## Settings (`config.js`)

- `timeZone`: the time zone to show (`America/Denver`).
- `weekStartsOn`: first day of the week view (0 = Sunday).
- `internalClients`: client names that are agency time, not billable (on-call, training).
