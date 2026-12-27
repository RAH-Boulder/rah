/**
 * Prospect Follow-ups, hosted by Google (Apps Script web app inside your Google Workspace).
 *
 * Each new prospect gets five follow-up texts: Day 1, Day 2, Day 3, Day 14 and Day 45 (the same
 * schedule and wording as the old "Prospect Texting Template" spreadsheet). When a text is due,
 * the script emails NOTIFY_EMAILS with the text, ready to copy, and a "Mark as sent" button.
 * Whoever sends it clicks the button; after that the other person's button only says it's done
 * and by whom, so nobody texts the prospect twice.
 *
 * Staff open the web app link and sign in with their own work Google account. Only the owner,
 * NOTIFY_EMAILS and people listed in the "Staff" tab can open it. Every view and change is written
 * to the "Audit log" tab. Nothing leaves your Google Workspace, and the reminder emails are only
 * ever sent to addresses in your own domain.
 *
 * The one email that goes outside: the "welcome email" to the prospect's own email address, sent
 * only when a staff member clicks "Send welcome email". Its wording is kept in the sheet's
 * "Welcome email" tab; its attachments (the PDFs) come from a saved draft in the owner's Gmail.
 *
 * Files in this Apps Script project: Code.gs (this file), Index.html (the page) and Signature.gs
 * (the pictures in the welcome email's signature).
 * Deploy as a web app with Execute as: Me, Who has access: Anyone within your organization.
 * Setup: apps-script/README.md ("Prospect follow-ups (Google-hosted)").
 */

// Who gets the "time to text" emails. They also always have access to the page.
const NOTIFY_EMAILS = ["shana@seniorcareboulder.com", "caremanager@seniorcareboulder.com"];

// The daily email check runs at about this hour (in the spreadsheet's time zone).
const EMAIL_HOUR = 8;

const APP_NAME = "Prospect Follow-ups";

// The follow-up schedule: days after the first contact (Day 1 is the day of the first contact).
// Same as the Excel template: Day 2 = +1, Day 3 = +2, Day 14 = +14, Day 45 = +45.
// The wording is kept in the sheet's "Messages" tab (created from these the first time) and can
// be changed there. Placeholders: {first} prospect's first name, {careFor} who the care is for,
// {source} referral source, {sender} the sender's first name.
const STEPS = [
  { label: "Day 1", offset: 0, text: "Hi {first} - this is {sender} with Right at Home. We received your home care inquiry from {source}. I just left you a voicemail but wanted to text so you have my contact info here too. I know you may be getting a lot of calls today and things can feel overwhelming when you're figuring out care for {careFor} so I'm happy to help however I can. Quick question so I know how best to help — are you mostly looking for 1) help soon, 2) planning ahead, or 3) just gathering information right now? - {sender} from Right at Home" },
  { label: "Day 2", offset: 1, text: "Hey {first} - I just wanted to circle back to check in.  I know it can feel like you're spinning a million plates while trying to arrange the best future for {careFor}.  I'm available anytime.  You can learn a bit more about us on our website:  www.rightathome.net/boulder. I've also emailed you some resource guides other families have found helpful. - {sender} from Right at Home" },
  { label: "Day 3", offset: 2, text: "Hi {first} - I don't want to add to your stress so this will be my last message for a bit. Just know that if questions come up while you're figuring things out, we're always happy to help - whether that's understanding VA benefits, activating long-term care insurance, guidance on dementia care or fall prevention, or simply talking through care options for {careFor}. You can reach me anytime here if it would be helpful. Wishing you and your family the best while you navigate everything. - {sender} from Right at Home" },
  { label: "Day 14", offset: 14, text: "Hi {first} - I just wanted to check in — did you end up finding the help you needed for {careFor}? - {sender} from Right at Home" },
  { label: "Day 45", offset: 45, text: "Hi {first} - I'm sorry we haven't been able to connect, but I wanted to leave the door open in case things change. If you ever need help exploring home care options for {careFor} feel free to reach out anytime. Wishing you and your family all the best. - {sender} from Right at Home" }
];

const DEFAULT_SOURCES = ["A Place for Mom", "Care in Homes", "Caring.com", "Tender Care", "our website"];

// Reasons offered when texting is made inactive (the first two are the quick buttons on the page).
const STOP_REASONS = ["Responded", "Not interested", "Became a client", "Asked us to stop texting", "Wrong number", "Other"];

// The welcome email to the prospect (wording kept in the "Welcome email" tab, made from these the
// first time). Placeholders: {first} prospect's first name, {sender} the sender's first name.
// Lines starting with "1. ", "2. " … become a numbered list, lines starting with "* " a bulleted
// list, and **text between double stars** is bold. Text made bold in the sheet's Message cell
// (Ctrl+B on part of the text) is bold in the email too.
const WELCOME_SUBJECT = "Right at Home: Resources for your Home Care Search";
const WELCOME_TEXT = "Hi {first},\n\n" +
  "Thank you so much for reaching out to us for home care.\n\n" +
  "I know searching for care could feel overwhelming, so I've attached a few resources that others have found helpful:\n\n" +
  "1. **Agency Profile & Services Overview** – A quick snapshot of our services and pricing\n" +
  "2. **Choosing the Right Home Care Agency Guide** – A helpful checklist of questions to ask when comparing care providers\n" +
  "3. **Client Resource Manual** – A practical guide on local community resources and home safety tips\n\n" +
  "**Have an LTC policy?** We will assist you in activating your policy at no charge and handle all of the paperwork from there!\n\n" +
  "**Veteran and not sure how to get help?** We can help you navigate all the paperwork to get the help you deserve!\n\n" +
  "If you ever have questions or would like to explore care options — even just to plan ahead — I'd be happy to connect.\n\n" +
  "Warm regards,\nShana";
// The first version's wording: a tab still holding exactly this is upgraded to the wording above.
const WELCOME_TEXT_V1 = "Hi {first},\n\n" +
  "Thank you so much for reaching out to us for home care.\n\n" +
  "I know searching for care could feel overwhelming, so I've attached a few resources that others have found helpful:\n\n" +
  "* Agency Profile & Services Overview – A quick snapshot of our services and pricing\n" +
  "* Choosing the Right Home Care Agency Guide – A helpful checklist of questions to ask when comparing care providers\n" +
  "* Client Resource Manual – A practical guide on local community resources and home safety tips\n\n" +
  "Have an LTC policy? We will assist you in activating your policy at no charge and handle all of the paperwork from there!\n\n" +
  "Veteran and not sure how to get help? We can help you navigate all the paperwork to get the help you deserve!\n\n" +
  "If you ever have questions or would like to explore care options — even just to plan ahead — I'd be happy to connect.\n\n" +
  "Warm regards,\nShana";
