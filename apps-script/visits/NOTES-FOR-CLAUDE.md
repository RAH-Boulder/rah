# Supervisory Visits — notes for Claude

Read this before changing the Supervisory Visits tracker. The owner asks for changes in plain
English. The repository is public: never put client names or other client data here, and
don't put the web app link here either (the owner has it).

## What it is
- A Google Apps Script web app attached to the owner's private Google Sheet "Supervisory
  Visits" (Google Workspace with a signed HIPAA BAA). Staff open the web app link and sign in
  with their own work Google account. No shared passcode.
- Deployed with **Execute as: Me** and **Who has access: Anyone within [the organization]**.
- Two files, both pasted into the sheet's Apps Script project by the owner:
  - `apps-script/visits/Code.gs` — server: access checks, reads/writes the sheet, audit log.
  - `apps-script/visits/Index.html` — the whole page (HTML, CSS and JS in one file), served by
    `doGet()` with `<?= userEmail ?>` filled in.
- `docs/visits/` on GitHub Pages is only a "this page has moved" notice (it also erases the
  copy the old passcode version kept in browsers). The old passcode version is gone; ignore it.
- Setup steps for the owner: `apps-script/README.md` ("Supervisory visits (Google-hosted)").

## Sheet tabs
- **Clients**: First name, Last name, Last visit, Next due, Scheduled visit, Notes, On hold,
  Hold reason, Hold since, Ended, Ended on, Visit awaiting review, Completed by, Completed on,
  Reviewed by, Reviewed on, Review note, Previous last visit, Previous next due, Inactive,
  Deleted, Client ID, Updated. `tab_()` adds missing columns at the end, so new columns need no
  manual setup. Cells are written as plain text dates `yyyy-MM-dd`.
- **Staff**: Email (column A), Name, Role, Notes. `Manager` (also "admin"/"supervisor") in Role
  = can review. The account the script runs as and the sheet's owner always have access and
  are always managers. Emails are picked out of person chips, mailto links and stray spaces.
- **Audit log**: Time, User, Action, Client, Client ID, Details. Every view, change, copy and
  print is logged with the signed-in email and before → after values.

## How it works (the owner asked for all of this — keep it)
- **Next visit due** = last visit + 90 days; Saturday → Friday before, Sunday → Monday after.
- **Visits due** list: overdue, or due / scheduled within the next 21 days (3 weeks).
  Copy list and Print are logged.
- **+ Add client**: the date entered is the first visit (start) date; the first supervisory
  visit is always due 90 days after it. Never "scheduled" or due immediately, whatever the date.
- **Mark completed**: a required 4-item checklist, enforced in `completeVisit` too:
  1. Updated Task to Complete under "Activity" in WellSky
  2. Updated care plan and submitted new version of care plan in WellSky
  3. Uploaded Supervisory Visit document to Client Folder
  4. Uploaded Supervisory Visit document to all Caregiver Folders
  The list is in both `CHECKLIST` (Code.gs) and the checkboxes (Index.html): change both.
  The visit then appears **only** under **Awaiting review**, not also under Visits due.
- **Managers review**: Approve → last visit = the visit, next due = +90 days, client leaves the
  list. Send back (note required) → client back on Visits due with the note. Approved by
  mistake → **Send back to review** in the client's edit box, or Undo right after approving;
  restores the Previous last visit / Previous next due.
- **Status dropdown**: Active / On hold (reason) / Ended care / Deceased. Ended and deceased
  clients leave every list but the record is kept ("Show ended care & deceased" shows them).
- **Removed on purpose — don't bring back**: Remove/delete buttons, Download CSV, Import CSV,
  the passcode and the "shared computer" box.
- Names sort by **first name**, then last name.
- Only managers can change a last visit date directly (enforced in `saveClient`).
- Nothing about clients is stored in the browser (only sort/filter preferences). The page
  reloads from the sheet when you come back to it; a reload that overlaps a save is discarded
  and redone, and saves run one at a time (`op()` queue). Edits by two people at once are
  caught by the `Updated` timestamp (conflict → latest copy shown).

## Rules for changes
- **Enforce permissions in Code.gs**, not only in the page.
- Any top-level function in Code.gs can be called by the page (even by someone refused
  access), so **helpers must end in `_`** (private). Public functions: `doGet`, `getClients`,
  `saveClient`, `completeVisit`, `cancelCompletion`, `reviewVisit`, `reopenReview`,
  `logEvent`, `checkSetup`, `onEdit`. Each public action calls `requireStaff_()`.
- Test before giving the owner files: run Code.gs in Node with small stand-ins for
  SpreadsheetApp / Session / LockService / Utilities, and load Index.html in Playwright with a
  stub `google.script.run` that calls those functions. Check for page errors.
- After a change: merge to `main` (the owner has said not to ask), then **send the owner the
  full updated file(s)** as attachments and say which changed. Remind her how to put it live:
  Apps Script → select all, paste, save → Deploy → Manage deployments → pencil →
  Version: **New version** → Deploy. Never "New deployment" (it changes the link).
- `checkSetup()` (run from the Apps Script editor) logs which spreadsheet the script is
  attached to and what it reads from the Staff tab. Useful when someone can't get in.

## Known issue
"Sorry, unable to open the file at this time" means the person is signed in to more than one
Google account in that browser (common in Safari). Fix: an incognito/private window, the
Chrome app signed in with only the work account, or sign out of the other accounts.
