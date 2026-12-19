/**
 * Shift Schedule, hosted by Google (Apps Script web app inside your Google Workspace).
 *
 * Shows the WellSky scheduling export by week and by day in Mountain Time, with each shift's
 * client, caregiver, pay rate and bill rate, and billing totals by client.
 *
 * Only people signed in with a Google account in ALLOWED_DOMAIN can open it: anyone else
 * (or anyone not signed in) is turned away. Only ADMIN_EMAILS see pay rates, bill rates and
 * amounts, and only they can load a new export: for everyone else those columns are removed
 * here, before the data is sent to their browser. The schedule is kept in the "Shifts" tab of the Google Sheet this script
 * is attached to; loading a new export on the page replaces it.
 *
 * Anyone with access can change a shift's start/end time and caregiver, delete a shift, or add
 * a new one. Changes are kept in
 * the "Edits" tab (with who and when), matched to the WellSky shift by client ID, original
 * caregiver and original clock-in time, so they stay in place when a newer export is loaded.
 * Anyone with access can also clock a caregiver in and out of a shift; those times go in the
 * "Clock" tab (with who clicked). Shifts for ON_CALL_CLIENTS pay ON_CALL_PAY_RATE per hour.
 * Caregiver notes per shift go in the "Notes" tab.
 * Miles and client expenses per shift go in the "Mileage" tab: both are billed to the client
 * and paid to the caregiver (miles at MILEAGE_RATE).
 * Nothing leaves your Google Workspace.
 *
 * Files in this Apps Script project: Code.gs (this file) and Index.html (the page).
 * Deploy as a web app with Execute as: Me, Who has access: Anyone within seniorcareboulder.com.
 * Setup: apps-script/README.md ("Shift schedule (Google-hosted)").
 */

// Anyone signed in with an email at this domain can open the page.
const ALLOWED_DOMAIN = "seniorcareboulder.com";

// The only accounts that see billing and caregiver pay, and can load a new export (lower case).
const ADMIN_EMAILS = ["shana@seniorcareboulder.com"];

// Columns only admins get: rates, amounts and payer.
const MONEY_COLUMNS = ["BILL_RATE_AMOUNT", "BILL_AMOUNT", "PAY_RATE_AMOUNT", "PAYER_NAME", "PAYER_TYPE_NAME",
  "BILL_RATE_TYPE", "PAY_RATE_TYPE"];

// Pay and bill settings, sent only to admins.
// ON_CALL_PAY_RATE: what a caregiver earns per scheduled hour on a shift for one of
// ON_CALL_CLIENTS, whoever is assigned to it.
const ON_CALL_CLIENTS = ["RAH On-Call"];
const ON_CALL_PAY_RATE = 40;
// Extra per hour for the hours that fall on Saturday or Sunday (Mountain Time).
const WEEKEND_PAY_EXTRA = 2;
const WEEKEND_BILL_EXTRA = 3;

// Mileage: billed to the client and paid to the caregiver on the shift, per mile.
const MILEAGE_RATE = 0.70;

// Travel between clients: when a caregiver's next shift (for a different client) starts this
// many minutes or less after the last one ends, they're paid for the drive at TRAVEL_PAY_RATE per
// hour (the agency pays it; clients aren't billed). The drive time is Google Maps' driving time
// between the two clients' addresses, saved in the "Travel times" tab (edit it there to change it).
const TRAVEL_PAY_RATE = 16.82;
const TRAVEL_MAX_GAP_MINUTES = 120;

// A clock-in this many minutes after the scheduled start shows as "Late".
const LATE_MINUTES = 10;

const SHIFTS_TAB = "Shifts";
const CLOCK_TAB = "Clock";
const EXTRAS_TAB = "Mileage";
const NOTES_TAB = "Notes";
const NOTES_HEADERS = ["Key", "Client", "Caregiver", "Scheduled start", "Caregiver notes", "Written by", "Written at"];
const CLIENTS_TAB = "Clients";
const CLIENT_HEADERS = ["Client ID", "First name", "Last name", "Address", "Address line 2", "City", "State", "Zip"];
const TRAVEL_TIMES_TAB = "Travel times";
const TRAVEL_TIME_HEADERS = ["Pair", "Client A", "Client B", "Minutes", "Miles", "Looked up at"];
const TRAVEL_TAB = "Travel";
const TRAVEL_HEADERS = ["Key", "Caregiver", "From client", "To client", "Date", "Minutes", "Deleted", "Edited by", "Edited at"];
const EXTRAS_HEADERS = ["Key", "Client", "Caregiver", "Scheduled start", "Miles", "Client expenses", "Expense note",
  "Entered by", "Entered at"];
