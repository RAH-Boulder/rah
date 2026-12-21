/**
 * Google Sheet sync for the Caregiver Compliance page (docs/caregivers).
 *
 * The page sends its caregiver list here; this script keeps the newest copy of each
 * caregiver in the "Caregivers" tab and sends everything back, so every computer shows the
 * same list. You can also edit or add rows in the sheet; "Updated" is filled in for you and
 * the change shows on the page the next time it's opened.
 *
 * Setup: see apps-script/README.md ("Caregiver compliance sheet").
 *
 * Safety: nothing is read or written unless the request carries the passcode stored in
 * this script's properties (Project Settings > Script properties > PASSCODE). Wrong
 * passcodes are slowed down, but the right one always works, so nobody can lock you out.
 * Use at least 12 characters; the page shows a warning if the passcode is shorter.
 *
 * Annual training emails: once turned on (Caregivers menu > Turn on daily training
 * emails), every morning each active caregiver with an email gets TRAINING_EMAIL from your
 * Google account 30 days before their training is due, then once a week, then the day before
 * it's due. No emails after the due date. Marking training completed moves the due date on,
 * which stops these and starts the next round 30 days before the new date.
 *
 * Training site: once connected (Caregivers menu), completions from the training site are
 * marked here automatically every hour. See "Training site completions" below.
 */

// Bump when the page needs something new from this script; the page warns if it's older.
const SCRIPT_VERSION = 3;

const CAREGIVERS = {
  name: "Caregivers",
  id: "Caregiver ID",
  headers: ["First name", "Last name", "Hire date", "License expires", "Insurance expires", "Training due",
    "Last training", "Notes", "Inactive", "Deleted", "Caregiver ID", "Updated", "Email",
    "Reminder sent for", "Reminder sent on", "First email sent"],
  toCells: function (r) {
    if (r.removed) return { "Caregiver ID": r.id, "Deleted": "Yes", "Updated": r.updated };
    const cells = {
      "First name": r.first, "Last name": r.last, "Hire date": r.hireDate, "License expires": r.licenseExp,
      "Insurance expires": r.insuranceExp, "Training due": r.trainingDue, "Last training": r.lastTraining,
      "Notes": r.notes, "Inactive": r.inactive ? "Yes" : "", "Deleted": "", "Caregiver ID": r.id, "Updated": r.updated
    };
    // An older copy of the page doesn't know about emails; never let it blank one out.
    if (typeof r.email === "string") cells["Email"] = r.email;
    // "Reminder sent for/on" are only ever written by the training emails below.
    return cells;
  },
  fromCells: function (c) {
    return {
      id: c["Caregiver ID"], first: c["First name"], last: c["Last name"], hireDate: c["Hire date"],
      licenseExp: c["License expires"], insuranceExp: c["Insurance expires"], trainingDue: c["Training due"],
      lastTraining: c["Last training"], notes: c["Notes"], inactive: yes(c["Inactive"]),
      removed: yes(c["Deleted"]), updated: c["Updated"], email: c["Email"],
      reminderFor: c["Reminder sent for"], reminderOn: c["Reminder sent on"], firstEmailOn: c["First email sent"]
    };
  }
};

const DATE_HEADERS = ["Hire date", "License expires", "Insurance expires", "Training due", "Last training",
  "Reminder sent for", "Reminder sent on", "First email sent"];

// ---------- Annual training email ----------
const REMINDER_DAYS = 30;            // first email this many days before the due date
const REMINDER_EVERY = 7;            // then every this many days, plus the day before