// The attachments (the PDFs) are taken from a saved draft in the script owner's Gmail with this
// subject (it can be changed in the "Welcome email" tab). The draft itself is never sent.
const WELCOME_DRAFT = "Welcome email attachments";
const DRAFT_ITEM = "Attachments from Gmail draft";
// The sender's name the prospect sees ("From"). Without it Gmail can show just "shana".
const WELCOME_FROM = "Shana";
const FROM_ITEM = "From name";

function stepCols_(s) { return { sent: s.label + " sent", by: s.label + " sent by", emailed: s.label + " emailed" }; }

const PROSPECTS = {
  name: "Prospects",
  id: "Prospect ID",
  headers: ["First name", "Last name", "Email", "Referral source", "Care for", "Sender's first name", "First contact",
    "Status", "Inactive reason", "Inactive since", "Notes"]
    .concat([].concat.apply([], STEPS.map(function (s) { const c = stepCols_(s); return [c.sent, c.by, c.emailed]; })))
    .concat(["Welcome email sent", "Welcome email sent by", "Deleted", "Prospect ID", "Added by", "Added on", "Updated"]),
  toCells: function (r) {
    const c = {
      "First name": r.first, "Last name": r.last, "Email": r.email, "Referral source": r.source, "Care for": r.careFor,
      "Sender's first name": r.sender, "First contact": r.start, "Status": r.stopped ? "Inactive" : "Active",
      "Inactive reason": r.stopReason, "Inactive since": r.stoppedOn, "Notes": r.notes,
      "Welcome email sent": r.welcomeSent, "Welcome email sent by": r.welcomeBy, "Deleted": r.removed ? "Yes" : "",
      "Prospect ID": r.id, "Added by": r.addedBy, "Added on": r.addedOn, "Updated": r.updated
    };
    STEPS.forEach(function (s, i) {
      const col = stepCols_(s), st = (r.steps && r.steps[i]) || {};
      c[col.sent] = st.sent || ""; c[col.by] = st.by || ""; c[col.emailed] = st.emailed || "";
    });
    return c;
  },
  fromCells: function (c) {
    return {
      id: c["Prospect ID"], first: c["First name"], last: c["Last name"], email: c["Email"] || "", source: c["Referral source"],
      careFor: c["Care for"], sender: c["Sender's first name"], start: c["First contact"],
      stopped: /^(stop|inactive)/i.test(c["Status"] || ""), stopReason: c["Inactive reason"], stoppedOn: c["Inactive since"], notes: c["Notes"],
      welcomeSent: c["Welcome email sent"] || "", welcomeBy: c["Welcome email sent by"] || "",
      removed: yes_(c["Deleted"]), addedBy: c["Added by"], addedOn: c["Added on"], updated: c["Updated"],
      steps: STEPS.map(function (s) {
        const col = stepCols_(s);
        return { sent: c[col.sent] || "", by: c[col.by] || "", emailed: c[col.emailed] || "" };
      })
    };
  }
};
const STAFF = { name: "Staff", headers: ["Email", "Name", "Role", "Notes"] };
const AUDIT = { name: "Audit log", headers: ["Time", "User", "Action", "Prospect", "Prospect ID", "Details"] };
const MESSAGES = { name: "Messages", headers: ["Step", "Days after first contact", "Message"] };
const SOURCES = { name: "Referral sources", headers: ["Referral source"] };
const WELCOME = { name: "Welcome email", headers: ["Item", "Value", "Notes"] };

const DATE_HEADERS = ["First contact", "Inactive since"];
const TEXT_FIELDS = ["first", "last", "email", "source", "careFor", "sender", "start", "notes"];

// ---------- The page ----------
function doGet(e) {
  rememberUrl_();
  let user;
  try { user = requireStaff_(); } catch (err) {
    const seen = String(Session.getActiveUser().getEmail() || "").trim();
    const who = seen
      ? "<p>You're signed in as <b>" + escapeHtml_(seen) + "</b>. Ask the office to add exactly this email to the Staff tab, then reload this page.</p>"
      : "<p>Google didn't tell this page which account you're signed in with. Open the link while signed in to only your work Google account (an incognito window works), then reload.</p>";
    return HtmlService.createHtmlOutput(
      '<div style="font:16px/1.5 system-ui,sans-serif;max-width:520px;margin:48px auto;padding:0 16px">' +
      "<h1 style=\"font-size:1.25rem\">" + APP_NAME + "</h1><p>You don't have access to this page.</p>" + who + "</div>")
      .setTitle(APP_NAME).addMetaTag("viewport", "width=device-width, initial-scale=1");
  }

  // "Mark as sent" button in an email: …/exec?a=sent&p=<prospect id>&s=<step number>
  let flash = null;
  const q = (e && e.parameter) || {};
  if (q.a === "sent" && q.p) {
    try { flash = markSentFromEmail_(user, String(q.p), parseInt(q.s, 10)); } catch (err) { flash = { error: err.message }; }
  }

  const page = HtmlService.createTemplateFromFile("Index");
  page.userEmail = user;
  page.flashJson = JSON.stringify(flash);
  return page.evaluate().setTitle(APP_NAME).addMetaTag("viewport", "width=device-width, initial-scale=1");
}

function markSentFromEmail_(user, id, i) {
  if (!(i >= 0 && i < STEPS.length)) throw new Error("That link isn't complete. Open the page and mark the text there.");
  const res = markSent(id, i, true, "email");
  const p = res.prospect;
  return {
    id: id, step: i, name: displayName_(p), label: STEPS[i].label,
    already: !!res.already, by: p.steps[i].by, at: p.steps[i].sent
  };
}

// ---------- Called by the page ----------
/** Everything the page needs. `opened` is true when the page has just been opened (logged as a view). */
function getData(opened) {
  const user = requireStaff_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  staffSheet_(ss);
  const prospects = readProspects_(ss).list.filter(function (r) { return r.id && !r.removed; });
  if (opened) audit_(ss, user, "Opened the list", "", "", prospects.length + " prospects");
  return {
    user: user, myName: staffName_(user), owner: ownerEmails_().indexOf(user) >= 0,
    today: todayIn_(ss.getSpreadsheetTimeZone()),
    steps: messages_(ss), sources: sources_(ss), stopReasons: STOP_REASONS, welcome: welcomeTemplate_(ss),
    notify: NOTIFY_EMAILS, emailsOn: emailsOn_(), email: emailStatus_(), prospects: prospects
  };
}

/**
 * Adds or edits a prospect's details (not the sent/stopped status). For a new prospect, unless
 * `day1Sent` is ticked, the Day 1 email goes out straight away (whatever the first contact date).
 */