const CLOCK_HEADERS = ["Key", "Client", "Caregiver", "Scheduled start", "Scheduled end", "Clock in", "Clock out",
  "Clocked in by", "Clocked out by", "Clock in entered at", "Clock out entered at"];
const EDITS_TAB = "Edits";
const EDIT_HEADERS = ["Key", "Client", "Original caregiver", "Original start (UTC)", "Original end (UTC)",
  "New caregiver", "New start (UTC)", "New end (UTC)", "Edited by", "Edited at",
  "New caregiver first name", "New caregiver last name", "Deleted", "Client first name", "Client last name",
  "Service"];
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

/**
 * The saved schedule: { isAdmin, fileName, savedAt, rows } (rows[0] is the header row; rows is
 * null when nothing is saved yet). Non-admins get the rows without the MONEY_COLUMNS.
 */
function getSchedule() {
  requireAllowed_();
  const isAdmin = isAdmin_();
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHIFTS_TAB);
  const settings = settings_(isAdmin);
  if (!sh || sh.getLastRow() < 2) return { isAdmin: isAdmin, settings: settings, rows: null, edits: [], clocks: [], extras: [], notes: [] };
  const travel = isAdmin ? { times: readTravelTimes_(), edits: readTravel_(), clients: readClients_().length } : null;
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
  if (!isAdmin) {
    const keep = rows[0].map(function (h, i) {
      return MONEY_COLUMNS.indexOf(String(h || "").trim().toUpperCase()) < 0 ? i : -1;
    }).filter(function (i) { return i >= 0; });
    for (let r = 0; r < rows.length; r++) rows[r] = keep.map(function (i) { return rows[r][i]; });
  }
  const props = PropertiesService.getScriptProperties();
  return { isAdmin: isAdmin, settings: settings, fileName: props.getProperty("fileName") || SHIFTS_TAB + " tab",
    savedAt: props.getProperty("savedAt") || "", rows: rows, edits: readEdits_(), clocks: readClocks_(), extras: readExtras_(), notes: readNotes_(), travel: travel };
}

/** Rates go only to admins; everyone gets the on-call client names and the late limit. */
function settings_(isAdmin) {
  const s = { onCallClients: ON_CALL_CLIENTS, lateMinutes: LATE_MINUTES };
  if (isAdmin) {
    s.onCallPayRate = ON_CALL_PAY_RATE;
    s.weekendPayExtra = WEEKEND_PAY_EXTRA;
    s.weekendBillExtra = WEEKEND_BILL_EXTRA;
    s.mileageRate = MILEAGE_RATE;
    s.travelPayRate = TRAVEL_PAY_RATE;
    s.travelMaxGapMinutes = TRAVEL_MAX_GAP_MINUTES;
  }
  return s;
}

