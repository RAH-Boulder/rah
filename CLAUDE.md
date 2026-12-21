# RAH-Boulder/rah — notes for Claude

Read this first. The owner (Shana, Right at Home Boulder) asks for changes in plain English
and doesn't use coding tools. Each page has its own notes file: read it before changing that page.

## What's here
Static websites published with GitHub Pages from the **main** branch, `docs/` folder, at
`https://rah-boulder.github.io/rah/<page>/`. No server and no build step.

| Page | Folder | Read first |
|---|---|---|
| Annual Caregiver Training (video, quiz, signed form) | `docs/carer-training/` | `docs/carer-training/HANDOFF.md` |
| Caregiver Compliance | `docs/caregivers/` | `docs/caregivers/HANDOFF.md` |
| Referral Partners (Apps Script web app, company accounts only) | `apps-script/partners/`. `docs/partners/` here is only a "moved" notice | `apps-script/README.md` ("Referral partners page") |
| Supervisory Visits (Apps Script web app) | **Moved to the private repository RAH-Boulder/supervisory-visits.** `docs/visits/` here is only a "moved" notice | That repository's `CLAUDE.md` |
| Prospect Follow-ups (Apps Script only) | `apps-script/prospects/` | `apps-script/prospects/NOTES-FOR-CLAUDE.md` |

Google Apps Scripts that pages talk to are in `apps-script/`, with setup steps in
`apps-script/README.md`.

## Rules for every change
- **The repository is public.** Never commit caregiver, client or prospect data (names,
  emails, dates, PDFs, spreadsheets). Make files with personal data in the scratchpad and
  send them to the owner in chat.
- **Keep email addresses out of website code.** The training site reaches the office only
  through FormSubmit's code (`formSubmitId`). Don't add `shana@seniorcareboulder.com` or
  `shana.yu@gmail.com` to anything under `docs/`.
- **Bump the page's version on every change** to its `app.js`, `style.css` or `index.html`.
  GitHub Pages caches for ~10 minutes, and a mismatched old page and new script breaks the
  page. Each page's notes say where the version lives.
- **Test in a browser before pushing.** Chromium and Playwright are installed. Serve
  `docs/` locally, or route requests in Playwright, and block or stub outside services
  (FormSubmit, Google Apps Script, YouTube) so tests never send real emails or rows. Check
  for page errors.
- **Publishing:** work on a branch and get it merged into `main`. The site updates about
  10 minutes after the merge.
- **Apps Script changes don't go live on their own.** After changing a `.gs` file, the owner
  pastes it into Extensions → Apps Script, then Deploy → Manage deployments → pencil →
  Version: **New version** → Deploy. Never "New deployment", which changes the URL.
- Don't rewrite history or force-push `main` without asking first.

## How the owner likes to work
- Short, simple, numbered steps. No jargon.
- When she needs to paste code (Apps Script), include the code or attach the file.
- She cares about privacy and security: point out anything that would expose personal data,
  an email address, or open write access, and offer the safer option.
- After a change, say plainly what changed, that it's live in about 10 minutes, and what
  (if anything) she needs to do.