/** Should this caregiver get the training email today? (dates are "yyyy-MM-dd") */
function emailDueToday(c, today) {
  if (c.removed || c.inactive || !/^\d{4}-\d{2}-\d{2}$/.test(c.trainingDue)) return false;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email || "").trim())) return false;
  // Training already done for this due date (completed within 60 days before it, or later)?
  if (/^\d{4}-\d{2}-\d{2}$/.test(c.lastTraining) && dayDiff(c.lastTraining, c.trainingDue) <= 60) return false;
  const left = dayDiff(today, c.trainingDue);
  if (left < 1 || left > REMINDER_DAYS) return false;            // not yet, or due date reached
  if (c.reminderFor !== c.trainingDue || !c.reminderOn) return true; // first email for this due date
  if (c.reminderOn === today) return false;                       // already sent today
  return left === 1 || dayDiff(c.reminderOn, today) >= REMINDER_EVERY; // day before, or weekly
}
function dayDiff(a, b) { // b - a in days
  const p = function (s) { const x = s.split("-").map(Number); return Date.UTC(x[0], x[1] - 1, x[2]); };
  return Math.round((p(b) - p(a)) / 864e5);
}
const SIGN_OFF_NAME = "Shana";
const TRAINING_LINK = "https://rah-boulder.github.io/rah/carer-training/";
// First email (30 days before the due date).
const TRAINING_SUBJECT = "Your Annual Caregiver Training is due {DUE DATE}";
// {NAME} = first name, {DUE DATE} = e.g. January 11, 2027, {DAY} = e.g. Monday, January 11,
// {THIS} = "this " when the due date is within the next 6 days, [text](link) = a link.
const TRAINING_EMAIL = [
  "Dear {NAME},",
  "",
  "We're reaching out because our records show that it's time for you to complete your Annual Caregiver Training. Please complete it by {DUE DATE}.",
  "",
  "This training is mandatory and required by state regulations to continue working at the company.",
  "",
  "[Please click here to complete your annual caregiver training](" + TRAINING_LINK + ")",
  "",
  "The training only takes 1.5 hours, and you'll be paid for it.",
  "",
  "It only takes 3 simple steps:",
  "1. Watch the training video.",
  "2. Pass the quiz with a score of 80% or higher.",
  "3. Sign the online acknowledgement form.",
  "",
  "If you need help accessing or completing the training, please reach out—we're happy to help. Thank you for taking care of this and for the care you bring to our clients!",
  "",
  "Best,",
  SIGN_OFF_NAME
].join("\n");

// Every email after the first (once a week, and the day before).
const REMINDER_SUBJECT = "REMINDER: Mandatory Right at Home Training Due {DAY}";
const REMINDER_EMAIL = [
  "Hello {NAME},",
  "",
  "We're reaching out because our records show you haven't yet completed your Annual Caregiver Training. Please complete it by {THIS}{DAY}, {YEAR}.",
  "",
  "This training is mandatory and required by state regulations to continue working at the company.",
  "",
  "[Please click here to complete your annual caregiver training](" + TRAINING_LINK + ")",
  "",
  "The training only takes 1.5 hours, and you'll be paid for it.",
  "",
  "It only takes 3 simple steps:",
  "1. Watch the training video.",
  "2. Pass the quiz with a score of 80% or higher.",
  "3. Sign the online acknowledgement form.",
  "",
  "If you need help accessing or completing the training, please reach out—we're happy to help. Thank you for taking care of this and for the care you bring to our clients!",
  "",
  "Best,",
  SIGN_OFF_NAME
].join("\n");

function onOpen() {
  SpreadsheetApp.getUi().createMenu("Caregivers")
    .addItem("Fill in emails from the Emails tab", "fillEmailsFromTab")
    .addItem("Send me test training emails", "sendTestTrainingEmail")
    .addSeparator()
    .addItem("Turn on daily training emails", "turnOnDailyEmails")
    .addItem("Turn off daily training emails", "turnOffDailyEmails")
    .addSeparator()
    .addItem("Connect the training site (auto-complete training)", "connectTrainingSite")
    .addItem("Check the training site now", "checkTrainingSiteNow")
    .addItem("Disconnect the training site", "disconnectTrainingSite")
    .addToUi();
}