/** Replaces the Shifts tab with a newly loaded export. */
function saveSchedule(fileName, rows) {
  requireAllowed_();
  if (!isAdmin_()) throw new Error("Only " + ADMIN_EMAILS.join(", ") + " can load a new export.");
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

/**
 * Saves a change to one shift: { key, client, origCaregiver, origStart, origEnd, caregiver,
 * start, end } (times as UTC milliseconds). Returns the full list of edits.
 */
function saveEdit(e) {
  requireAllowed_();
  if (!e || typeof e.key !== "string" || e.key.length > 300) throw new Error("Missing shift.");
  // A new shift added on the page gets its own key; changes to it keep that key.
  const added = !!e.added;
  if (added && e.key.indexOf("new:") !== 0) e.key = "new:" + Utilities.getUuid();
  if (!added && (!e.key || e.key.indexOf("new:") === 0)) throw new Error("Missing shift.");
  const deleted = !added && !!e.deleted;
  const cFirst = String(e.clientFirst || "").trim().slice(0, 60), cLast = String(e.clientLast || "").trim().slice(0, 60);
  const service = String(e.service || "").trim().slice(0, 80);
  if (added && !cFirst && !cLast) throw new Error("Enter the client's name.");
  const start = Number(e.start), end = e.end == null || e.end === "" ? null : Number(e.end);
  if (!isFinite(start)) throw new Error("Missing start time.");
  if (end != null && (!isFinite(end) || end <= start)) throw new Error("The end time must be after the start time.");
  if (end != null && end - start > 24 * 3600000) throw new Error("A shift can't be longer than 24 hours.");
  const first = String(e.first || "").trim().slice(0, 60), last = String(e.last || "").trim().slice(0, 60);
  const caregiver = (first || last) ? [first, last].filter(String).join(" ") : String(e.caregiver || "").trim().slice(0, 120);
  if (!caregiver) throw new Error("Enter the caregiver's name.");
  const iso = function (ms) { return ms == null || ms === "" || !isFinite(Number(ms)) ? "" : new Date(Number(ms)).toISOString(); };
  const row = [e.key, String(e.client || "").slice(0, 120), String(e.origCaregiver || "").slice(0, 120),
    iso(e.origStart), iso(e.origEnd), caregiver, iso(start), iso(end), currentEmail_(), new Date().toISOString(), first, last, deleted ? "Yes" : "",
    added ? cFirst : "", added ? cLast : "", added ? service : ""];
  // A new shift's notes are saved with it (it only gets its key here).
  if (added && typeof e.note === "string" && e.note.trim()) {
    saveNote({ key: e.key, client: [cFirst, cLast].filter(String).join(" "), caregiver: caregiver, start: start }, e.note);
  }
  withEdits_(function (sh, keys) {
    const i = keys.indexOf(e.key);
    const range = i >= 0 ? sh.getRange(i + 2, 1, 1, EDIT_HEADERS.length) : sh.getRange(sh.getLastRow() + 1, 1, 1, EDIT_HEADERS.length);
    range.setNumberFormat("@").setValues([row]);
  });
  return readEdits_();
}

/** Undoes the change to one shift (back to what WellSky has). Returns the full list of edits. */
function deleteEdit(key) {
  requireAllowed_();
  withEdits_(function (sh, keys) {
    const i = keys.indexOf(String(key));
    if (i >= 0) sh.deleteRow(i + 2);
  });
  return readEdits_();
}

/**
 * Clocks a caregiver in or out of one shift: { key, client, caregiver, start, end } (times as
 * UTC milliseconds), action "in", "out", "undo-in" or "undo-out", and the clock time the person
 * entered (UTC milliseconds; now if left out). Nothing is refused: clocking in or out again
 * replaces that time. Who entered it and when are kept too. Returns the full list of clock records.
 */
function clockShift(info, action, time) {
  requireAllowed_();
  if (!info || typeof info.key !== "string" || !info.key || info.key.length > 300) throw new Error("Missing shift.");
  if (["in", "out", "undo-in", "undo-out"].indexOf(action) < 0) throw new Error("Unknown action.");
  const nowMs = Date.now();
  let at = time == null || time === "" ? nowMs : Number(time);
  if (!isFinite(at)) at = nowMs;
  const iso = function (ms) { return ms == null || ms === "" || !isFinite(Number(ms)) ? "" : new Date(Number(ms)).toISOString(); };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = clockSheet_();
    const n = sh.getLastRow() - 1;
    const keys = n > 0 ? sh.getRange(2, 1, n, 1).getValues().map(function (r) { return String(r[0]); }) : [];
    const i = keys.indexOf(info.key);
    const row = i >= 0 ? sh.getRange(i + 2, 1, 1, CLOCK_HEADERS.length).getValues()[0].map(String)
      : CLOCK_HEADERS.map(function (h, j) { return j === 0 ? info.key : ""; });
    while (row.length < CLOCK_HEADERS.length) row.push("");
    row[1] = String(info.client || row[1] || "").slice(0, 120);
    row[2] = String(info.caregiver || row[2] || "").slice(0, 120);
    row[3] = iso(info.start) || row[3];
    row[4] = iso(info.end) || row[4];
    const when = new Date(at).toISOString(), entered = new Date(nowMs).toISOString(), who = currentEmail_();
    if (action === "in") {
      row[5] = when; row[7] = who; row[9] = entered;
    } else if (action === "out") {
      row[6] = when; row[8] = who; row[10] = entered;
    } else if (action === "undo-out") {
      row[6] = ""; row[8] = ""; row[10] = "";
    } else {
      row[5] = ""; row[7] = ""; row[9] = "";
    }
    if (!row[5] && !row[6]) {
      if (i >= 0) sh.deleteRow(i + 2);
    } else {
      const range = i >= 0 ? sh.getRange(i + 2, 1, 1, CLOCK_HEADERS.length) : sh.getRange(sh.getLastRow() + 1, 1, 1, CLOCK_HEADERS.length);
      range.setNumberFormat("@").setValues([row]);
    }
  } finally {
    lock.releaseLock();
  }
  return readClocks_();
}

