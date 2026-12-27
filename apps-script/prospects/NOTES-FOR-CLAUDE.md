# Prospect Follow-ups: notes for a future Claude session

Read this first when asked to change the Prospect Follow-ups tool.

## What it is
A Google Apps Script web app that replaced the "Prospect Texting Template" Excel sheet. Staff add a
prospect; the script emails **shana@seniorcareboulder.com** and **caremanager@seniorcareboulder.com**
the follow-up text on Day 1 (immediately on add), Day 2 (+1), Day 3 (+2), Day 14 (+14) and Day 45
(+45), each with a **Mark as sent** button so nobody texts the prospect twice. Staff send the texts
themselves (from GoTo). Prospects who respond are made inactive with the **Make inactive…** dropdown.

## Where things live
- **Code:** `apps-script/prospects/Code.gs` (server), `apps-script/prospects/Index.html` (page) and
  `apps-script/prospects/Signature.gs` (signature pictures for the welcome email),
  on branch `claude/eager-planck-r32ik1` of `RAH-Boulder/rah` (formerly `shana-a11y/rah`) unless it
  has since been merged into `main`. Later changes (light blue background, welcome email) are on branch
  `claude/great-fermi-r7mhjd`.
- **Staff guide:** `apps-script/prospects/HOW-TO.md`. Setup details: "Prospect follow-ups" section of
  `apps-script/README.md`.
- **Live app:** a Google Sheet named "Prospect Follow-ups" owned by shana@seniorcareboulder.com, with the
  script under Extensions → Apps Script (files Code.gs and Index). Deployed as a web app: Execute as Me,
  access Anyone within the organization. Web app URL:
  https://script.google.com/a/macros/seniorcareboulder.com/s/AKfycbzUBEzN7eEroQA-mZo5ELa1Wb0gzW14itQsl6cTFZMRpNbLstP4BTEmA-I2LJ-4MGflFA/exec
- **Sheet tabs:** Prospects (data), Staff (who can open the page; Name = sender's first name),
  Messages (text wording, placeholders {first} {careFor} {source} {sender}), Referral sources,
  Audit log.

## Decisions already made (keep them)
- HIPAA: prospect data stays in Google Workspace only. Never put prospect data in GitHub. Reminder
  emails only go to addresses in the owner's domain. Exception (Shana asked for it, Dec 2026): the
  **welcome email** goes to the prospect's own email address, only when staff click **✉ Send welcome
  email** (Day 1 card and details dialog). Wording: sheet tab **Welcome email** (Item / Value / Notes:
  From name (default "Shana", passed as MailApp `name`; without it Gmail showed "shana"), Subject,
  Message, Attachments from Gmail draft). Attachments: every file on the draft in the owner's
  Gmail whose subject is "Welcome email attachments" (GmailApp.getDrafts). Google Drive was tried first
  but the Workspace's Drive SDK setting blocks DriveApp, and Shana chose not to change it, so don't use
  DriveApp. The draft's body is ignored. Signature (from Shana's "Prospect Email" Word document):
  phone, award badges, Caring.com and Google review buttons (links), website; built in
  welcomeSignature_ (Code.gs) with the three JPEGs as base64 in **Signature.gs** (third Apps Script
  file, "Signature"), sent as inlineImages. Email text is 10pt Arial like that document. The PDFs are
  not in GitHub. Sent with MailApp from shana@'s account (the script runs as
  her); signed "Shana". Recorded in Prospects columns "Welcome email sent" / "Welcome email sent by";
  not re-sent unless "Send again". Optional "Email" column for the prospect. GmailApp needs a new
  permission: run `testWelcomeEmail` from the editor once (it calls ScriptApp.requireAllScopes; also
  menu: Prospects → Send a test welcome email to me).
- First and last name required. Email optional. No phone number field.
- "Who's the care for?" is a dropdown: mom, dad, yourself, your loved one, a name (a name opens a box
  to type it). It must read well in "…figuring out care for ___".
- Field label is "Sender's first name" (never "Sign texts as").
- Day 1 is always the day the prospect is added (no date box on Add; editable in Edit details).
- No "Reminder emails" box on the page; only a yellow warning at the top if an email fails. Test email
  is in the sheet menu: Prospects → Send a test email to both addresses.

## How Shana updates the live app (no coding tools on her side)
1. Copy Code.gs, Index.html (and Signature.gs if it changed) from GitHub ("Copy raw file" button) and paste over the matching files
   in Apps Script; Save.
2. Deploy → Manage deployments → select the existing deployment → pencil → Version: **New version** →
   Deploy. (Never "New deployment": that changes the URL.)
Give her step-by-step instructions in plain language; she is not a developer.

## Known gotcha
If emails fail with "You do not have permission to call MailApp.sendEmail", the "Send email as you"
permission wasn't granted. Fix: run a function that calls MailApp from the Apps Script editor
(▷ Run, not Debug) and tick all permissions in the box that appears.

If Google lists a scope but never asked for it (granular consent), run `testWelcomeEmail` from the
editor (it calls ScriptApp.requireAllScopes) or remove the app at myaccount.google.com/connections and
run again.

## Testing
There is no automated test suite in the repo. Previous sessions tested Code.gs in Node with a mocked
Apps Script runtime (SpreadsheetApp, MailApp, etc.) and Index.html in Playwright with google.script.run
stubbed. Recreate that if making logic changes.