/** Runs every morning once turned on. Emails each caregiver once per training due date. */
function sendTrainingEmails() {
  try { checkTrainingCompletions(); } catch (err) { console.error(err); } // never email someone who just finished
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const tz = ss.getSpreadsheetTimeZone();
    const sheet = tab(ss, CAREGIVERS);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];
    const rows = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    const col = function (h) { return headers.indexOf(h) + 1; };
    const today = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
    const sent = [];
    rows.forEach(function (row, i) {
      const c = CAREGIVERS.fromCells(rowCells(headers, row, tz));
      if (!emailDueToday(c, today)) return;
      const email = String(c.email).trim();
      if (MailApp.getRemainingDailyQuota() < 1) return;
      const reminder = c.reminderFor === c.trainingDue && !!c.reminderOn; // not the first email
      sendTrainingEmail(email, c.first, c.trainingDue, reminder, today);
      sheet.getRange(i + 2, col("Reminder sent for")).setNumberFormat("@").setValue(c.trainingDue);
      sheet.getRange(i + 2, col("Reminder sent on")).setNumberFormat("@").setValue(today);
      if (!reminder) sheet.getRange(i + 2, col("First email sent")).setNumberFormat("@").setValue(today);
      sent.push(c.first + " " + c.last);
    });
    return sent;
  } finally {
    lock.releaseLock();
  }
}

function sendTrainingEmail(to, firstName, due, reminder, today) {
  const [y, m, d] = due.split("-").map(Number);
  const at = new Date(Date.UTC(y, m - 1, d, 12));
  const left = today ? dayDiff(today, due) : 99;
  const parts = {
    NAME: String(firstName || "").trim(),
    "DUE DATE": Utilities.formatDate(at, "GMT", "MMMM d, yyyy"),
    DAY: Utilities.formatDate(at, "GMT", "EEEE, MMMM d"),
    YEAR: String(y),
    THIS: left >= 0 && left <= 6 ? "this " : ""
  };
  const fill = function (t) { return t.replace(/\{(NAME|DUE DATE|DAY|YEAR|THIS)\}/g, function (_, k) { return parts[k]; }); };
  const subject = reminder ? REMINDER_SUBJECT : TRAINING_SUBJECT;
  const text = fill(reminder ? REMINDER_EMAIL : TRAINING_EMAIL);
  const html = text.split("\n").map(function (line) {
    return htmlEsc(line).replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  }).join("<br>");
  MailApp.sendEmail({
    to: to, subject: fill(subject), name: SIGN_OFF_NAME,
    body: text.replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, "$1: $2"),
    htmlBody: '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">' + html + "</div>"
  });
}

function sendTestTrainingEmail() {
  // Uses the caregiver whose training is due soonest, so the test looks exactly like theirs,
  // but it goes only to you.
  const me = Session.getEffectiveUser().getEmail();
  const ss = SpreadsheetApp.getActiveSpreadsheet(), tz = ss.getSpreadsheetTimeZone();
  const sheet = tab(ss, CAREGIVERS);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const today = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  const list = sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues()
    .map(function (row) { return CAREGIVERS.fromCells(rowCells(headers, row, tz)); })
    .filter(function (c) { return !c.removed && !c.inactive && c.first && /^\d{4}-\d{2}-\d{2}$/.test(c.trainingDue) && c.trainingDue >= today; })
    .sort(function (a, b) { return a.trainingDue < b.trainingDue ? -1 : 1; });
  const c = list[0] || { first: "Abigail", trainingDue: Utilities.formatDate(new Date(Date.now() + 30 * 864e5), tz, "yyyy-MM-dd") };
  sendTrainingEmail(me, c.first, c.trainingDue, false, today);
  sendTrainingEmail(me, c.first, c.trainingDue, true, today);
  SpreadsheetApp.getUi().alert("Two test emails were sent to " + me + ", written as if to " + c.first +
    (c.last ? " " + c.last : "") + ": the first email, and the REMINDER that follows each week and the day before." +
    " Caregivers each get them with their own first name and due date.");
}

function turnOnDailyEmails() {
  const ui = SpreadsheetApp.getUi();
  const due = whoWouldBeEmailed();
  const ok = ui.alert("Turn on daily training emails?",
    "Caregivers get the training email 30 days before it's due, then once a week, then the day before." +
    (due.length ? "\n\nRight now that sends to: " + due.join(", ") + "." : "\n\nNobody is due right now."),
    ui.ButtonSet.OK_CANCEL);
  if (ok !== ui.Button.OK) return;
  turnOffDailyEmails(true);
  ScriptApp.newTrigger("sendTrainingEmails").timeBased().everyDays(1).atHour(8).create();
  const sent = sendTrainingEmails();
  ui.alert("Daily training emails are on (around 8–9 am)." + (sent.length ? "\n\nSent just now to: " + sent.join(", ") + "." : ""));
}

