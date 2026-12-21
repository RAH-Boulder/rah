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

# Referral partners page (Google-hosted)

The Referral Partners page runs inside Google, from the partners Google Sheet's own script
(`apps-script/partners/`: `Code.gs` and `Index.html`). Only company Google accounts can open it.
Visits and notes are saved straight into the sheet; nothing is kept on the phone or computer.
The old public page at `docs/partners/` now only says the page has moved, and erases any
copy the old version saved in the browser.

The sheet has three tabs (created or extended by the script):

- **Visits** — Date · Time · Partner · City · Type · Saw · Notes · Follow-up date · Follow-up · Follow-up done · Deleted · Visit ID · Partner ID · Created · Updated
- **Partners** — Name · Address · City · State · Zip · Notes · Removed · Partner ID · Updated · Lat · Lng · Approx
- **Audit log** — Time · User · Action · Partner · Details (one row each time the page is opened and for every change)

## Who can open it

- The deployment is **Execute as: Me** and **Who has access: Anyone within [the
  organization]**, so Google makes people sign in with a company account.
- The script also checks the signed-in account. Its email must end in the domain in the
  script property `ALLOWED_DOMAIN` (or, if that isn't set, the owner's domain). A personal
  domain like gmail.com is never accepted as a company domain; then only the owner gets in.
  Anyone else sees "You don't have access" with the account they're signed in as.
- Everyone at the company can see and change all partners, visits and notes on the page.
  The **Audit log** records who did what.
- The sheet itself stays private (**Share → General access → Restricted**). Staff use the
  page, not the sheet; the "Open the Google Sheet" button only shows for the owner.
- The sheet must be owned by a company (Workspace) account, because the script runs as the
  sheet's owner.

## Set it up (once, about 10 minutes)

1. Open the partners Google Sheet while signed in as its owner (the company account).
2. Click **Extensions → Apps Script**.
3. In `Code.gs`: delete everything, paste in all of `apps-script/partners/Code.gs`, and save.
4. Click **+** next to Files → **HTML**, name it `Index` (Google adds `.html`), delete what's
   in it, paste in all of `apps-script/partners/Index.html`, and save.
5. Click the gear (**Project Settings**) → **Script properties**. Delete `PASSCODE` if it's
   there. Add `ALLOWED_DOMAIN` with the company's email domain as the value. Save.
6. Click **Deploy → New deployment**. Gear next to "Select type" → **Web app**. Set
   **Execute as: Me** and **Who has access: Anyone within [the organization]**. Click **Deploy**, then
   **Authorize access** and allow it (it asks to use the sheet, to see your email address,
   and to connect to outside services for map positions and driving times). If Google warns
   the app isn't verified, click **Advanced → Go to … (unsafe)**; it's your own script.
7. Copy the **Web app URL** (ends in `/exec`), open it, and bookmark it (on a phone:
   Share → Add to Home Screen). Share the link with staff who should use it.
8. Turn off the old passcode sync: **Deploy → Manage deployments**, select the older
   deployment that's set to **Anyone**, and click **Archive**.

The first time the page opens it adds map positions for the partners to the sheet.

## If you change the script later

Paste the new `Code.gs` and/or `Index.html`, then **Deploy → Manage deployments → edit
(pencil) → Version: New version → Deploy**. This keeps the same link.

## Editing in the sheet

You can edit cells or add rows in the sheet; reload the page to see the change. The script
fills in **Updated** (and an ID for new rows). Dates are `2026-11-08` and times `14:30`
(other common formats are understood too).

- To delete a visit, put `Yes` in **Deleted**; to remove a partner, put `Yes` in **Removed**.
  Those rows turn grey and stop showing on the page.
- Changing a partner's address clears its map position, and the page looks it up again the
  next time that partner is in a route.
- You can sort or filter the tabs however you like, and add your own columns.

## Troubleshooting

- **"Sorry, unable to open the file at this time"**: the browser is signed in to more than
  one Google account. Open the link in a private/incognito window, or a browser profile
  signed in only to the work account.
- **"You don't have access"**: the page shows which account you're signed in as. Sign in
  with a company account.
- The page needs an internet connection to save. If a save fails, the window stays open and
  says so; try again when you have signal.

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

# Supervisory visits

The Supervisory Visits tracker (an Apps Script web app) has moved to the private repository
**RAH-Boulder/supervisory-visits**, with its setup steps and notes.

---

# Prospect follow-ups (Google-hosted)

Replaces the "Prospect Texting Template" spreadsheet. Each new prospect gets five follow-up
texts: **Day 1, Day 2, Day 3, Day 14 and Day 45** (Day 1 is the first contact; Day 2 = +1 day,
Day 3 = +2, Day 14 = +14, Day 45 = +45, the same as the spreadsheet). When a text is due, the
script emails **shana@seniorcareboulder.com** and **caremanager@seniorcareboulder.com** the text,
ready to copy, with a **Mark as sent** button. Files: `apps-script/prospects/Code.gs` and
`apps-script/prospects/Index.html`. A plain step-by-step guide is in `apps-script/prospects/HOW-TO.md`.

