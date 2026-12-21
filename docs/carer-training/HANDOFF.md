# Annual Caregiver Training — notes for Claude

Read this first when the owner asks for changes to
https://rah-boulder.github.io/rah/carer-training/. `README.md` here has more detail on settings.

## What it is
1. **Watch:** the training video (YouTube, Unlisted). The site records how much was played.
2. **Quiz:** 14 questions; pass = 80% (12 of 14). Failing shows a pop-up, highlights wrong
   answers, and "Retake the quiz" clears only the wrong ones. Correct answers are never shown
   to someone who failed. After a pass, missed questions are listed with the correct answers.
3. **Sign:** the Annual Caregiver Training Acknowledgement: tick "I agree", first and last
   name, typed signature (handwriting font), today's date (read-only).
4. **Done:** the signed one-page PDF (`First Last 2026.pdf`) is emailed to the office through
   FormSubmit, and a row is added to the completions Google Sheet. The caregiver can download
   or print it.
- A "Have a question?" box on every step emails questions through FormSubmit.

## Files
- `config.js`: everything editable: title, `formSubmitId`, `sheetUrl`, `youtubeId`,
  `driveVideoId` (fallback only), `passPercent`, the acknowledgement form text (`form`) and the
  quiz with its answer key (`questions`, `answer` = index from 0).
- `app.js`: all logic (one IIFE). `index.html`, `style.css`.
- `vendor/html2pdf.bundle.min.js`: html2pdf.js 0.10.1, copied from npm (no CDN).
- `apps-script/CompletionsSheet.gs`: the completions sheet script.

## Rules when changing things
- **Bump the version on every change:** `VERSION` in `app.js`, plus `data-version` and the
  `?v=` on `style.css`, `config.js` and `app.js` in `index.html`, all to the same value (format
  `YYYY-MM-DD.N`). On a mismatch the page reloads itself once.
- Forms have `onsubmit="return false"` so a script error can't reload the page and lose
  answers. Keep that.
- Test the whole flow with Playwright before pushing: pass, fail and retake, sign, and the done
  page. Stub FormSubmit, `script.google.com` and `www.youtube.com/iframe_api`. A fake YouTube
  player plus `page.clock` works for testing video tracking.

## Decisions already made (keep them)
- **Email goes through FormSubmit** (free, uses alias `formSubmitId`). The owner chose this over
  sending email from Apps Script. The signed PDF is sent as a normal multipart form post into a
  hidden iframe, because FormSubmit's AJAX endpoint drops attachments. The questions box uses the
  AJAX endpoint (45-second timeout) and shows FormSubmit's error reason if it refuses.
- **The last page must say "Almost done — sending your signed form… please keep this page
  open"** until the send finishes, then "All done — thank you!". Saying "All done" early made
  caregivers close the page and the email was never sent (October 2026, 5 lost emails).
- FormSubmit can be slow (minutes) and activation is tied to the site's address: a new address
  needs a new activation (an email to the office) before anything is delivered.
- **Completions Google Sheet** lives in a separate Google account used only for this. Columns:
  Received, First name, Last name, Email, Quiz score, Date signed, Signature, Record ID, Training,
  Video watched. The script only appends rows (max 60/hour, plain text, no formulas). Sent with
  `no-cors` + `keepalive`, so it arrives even if the page closes. The owner archives the
  deployment when training season ends; then set `sheetUrl: ""`. A new deployment means a new
  URL in `config.js`.
- **Video tracking only records; it never locks the quiz.** Only seconds actually played count
  (skipping ahead doesn't). Progress is saved in localStorage per device. If YouTube can't load,
  the record says "Not tracked". "Video watched" goes in the email and the sheet, **not** the PDF.
- **The PDF does not include** the caregiver's email or the video percentage. It shows: printed
  name, training, training length, quiz score, date signed, record ID, signature and date lines.
- No Google Drive saving (the owner turned it down for security).
- No office email address anywhere in the site's code; fallback messages say "send it to the
  office".
- The owner didn't want a "Video not playing?" link, an "If your form wasn't sent" section, or
  the long privacy sentence in the questions box (only "Please don't include client names or
  health information.").

## Re-creating a lost signed PDF
If an email never arrived, ask the owner to paste the person's row from the completions sheet.
Never make up a score, date, signature or record ID. Render the site's own `#signed-doc` with
the recorded values in Playwright (block all outside requests), add a small note: "Re-created
on <date> from the online completion record (received <timestamp>). The signature was typed by
the caregiver when they completed the training on <date signed>.", and send the PDFs in chat.
Never commit them. Use the names exactly as recorded. For the signature font, self-host
Dancing Script, Inter and Playfair Display (npm `@fontsource/*`), because Google Fonts may be blocked.