/** Just the clock records, so the page can stay up to date. */
function getClocks() {
  requireAllowed_();
  return readClocks_();
}

/**
 * Saves the miles driven and client expenses for one shift: { key, client, caregiver, start },
 * miles, expenses (dollars) and a note. Both empty (or 0) takes the row off. Returns the full list.
 */
function saveExtras(info, miles, expenses, note) {
  requireAllowed_();
  if (!info || typeof info.key !== "string" || !info.key || info.key.length > 300) throw new Error("Missing shift.");
  const m = miles === "" || miles == null ? 0 : Number(miles), x = expenses === "" || expenses == null ? 0 : Number(expenses);
  if (!isFinite(m) || m < 0) throw new Error("Miles must be a number.");
  if (!isFinite(x) || x < 0) throw new Error("Expenses must be a dollar amount.");
  const iso = function (ms) { return ms == null || ms === "" || !isFinite(Number(ms)) ? "" : new Date(Number(ms)).toISOString(); };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName(EXTRAS_TAB);
    if (!sh) { sh = ss.insertSheet(EXTRAS_TAB); sh.setFrozenRows(1); }
    sh.getRange(1, 1, 1, EXTRAS_HEADERS.length).setValues([EXTRAS_HEADERS]).setFontWeight("bold");
    const n = sh.getLastRow() - 1;
    const keys = n > 0 ? sh.getRange(2, 1, n, 1).getValues().map(function (r) { return String(r[0]); }) : [];
    const i = keys.indexOf(info.key);
    const text = String(note || "").trim().slice(0, 300);
    if (!m && !x && !text) {
      if (i >= 0) sh.deleteRow(i + 2);
    } else {
      const row = [info.key, String(info.client || "").slice(0, 120), String(info.caregiver || "").slice(0, 120), iso(info.start),
        String(Math.round(m * 100) / 100), String(Math.round(x * 100) / 100), text, currentEmail_(), new Date().toISOString()];
      const range = i >= 0 ? sh.getRange(i + 2, 1, 1, EXTRAS_HEADERS.length) : sh.getRange(sh.getLastRow() + 1, 1, 1, EXTRAS_HEADERS.length);
      range.setNumberFormat("@").setValues([row]);
    }
  } finally {
    lock.releaseLock();
  }
  return readExtras_();
}
/**
 * Saves the caregiver notes for one shift: { key, client, caregiver, start } and the text (empty
 * takes them off). Returns all notes.
 */
function saveNote(info, text) {
  requireAllowed_();
  if (!info || typeof info.key !== "string" || !info.key || info.key.length > 300) throw new Error("Missing shift.");
  const note = String(text || "").trim().slice(0, 5000);
  const iso = function (ms) { return ms == null || ms === "" || !isFinite(Number(ms)) ? "" : new Date(Number(ms)).toISOString(); };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName(NOTES_TAB);
    if (!sh) { sh = ss.insertSheet(NOTES_TAB); sh.setFrozenRows(1); }
    sh.getRange(1, 1, 1, NOTES_HEADERS.length).setValues([NOTES_HEADERS]).setFontWeight("bold");
    const n = sh.getLastRow() - 1;
    const keys = n > 0 ? sh.getRange(2, 1, n, 1).getValues().map(function (r) { return String(r[0]); }) : [];
    const i = keys.indexOf(info.key);
    if (!note) {
      if (i >= 0) sh.deleteRow(i + 2);
    } else {
      const row = [info.key, String(info.client || "").slice(0, 120), String(info.caregiver || "").slice(0, 120), iso(info.start),
        note, currentEmail_(), new Date().toISOString()];
      const range = i >= 0 ? sh.getRange(i + 2, 1, 1, NOTES_HEADERS.length) : sh.getRange(sh.getLastRow() + 1, 1, 1, NOTES_HEADERS.length);
      range.setNumberFormat("@").setValues([row]);
      range.offset(0, 4, 1, 1).setWrap(true);
    }
  } finally {
    lock.releaseLock();
  }
  return readNotes_();
}
/** All caregiver notes (after adding a shift with notes). */
function getNotes() {
  requireAllowed_();
  return readNotes_();
}
function readNotes_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOTES_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, NOTES_HEADERS.length).getValues()
    .filter(function (r) { return r[0] && String(r[4]).trim(); })
    .map(function (r) {
      return { key: String(r[0]), note: String(r[4]), by: String(r[5]), at: r[6] instanceof Date ? r[6].toISOString() : String(r[6]) };
    });
}