function turnOffDailyEmails(quiet) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "sendTrainingEmails") ScriptApp.deleteTrigger(t);
  });
  if (quiet !== true) SpreadsheetApp.getUi().alert("Daily training emails are off.");
}

// ---------- Training site completions ----------
// The training site (docs/carer-training) adds a row to its own "Completions" sheet each time a
// caregiver signs. Once connected, this checks that sheet every hour and marks the matching
// caregiver's training completed (Last training = the day they finished; Training due moves 11
// months on from the old due date, to a weekday), exactly like clicking Mark completed. Each
// completion is listed in the "Training site" tab with what happened.
const LOG_TAB = "Training site";
const LOG_HEADERS = ["Checked", "First name", "Last name", "Completed on", "Result", "Record ID"];

function connectTrainingSite() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt("Connect the training site",
    "Open the Google Sheet that has the training site's Completions tab, copy its address from the browser's address bar, and paste it here.",
    ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const m = res.getResponseText().match(/\/d\/([\w-]{20,})/) || res.getResponseText().trim().match(/^([\w-]{20,})$/);
  if (!m) { ui.alert("That doesn't look like a Google Sheet address. It should start with https://docs.google.com/spreadsheets/d/"); return; }
  let tabOk = false;
  try { tabOk = !!SpreadsheetApp.openById(m[1]).getSheetByName("Completions"); }
  catch (err) { ui.alert("Couldn't open that sheet. Make sure it's the right address and that you can open it with this Google account."); return; }
  if (!tabOk) { ui.alert('That sheet has no "Completions" tab. Check that it\'s the sheet the training site saves to.'); return; }
  const props = PropertiesService.getScriptProperties();
  props.setProperty("COMPLETIONS_ID", m[1]);
  if (!props.getProperty("COMPLETIONS_SINCE")) props.setProperty("COMPLETIONS_SINCE", new Date().toISOString());
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "checkTrainingCompletions") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("checkTrainingCompletions").timeBased().everyHours(1).create();
  ui.alert("Connected. From now on, when a caregiver finishes the training site, they're marked completed here within an hour, and their reminder emails stop.\n\nTraining finished before today isn't changed. Mark those on the website as usual.");
}

function disconnectTrainingSite() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "checkTrainingCompletions") ScriptApp.deleteTrigger(t);
  });
  PropertiesService.getScriptProperties().deleteProperty("COMPLETIONS_ID");
  SpreadsheetApp.getUi().alert("The training site is disconnected. Mark training completed on the website by hand.");
}

function checkTrainingSiteNow() {
  const ui = SpreadsheetApp.getUi();
  if (!PropertiesService.getScriptProperties().getProperty("COMPLETIONS_ID")) { ui.alert("Connect the training site first."); return; }
  const done = checkTrainingCompletions();
  ui.alert(done.length ? "New completions:\n\n" + done.join("\n") : "No new completions since the last check.");
}