function saveProspect(inc, day1Sent) {
  const user = requireStaff_();
  if (!inc || typeof inc !== "object") throw new Error("Nothing to save.");
  let added = null;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const data = readProspects_(ss);
    let id = String(inc.id || "");
    if (!/^[\w-]{1,80}$/.test(id)) id = "";
    const found = id ? data.byId[id] : null;
    if (id && !found) throw new Error("That prospect wasn't found. Reload the page.");
    if (found && String(inc.updated || "") < String(found.rec.updated || "")) return { conflict: true, prospect: found.rec };

    const now = new Date().toISOString();
    const rec = found ? JSON.parse(JSON.stringify(found.rec)) : {
      id: "p-" + Utilities.getUuid().slice(0, 12), addedBy: user, addedOn: now, stopped: false,
      steps: STEPS.map(function () { return { sent: "", by: "", emailed: "" }; })
    };
    TEXT_FIELDS.forEach(function (f) { rec[f] = String(inc[f] == null ? "" : inc[f]).trim(); });
    if (!found) rec.start = todayIn_(data.tz); // Day 1 is always the day the prospect is added
    if (!rec.first) throw new Error("Enter the prospect's first name.");
    if (!rec.last) throw new Error("Enter the prospect's last name.");
    rec.email = rec.email.toLowerCase();
    if (rec.email && !validEmail_(rec.email)) throw new Error("That email address doesn't look right: " + rec.email);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.start)) throw new Error("Enter the date of the first contact.");
    if (!rec.sender) rec.sender = staffName_(user);
    rec.updated = now;
    if (!found && day1Sent) rec.steps[0] = { sent: now, by: user, emailed: "" };

    const saved = writeProspect_(data, found, rec);
    audit_(ss, user, found ? "Edited prospect" : "Added prospect", displayName_(saved), saved.id,
      found ? changes_(found.rec, saved) : "First contact " + saved.start + (day1Sent ? "; Day 1 text already sent" : ""));
    if (!found) added = saved;
  } finally {
    lock.releaseLock();
  }
  // A new prospect: email the Day 1 text now rather than waiting for tomorrow morning.
  if (added) {
    let emailError = "";
    try { emailError = sendDueEmails_(added.id, true).errors.join(" "); } catch (err) { emailError = err.message; }
    return { prospect: readProspects_(SpreadsheetApp.getActiveSpreadsheet()).byId[added.id].rec, emailError: emailError };
  }
  return { prospect: readProspects_(SpreadsheetApp.getActiveSpreadsheet()).byId[String(inc.id)].rec };
}

/**
 * Marks one text as sent (or, with sent = false, not sent). If it's already marked sent, nothing
 * changes and `already` is true, so the page can say who sent it.
 */
function markSent(id, i, sent, via) {
  const user = requireStaff_();
  i = Number(i);
  if (!(i >= 0 && i < STEPS.length)) throw new Error("Unknown text.");
  return changeProspect_(id, function (rec) {
    const st = rec.steps[i];
    if (sent) {
      if (st.sent) return { already: true };
      st.sent = new Date().toISOString(); st.by = user;
      return { action: "Marked text sent", details: STEPS[i].label + " text" + (via === "email" ? " (from the email button)" : "") };
    }
    if (!st.sent) return { already: true };
    const was = st.by;
    st.sent = ""; st.by = "";
    return { action: "Undid text sent", details: STEPS[i].label + " text no longer marked sent (was marked by " + was + ")" };
  });
}

/** Makes texting inactive (no more emails or texts), e.g. because they responded, or with stop = false active again. */
function setStopped(id, stop, reason) {
  requireStaff_();
  reason = String(reason || "").trim().slice(0, 200);
  return changeProspect_(id, function (rec, tz) {
    if (!!rec.stopped === !!stop) return { already: true };
    rec.stopped = !!stop;
    rec.stopReason = stop ? reason : "";
    rec.stoppedOn = stop ? todayIn_(tz) : "";
    return stop ? { action: "Made texting inactive", details: reason || "No reason given" }
      : { action: "Made texting active again", details: "Texts that are still due will be emailed again" };
  });
}

/**
 * Emails the welcome email (with the attachments from the "Welcome email" tab) to the prospect's
 * own email address. If it was already sent, nothing is sent and `already` is true, unless `again`.
 */
function sendWelcomeEmail(id, again) {
  const user = requireStaff_();
  return changeProspect_(id, function (rec) {
    if (rec.welcomeSent && !again) return { already: true };
    if (!rec.email) throw new Error("There's no email address for " + displayName_(rec) + ". Add it with Edit details first.");
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const n = sendWelcome_(ss, rec.email, rec);
    rec.welcomeSent = new Date().toISOString(); rec.welcomeBy = user;
    return { action: "Sent welcome email", details: "To " + rec.email + " with " + n + " attachment" + (n === 1 ? "" : "s") + (again ? " (sent again)" : "") };
  });
}

/** Removes a prospect from the page (the row stays in the sheet with Deleted = Yes). */
function deleteProspect(id) {
  requireStaff_();
  return changeProspect_(id, function (rec) {
    rec.removed = true;
    return { action: "Deleted prospect", details: "" };
  });
}

/** Records something done on the page that doesn't change data (e.g. copying a text). */
function logEvent(action, id, details) {
  const user = requireStaff_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let name = "";
  if (id) { const f = readProspects_(ss).byId[String(id)]; if (f) name = displayName_(f.rec); }
  audit_(ss, user, String(action || "").slice(0, 80), name, String(id || "").slice(0, 80), String(details || "").slice(0, 500));
  return true;
}

/** Owner only: turns the daily emails on or off from the page. */
function setEmailsOn(on) {
  const user = requireStaff_();
  if (ownerEmails_().indexOf(user) < 0) throw new Error("Only the sheet's owner can turn the daily emails on or off.");
  if (on) turnOnEmails_(); else turnOffEmails_();
  audit_(SpreadsheetApp.getActiveSpreadsheet(), user, on ? "Turned on daily emails" : "Turned off daily emails", "", "", "");
  return emailsOn_();
}

// Reads a prospect, applies `fn`, saves and logs it. Changes are small (one field each), so the
// latest copy is always changed rather than refusing; `already` means nothing needed changing.
function changeProspect_(id, fn) {
  const user = requireStaff_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const data = readProspects_(ss);
    const found = data.byId[String(id || "")];
    if (!found || found.rec.removed) throw new Error("That prospect wasn't found. It may have been deleted.");
    const rec = JSON.parse(JSON.stringify(found.rec));
    const what = fn(rec, data.tz);
    if (what.already) return { already: true, prospect: found.rec };
    rec.updated = new Date().toISOString();
    const saved = writeProspect_(data, found, rec);
    audit_(ss, user, what.action, displayName_(saved), saved.id, what.details);
    return { prospect: saved };
  } finally {
    lock.releaseLock();
  }
}