function readExtras_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(EXTRAS_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, EXTRAS_HEADERS.length).getValues()
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      return { key: String(r[0]), miles: Number(r[4]) || 0, expenses: Number(r[5]) || 0, note: String(r[6]),
        by: String(r[7]), at: r[8] instanceof Date ? r[8].toISOString() : String(r[8]) };
    });
}

// ---------- Clients and travel (admin only) ----------

/** Saves the client list (names and addresses only; phone numbers are left out). */
function saveClients(rows) {
  requireAllowed_();
  if (!isAdmin_()) throw new Error("Only " + ADMIN_EMAILS.join(", ") + " can load client addresses.");
  if (!Array.isArray(rows) || rows.length < 2) throw new Error("The file has no rows.");
  const head = rows[0].map(function (c) { return String(c == null ? "" : c).trim().toUpperCase(); });
  const col = function (n) { return head.indexOf(n); };
  const want = ["CLIENT_ID", "CLIENT_FIRST_NAME", "CLIENT_LAST_NAME", "CLIENT_ADDRESS_LINE_1", "CLIENT_ADDRESS_LINE_2",
    "CLIENT_CITY", "CLIENT_STATE", "CLIENT_ZIP_CODE"].map(col);
  if (want[3] < 0) throw new Error("Couldn't find the CLIENT_ADDRESS_LINE_1 column.");
  const out = rows.slice(1).map(function (r) {
    return want.map(function (i) { return i < 0 || r[i] == null ? "" : String(r[i]).trim().slice(0, 200); });
  }).filter(function (r) { return r[1] || r[2]; });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CLIENTS_TAB) || ss.insertSheet(CLIENTS_TAB);
    sh.clear();
    sh.getRange(1, 1, 1, CLIENT_HEADERS.length).setValues([CLIENT_HEADERS]).setFontWeight("bold");
    if (out.length) sh.getRange(2, 1, out.length, CLIENT_HEADERS.length).setNumberFormat("@").setValues(out);
    sh.setFrozenRows(1);
  } finally {
    lock.releaseLock();
  }
  return { count: out.length };
}

/**
 * Driving minutes between pairs of clients: pairs = [{ key, a: { id, name }, b: { id, name } }].
 * Uses the "Travel times" tab, and looks up (Google Maps) up to `limit` pairs it doesn't have yet.
 * Returns { times: [{ key, minutes }], missing: [client names with no address], more: true if
 * pairs are left to look up (call again) }.
 */