/** Runs every hour once connected. Returns one line per new completion. */
function checkTrainingCompletions() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty("COMPLETIONS_ID");
  if (!id) return [];
  const since = new Date(props.getProperty("COMPLETIONS_SINCE") || 0);
  const src = SpreadsheetApp.openById(id).getSheetByName("Completions");
  if (!src || src.getLastRow() < 2) return [];
  const comp = src.getDataRange().getValues();
  const ch = comp[0].map(String);
  const at = function (h) { return ch.indexOf(h); };

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), tz = ss.getSpreadsheetTimeZone();
    let log = ss.getSheetByName(LOG_TAB);
    if (!log) {
      log = ss.insertSheet(LOG_TAB);
      log.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS]).setFontWeight("bold");
      log.setFrozenRows(1);
    }
    const seen = {};
    if (log.getLastRow() > 1) log.getRange(2, 6, log.getLastRow() - 1, 1).getValues().forEach(function (r) { seen[String(r[0])] = true; });

    const sheet = tab(ss, CAREGIVERS);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    const col = function (h) { return headers.indexOf(h) + 1; };
    const rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues() : [];
    const people = rows.map(function (row) { return CAREGIVERS.fromCells(rowCells(headers, row, tz)); });

    const out = [], logRows = [];
    comp.slice(1).forEach(function (r, i) {
      const received = r[at("Received")];
      if (!(received instanceof Date) || received < since) return;
      const first = String(r[at("First name")] || "").trim(), last = String(r[at("Last name")] || "").trim();
      const recId = String(r[at("Record ID")] || "") || "row-" + (i + 2) + "-" + received.getTime();
      if (!first || seen[recId]) return;
      seen[recId] = true;
      const done = Utilities.formatDate(received, tz, "yyyy-MM-dd");
      const matches = [];
      people.forEach(function (c, j) { if (!c.removed && nameKey(c.first, c.last) === nameKey(first, last)) matches.push(j); });
      let result;
      if (!matches.length) result = "Not marked: no caregiver with this name on the Caregivers tab. Mark it on the website.";
      else if (matches.length > 1) result = "Not marked: more than one caregiver has this name. Mark it on the website.";
      else {
        const j = matches[0], c = people[j];
        const isDate = function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x || ""); };
        if (isDate(c.lastTraining) && dayDiff(c.lastTraining, done) < 180) {
          result = "Already marked completed on " + c.lastTraining + ". Nothing changed.";
        } else {
          const next = nextTrainingDate(isDate(c.trainingDue) ? c.trainingDue : done);
          sheet.getRange(j + 2, col("Last training")).setNumberFormat("@").setValue(done);
          sheet.getRange(j + 2, col("Training due")).setNumberFormat("@").setValue(next);
          sheet.getRange(j + 2, col("Updated")).setNumberFormat("@").setValue(new Date().toISOString());
          c.lastTraining = done; c.trainingDue = next;
          result = "Marked completed. Next training due " + next + ".";
        }
      }
      logRows.push([new Date(), first, last, done, result, recId]);
      out.push(first + " " + last + ": " + result);
    });
    if (logRows.length) {
      log.getRange(log.getLastRow() + 1, 1, logRows.length, LOG_HEADERS.length).setValues(logRows);
      log.getRange(log.getLastRow() - logRows.length + 1, 6, logRows.length, 1).setNumberFormat("@");
    }
    return out;
  } finally {
    lock.releaseLock();
  }
}

// Same rule as the website: 11 months on, Saturday -> Friday, Sunday -> Monday.
function nextTrainingDate(s) {
  const p = s.split("-").map(Number);
  const total = p[0] * 12 + (p[1] - 1) + 11, y = Math.floor(total / 12), m = total % 12;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const d = new Date(Date.UTC(y, m, Math.min(p[2], lastDay)));
  const w = d.getUTCDay();
  if (w === 6) d.setUTCDate(d.getUTCDate() - 1);
  if (w === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function whoWouldBeEmailed() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), tz = ss.getSpreadsheetTimeZone();
  const sheet = tab(ss, CAREGIVERS);
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  if (sheet.getLastRow() < 2) return [];
  const today = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues()
    .map(function (row) { return CAREGIVERS.fromCells(rowCells(headers, row, tz)); })
    .filter(function (c) { return emailDueToday(c, today); })
    .map(function (c) { return c.first + " " + c.last; });
}

/**
 * One-time helper: paste First Name / Last Name / Email into a tab named "Emails", then use
 * Caregivers > Fill in emails from the Emails tab. Matches by name (ignoring accents and "(HP)").
 */