function writeProspect_(data, found, rec) {
  const cells = PROSPECTS.toCells(rec);
  const headers = data.headers;
  const row = found ? data.rows[found.index] : headers.map(function () { return ""; });
  headers.forEach(function (h, j) { if (h in cells) row[j] = clean_(cells[h], h); });
  const range = found ? data.sheet.getRange(found.index + 2, 1, 1, headers.length)
    : data.sheet.getRange(data.sheet.getLastRow() + 1, 1, 1, headers.length);
  range.setNumberFormat("@").setValues([row]);
  if (!found) { data.rows.push(row); }
  return PROSPECTS.fromCells(rowCells_(headers, row, data.tz));
}

// ---------- The emails ----------
/** Run by the daily trigger (and when a prospect is added): emails every text that's due. */
function sendDueEmails() { sendDueEmails_(""); }

/**
 * For each active prospect, the latest text that's due and not yet sent is emailed once. An
 * earlier text that was never marked sent isn't emailed again once a later one is due, so the
 * prospect never gets two texts in a row by mistake.
 */
function sendDueEmails_(onlyId, firstNow) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const data = readProspects_(ss);
    const today = todayIn_(data.tz);
    const steps = messages_(ss);
    const to = allowedRecipients_();
    if (!to.length) {
      const msg = "No reminder emails can be sent: the script runs as " + Session.getEffectiveUser().getEmail() +
        ", and emails only go to addresses in that account's domain. Set up the script from the seniorcareboulder.com account.";
      emailFailed_(ss, msg);
      throw new Error(msg);
    }
    let sent = 0;
    const errors = [];
    data.list.forEach(function (p) {
      if (onlyId && p.id !== onlyId) return;
      // A prospect who was just added: the Day 1 email goes out now, whatever the first contact date.
      const i = firstNow ? (p.stopped || p.removed || p.steps[0].sent ? -1 : 0) : currentStep_(p, today);
      if (i < 0 || p.steps[i].emailed) return;
      try { sendStepEmail_(to, p, i, steps[i], today); } catch (err) {
        const msg = "The " + steps[i].label + " email for " + displayName_(p) + " couldn't be sent: " + err.message;
        errors.push(msg);
        emailFailed_(ss, msg);
        return; // not marked as emailed, so it's tried again next time
      }
      emailSent_();
      const found = data.byId[p.id];
      const rec = JSON.parse(JSON.stringify(found.rec));
      rec.steps[i].emailed = new Date().toISOString();
      writeProspect_(data, found, rec); // "Updated" is left alone: only the email time changes
      audit_(ss, "(automatic)", "Emailed text reminder", displayName_(p), p.id, steps[i].label + " text, to " + to.join(", "));
      sent++;
    });
    return { sent: sent, errors: errors };
  } finally {
    lock.releaseLock();
  }
}

/** The step to send now: the latest one that's due and not sent, or -1. */
function currentStep_(p, today) {
  if (!p.id || p.removed || p.stopped || !/^\d{4}-\d{2}-\d{2}$/.test(p.start || "")) return -1;
  let cur = -1;
  STEPS.forEach(function (s, i) { if (addDays_(p.start, s.offset) <= today) cur = i; });
  if (cur < 0 || p.steps[cur].sent) return -1;
  return cur;
}

function sendStepEmail_(to, p, i, step, today, test) {
  const url = test ? "" : appUrl_();
  const text = fill_(step.text, p);
  const due = addDays_(p.start, step.offset);
  const name = displayName_(p);
  const markUrl = url ? url + "?a=sent&p=" + encodeURIComponent(p.id) + "&s=" + i : "";
  const late = due < today ? " (due " + niceDate_(due) + ")" : "";
  const btn = "display:inline-block;padding:12px 20px;border-radius:8px;font-weight:600;text-decoration:none;";
  const html =
    '<div style="font:15px/1.5 Arial,sans-serif;color:#1f2a37;max-width:600px">' +
    "<p>It's time to send the <b>" + escapeHtml_(step.label) + "</b> text" + escapeHtml_(late) + " to <b>" + escapeHtml_(name) + "</b>.</p>" +
    '<table style="border-collapse:collapse;margin:0 0 12px">' +
    row_("Care for", p.careFor || "—") + row_("Referral source", p.source || "—") +
    row_("First contact", niceDate_(p.start)) + row_("Sender's first name", p.sender || "—") + "</table>" +
    '<div style="background:#f6f3ee;border:1px solid #e3ddd3;border-radius:8px;padding:12px 14px;white-space:pre-wrap">' + escapeHtml_(text) + "</div>" +
    (test ? '<p style="font-size:13px;color:#5b6573">This is a test with a made-up prospect. Real emails have a <b>Mark as sent</b> button here.</p>' : markUrl
      ? '<p style="margin:20px 0"><a href="' + escapeHtml_(markUrl) + '" style="' + btn + 'background:#b5303a;color:#ffffff">✓ Mark as sent</a> &nbsp; ' +
        '<a href="' + escapeHtml_(url) + '" style="' + btn + 'border:1px solid #b5303a;color:#b5303a">Open ' + APP_NAME + "</a></p>" +
        '<p style="font-size:13px;color:#5b6573">Click <b>Mark as sent</b> after you send the text. Everyone who got this email will then see that it\'s done, ' +
        "and by whom. If someone already marked it, the button just tells you so — nothing is sent twice.</p>"
      : '<p style="font-size:13px;color:#5b6573">Open ' + APP_NAME + " and mark this text as sent once you've sent it.</p>") +
    '<p style="font-size:12px;color:#5b6573">Sent automatically by ' + APP_NAME + ". Contains confidential information: don't forward outside the agency.</p></div>";
  const plain = "It's time to send the " + step.label + " text" + late + " to " + name + ".\n\n" + text +
    (markUrl ? "\n\nMark as sent: " + markUrl : "");
  MailApp.sendEmail({
    to: to.join(","),
    subject: "Text due: " + step.label + " to " + name,
    body: plain, htmlBody: html, name: APP_NAME
  });
}

function row_(k, v) {
  return '<tr><td style="padding:2px 12px 2px 0;color:#5b6573">' + escapeHtml_(k) + '</td><td style="padding:2px 0"><b>' + escapeHtml_(v) + "</b></td></tr>";
}

// ---------- The welcome email to the prospect ----------
/** Sends the welcome email to `to` and returns the number of attachments. */
function sendWelcome_(ss, to, p) {
  if (!validEmail_(to)) throw new Error("That email address doesn't look right: " + to);
  const w = welcomeTemplate_(ss);
  const d = welcomeDraft_(w.draft);
  const files = d.files;
  const v = { first: String(p.first || "").trim(), sender: String(p.sender || "").trim() };
  const fillW = function (t) { return String(t || "").replace(/\{(first|sender)\}/g, function (_, k) { return v[k]; }); };
  const text = fillW(w.body);
  const sig = welcomeSignature_();
  MailApp.sendEmail({ to: to, name: w.from, subject: welcomePlain_(fillW(w.subject)), body: welcomePlain_(text) + "\n" + sig.text,
    htmlBody: welcomeHtml_(text, sig.html), attachments: files, inlineImages: sig.inline });
  return files.length;
}