function getTravelTimes(pairs) {
  requireAllowed_();
  if (!isAdmin_()) throw new Error("No access.");
  if (!Array.isArray(pairs)) pairs = [];
  const clients = readClients_();
  const byId = {}, byName = {};
  clients.forEach(function (c) {
    if (c.id) byId[c.id] = c;
    byName[normName_(c.first + " " + c.last)] = c;
  });
  const find = function (x) { return (x && x.id && byId[String(x.id)]) || (x && byName[normName_(x.name)]) || null; };
  const known = {};
  readTravelTimes_().forEach(function (t) { known[t.key] = t; });
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(TRAVEL_TIMES_TAB);
  const missing = {}, added = [];
  let looked = 0, more = false;
  const started = Date.now();
  pairs.slice(0, 2000).forEach(function (p) {
    if (!p || !p.key || known[p.key]) return;
    const a = find(p.a), b = find(p.b);
    if (!a || !a.address) { missing[p.a && p.a.name] = 1; return; }
    if (!b || !b.address) { missing[p.b && p.b.name] = 1; return; }
    if (looked >= 60 || Date.now() - started > 240000) { more = true; return; }
    looked++;
    let minutes = "", miles = "";
    try {
      const d = Maps.newDirectionFinder().setOrigin(a.address).setDestination(b.address)
        .setMode(Maps.DirectionFinder.Mode.DRIVING).getDirections();
      const leg = d && d.routes && d.routes[0] && d.routes[0].legs && d.routes[0].legs[0];
      if (leg) { minutes = Math.round(leg.duration.value / 60); miles = Math.round(leg.distance.value / 1609.344 * 10) / 10; }
    } catch (err) { /* left blank: shows as "no drive time" on the page */ }
    const row = [p.key, a.first + " " + a.last, b.first + " " + b.last, String(minutes), String(miles), new Date().toISOString()];
    added.push(row);
    known[p.key] = { key: p.key, minutes: minutes === "" ? null : minutes };
  });
  if (added.length) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (!sh) { sh = ss.insertSheet(TRAVEL_TIMES_TAB); sh.setFrozenRows(1); }
      sh.getRange(1, 1, 1, TRAVEL_TIME_HEADERS.length).setValues([TRAVEL_TIME_HEADERS]).setFontWeight("bold");
      sh.getRange(sh.getLastRow() + 1, 1, added.length, TRAVEL_TIME_HEADERS.length).setNumberFormat("@").setValues(added);
    } finally {
      lock.releaseLock();
    }
  }
  return { times: Object.keys(known).map(function (k) { return { key: k, minutes: known[k].minutes }; }),
    missing: Object.keys(missing).filter(function (n) { return n && n !== "undefined"; }), more: more };
}

/** Changes (minutes) or deletes one travel line: { key, caregiver, from, to, date, minutes, deleted }. */
function saveTravel(e) {
  requireAllowed_();
  if (!isAdmin_()) throw new Error("No access.");
  if (!e || typeof e.key !== "string" || !e.key || e.key.length > 400) throw new Error("Missing travel line.");
  const minutes = e.minutes === "" || e.minutes == null ? "" : Number(e.minutes);
  if (minutes !== "" && (!isFinite(minutes) || minutes < 0 || minutes > 600)) throw new Error("Minutes must be a number.");
  const row = [e.key, String(e.caregiver || "").slice(0, 120), String(e.from || "").slice(0, 120), String(e.to || "").slice(0, 120),
    String(e.date || "").slice(0, 20), String(minutes), e.deleted ? "Yes" : "", currentEmail_(), new Date().toISOString()];
  withTravel_(function (sh, keys) {
    const i = keys.indexOf(e.key);
    const range = i >= 0 ? sh.getRange(i + 2, 1, 1, TRAVEL_HEADERS.length) : sh.getRange(sh.getLastRow() + 1, 1, 1, TRAVEL_HEADERS.length);
    range.setNumberFormat("@").setValues([row]);
  });
  return readTravel_();
}
/** Puts a travel line back to the worked-out drive time. */
function resetTravel(key) {
  requireAllowed_();
  if (!isAdmin_()) throw new Error("No access.");
  withTravel_(function (sh, keys) {
    const i = keys.indexOf(String(key));
    if (i >= 0) sh.deleteRow(i + 2);
  });
  return readTravel_();
}

/** Run this once from the Apps Script editor so Google asks to allow Google Maps. */
function authorizeMaps() {
  const d = Maps.newDirectionFinder().setOrigin("Boulder, CO").setDestination("Longmont, CO").getDirections();
  Logger.log("Google Maps works: " + (d.routes && d.routes[0] ? d.routes[0].legs[0].duration.text : "no route"));
}