function fillEmailsFromTab() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet(), tz = ss.getSpreadsheetTimeZone();
  const src = ss.getSheetByName("Emails");
  if (!src) { ui.alert('Make a tab named "Emails" with columns First Name, Last Name, Email, and paste your list into it.'); return; }
  const list = src.getDataRange().getValues().filter(function (r) { return /@/.test(String(r[2] || "")); });
  const byName = {};
  list.forEach(function (r) { byName[nameKey(r[0], r[1])] = { email: String(r[2]).trim(), used: false }; });
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let filled = 0;
  try {
    const sheet = tab(ss, CAREGIVERS);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    const lastRow = sheet.getLastRow();
    const rows = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, headers.length).getValues() : [];
    const now = new Date().toISOString();
    rows.forEach(function (row, i) {
      const c = CAREGIVERS.fromCells(rowCells(headers, row, tz));
      if (c.removed) return;
      const hit = byName[nameKey(c.first, c.last)];
      if (!hit) return;
      hit.used = true;
      if (String(c.email || "") === hit.email) return;
      sheet.getRange(i + 2, headers.indexOf("Email") + 1).setNumberFormat("@").setValue(clean(hit.email, "Email"));
      sheet.getRange(i + 2, headers.indexOf("Updated") + 1).setNumberFormat("@").setValue(now);
      filled++;
    });
  } finally {
    lock.releaseLock();
  }
  const missing = list.filter(function (r) { return !byName[nameKey(r[0], r[1])].used; }).map(function (r) { return r[0] + " " + r[1]; });
  ui.alert("Filled in " + filled + " email" + (filled === 1 ? "" : "s") + "." +
    (missing.length ? "\n\nNot on the Caregivers tab (add them on the page first): " + missing.join(", ") + "." : ""));
}

function nameKey(f, l) {
  return (String(f || "") + " " + String(l || "")).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\(.*?\)/g, " ").replace(/[^a-z]+/g, " ").trim();
}

function htmlEsc(s) {
  return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
}

function doPost(e) {
  let data;
  try { data = JSON.parse(e.postData.contents); } catch (err) { return reply({ ok: false, error: "bad request" }); }

  const passcode = String(PropertiesService.getScriptProperties().getProperty("PASSCODE") || "").trim();
  if (!passcode) return reply({ ok: false, error: "not set up" });
  if (!sameText(String(data.key || ""), passcode)) {
    // Slow down guessing without ever locking out the right passcode: each wrong try waits
    // 2 seconds, and 5 seconds once there have been more than 20 wrong tries in 15 minutes.
    const cache = CacheService.getScriptCache();
    const fails = Number(cache.get("bad-tries") || 0) + 1;
    cache.put("bad-tries", String(fails), 900);
    Utilities.sleep(fails > 20 ? 5000 : 2000);
    return reply({ ok: false, error: "passcode" });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const caregivers = merge(ss, CAREGIVERS, Array.isArray(data.caregivers) ? data.caregivers : []);
    return reply({ ok: true, now: new Date().toISOString(), weak: passcode.length < 12, script: SCRIPT_VERSION, caregivers: caregivers });
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message || err).slice(0, 200) });
  } finally {
    lock.releaseLock();
  }
}

// Visiting the web app URL in a browser just confirms it's running. It never shows data.
function doGet() {
  return ContentService.createTextOutput("The caregiver compliance sync is running.");
}

/** Keep the newest copy of each record (by "Updated"), then return every record in the tab. */
function merge(ss, spec, incoming) {
  const sheet = tab(ss, spec);
  const tz = ss.getSpreadsheetTimeZone();
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const width = headers.length;
  const lastRow = sheet.getLastRow();
  const rows = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, width).getValues() : [];

  const byId = {};
  const records = rows.map(function (row, i) {
    const rec = spec.fromCells(rowCells(headers, row, tz));
    if (rec.id) byId[rec.id] = { index: i, rec: rec };
    return rec;
  });

  const changed = {};
  const added = [];
  const seen = {};
  incoming.forEach(function (inc) {
    if (!inc || typeof inc.id !== "string" || !inc.id || inc.id.length > 80 || seen[inc.id]) return;
    seen[inc.id] = true;
    const found = byId[inc.id];
    if (found && !(String(inc.updated || "") > String(found.rec.updated || ""))) return; // sheet copy is as new or newer
    const cells = spec.toCells(inc);
    const row = found ? rows[found.index] : headers.map(function () { return ""; });
    headers.forEach(function (h, j) { if (h in cells) row[j] = clean(cells[h], h); });
    const rec = spec.fromCells(rowCells(headers, row, tz));
    if (found) { rows[found.index] = row; records[found.index] = rec; changed[found.index] = true; found.rec = rec; }
    else { added.push(row); records.push(rec); }
  });

  const deletedCol = headers.indexOf("Deleted");
  function write(range, values) {
    range.setNumberFormat("@").setValues(values);
  }
  Object.keys(changed).forEach(function (k) {
    const i = Number(k);
    const range = sheet.getRange(i + 2, 1, 1, width);
    write(range, [rows[i]]);
    if (deletedCol >= 0 && rows[i][deletedCol] === "Yes") range.setFontColor("#9aa0a6");
  });
  if (added.length) {
    write(sheet.getRange(lastRow + 1, 1, added.length, width), added);
    if (deletedCol >= 0) added.forEach(function (row, n) {
      if (row[deletedCol] === "Yes") sheet.getRange(lastRow + 1 + n, 1, 1, width).setFontColor("#9aa0a6");
    });
  }
  return records.filter(function (r) { return r.id; });
}

