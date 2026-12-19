# Completions sheet

`CompletionsSheet.gs` is a small Google Apps Script. When a caregiver signs the
form on the carer-training site, the site sends the completion details here and
the script adds a row to the **Completions** tab of a Google Sheet:

Received · First name · Last name · Email · Quiz score · Date signed · Signature · Record ID · Training · Video watched

## Set it up (once, about 5 minutes)

1. In Google Sheets, create a new spreadsheet, e.g. "Caregiver Training Completions".
2. In that sheet, click **Extensions → Apps Script**.
3. Delete everything in the editor, paste in all of `CompletionsSheet.gs`, and click
   the save icon.
4. Click **Deploy → New deployment**. Click the gear next to "Select type" and
   choose **Web app**. Set **Execute as: Me** and **Who has access: Anyone**.
5. Click **Deploy**, then **Authorize access**, and allow it. (If Google warns the
   app isn't verified, click **Advanced → Go to … (unsafe)** — it's your own script.)
6. Copy the **Web app URL** (it ends in `/exec`) and put it in
   `docs/carer-training/config.js` as `sheetUrl`.

The **Completions** tab and its header row are created with the first completion.

## If you change the script later

Use **Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy**
to keep the same URL.

## What it can and can't do

- It can only add rows to the Completions tab of this one spreadsheet. It can't
  read, change or delete anything, and it never sends any data back.
- "Who has access: Anyone" means someone who found the URL could add fake rows.
  To limit that, it accepts at most 60 rows an hour, keeps each value to plain text
  of 200 characters, and stops values from being read as formulas.
- The completion emails (with the signed PDF) are still the official record; if a
  row looks wrong, check it against the email.

---

# Referral partners sheet

`PartnersSheet.gs` syncs the Referral Partners site (`docs/partners`) with a Google Sheet.
Every phone or computer you connect sends its visits and partner notes to the sheet and gets
everyone else's back. The sheet gets two tabs (created on the first sync):

- **Visits** — Date · Time · Partner · City · Type · Saw · Notes · Follow-up date · Follow-up · Follow-up done · Deleted · Visit ID · Partner ID · Created · Updated
- **Partners** — Name · Address · City · State · Zip · Notes · Removed · Partner ID · Updated

## Set it up (once, about 5 minutes)

1. Open the Google Sheet for referral partner visits. Keep it private: **Share → General
   access → Restricted**, and add teammates by email. The site doesn't need link sharing.
