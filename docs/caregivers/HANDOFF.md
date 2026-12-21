# Caregiver compliance page — notes for Claude

Read this first when the owner asks for changes to https://rah-boulder.github.io/rah/caregivers/.

## What it is
- A one-page static site in `docs/caregivers/` (GitHub Pages, no build step). It tracks each caregiver's car insurance and driver's license expiration (shows anything expiring in the next 10 days) and annual training.
- Annual training is due 11 months after the hire date, moved to the closest weekday (Sat→Fri, Sun→Mon). After it's completed, the next due date is 11 months after the last **due date** (not the completion date).
- Data lives in a **private Google Sheet**, never in this repo. The repo is public, so never commit caregiver names, emails or dates.

## Files
- `index.html` (page and dialogs), `app.js` (all logic, a single IIFE), `config.js` (web app URL, day windows, text-message wording), `style.css`, `errors.js` (shows a red box on any JS error), `fonts/` (self-hosted Inter).
- `apps-script/CaregiversSheet.gs`: the Google Apps Script bound to the sheet. It handles sync (the `doPost` passcode in Script Properties `PASSCODE`), the daily training emails (first email 30 days before the due date, a weekly REMINDER, then one the day before; stops once training is complete), and auto-marking training complete from the training site's Completions sheet. It adds a "Caregivers" menu in the sheet.
- `docs/caregivers/README.md` and `apps-script/README.md` hold more detail.

## Rules when changing things
- When you change `app.js` or `style.css`, bump `VERSION` in `app.js` **and** the `?v=` numbers in `index.html`. The page shows "Version N" at the bottom, so the owner can confirm it updated.
- If the page needs something new from the script, bump `SCRIPT_VERSION` in the .gs and `NEEDS_SCRIPT` in `app.js`. The page then warns the owner when the sheet's script is out of date.
- Content Security Policy is strict (`script-src 'self'`, `font-src 'self'`): no CDNs or inline scripts.
- The Notes column still exists in the sheet but is deliberately hidden from the page (`FORM_FIELDS` in `app.js`).
- Names sort by first name, then last name.
- Test with Playwright against a local `python3 -m http.server` before pushing.

## Publishing
- The website is published from the **main** branch. Work on a branch and get it merged into main.
- After any `.gs` change, the owner must paste the new script into Extensions → Apps Script, then Deploy → Manage deployments → pencil → Version: **New version** → Deploy. Saving alone does nothing.

## How the owner likes to work
- Give simple, kid-friendly, numbered steps. No jargon, no long explanations.
- Put any file they need right at the top of the message. Whenever you ask them to paste code, attach the file to download (for the .gs, send a copy named `CaregiversSheet.txt`).
- Do the pull request and merge yourself whenever the session can. If it can't, give a one-click compare link to `main` and the exact buttons to press.