## How it works

- **Adding a prospect** (first and last name, who the care is for, referral source; the first
  contact, Day 1, is always the day they're added): the Day 1 text is emailed straight away, unless you tick "I've already sent the Day 1 text".
- **Every morning around 8 am** the script emails each text that has become due. Each text is
  emailed **once**.
- **Mark as sent** in the email (or on the page) records who sent it and when. If the other person
  then clicks their button, the page tells them it was already sent and by whom, and nothing
  changes, so the prospect never gets the same text twice. Marked by mistake? Click **Undo**.
- If a text was never marked sent and the next one becomes due, only the newer one is emailed,
  so the prospect doesn't get two texts back to back. The older one shows as "Not sent".
- **Make inactive…** next to each prospect on the main page (Responded, Not interested, Became a
  client, Asked us to stop texting, …): no more texts are emailed. **Make active** undoes it.
- The page lists **Texts to send now** with **Copy text** and **Open in Messages** (on a phone,
  opens a new text with the message filled in), what's **Coming up** in the next 7 days, and **All
  prospects** with each one's progress.

## HIPAA and privacy

- Everything stays in your Google Workspace (Sheets, Apps Script and Gmail, covered by your
  Google Workspace BAA). Nothing is stored on GitHub, on staff computers or in the browser.
- Staff sign in with **their own work Google account**; no shared passcode. Only the sheet's owner,
  the two notification addresses and people in the **Staff** tab can open the page. People outside
  your organization can't open it at all.
- Every view and change is written to the **Audit log** tab (time, who, what, which prospect).
- Emails only go to addresses in your own domain: if someone changes `NOTIFY_EMAILS` to an outside
  address, the script refuses to send to it.
- Keep the Google Sheet itself shared only with yourself (and a backup admin); staff use the page.
- The texts themselves go from staff phones. Keep them to what's in the templates (no health
  details), as now.

## Set it up (about 10 minutes)

1. Create a new Google Sheet in the **seniorcareboulder.com** account, e.g. "Prospect Follow-ups".
   Keep it private (**Share → General access → Restricted**).
2. Check **File → Settings → Time zone** is **(GMT-07:00) Denver**.
3. **Extensions → Apps Script**. In **Code.gs**, replace everything with
   `apps-script/prospects/Code.gs`. Save.
4. Click **+** next to Files → **HTML**, name it `Index` (exactly), replace everything with
   `apps-script/prospects/Index.html`. Save.
5. **Deploy → New deployment** → gear → **Web app**. **Execute as: Me**. **Who has access: Anyone
   within Senior Care Boulder** (your organization). **Deploy**, **Authorize access** and allow it
   (it asks to manage the spreadsheet, send email as you and run on a schedule). Copy the
   **Web app URL**.
6. Open the URL yourself once. This creates the **Prospects**, **Staff**, **Messages**, **Referral
   sources** and **Audit log** tabs, and lets the emails link back to the page.
7. Click **Turn on daily emails** at the top of the page (or, in the sheet, **Prospects → Turn on
   daily emails**). **Prospects → Send a test email to both addresses** sends a sample.
8. In the **Staff** tab, add the work email of everyone else who should use the page (Email
   column), with their first name in the **Name** column. That's the name their texts are signed
   with (it can be changed per prospect).
9. Give staff the web app URL (bookmark it on phones and computers).

To remove someone's access, delete their row in the Staff tab; it takes effect immediately.

## Changing things

- **Wording of the texts:** edit the **Message** column in the **Messages** tab. Placeholders:
  `{first}` prospect's first name, `{careFor}` who the care is for, `{source}` referral source,
  `{sender}` the sender's first name. Changes apply to texts not yet sent.
- **Referral sources:** add or remove rows in the **Referral sources** tab. The form also has
  "Other…" for a one-off.
- **Who gets the emails:** `NOTIFY_EMAILS` at the top of `Code.gs`. **What time:** `EMAIL_HOUR`
  (turn daily emails off and on again after changing it).
- **The schedule (which days):** `STEPS` at the top of `Code.gs`.

After changing the script: **Deploy → Manage deployments → edit (pencil) → Version: New version →
Deploy** keeps the same URL.

## Editing in the sheet

You can edit the Prospects tab directly; **Updated** is filled in for you. The "Day N sent"
columns hold when each text was marked sent, "sent by" who, and "emailed" when the reminder
went out. To delete a prospect put `Yes` in **Deleted**. **Status** is `Active` or `Inactive`
(with the reason in **Inactive reason**).
Edits made directly in the sheet are in the sheet's version history, not the Audit log.

## Troubleshooting

- **"You don't have access"**: the page shows which account Google sees. Add exactly that email
  to the Staff tab.
- **The email's button doesn't open the page**: you need to be signed in to your
  seniorcareboulder.com Google account in that browser.
- **No emails**: in Apps Script choose `checkSetup` next to Run, click Run, and read the Execution
  log. It shows who emails go to, whether daily emails are on and the web app address.