2. Click **Extensions → Apps Script**.
3. Delete everything in the editor, paste in all of `PartnersSheet.gs`, and click the save icon.
4. Choose a passcode (something long you don't use elsewhere). Click the gear
   (**Project Settings**) on the left, scroll to **Script properties**, click
   **Add script property**, and enter Property `PASSCODE`, Value: your passcode. Save.
5. Click **Deploy → New deployment**. Click the gear next to "Select type" and choose
   **Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Click **Deploy**,
   then **Authorize access** and allow it. (If Google warns the app isn't verified, click
   **Advanced → Go to … (unsafe)** — it's your own script.)
6. Copy the **Web app URL** (ends in `/exec`) and put it in `docs/partners/config.js`
   as `sheetUrl` — or paste it on the site under **Visits → Google Sheet** on each device.
7. On each phone or computer: open the site, go to **Visits → Google Sheet**, enter the
   passcode and tap **Connect**. The first sync fills the Partners tab with your list.

## Moving to a new sheet

1. Set up the new sheet with the steps above (paste `PartnersSheet.gs`, add `PASSCODE`, deploy).
   Using the same passcode as before means devices reconnect without asking.
2. Reload the new sheet. A **Referral partners** menu appears at the top. Click
   **Referral partners → Copy data from old sheet…**, paste the old sheet's link, and click
   **OK**. The first time, Google asks you to allow the script to read your sheets; allow it.
3. It copies the old **Visits** and **Partners** tabs (including deleted rows and any columns
   you added) and tells you how many rows it copied. The old sheet isn't changed. Rows are
   matched by ID, so running it again only adds what's new, never duplicates.
4. Put the new web app URL in `docs/partners/config.js` as `sheetUrl`. Each device then sends
   anything it has that wasn't in the old sheet.
5. A day later, run the copy once more to catch any last changes made to the old sheet, then
   turn the old script off: in the old sheet, **Extensions → Apps Script → Deploy → Manage
   deployments → Archive**. Keep the old sheet as a backup.

## Editing in the sheet

You can edit cells or add rows in the sheet. The script fills in **Updated** (and an ID
for new rows) so your change syncs to the site the next time it opens. Dates are
`2026-11-08` and times `14:30` (other common formats are understood too).

- To delete a visit, put `Yes` in **Deleted** rather than deleting the row; to remove a
  partner, put `Yes` in **Removed**. Rows deleted outright would come back from devices
  that still have them.
- Deleted/removed rows turn grey. You can sort or filter the tabs however you like, and add
  your own columns.

## If you change the script later

Use **Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy**
to keep the same URL.

## What it can and can't do

- Without the passcode it does nothing and returns nothing. After 10 wrong tries it locks
  for 15 minutes. The passcode is kept only in the script's properties and on your
  connected devices — never in the website's code, and never in backup files.
- Anyone with the passcode and the URL can read and change the visit data, so treat the
  passcode like a password. To change it, edit the `PASSCODE` property; devices will
  ask for the new one.
- If two devices edit the same visit before syncing, the most recent edit wins.

---

# Caregiver compliance sheet

`CaregiversSheet.gs` syncs the Caregiver Compliance page (`docs/caregivers`) with a private
Google Sheet, so every computer shows the same caregiver list. It creates one tab,
**Caregivers** (on the first sync):

First name · Last name · Hire date · License expires · Insurance expires · Training due ·
Last training · Notes · Inactive · Deleted · Caregiver ID · Updated

## Set it up (once, about 5 minutes)

1. Create a new Google Sheet, e.g. "Caregiver Compliance". Keep it private: **Share →
   General access → Restricted**, and add teammates by email.
2. Click **Extensions → Apps Script**.
3. Delete everything in the editor, paste in all of `CaregiversSheet.gs`, and click save.
4. Choose a passcode (at least 12 characters, not used elsewhere). Click the gear (**Project Settings**),
   scroll to **Script properties**, **Add script property**: Property `PASSCODE`, Value:
   your passcode. Save.
5. **Deploy → New deployment** → gear next to "Select type" → **Web app**. **Execute as:
   Me**, **Who has access: Anyone**. **Deploy**, then **Authorize access** and allow it. (If
   Google says the app isn't verified: **Advanced → Go to … (unsafe)** — it's your script.)
6. Copy the **Web app URL** (ends in `/exec`). Either put it in
   `docs/caregivers/config.js` as `sheetUrl`, or paste it on the page under **Google Sheet**.
7. Open the page, enter the URL and passcode under **Google Sheet**, click **Connect**.
   Other computers only need step 7.

## Editing in the sheet

You can edit cells or add rows directly. The script fills in **Updated** (and an ID for new
rows) so your change shows on the page next time it opens. Dates are `2026-11-17`
(`11/17/2026` typed by hand is understood too). The sheet does **not** work out training
due dates — fill in **Training due** yourself for rows added in the sheet, or add new
caregivers on the page instead. To delete someone put `Yes` in **Deleted** (deleting the
row outright would bring it back from computers that still have it).

## Annual training emails

The script emails each caregiver the training reminder 30 days before their training is due,
then once a week, then the day before it's due (none after the due date). It's sent from the
Google account that owns the script, signed "Shana", with a link to the training site. Marking
training completed moves the due date on, which stops the emails until 30 days before the next one. **Reminder sent for** / **Reminder sent on** record what was sent; the
page shows it under each name in the Annual training list. Inactive caregivers and anyone without
an **Email** are skipped. The wording is `TRAINING_EMAIL` near the top of the script.

Turn it on (once, after updating the script):

1. Reload the Google Sheet. A **Caregivers** menu appears next to Help.
2. **Caregivers → Send me a test training email.** Google asks you to allow sending email
   (same "unverified app" steps as before). Check the test in your inbox.
3. Add emails: make a tab named **Emails** with columns First Name · Last Name · Email, paste
   your list, then **Caregivers → Fill in emails from the Emails tab**. It matches by name and
   lists anyone it couldn't find. (Emails can also be typed on the page when adding or editing.)
4. **Caregivers → Turn on daily training emails.** It shows who would be emailed right now and
   asks before sending. After that it runs every morning around 8–9 am.

**Caregivers → Turn off daily training emails** stops it. Google allows about 100 emails a day
from a regular Gmail account, far more than this needs.

## Training site completions

The training site saves every completion to its own Google Sheet (Completions tab, see
"Completions sheet" above). **Caregivers → Connect the training site** asks for that sheet's
address, then checks it every hour: when a caregiver finishes the training, the matching
caregiver here is marked completed (Last training = the day they finished, Training due moves
on 11 months from the old due date, to a weekday), just like clicking **Mark completed**, so
their reminder emails stop. Names are matched ignoring accents and anything in brackets.

Each completion is listed in the **Training site** tab with what happened. Ones it can't match
(no caregiver with that name, or two with the same name) are listed there to mark by hand.
Training finished before you connected isn't changed, and a second completion within 6 months
of the last one doesn't count twice. **Caregivers → Check the training site now** runs the check
straight away.

## If you change the script later

**Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy** keeps the
same URL.

## What it can and can't do

- Without the passcode it does nothing and returns nothing. Each wrong try is slowed down
  (2 seconds, or 5 once there have been many), but the right passcode always works, so
  nobody can lock you out by guessing. The passcode is kept only in the script's properties
  and in the browsers you connect — never in the website's code.
- Use a passcode of at least 12 characters, e.g. four unrelated words. The page shows a
  warning if it's shorter.
- A connected browser stays unlocked: anyone who opens the page on that computer can see
  and change the list, so only connect your own work computers.
- If something is changed or deleted by mistake, **File → Version history** in the sheet
  can restore an earlier copy.
- Anyone with both the passcode and the URL can read and change the list, so treat the
  passcode like a password. To change it, edit the `PASSCODE` property.
- If two computers edit the same caregiver before syncing, the most recent edit wins.

---

# Supervisory visits (Google-hosted)

The Supervisory Visits page runs **inside your Google Workspace** as an Apps Script web app
attached to the "Supervisory Visits" Google Sheet. Files: `apps-script/visits/Code.gs` and
`apps-script/visits/Index.html`. (The old page in `docs/visits` now only says it has moved and
erases the copy the old version kept in browsers.)

- Staff sign in with **their own work Google account**; there is no shared passcode.
- Only the sheet's owner and people listed in the **Staff** tab can open it. Anyone else in
  your organization sees "You don't have access", and people outside it can't open it at all.
- Every view and change is written to the **Audit log** tab: time, who, what, which client,
  and the before → after values.
- **Completion checklist:** **Mark completed** only goes through once all four items are ticked
  (WellSky task, care plan in WellSky, document in the client folder, document in all caregiver folders);
  the script checks this too and the Audit log records it.
- **Management review:** **Mark completed** moves a visit to **Awaiting review** (and off the
  Visits due list). A manager (the sheet's owner, or anyone with `Manager` in the Staff tab's
  **Role** column) then **Approves** it, which makes it the last visit and sets the next due
  date, or **Sends it back** with a note, which puts the client back on the due list as not
  done. Only managers can approve, or change a last visit date directly; the script enforces
  this, not just the page.
- **Approved by mistake?** A manager opens the client and clicks **Send back to review** (or
  **Undo** right after approving). The visit goes back to Awaiting review and the last visit and
  next due dates go back to what they were before (kept in the Previous last visit / Previous
  next due columns).
- The client list is read live from the **Clients** tab and saved there straight away. Nothing
  about clients is stored on staff computers. If two people change the same client at once,
  the second is told and shown the latest details instead of overwriting.
- Everything stays in Google Workspace (covered by your BAA); GitHub is not involved.

Tabs: **Clients** (First name · Last name · Last visit · Next due · Scheduled visit · Notes ·
On hold · Hold reason · Hold since · Ended · Ended on · Visit awaiting review · Completed by ·
Completed on · Reviewed by · Reviewed on · Review note · Previous last visit · Previous next due · Inactive · Deleted · Client ID ·
Updated), **Staff** (Email · Name · Role · Notes) and **Audit log** (Time · User · Action ·
Client · Client ID · Details). Missing columns are added at the end by themselves.

## Set it up

1. Open the Supervisory Visits sheet → **Extensions → Apps Script**.
2. In **Code.gs**, replace everything with `apps-script/visits/Code.gs`. Save.
3. Click **+** next to Files → **HTML**, name it `Index` (exactly), replace everything with
   `apps-script/visits/Index.html`. Save.
4. **Deploy → New deployment** → **Web app**. **Execute as: Me**. **Who has access: Anyone
   within [your organization]**. Deploy, authorize, and copy the **Web app URL**.
5. Open the URL yourself once: the **Staff** tab is created. Add each staff member's work
   email in the **Email** column.
6. **Deploy → Manage deployments**: archive the old web app deployment (the one the GitHub
   page used), and remove the `PASSCODE` script property (Project Settings).
7. Give staff the new URL (bookmark it). It only works for signed-in staff on the list.

To remove someone's access, delete their row in the Staff tab; it takes effect immediately.

## Editing in the sheet

Keep the sheet itself shared only with yourself (and a backup admin); staff use the page.
You can edit cells in the Clients tab: **Updated** is filled in for you, and a new **Last
visit** fills in **Next due**. To delete a client, put `Yes` in **Deleted**. Edits made
directly in the sheet are in the sheet's version history, not the Audit log.

## If you change the script later

**Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy** keeps the
same URL.

# Shift schedule (Google-hosted)

The Shift Schedule page shows the WellSky scheduling export by **week** and by **day**:
every shift by time, with the client, the caregiver, the caregiver's **pay rate** and the
client's **bill rate**, plus **Billing by client** (every shift for each client: date, time,
caregiver, service, hours, rate and amount, then the client's total) and **Pay by caregiver**
(every shift each caregiver worked: date, time, client, hours, rate and pay including any
overtime, then their total), each with a grand total and **Download CSV**. Both tables scroll in their own box, with the
header row frozen at the top and the client or caregiver name on every row. Click any shift in these tables to change its
times or caregiver: it's the same change box as the schedule, so the schedule and the totals
update together. The export's clock-in/out times are UTC; the page shows them in US
Mountain Time (MST/MDT handled automatically) and lists each shift on the day it starts.

It runs **inside your Google Workspace** as an Apps Script web app attached to a Google Sheet.
Files: `apps-script/schedule/Code.gs` and `apps-script/schedule/Index.html`.

- Only people **signed in with a seniorcareboulder.com Google account** can open it (set by
  the deployment, and checked again by the script: `ALLOWED_DOMAIN` at the top of Code.gs).
  Anyone else sees "You don't have access", or can't open it at all.
- **Only shana@seniorcareboulder.com** (`ADMIN_EMAILS` in Code.gs) sees pay rates, bill
  rates, amounts, payer and the Billing/Pay tables. Everyone else sees times, clients,
  caregivers, services and hours only: the script removes the money columns before the
  data reaches their browser.
- Weekend rates apply only to hours on Saturday and Sunday (Mountain Time): a shift crossing
  midnight is split, and for Personal and Homemaker each part gets the regular or weekend
  rate by its day (pay +$2/hr, bill +$3/hr; `WEEKEND_PAY_EXTRA` and `WEEKEND_BILL_EXTRA` at
  the top of Code.gs, sent to the admin only).
- **On-call pay:** every shift for **RAH On-Call** (`ON_CALL_CLIENTS`) pays **$40/hr**
  (`ON_CALL_PAY_RATE`) for its scheduled time, whoever is assigned to it, including changed and
  added shifts (WellSky lists these with 0 service hours; the page uses the scheduled time).
- **Overtime:** caregivers get time and a half for hours past **12 in one shift** (separate
  shifts don't add up; a shift that crosses midnight is still one shift) and for hours past
  **40 in a week** (Sunday–Saturday, Mountain Time). An hour is only counted once: hours already overtime
  for the 12-hour rule don't count toward the 40. Overtime is the last hours worked. Shifts show
  **OT 2 h**, the pay amount includes it, and **Pay by caregiver** lists it on its own
  "– overtime" line at 1.5× the rate.
- **Caregiver notes:** each shift's box has a **Caregiver notes** field, saved with the
  regular **Save** button (notes alone don't mark the shift as Edited). They go in the sheet's
  **Notes** tab with who wrote them and when, show on the shift in the schedule, and in the day
  view's **Notes** column.
- **Mileage and client expenses:** click a shift to enter **Miles**, **Client expenses ($)**
  and a note, then **Save mileage & expenses** (anyone with access can). They go in the
  sheet's **Mileage** tab with who entered them. Miles are billed to the client and paid to
  the caregiver on the shift at **$0.70/mile** (`MILEAGE_RATE` in Code.gs); client expenses are
  billed to the client and paid back to the caregiver. **Billing by client** and **Pay by
  caregiver** show Miles, Mileage, Expenses and a Total per shift, per person and overall.
- **Travel between clients (admin only):** when a caregiver's next shift, for a different
  client, starts **2 hours or less** after the last one ends, **Pay by caregiver** adds a
  travel row (light blue) paid at **$16.82/hr** for the drive time (`TRAVEL_PAY_RATE` and
  `TRAVEL_MAX_GAP_MINUTES` in Code.gs). Clients aren't billed for it. The drive time is Google
  Maps' driving time between the two clients' addresses, looked up by the script (inside
  Google) and kept in the **Travel times** tab, where you can change any pair's minutes. Click
  a travel row to change its minutes, **Delete travel**, **Restore travel** or **Use Google
  Maps time**; those changes go in the **Travel** tab. To give the script the addresses, click
  **Load new export** and pick the WellSky client list (the file with CLIENT_ADDRESS_LINE_1):
  only names and addresses are kept, in the **Clients** tab. Run `authorizeMaps` once from the
  Apps Script editor so Google allows the Maps lookups.
- **Clock in / clock out:** anyone with access can click a shift. Clock-in and clock-out each
  have a date and time box (filled with the shift's scheduled start and end) and a button: keep it or type whatever time you
  want and click **Clock in** or **Clock out**. Nothing is refused: change the time and click
  again to replace it, or empty the time box and click to take it off.
  Each one goes in the sheet's **Clock** tab with who entered it and when they entered it. Shifts show **In 8:58 AM · Out 1:02 PM**, **Late** when clock-in is more
  than 10 minutes after the start (`LATE_MINUTES`), and **Not clocked in** in red for shifts
  that have started today without one. Shift boxes (and day-view rows) are white until clocked in, **yellow** once clocked in,
  and **green** once clocked out. The day view has a **Clock in / out** column. Pay and billing still use the scheduled
  times. The page checks for new clock-ins every 2 minutes.
- **Changing a shift:** anyone with access can click a shift (week or day view) to change its
  date, start and end time (typed, e.g. 9am or 9:30pm; an end before the start is the next
  day) and caregiver first and last name. Changes go in the **Edits** tab (with who and when) and
  are marked **Edited** on the page; **Change back to WellSky** undoes one. They're matched to
  the WellSky shift by client ID, original caregiver and original clock-in time, so they stay
  in place when a newer export is loaded. Hours are worked out from the new times, and pay
  uses the new caregiver's rate for that service from the export.
- **Adding and deleting shifts:** **+ Add shift** (client first/last name, start and end date,
  times, caregiver) adds one; for the admin its rates come from that client's bill rate and
  that caregiver's pay rate for the service in the export. **Delete shift** (click twice) in a
  shift's box takes it off the schedule and totals; tick **Deleted shifts** to see them and
  **Restore shift**. An added shift is billed and paid as the client's usual service. Added shifts are kept when a newer export is loaded, so delete one once
  WellSky has it, or it shows twice.
- **Adding a schedule file:** a file with Client First Name, Client Last Name, Date Start,
  Shift Start Time, Date End, Shift End Time, Caregiver First Name and Caregiver Last Name
  (times in Mountain Time) is **added** to the saved schedule, not used to replace it. Names
  are matched to WellSky's (typos too, and listed on the page), and each shift gets the
  client's usual service and bill rate and the caregiver's pay rate. Loading a file for the
  same dates again replaces those added shifts. A later WellSky export replaces the dates it
  covers and keeps added shifts dated after it.
- The schedule is kept in the sheet's **Shifts** tab. Only the admin can click **Load new
  export** and pick the latest WellSky .xlsx (or .csv): it replaces what's saved, and
  everyone sees the new one when they open or reload the page. A file without the WellSky
  columns is refused and the saved schedule is kept.
- Everything stays in Google Workspace; GitHub is not involved.

## Set it up

1. Signed in as shana@seniorcareboulder.com, create a new Google Sheet, e.g. "Shift Schedule".
2. **Extensions → Apps Script**. In **Code.gs**, replace everything with
   `apps-script/schedule/Code.gs`. Save.
3. Click **+** next to Files → **HTML**, name it `Index` (exactly), replace everything with
   `apps-script/schedule/Index.html`. Save.
4. **Deploy → New deployment** → gear → **Web app**. **Execute as: Me**. **Who has access:
   Anyone within seniorcareboulder.com**. Deploy, authorize (if Google warns the app isn't
   verified: **Advanced → Go to … (unsafe)**; it's your own script), and copy the **Web app URL**.
5. Open the URL, click **Load new export** and pick the WellSky scheduling export. Bookmark
   the URL and share it with staff.

Keep the sheet itself shared only with yourself; staff use the page.

## If you change the script later

**Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy** keeps the
same URL.
