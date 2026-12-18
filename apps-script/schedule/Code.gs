/**
 * Shift Schedule, hosted by Google (Apps Script web app inside your Google Workspace).
 *
 * Shows the WellSky scheduling export by week and by day in Mountain Time, with each shift's
 * client, caregiver, pay rate and bill rate, and billing totals by client.
 *
 * Only people signed in with a Google account in ALLOWED_DOMAIN can open it: anyone else
 * (or anyone not signed in) is turned away. The schedule is kept in the "Shifts" tab of the Google Sheet this script
 * is attached to; loading a new export on the page replaces it. Nothing leaves your Google
 * Workspace.
 *
 * Files in this Apps Script project: Code.gs (this file) and Index.html (the page).
 * Deploy as a web app with Execute as: Me, Who has access: Anyone within seniorcareboulder.com.
 * Setup: apps-script/README.md ("Shift schedule (Google-hosted)").
 */

// Anyone signed in with an email at this domain can open the page.
const ALLOWED_DOMAIN = "seniorcareboulder.com";

const SHIFTS_TAB = "Shifts";
const MAX_ROWS = 50000;

// ---------- The page ----------
function doGet() {
  const email = currentEmail_();
  if (!allowed_(email)) {
    const who = email
      ? "<p>You're signed in as <b>" + escapeHtml_(email) + "</b>, which doesn't have access.</p>"
      : "<p>Google didn't say which account you're signed in with. Sign in with the right Google account, then reload.</p>";
    return HtmlService.createHtmlOutput(
      '<div style="font:16px/1.5 system-ui,sans-serif;max-width:520px;margin:48px auto;padding:0 16px">' +
      '<h1 style="font-size:1.25rem">Shift Schedule</h1><p>You don\'t have access to this page.</p>' + who + "</div>")
      .setTitle("Shift Schedule")
      .addMetaTag("viewport", "width=device-width, initial-scale=1");
  }
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle("Shift Schedule")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

// ---------- Called by the page ----------

/** The saved schedule: { fileName, savedAt, rows } (rows[0] is the header row), or null. */
function getSchedule() {
  requireAllowed_();
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHIFTS_TAB);
  if (!sh || sh.getLastRow() < 2) return null;
  const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const values = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  // Dates typed or imported into the sheet come back as the wall-clock time that was in the
  // cell (the file's UTC time), so the page can convert them to Mountain Time.
  const rows = values.map(function (row) {
    return row.map(function (v) {
      if (v instanceof Date) return Utilities.formatDate(v, tz, "yyyy-MM-dd HH:mm:ss");
      return v === "" ? null : v;
    });
  });
  const props = PropertiesService.getScriptProperties();
  return { fileName: props.getProperty("fileName") || SHIFTS_TAB + " tab", savedAt: props.getProperty("savedAt") || "", rows: rows };
}

/** Replaces the Shifts tab with a newly loaded export. */
function saveSchedule(fileName, rows) {
  requireAllowed_();
  if (!Array.isArray(rows) || rows.length < 2) throw new Error("The file has no rows.");
  if (rows.length > MAX_ROWS) throw new Error("The file is too big (over " + MAX_ROWS + " rows).");
  const head = rows[0].map(function (c) { return String(c == null ? "" : c).trim().toUpperCase(); });
  if (head.indexOf("CLOCK_IN_DATE") < 0) throw new Error("Couldn't find the CLOCK_IN_DATE column.");
  const width = head.length;
  const clean = rows.map(function (row) {
    const out = [];
    for (let i = 0; i < width; i++) {
      const v = row && row[i];
      out.push(v == null ? "" : typeof v === "number" ? v : String(v).slice(0, 500));
    }
    return out;
  });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SHIFTS_TAB) || ss.insertSheet(SHIFTS_TAB);
    sh.clear();
    const range = sh.getRange(1, 1, clean.length, width);
    // Stored as plain text (numbers stay numbers) so Sheets doesn't turn the UTC times into
    // dates in the sheet's own time zone.
    range.setNumberFormat("@");
    range.setValues(clean.map(function (r) { return r.map(function (v) { return typeof v === "number" ? String(v) : v; }); }));
    sh.setFrozenRows(1);
    const props = PropertiesService.getScriptProperties();
    props.setProperty("fileName", String(fileName || "").slice(0, 200));
    props.setProperty("savedAt", new Date().toISOString());
  } finally {
    lock.releaseLock();
  }
  return { ok: true, savedAt: new Date().toISOString() };
}

// ---------- Helpers ----------
function currentEmail_() {
  return String(Session.getActiveUser().getEmail() || "").trim().toLowerCase();
}
function allowed_(email) {
  return /^[^@\s]+@[^@\s]+$/.test(email) && email.split("@")[1] === ALLOWED_DOMAIN;
}
function requireAllowed_() {
  if (!allowed_(currentEmail_())) throw new Error("No access.");
}
function escapeHtml_(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
}