/**
 * The welcome email as HTML: paragraphs, "1. " lines as a numbered list, "* " lines as bullets,
 * **bold**; then `sigHtml` (the signature) straight under the last line ("Warm regards, Shana").
 */
function welcomeHtml_(text, sigHtml) {
  const inline = function (t) { return escapeHtml_(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"); };
  const blocks = String(text).replace(/\r/g, "").split(/\n\s*\n/).filter(function (b) { return b.trim(); });
  return '<div style="font-family:Arial,Helvetica,sans-serif;font-size:10pt;line-height:1.4;color:#222222">' + blocks.map(function (b, n) {
    const gap = n === blocks.length - 1 ? "0" : "0 0 1.1em";
    // "**1. Title**" (the number made bold too) is read as "1. **Title**".
    const lines = b.split("\n").filter(function (l) { return l.trim(); })
      .map(function (l) { return l.replace(/^(\s*)\*\*(\s*(?:\d+[.)]|[*•-])\s+)/, "$1$2**"); });
    const numbered = lines.length && lines.every(function (l) { return /^\s*\d+[.)]\s+/.test(l); });
    const bullets = lines.length && lines.every(function (l) { return /^\s*[*•-]\s+/.test(l); });
    if (numbered || bullets) {
      return (numbered ? "<ol" : "<ul") + ' style="margin:' + gap + ';padding-left:36px">' + lines.map(function (l) {
        return '<li style="margin:0">' + inline(l.replace(/^\s*(\d+[.)]|[*•-])\s+/, "")) + "</li>";
      }).join("") + (numbered ? "</ol>" : "</ul>");
    }
    return '<p style="margin:' + gap + '">' + lines.map(inline).join("<br>") + "</p>";
  }).join("") + (sigHtml || "") + "</div>";
}

/**
 * The signature under "Warm regards, Shana" (as in the "Prospect Email" Word document): phone number,
 * award badges, Caring.com and Google review buttons (links), and the website. The pictures are in
 * Signature.gs and are sent inside the email.
 */
const SIGNATURE = {
  phone: "303.313.3073",
  caringUrl: "http://www.caring.com/senior-care/colorado/boulder/right-at-home-boulder",
  googleUrl: "https://maps.app.goo.gl/BK5LU6QuGoAFRHZC8",
  websiteUrl: "http://seniorcareboulder.com", websiteText: "SeniorCareBoulder.com"
};
function welcomeSignature_() {
  const inline = {};
  ["badges", "caring", "google"].forEach(function (k) {
    inline["sig_" + k] = Utilities.newBlob(Utilities.base64Decode(SIGNATURE_IMAGES[k]), "image/jpeg", "signature-" + k + ".jpg");
  });
  const img = function (k, w, h, alt) {
    return '<img src="cid:sig_' + k + '" width="' + w + '" height="' + h + '" alt="' + escapeHtml_(alt) + '" style="display:block;border:0;width:' + w + "px;height:" + h + 'px">';
  };
  const a = function (url, inner) { return '<a href="' + escapeHtml_(url) + '" target="_blank" style="text-decoration:none">' + inner + "</a>"; };
  const html =
    '<div style="font-size:11pt;margin:0 0 10px">' + escapeHtml_(SIGNATURE.phone) + "</div>" +
    '<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tr><td colspan="2" style="padding:0 0 4px">' +
    img("badges", 456, 230, "Awards: Proudly Caring for Veterans, Caring Star, Caring Super Star, Best of Home Care Employer and Provider of Choice") + "</td></tr>" +
    "<tr><td style=\"padding:0 8px 0 0\">" + a(SIGNATURE.caringUrl, img("caring", 184, 76, "Read our 5-star reviews on Caring.com")) + "</td>" +
    "<td>" + a(SIGNATURE.googleUrl, img("google", 245, 76, "Click here to view our reviews on Google!")) + "</td></tr>" +
    '<tr><td colspan="2" style="padding:12px 0 0;text-align:center;font-size:11pt">Or visit our website at ' +
    '<a href="' + escapeHtml_(SIGNATURE.websiteUrl) + '" target="_blank" style="color:#1155cc">' + escapeHtml_(SIGNATURE.websiteText) + "</a></td></tr></table>";
  const text = SIGNATURE.phone + "\n\nRead our reviews on Caring.com: " + SIGNATURE.caringUrl +
    "\nView our reviews on Google: " + SIGNATURE.googleUrl + "\nOr visit our website at " + SIGNATURE.websiteText;
  return { html: html, text: text, inline: inline };
}

/** The plain-text version (for email apps that don't show formatting): no double stars. */
function welcomePlain_(text) { return String(text).replace(/\*\*(.+?)\*\*/g, "$1"); }

/** Subject, wording and the Gmail draft's subject from the "Welcome email" tab (filled in with the defaults the first time). */
function welcomeTemplate_(ss) {
  let sheet = ss.getSheetByName(WELCOME.name);
  const draftRow = [DRAFT_ITEM, WELCOME_DRAFT, "The subject of a draft in " + Session.getEffectiveUser().getEmail() +
    "'s Gmail that has the PDFs attached. Every file attached to that draft is attached to the welcome email. The draft itself is never sent."];
  const fromRow = [FROM_ITEM, WELCOME_FROM, "The sender's name the prospect sees in their inbox (the email address stays " + Session.getEffectiveUser().getEmail() + ")."];
  if (!sheet) {
    sheet = tab_(ss, WELCOME);
    const rows = [fromRow, ["Subject", WELCOME_SUBJECT, "The email's subject line."],
      ["Message", WELCOME_TEXT, "Placeholders: {first} prospect's first name, {sender} the sender's first name. Lines starting with 1. 2. 3. become a numbered list, lines starting with * become bullet points, and **text between double stars** is bold."],
      draftRow];
    sheet.getRange(2, 1, rows.length, 3).setNumberFormat("@").setValues(rows);
    sheet.getRange(2, 2, rows.length, 2).setWrap(true);
    sheet.setColumnWidth(2, 600);
    sheet.setColumnWidth(3, 320);
  }
  let vals = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getDisplayValues() : [];
  const find = function (k) { return vals.filter(function (x) { return String(x[0]).trim().toLowerCase() === k.toLowerCase(); })[0]; };
  // A tab made by an earlier version gets the rows added since.
  [draftRow, fromRow].forEach(function (row) {
    if (find(row[0])) return;
    sheet.getRange(sheet.getLastRow() + 1, 1, 1, 3).setNumberFormat("@").setValues([row]);
    vals = vals.concat([row]);
  });
  const msgRow = vals.map(function (x) { return String(x[0]).trim().toLowerCase(); }).indexOf("message");
  // Still the first version's wording, or emptied? Fill in the current wording (numbered list, bold).
  if (msgRow >= 0 && (!String(vals[msgRow][1]).trim() || String(vals[msgRow][1]).replace(/\r/g, "").trim() === WELCOME_TEXT_V1.trim())) {
    sheet.getRange(msgRow + 2, 2).setNumberFormat("@").setValue(WELCOME_TEXT);
    vals[msgRow][1] = WELCOME_TEXT;
  }
  // Words made bold in the Message cell itself become **bold** markers.
  if (msgRow >= 0) {
    try { vals[msgRow][1] = richToStars_(sheet.getRange(msgRow + 2, 2).getRichTextValue()) || vals[msgRow][1]; } catch (e) { /* plain text then */ }
  }
  const get = function (k) { const r = find(k); return r ? String(r[1]).trim() : ""; };
  const body = get("Message") || WELCOME_TEXT;
  return { subject: get("Subject") || WELCOME_SUBJECT, body: body, html: welcomeHtml_(body), draft: get(DRAFT_ITEM) || WELCOME_DRAFT,
    from: get(FROM_ITEM) || WELCOME_FROM };
}