/**
 * Runs by itself when you edit the sheet by hand: stamps "Updated" so your edit wins
 * over older copies on computers, and gives new rows an ID.
 */
function onEdit(e) {
  const sheet = e.range.getSheet();
  if (sheet.getName() !== CAREGIVERS.name || e.range.getLastRow() < 2) return;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  const upd = headers.indexOf("Updated") + 1, idCol = headers.indexOf(CAREGIVERS.id) + 1;
  if (!upd || (e.range.getColumn() === upd && e.range.getNumColumns() === 1)) return;
  const first = Math.max(2, e.range.getRow()), n = e.range.getLastRow() - first + 1;
  const now = new Date().toISOString();
  const ids = idCol ? sheet.getRange(first, idCol, n, 1).getValues() : null;
  for (let i = 0; i < n; i++) {
    const row = first + i;
    const values = sheet.getRange(row, 1, 1, headers.length).getValues()[0];
    if (values.every(function (v) { return v === ""; })) continue; // row was cleared
    sheet.getRange(row, upd).setNumberFormat("@").setValue(now);
    if (ids && !ids[i][0]) sheet.getRange(row, idCol).setNumberFormat("@").setValue("c-" + Utilities.getUuid().slice(0, 12));
  }
}

// ---------- helpers ----------
// Compares every character, so the time taken doesn't hint at how much of a guess was right.
function sameText(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function tab(ss, spec) {
  let sheet = ss.getSheetByName(spec.name);
  if (!sheet) {
    sheet = ss.insertSheet(spec.name);
    sheet.getRange(1, 1, 1, spec.headers.length).setValues([spec.headers]).setFontWeight("bold");
    sheet.setFrozenRows(1);
    return sheet;
  }
  // Add any missing columns at the end, so you can reorder or add your own columns freely.
  const have = sheet.getLastColumn() ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String) : [];
  const missing = spec.headers.filter(function (h) { return have.indexOf(h) < 0; });
  if (missing.length) sheet.getRange(1, have.length + 1, 1, missing.length).setValues([missing]).setFontWeight("bold");
  return sheet;
}

function rowCells(headers, row, tz) {
  const c = {};
  headers.forEach(function (h, j) { c[h] = cellText(row[j], h, tz); });
  return c;
}

function cellText(v, header, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, DATE_HEADERS.indexOf(header) >= 0 ? "yyyy-MM-dd" : "yyyy-MM-dd'T'HH:mm:ss");
  if (v === true) return "Yes";
  if (v === false) return "";
  let s = String(v == null ? "" : v).trim();
  if (/^'[=+\-@]/.test(s)) s = s.slice(1); // undo the formula guard from clean()
  if (DATE_HEADERS.indexOf(header) >= 0) s = normDate(s);
  return s;
}

// Dates typed by hand, e.g. 11/8/2026, become 2026-11-08.
function normDate(s) {
  if (!s || /^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if (!m) return s;
  const y = m[3].length === 2 ? "20" + m[3] : m[3];
  return y + "-" + ("0" + m[1]).slice(-2) + "-" + ("0" + m[2]).slice(-2);
}

function yes(v) { return /^(yes|y|true|x|✓)$/i.test(String(v || "").trim()); }

// Plain text only, at most 2000 characters, and never read as a formula.
function clean(v, header) {
  let s = String(v == null ? "" : v).slice(0, 2000);
  if (DATE_HEADERS.indexOf(header) >= 0 && s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) s = "";
  if (header === "Email") s = s.trim().slice(0, 200);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