function withTravel_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName(TRAVEL_TAB);
    if (!sh) { sh = ss.insertSheet(TRAVEL_TAB); sh.setFrozenRows(1); }
    sh.getRange(1, 1, 1, TRAVEL_HEADERS.length).setValues([TRAVEL_HEADERS]).setFontWeight("bold");
    const n = sh.getLastRow() - 1;
    const keys = n > 0 ? sh.getRange(2, 1, n, 1).getValues().map(function (r) { return String(r[0]); }) : [];
    fn(sh, keys);
  } finally {
    lock.releaseLock();
  }
}
function readTravel_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TRAVEL_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, TRAVEL_HEADERS.length).getValues()
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      return { key: String(r[0]), minutes: r[5] === "" ? null : Number(r[5]), deleted: String(r[6]).toLowerCase() === "yes",
        by: String(r[7]), at: r[8] instanceof Date ? r[8].toISOString() : String(r[8]) };
    });
}
function readTravelTimes_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TRAVEL_TIMES_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, TRAVEL_TIME_HEADERS.length).getValues()
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      const m = r[3] === "" || r[3] == null ? null : Number(r[3]);
      return { key: String(r[0]), minutes: isFinite(m) ? m : null };
    });
}
function readClients_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CLIENTS_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, CLIENT_HEADERS.length).getValues().map(function (r) {
    const parts = [r[3], r[4], r[5], [r[6], r[7]].filter(String).join(" ")].map(function (x) { return String(x).trim(); }).filter(String);
    return { id: String(r[0]).trim(), first: String(r[1]).trim(), last: String(r[2]).trim(), address: r[3] ? parts.join(", ") : "" };
  });
}
// Lower case, no accents, no "(HP)"-style notes, single spaces.
function normName_(n) {
  return String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\([^)]*\)/g, " ")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function clockSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CLOCK_TAB);
  if (!sh) {
    sh = ss.insertSheet(CLOCK_TAB);
    sh.setFrozenRows(1);
  }
  // Keeps the header row up to date.
  sh.getRange(1, 1, 1, CLOCK_HEADERS.length).setValues([CLOCK_HEADERS]).setFontWeight("bold");
  return sh;
}
function readClocks_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CLOCK_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  const ms = function (v) {
    if (v instanceof Date) return v.getTime();
    const t = Date.parse(String(v || ""));
    return isNaN(t) ? null : t;
  };
  return sh.getRange(2, 1, sh.getLastRow() - 1, CLOCK_HEADERS.length).getValues()
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      return { key: String(r[0]), in: ms(r[5]), out: ms(r[6]), inBy: String(r[7]), outBy: String(r[8]),
        inAt: ms(r[9]), outAt: ms(r[10]) };
    });
}

function editsSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(EDITS_TAB);
  if (!sh) {
    sh = ss.insertSheet(EDITS_TAB);
    sh.getRange(1, 1, 1, EDIT_HEADERS.length).setValues([EDIT_HEADERS]).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
function withEdits_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = editsSheet_();
    // Keeps the header row up to date (older sheets had fewer columns).
    sh.getRange(1, 1, 1, EDIT_HEADERS.length).setValues([EDIT_HEADERS]).setFontWeight("bold");
    const n = sh.getLastRow() - 1;
    const keys = n > 0 ? sh.getRange(2, 1, n, 1).getValues().map(function (r) { return String(r[0]); }) : [];
    fn(sh, keys);
  } finally {
    lock.releaseLock();
  }
}
function readEdits_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(EDITS_TAB);
  if (!sh || sh.getLastRow() < 2) return [];
  const ms = function (v) {
    if (v instanceof Date) return v.getTime();
    const t = Date.parse(String(v || ""));
    return isNaN(t) ? null : t;
  };
  return sh.getRange(2, 1, sh.getLastRow() - 1, EDIT_HEADERS.length).getValues()
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      return { key: String(r[0]), caregiver: String(r[5]), start: ms(r[6]), end: ms(r[7]),
        by: String(r[8]), at: r[9] instanceof Date ? r[9].toISOString() : String(r[9]),
        first: r[10] === "" && r[11] === "" ? null : String(r[10]), last: r[10] === "" && r[11] === "" ? null : String(r[11]),
        deleted: String(r[12]).toLowerCase() === "yes", added: String(r[0]).indexOf("new:") === 0,
        clientFirst: String(r[13]), clientLast: String(r[14]), service: String(r[15]) };
    });
}

// ---------- Helpers ----------
function currentEmail_() {
  return String(Session.getActiveUser().getEmail() || "").trim().toLowerCase();
}
function allowed_(email) {
  return /^[^@\s]+@[^@\s]+$/.test(email) && email.split("@")[1] === ALLOWED_DOMAIN;
}
function isAdmin_() {
  return ADMIN_EMAILS.indexOf(currentEmail_()) >= 0;
}
function requireAllowed_() {
  if (!allowed_(currentEmail_())) throw new Error("No access.");
}
function escapeHtml_(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
}