/**
 * A sheet cell's text with its bold parts wrapped in ** (each line separately, spaces kept outside).
 * If the whole cell is bold, that's ignored (it's how the cell looks, not emphasis).
 */
function richToStars_(rich) {
  if (!rich) return "";
  const runs = rich.getRuns().map(function (r) { return { text: r.getText(), bold: !!(r.getTextStyle() && r.getTextStyle().isBold()) }; });
  const visible = runs.filter(function (r) { return r.text.trim(); });
  if (!visible.length || visible.every(function (r) { return r.bold; }) || !visible.some(function (r) { return r.bold; })) return rich.getText();
  return runs.map(function (r) {
    if (!r.bold) return r.text;
    return r.text.replace(/\*\*/g, "").split("\n").map(function (line) {
      const m = /^(\s*)(.*?)(\s*)$/.exec(line);
      return m[2] ? m[1] + "**" + m[2] + "**" + m[3] : line;
    }).join("\n");
  }).join("").replace(/\*\*\*\*/g, "");
}

/** From the Gmail draft with this subject: the attached files. */
function welcomeDraft_(subject) {
  const want = String(subject || "").trim().toLowerCase();
  const me = Session.getEffectiveUser().getEmail();
  let drafts;
  try { drafts = GmailApp.getDrafts(); } catch (err) {
    if (/permission/i.test(err.message)) throw new Error("Google hasn't been given permission to read the attachments from Gmail. " +
      "The sheet's owner should open Extensions → Apps Script, choose testWelcomeEmail next to Debug, click ▷ Run, " +
      "and in the box that appears tick Select all and click Continue.");
    throw new Error("Couldn't read the Gmail drafts: " + err.message);
  }
  const draft = drafts.filter(function (d) { return String(d.getMessage().getSubject() || "").trim().toLowerCase() === want; })[0];
  if (!draft) throw new Error("There's no draft in " + me + "'s Gmail with the subject \"" + subject + "\". In Gmail, click Compose, " +
    "type that subject, attach the PDFs, and close the window (it's saved as a draft; don't send it).");
  const files = draft.getMessage().getAttachments({ includeInlineImages: false, includeAttachments: true });
  if (!files.length) throw new Error("The Gmail draft \"" + subject + "\" has no attachments. Open it in Gmail's Drafts folder, attach the PDFs, and close it.");
  return { files: files };
}

function validEmail_(s) { return /^[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}$/i.test(String(s || "")); }

/**
 * Sends a sample welcome email (to "Chris", with the real attachments) to you, the script's owner.
 * Run it once from the Apps Script editor (▷ Run) after updating: it asks for the new permission
 * to read the attachments from the Gmail draft, and checks that the draft is there.
 */
function testWelcomeEmail() {
  // Asks for any permission that hasn't been granted yet (e.g. reading the Gmail draft with the PDFs).
  if (ScriptApp.requireAllScopes) ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const me = Session.getEffectiveUser().getEmail();
  const n = sendWelcome_(ss, me, { first: "Chris", sender: staffName_(me) });
  console.log("Sent a test welcome email with " + n + " attachment" + (n === 1 ? "" : "s") + " to " + me + ".");
  return me;
}

// The last email sent and the last problem, shown at the bottom of the page.
function emailSent_() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty("LAST_EMAIL_SENT", new Date().toISOString());
  props.deleteProperty("LAST_EMAIL_ERROR");
}
function emailFailed_(ss, msg) {
  PropertiesService.getScriptProperties().setProperty("LAST_EMAIL_ERROR", JSON.stringify({ at: new Date().toISOString(), msg: msg }));
  try { audit_(ss, "(automatic)", "Email failed", "", "", msg); } catch (e) { /* the log itself failed */ }
}
function emailStatus_() {
  const props = PropertiesService.getScriptProperties();
  let err = null;
  try { err = JSON.parse(props.getProperty("LAST_EMAIL_ERROR") || "null"); } catch (e) { err = null; }
  return { to: allowedRecipients_(), runsAs: Session.getEffectiveUser().getEmail(), lastSent: props.getProperty("LAST_EMAIL_SENT") || "",
    lastError: err, appUrl: !!appUrl_() };
}

/** Sends a sample email (made-up prospect, no Mark as sent button) to everyone who gets the reminders. */
function sendTestEmail() {
  const user = requireStaff_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const to = allowedRecipients_();
  if (!to.length) throw new Error("No emails can be sent: the script runs as " + Session.getEffectiveUser().getEmail() +
    ", which isn't a seniorcareboulder.com account.");
  const sample = { id: "test", first: "Chris", last: "Sample", source: "our website", careFor: "mom",
    sender: staffName_(user), start: todayIn_(ss.getSpreadsheetTimeZone()), steps: [] };
  try { sendStepEmail_(to, sample, 0, messages_(ss)[0], sample.start, true); } catch (err) {
    emailFailed_(ss, "Test email couldn't be sent: " + err.message);
    throw new Error("The test email couldn't be sent: " + err.message);
  }
  emailSent_();
  audit_(ss, user, "Sent a test email", "", "", "To " + to.join(", "));
  return { to: to, status: emailStatus_() };
}

/** Only addresses in the script owner's own domain, so prospect details never leave the organization. */
function allowedRecipients_() {
  const me = String(Session.getEffectiveUser().getEmail() || "").toLowerCase();
  const domain = me.split("@")[1] || "";
  return NOTIFY_EMAILS.map(function (x) { return String(x).trim().toLowerCase(); })
    .filter(function (x) { return domain && x.split("@")[1] === domain; });
}

function emailsOn_() {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === "sendDueEmails"; });
}

function turnOnEmails_() {
  turnOffEmails_();
  ScriptApp.newTrigger("sendDueEmails").timeBased().everyDays(1).atHour(EMAIL_HOUR)
    .inTimezone(SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone()).create();
}

function turnOffEmails_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "sendDueEmails") ScriptApp.deleteTrigger(t);
  });
}

// The web app's address, for the buttons in emails. Remembered whenever someone opens the page.
function rememberUrl_() {
  try {
    const url = ScriptApp.getService().getUrl();
    if (url && /\/exec$/.test(url)) PropertiesService.getScriptProperties().setProperty("APP_URL", url);
  } catch (e) { /* not deployed yet */ }
}
function appUrl_() {
  const saved = PropertiesService.getScriptProperties().getProperty("APP_URL");
  if (saved) return saved;
  try { const url = ScriptApp.getService().getUrl(); if (url && /\/exec$/.test(url)) return url; } catch (e) { /* not deployed */ }
  return "";
}

// ---------- Menu in the Google Sheet ----------
function onOpen() {
  SpreadsheetApp.getUi().createMenu("Prospects")
    .addItem("Turn on daily emails", "menuTurnOn")
    .addItem("Turn off daily emails", "menuTurnOff")
    .addItem("Send due emails now", "menuSendNow")
    .addItem("Send a test email to both addresses", "menuTest")
    .addItem("Send a test welcome email to me", "menuTestWelcome")
    .addToUi();
}
function menuTurnOn() {
  turnOnEmails_();
  SpreadsheetApp.getUi().alert("Daily emails are on. Every morning around " + EMAIL_HOUR + " am, texts that are due are emailed to " +
    allowedRecipients_().join(" and ") + ".\n\nNew prospects' Day 1 texts are emailed as soon as they're added.");
}
function menuTurnOff() {
  turnOffEmails_();
  SpreadsheetApp.getUi().alert("Daily emails are off. Turn them on again from this menu.");
}
function menuSendNow() {
  const r = sendDueEmails_(""), n = r.sent;
  SpreadsheetApp.getUi().alert((n ? "Sent " + n + " email" + (n === 1 ? "" : "s") + "." : "Nothing is due that hasn't been emailed already.") +
    (r.errors.length ? "\n\nProblems:\n" + r.errors.join("\n") : ""));
}
function menuTest() {
  const r = sendTestEmail();
  SpreadsheetApp.getUi().alert("A test email (with a made-up prospect) was sent to " + r.to.join(" and ") + ". Check both inboxes (and Spam)." +
    (appUrl_() ? "" : "\n\nOpen the web app link once so the real emails can include the Mark as sent button."));
}

function menuTestWelcome() {
  const me = testWelcomeEmail();
  SpreadsheetApp.getUi().alert("A test welcome email (to \"Chris\", with the attachments) was sent to " + me + ". Check your inbox.");
}

// ---------- Who can use it ----------
/** The signed-in person's email, if they're the owner, in NOTIFY_EMAILS or listed in the Staff tab. */
function requireStaff_() {
  const email = String(Session.getActiveUser().getEmail() || "").trim().toLowerCase();
  if (!email) throw new Error("Not signed in.");
  if (ownerEmails_().indexOf(email) >= 0) return email;
  if (NOTIFY_EMAILS.some(function (x) { return String(x).toLowerCase() === email; })) return email;
  if (staffList_().some(function (p) { return p.email === email; })) return email;
  throw new Error("No access.");
}

function ownerEmails_() {
  const out = [];
  try { out.push(Session.getEffectiveUser().getEmail()); } catch (e) { /* not available */ }
  try { const o = SpreadsheetApp.getActiveSpreadsheet().getOwner(); if (o) out.push(o.getEmail()); } catch (e) { /* not available */ }
  return out.map(function (x) { return String(x || "").trim().toLowerCase(); }).filter(String);
}

function staffSheet_(ss) {
  const found = ss.getSheets().filter(function (sh) { return sh.getName().trim().toLowerCase() === STAFF.name.toLowerCase(); })[0];
  return found || tab_(ss, STAFF);
}

/** Everyone in the Staff tab: the email in column A and the name in the Name column. */
function staffList_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("This script isn't attached to a spreadsheet.");
  const sheet = staffSheet_(ss);
  const last = sheet.getLastRow(), width = Math.max(1, sheet.getLastColumn());
  if (!last) return [];
  const all = sheet.getRange(1, 1, last, width).getDisplayValues();
  const nameCol = all[0].map(function (h) { return String(h).trim().toLowerCase(); }).indexOf("name");
  const out = [];
  for (let i = 0; i < last; i++) {
    const name = nameCol >= 0 ? String(all[i][nameCol] || "").trim() : "";
    String(all[i][0] || "").replace(/[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, function (m) {
      out.push({ email: m.toLowerCase(), name: name }); return m;
    });
  }
  return out;
}

/** The sender's first name: from the Staff tab's Name column, else from the email. */
function staffName_(email) {
  email = String(email || "").toLowerCase();
  let p = null;
  try { p = staffList_().filter(function (x) { return x.email === email && x.name; })[0]; } catch (e) { /* no sheet */ }
  if (p) return p.name.split(/\s+/)[0];
  const local = email.split("@")[0].split(/[._-]/)[0];
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : "";
}

/** Run from the Apps Script editor to see what the script reads. Nothing is changed. */
function checkSetup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) { console.log("PROBLEM: this script is not attached to a spreadsheet. Open Apps Script from the sheet (Extensions → Apps Script)."); return; }
  console.log("Attached to spreadsheet: " + ss.getName() + " — " + ss.getUrl());
  console.log("Time zone: " + ss.getSpreadsheetTimeZone());
  console.log("Always allowed (owner / NOTIFY_EMAILS): " + ownerEmails_().concat(NOTIFY_EMAILS).join(", "));
  console.log("Staff tab: " + (staffList_().map(function (p) { return p.email + (p.name ? " (" + p.name + ")" : ""); }).join(", ") || "(none)"));
  console.log("Emails go to: " + (allowedRecipients_().join(", ") || "NOBODY — NOTIFY_EMAILS must be in your domain"));
  console.log("Daily emails: " + (emailsOn_() ? "on" : "off") + ". Web app address: " + (appUrl_() || "(open the web app once)"));
}

// ---------- Messages and referral sources tabs ----------
/** The five steps with their wording from the Messages tab (filled in with the defaults the first time). */
function messages_(ss) {
  let sheet = ss.getSheetByName(MESSAGES.name);
  if (!sheet) {
    sheet = tab_(ss, MESSAGES);
    sheet.getRange(2, 1, STEPS.length, 3).setNumberFormat("@")
      .setValues(STEPS.map(function (s) { return [s.label, String(s.offset), s.text]; }));
    sheet.getRange(2, 3, STEPS.length, 1).setWrap(true);
    sheet.setColumnWidth(3, 700);
    sheet.getRange(STEPS.length + 3, 1).setValue("Change the wording in the Message column. Placeholders: {first} prospect's first name, " +
      "{careFor} who the care is for, {source} referral source, {sender} the sender's first name. The days can't be changed here.");
  }
  const rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues() : [];
  return STEPS.map(function (s) {
    const r = rows.filter(function (x) { return String(x[0]).trim().toLowerCase() === s.label.toLowerCase(); })[0];
    const text = r && String(r[2] || "").trim() ? String(r[2]).trim() : s.text;
    return { label: s.label, offset: s.offset, text: text };
  });
}

function sources_(ss) {
  let sheet = ss.getSheetByName(SOURCES.name);
  if (!sheet) {
    sheet = tab_(ss, SOURCES);
    sheet.getRange(2, 1, DEFAULT_SOURCES.length, 1).setValues(DEFAULT_SOURCES.map(function (s) { return [s]; }));
  }
  const vals = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getDisplayValues() : [];
  return vals.map(function (v) { return String(v[0]).trim(); }).filter(String);
}

function fill_(tpl, p) {
  const v = { first: p.first, careFor: p.careFor || "your loved one", source: p.source, sender: p.sender };
  return String(tpl || "").replace(/\{(first|careFor|source|sender)\}/g, function (_, k) { return String(v[k] || "").trim(); });
}

// ---------- Audit log ----------
function audit_(ss, user, action, prospect, id, details) {
  tab_(ss, AUDIT).appendRow([new Date(), user, clean_(action), clean_(prospect), clean_(id), clean_(details)]);
}

const LABELS = {
  first: "First name", last: "Last name", email: "Email", source: "Referral source", careFor: "Care for",
  sender: "Sender's first name", start: "First contact", notes: "Notes"
};
function changes_(a, b) {
  const out = [];
  Object.keys(LABELS).forEach(function (k) {
    const x = String(a[k] || ""), y = String(b[k] || "");
    if (x !== y) out.push(LABELS[k] + ": " + (x || "—") + " → " + (y || "—"));
  });
  return out.join("; ") || "No changes";
}

// ---------- Reading the Prospects tab ----------
function readProspects_(ss) {
  renameColumn_(ss, PROSPECTS.name, "Texts signed as", "Sender's first name");
  const sheet = tab_(ss, PROSPECTS);
  const tz = ss.getSpreadsheetTimeZone();
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const lastRow = sheet.getLastRow();
  const rows = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, headers.length).getValues() : [];
  const byId = {};
  const list = rows.map(function (row, i) {
    const rec = PROSPECTS.fromCells(rowCells_(headers, row, tz));
    if (rec.id) byId[rec.id] = { index: i, rec: rec };
    return rec;
  });
  return { sheet: sheet, tz: tz, headers: headers, rows: rows, list: list, byId: byId };
}

/** Runs by itself when you edit the Prospects tab by hand: stamps "Updated" and gives new rows an ID. */
function onEdit(e) {
  const sheet = e.range.getSheet();
  if (sheet.getName() !== PROSPECTS.name || e.range.getLastRow() < 2) return;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const upd = headers.indexOf("Updated") + 1, idCol = headers.indexOf(PROSPECTS.id) + 1;
  if (!upd || (e.range.getColumn() === upd && e.range.getNumColumns() === 1)) return;
  const first = Math.max(2, e.range.getRow()), n = e.range.getLastRow() - first + 1;
  const now = new Date().toISOString();
  const ids = idCol ? sheet.getRange(first, idCol, n, 1).getValues() : null;
  for (let i = 0; i < n; i++) {
    const row = first + i;
    const values = sheet.getRange(row, 1, 1, headers.length).getValues()[0];
    if (values.every(function (v) { return v === ""; })) continue;
    sheet.getRange(row, upd).setNumberFormat("@").setValue(now);
    if (ids && !ids[i][0]) sheet.getRange(row, idCol).setNumberFormat("@").setValue("p-" + Utilities.getUuid().slice(0, 12));
  }
}

// ---------- helpers ----------
const displayName_ = function (r) { return (String(r.first || "") + " " + String(r.last || "")).trim() || "(no name)"; };
function todayIn_(tz) { return Utilities.formatDate(new Date(), tz, "yyyy-MM-dd"); }

function addDays_(s, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  if (!m) return "";
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n)).toISOString().slice(0, 10);
}

function niceDate_(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  if (!m) return s || "—";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()] + " " +
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1] + " " + (+m[3]);
}

function tab_(ss, spec) {
  let sheet = ss.getSheetByName(spec.name);
  if (!sheet) {
    sheet = ss.insertSheet(spec.name);
    sheet.getRange(1, 1, 1, spec.headers.length).setValues([spec.headers]).setFontWeight("bold");
    sheet.setFrozenRows(1);
    return sheet;
  }
  const have = sheet.getLastColumn() ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String) : [];
  const missing = spec.headers.filter(function (h) { return have.indexOf(h) < 0; });
  if (missing.length) sheet.getRange(1, have.length + 1, 1, missing.length).setValues([missing]).setFontWeight("bold");
  return sheet;
}

// A column renamed in a newer version keeps its data: the old header is renamed in place.
function renameColumn_(ss, tabName, from, to) {
  const sheet = ss.getSheetByName(tabName);
  if (!sheet || !sheet.getLastColumn()) return;
  const have = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const i = have.indexOf(from);
  if (i >= 0 && have.indexOf(to) < 0) sheet.getRange(1, i + 1).setValue(to);
}

function rowCells_(headers, row, tz) {
  const c = {};
  headers.forEach(function (h, j) { c[h] = cellText_(row[j], h, tz); });
  return c;
}

function cellText_(v, header, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, DATE_HEADERS.indexOf(header) >= 0 ? "yyyy-MM-dd" : "yyyy-MM-dd'T'HH:mm:ss");
  if (v === true) return "Yes";
  if (v === false) return "";
  let s = String(v == null ? "" : v).trim();
  if (/^'[=+\-@]/.test(s)) s = s.slice(1);
  if (DATE_HEADERS.indexOf(header) >= 0) s = normDate_(s);
  return s;
}

function normDate_(s) {
  if (!s || /^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if (!m) return s;
  const y = m[3].length === 2 ? "20" + m[3] : m[3];
  return y + "-" + ("0" + m[1]).slice(-2) + "-" + ("0" + m[2]).slice(-2);
}

function escapeHtml_(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
}

function yes_(v) { return /^(yes|y|true|x|✓)$/i.test(String(v || "").trim()); }

// Plain text only, at most 2000 characters, and never read as a formula.
function clean_(v, header) {
  let s = String(v == null ? "" : v).slice(0, 2000);
  if (header && DATE_HEADERS.indexOf(header) >= 0 && s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) s = "";
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}
