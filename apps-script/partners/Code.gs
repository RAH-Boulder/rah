/**
 * Referral Partners: a private web page served by this Google Sheet's own script.
 *
 * Check-ins, visit notes, follow-ups and driving routes. Everything is saved straight into
 * this sheet's "Visits" and "Partners" tabs; nothing is kept on the phone or computer.
 * Every change is also written to the "Audit log" tab.
 *
 * Who can open it:
 *   - Deploy as a web app with Execute as: Me, and Who has access: Anyone within
 *     [your organization]. Google then makes people sign in with a work account.
 *   - The page also checks the signed-in account itself. Its email must end in
 *     @<the domain in the script property ALLOWED_DOMAIN> (Project Settings > Script
 *     properties), or, if that isn't set, the domain of the account that owns this script.
 *     A personal account (like gmail.com) is never treated as a company domain: then only
 *     the owner gets in.
 *
 * Setup: see apps-script/README.md ("Referral partners page").
 *
 * The page's code is in the HTML file named "Index" in this same project.
 * Functions whose names end in "_" can't be called from the page.
 */

// Extra choices under Route > "Start from".
const START_PLACES = [
  { id: "riverbend", label: "4810 Riverbend Rd, Boulder", address: "4810 Riverbend Rd, Boulder, CO 80301", lat: 40.015486, lng: -105.234479 }
];

const VISITS = {
  name: "Visits",
  id: "Visit ID",
  deletedHeader: "Deleted",
  headers: ["Date", "Time", "Partner", "City", "Type", "Saw", "Notes", "Follow-up date", "Follow-up",
    "Follow-up done", "Deleted", "Visit ID", "Partner ID", "Created", "Updated"],
  toCells: function (r) {
    const when = String(r.when || "").split("T");
    return {
      "Date": when[0] || "", "Time": when[1] || "", "Partner": r.partnerName, "City": r.city, "Type": r.type,
      "Saw": r.contact, "Notes": r.notes, "Follow-up date": r.followUp, "Follow-up": r.followUpNote,
      "Follow-up done": r.followUpDone ? "Yes" : "", "Deleted": "", "Visit ID": r.id, "Partner ID": r.partnerId,
      "Created": r.created, "Updated": r.updated
    };
  },
  fromCells: function (c) {
    return {
      id: c["Visit ID"], when: c["Date"] ? c["Date"] + "T" + (c["Time"] || "00:00") : "",
      partnerName: c["Partner"], city: c["City"], type: c["Type"], contact: c["Saw"], notes: c["Notes"],
      followUp: c["Follow-up date"], followUpNote: c["Follow-up"], followUpDone: yes_(c["Follow-up done"]),
      deleted: yes_(c["Deleted"]), partnerId: c["Partner ID"], created: c["Created"], updated: c["Updated"]
    };
  }
};

const PARTNERS = {
  name: "Partners",
  id: "Partner ID",
  deletedHeader: "Removed",
  headers: ["Name", "Address", "City", "State", "Zip", "Notes", "Removed", "Partner ID", "Updated", "Lat", "Lng", "Approx"],
  fromCells: function (c) {
    return { id: c["Partner ID"], name: c["Name"], address: c["Address"], city: c["City"], state: c["State"] || "CO",
      zip: c["Zip"], notes: c["Notes"], removed: yes_(c["Removed"]), updated: c["Updated"],
      lat: num_(c["Lat"]), lng: num_(c["Lng"]), approx: yes_(c["Approx"]) };
  }
};

const AUDIT = { name: "Audit log", headers: ["Time", "User", "Action", "Partner", "Details"] };

const DATE_HEADERS = { "Date": "yyyy-MM-dd", "Follow-up date": "yyyy-MM-dd", "Time": "HH:mm" };
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

// ---------- The page ----------
function doGet() {
  let email = "";
  try { email = Session.getActiveUser().getEmail(); } catch (err) { /* not signed in */ }
  if (!isAllowed_(email)) return noAccess_(email);
  audit_("Opened the page", "", "");
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle("Referral Partners")
    .addMetaTag("viewport", "width=device-width, initial-scale=1, viewport-fit=cover");
}

const PERSONAL_DOMAINS = ["gmail.com", "googlemail.com"];

function isAllowed_(email) {
  email = String(email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return false;
  const owner = String(Session.getEffectiveUser().getEmail() || "").trim().toLowerCase();
  if (email === owner) return true;
  const prop = PropertiesService.getScriptProperties().getProperty("ALLOWED_DOMAIN");
  const domain = String(prop || owner.split("@")[1] || "").trim().toLowerCase().replace(/^@/, "");
  if (!domain || PERSONAL_DOMAINS.indexOf(domain) >= 0) return false;
  return email.split("@")[1] === domain;
}

function isOwner_() {
  const email = String(Session.getActiveUser().getEmail() || "").trim().toLowerCase();
  return !!email && email === String(Session.getEffectiveUser().getEmail() || "").trim().toLowerCase();
}

function requireStaff_() {
  const email = Session.getActiveUser().getEmail();
  if (!isAllowed_(email)) throw new Error("You don't have access to the referral partners page.");
  return email;
}

function noAccess_(email) {
  const who = email ? "You're signed in to Google as <b>" + escapeHtml_(email) + "</b>." :
    "Google didn't say which account you're signed in with.";
  const html = '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<style>body{font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:#f6f3ee;color:#1f2a37;margin:0;padding:0 16px}' +
    '.c{max-width:520px;margin:48px auto;background:#fff;border:1px solid #e3ddd3;border-radius:14px;padding:16px 20px}' +
    'h1{font-size:1.25rem;margin:0 0 .5rem}</style></head><body><div class="c">' +
    "<h1>You don't have access</h1><p>" + who + "</p>" +
    "<p>This page only opens for Right at Home Boulder work Google accounts. Sign out of other Google accounts, " +
    "or open the link in a private window and sign in with the work account.</p></div></body></html>";
  return HtmlService.createHtmlOutput(html).setTitle("No access");
}

// ---------- Called by the page ----------

/** Everything the page shows: partners (not removed) and visits (not deleted). */
function loadAll() {
  requireStaff_();
  return withLock_(function (ss) {
    const pSheet = tab_(ss, PARTNERS);
    seedIfEmpty_(pSheet);
    const partners = readAll_(ss, pSheet, PARTNERS).filter(function (p) { return p.id && !p.removed && p.name; });
    fillSeedPositions_(pSheet, partners);
    const visits = readAll_(ss, tab_(ss, VISITS), VISITS).filter(function (v) { return v.id && !v.deleted && v.when; });
    partners.forEach(function (p) { delete p.removed; });
    visits.forEach(function (v) { delete v.deleted; });
    return { partners: partners, visits: visits, startPlaces: START_PLACES, sheetUrl: isOwner_() ? ss.getUrl() : "" };
  });
}

/** Adds a visit (no id) or changes one (with id). Returns the saved visit. */
function saveVisit(v) {
  requireStaff_();
  v = v || {};
  const when = String(v.when || "");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) throw new Error("Pick a date and time for the visit.");
  const followUp = String(v.followUp || "");
  if (followUp && !/^\d{4}-\d{2}-\d{2}$/.test(followUp)) throw new Error("The follow-up date isn't a date.");
  if (v.id && !ID_RE.test(String(v.id))) throw new Error("That visit wasn't found. Reload the page.");
  return withLock_(function (ss) {
    const vSheet = tab_(ss, VISITS), pSheet = tab_(ss, PARTNERS);
    const old = v.id ? getRecord_(ss, vSheet, VISITS, String(v.id)) : null;
    if (v.id && (!old || old.deleted)) throw new Error("That visit wasn't found. It may have been deleted in the sheet. Reload the page.");
    const partnerId = old ? old.partnerId : String(v.partnerId || "");
    const p = ID_RE.test(partnerId) ? getRecord_(ss, pSheet, PARTNERS, partnerId) : null;
    if (!old && (!p || p.removed)) throw new Error("That partner wasn't found. Reload the page.");
    const now = new Date().toISOString();
    const rec = {
      id: old ? old.id : "v-" + newId_(), partnerId: partnerId,
      partnerName: p ? p.name : old.partnerName, city: p ? p.city : old.city,
      when: when, type: text_(v.type, 60) || "Drop-in", contact: text_(v.contact, 200), notes: text_(v.notes, 5000),
      followUp: followUp, followUpNote: text_(v.followUpNote, 500), followUpDone: !!v.followUpDone,
      created: old ? (old.created || now) : now, updated: now
    };
    writeRow_(vSheet, VISITS, rec.id, VISITS.toCells(rec));
    let action = old ? "Edited a visit" : "Checked in";
    if (old && rec.followUpDone && !old.followUpDone) action = "Marked a follow-up done";
    audit_(action, rec.partnerName, "Visit " + when.replace("T", " ") + " (" + rec.id + ")");
    return rec;
  });
}

function deleteVisit(id) {
  requireStaff_();
  id = String(id || "");
  if (!ID_RE.test(id)) throw new Error("That visit wasn't found.");
  return withLock_(function (ss) {
    const sheet = tab_(ss, VISITS);
    const old = getRecord_(ss, sheet, VISITS, id);
    if (!old) return true;
    const row = writeRow_(sheet, VISITS, id, { "Deleted": "Yes", "Updated": new Date().toISOString() });
    sheet.getRange(row, 1, 1, sheet.getLastColumn()).setFontColor("#9aa0a6");
    audit_("Deleted a visit", old.partnerName, "Visit " + String(old.when).replace("T", " ") + " (" + id + ")");
    return true;
  });
}

/** Adds a partner (no id) or changes one. Returns the saved partner, with its map position if found. */
function savePartner(p) {
  requireStaff_();
  p = p || {};
  const data = { name: text_(p.name, 200), address: text_(p.address, 200), city: text_(p.city, 100),
    state: text_(p.state, 20).toUpperCase() || "CO", zip: text_(p.zip, 20) };
  if (!data.name || !data.address || !data.city) throw new Error("Name, street address and city are needed.");
  if (p.id && !ID_RE.test(String(p.id))) throw new Error("That partner wasn't found. Reload the page.");
  const rec = withLock_(function (ss) {
    const sheet = tab_(ss, PARTNERS);
    const old = p.id ? getRecord_(ss, sheet, PARTNERS, String(p.id)) : null;
    if (p.id && (!old || old.removed)) throw new Error("That partner wasn't found. Reload the page.");
    const now = new Date().toISOString();
    const r = Object.assign({}, old || { notes: "", lat: null, lng: null, approx: false }, data,
      { id: old ? old.id : "p-" + newId_(), updated: now, removed: false });
    const moved = !old || ["address", "city", "state", "zip"].some(function (k) { return String(old[k] || "") !== data[k]; });
    const cells = { "Name": r.name, "Address": r.address, "City": r.city, "State": r.state, "Zip": r.zip,
      "Removed": "", "Partner ID": r.id, "Updated": now };
    if (!old) cells["Notes"] = "";
    if (moved) { r.lat = null; r.lng = null; r.approx = false; cells["Lat"] = ""; cells["Lng"] = ""; cells["Approx"] = ""; }
    writeRow_(sheet, PARTNERS, r.id, cells);
    if (old && old.name !== r.name) renameInVisits_(ss, r.id, r.name);
    audit_(old ? "Edited a partner" : "Added a partner", r.name, moved && old ? "New address" : "");
    delete r.removed;
    return r;
  });
  if (rec.lat == null) { // look up its map position now, so routes are ready
    try { Object.assign(rec, locate([rec.id])[rec.id] || {}); } catch (err) { /* looked up later, when routing */ }
  }
  return rec;
}

function savePartnerNotes(id, notes) {
  requireStaff_();
  id = String(id || "");
  if (!ID_RE.test(id)) throw new Error("That partner wasn't found.");
  return withLock_(function (ss) {
    const sheet = tab_(ss, PARTNERS);
    const old = getRecord_(ss, sheet, PARTNERS, id);
    if (!old || old.removed) throw new Error("That partner wasn't found. Reload the page.");
    const value = text_(notes, 5000);
    if (value === (old.notes || "")) return true;
    writeRow_(sheet, PARTNERS, id, { "Notes": value, "Updated": new Date().toISOString() });
    audit_("Changed partner notes", old.name, "");
    return true;
  });
}

function removePartner(id) {
  requireStaff_();
  id = String(id || "");
  if (!ID_RE.test(id)) throw new Error("That partner wasn't found.");
  return withLock_(function (ss) {
    const sheet = tab_(ss, PARTNERS);
    const old = getRecord_(ss, sheet, PARTNERS, id);
    if (!old) return true;
    const row = writeRow_(sheet, PARTNERS, id, { "Removed": "Yes", "Updated": new Date().toISOString() });
    sheet.getRange(row, 1, 1, sheet.getLastColumn()).setFontColor("#9aa0a6");
    audit_("Removed a partner", old.name, "");
    return true;
  });
}

/** Finds map positions for partners that don't have one yet, and saves them in the sheet. */
function locate(ids) {
  requireStaff_();
  ids = (Array.isArray(ids) ? ids : []).map(String).filter(function (id) { return ID_RE.test(id); }).slice(0, 30);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = tab_(ss, PARTNERS);
  const out = {};
  ids.forEach(function (id) {
    const p = getRecord_(ss, sheet, PARTNERS, id);
    if (!p || p.removed) return;
    if (p.lat != null && p.lng != null) { out[id] = { lat: p.lat, lng: p.lng, approx: p.approx }; return; }
    const hit = geocodePartner_(p);
    if (!hit) return;
    withLock_(function () {
      writeRow_(sheet, PARTNERS, id, { "Lat": hit.lat, "Lng": hit.lng, "Approx": hit.approx ? "Yes" : "" });
    });
    out[id] = hit;
  });
  return out;
}

/** Map position of a typed start address, or null. */
function geocodeAddress(text) {
  requireStaff_();
  text = text_(text, 200);
  if (!text) return null;
  return census_(text) || nominatim_({ q: text });
}

/** Driving times (seconds) and distances (km) between points [[lat, lng], ...], or null. */
function driveTimes(points) {
  requireStaff_();
  if (!Array.isArray(points) || points.length < 2 || points.length > 40) return null;
  const coords = [];
  for (let i = 0; i < points.length; i++) {
    const lat = Number(points[i] && points[i][0]), lng = Number(points[i] && points[i][1]);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    coords.push(lng.toFixed(6) + "," + lat.toFixed(6));
  }
  try {
    const res = UrlFetchApp.fetch("https://router.project-osrm.org/table/v1/driving/" + coords.join(";") +
      "?annotations=duration,distance", { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return null;
    const j = JSON.parse(res.getContentText());
    const ok = function (m) { return Array.isArray(m) && m.every(function (r) { return r.every(function (x) { return x != null; }); }); };
    if (j.code !== "Ok" || !ok(j.durations) || !ok(j.distances)) return null;
    return { time: j.durations, dist: j.distances.map(function (r) { return r.map(function (m) { return m / 1000; }); }), real: true };
  } catch (err) {
    return null;
  }
}

// ---------- Editing the sheet by hand ----------
/**
 * Runs by itself when you edit the sheet by hand: stamps "Updated", gives new rows an ID,
 * and clears a partner's map position when you change its address.
 */
function onEdit(e) {
  const sheet = e.range.getSheet();
  const spec = sheet.getName() === VISITS.name ? VISITS : sheet.getName() === PARTNERS.name ? PARTNERS : null;
  if (!spec || e.range.getLastRow() < 2) return;
  const headers = headers_(sheet);
  const upd = headers.indexOf("Updated") + 1, idCol = headers.indexOf(spec.id) + 1;
  if (!upd || (e.range.getColumn() === upd && e.range.getNumColumns() === 1)) return;
  const first = Math.max(2, e.range.getRow()), n = e.range.getLastRow() - first + 1;
  const now = new Date().toISOString();
  const ids = idCol ? sheet.getRange(first, idCol, n, 1).getValues() : null;
  let addressEdited = false;
  if (spec === PARTNERS) {
    for (let c = e.range.getColumn(); c <= e.range.getLastColumn(); c++) {
      if (["Address", "City", "State", "Zip"].indexOf(headers[c - 1]) >= 0) addressEdited = true;
    }
  }
  for (let i = 0; i < n; i++) {
    const row = first + i;
    const values = sheet.getRange(row, 1, 1, headers.length).getValues()[0];
    if (values.every(function (v) { return v === ""; })) continue; // row was cleared
    sheet.getRange(row, upd).setNumberFormat("@").setValue(now);
    if (ids && !ids[i][0]) {
      const prefix = spec === VISITS ? "v-" : "p-";
      sheet.getRange(row, idCol).setNumberFormat("@").setValue(prefix + newId_());
    }
    if (addressEdited) ["Lat", "Lng", "Approx"].forEach(function (h) {
      const c = headers.indexOf(h) + 1;
      if (c) sheet.getRange(row, c).setValue("");
    });
  }
}

// ---------- Sheet helpers ----------
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(SpreadsheetApp.getActiveSpreadsheet()); } finally { lock.releaseLock(); }
}

function tab_(ss, spec) {
  let sheet = ss.getSheetByName(spec.name);
  if (!sheet) {
    sheet = ss.insertSheet(spec.name);
    sheet.getRange(1, 1, 1, spec.headers.length).setValues([spec.headers]).setFontWeight("bold");
    sheet.setFrozenRows(1);
    return sheet;
  }
  // Add any missing columns at the end, so you can reorder or add your own columns freely.
  const have = sheet.getLastColumn() ? headers_(sheet) : [];
  const missing = spec.headers.filter(function (h) { return have.indexOf(h) < 0; });
  if (missing.length) sheet.getRange(1, have.length + 1, 1, missing.length).setValues([missing]).setFontWeight("bold");
  return sheet;
}

function headers_(sheet) {
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
}

/** Every row as a record. Rows typed in without an ID get one. */
function readAll_(ss, sheet, spec) {
  const tz = ss.getSpreadsheetTimeZone();
  const headers = headers_(sheet);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const rows = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  const idCol = headers.indexOf(spec.id);
  return rows.map(function (row, i) {
    if (row.every(function (v) { return v === ""; })) return {};
    const cells = {};
    headers.forEach(function (h, j) { cells[h] = cellText_(row[j], h, tz); });
    if (!cells[spec.id] && idCol >= 0) {
      cells[spec.id] = (spec === VISITS ? "v-" : "p-") + newId_();
      sheet.getRange(i + 2, idCol + 1).setNumberFormat("@").setValue(cells[spec.id]);
    }
    return spec.fromCells(cells);
  });
}

function findRow_(sheet, spec, id) {
  const headers = headers_(sheet);
  const idCol = headers.indexOf(spec.id);
  const lastRow = sheet.getLastRow();
  if (idCol < 0 || lastRow < 2) return 0;
  const cell = sheet.getRange(2, idCol + 1, lastRow - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
  return cell ? cell.getRow() : 0;
}

function getRecord_(ss, sheet, spec, id) {
  const row = findRow_(sheet, spec, id);
  if (!row) return null;
  const headers = headers_(sheet);
  const values = sheet.getRange(row, 1, 1, headers.length).getValues()[0];
  const tz = ss.getSpreadsheetTimeZone();
  const cells = {};
  headers.forEach(function (h, j) { cells[h] = cellText_(values[j], h, tz); });
  return spec.fromCells(cells);
}

/** Writes only the given columns of the record's row (adds a row if it's new). Returns the row number. */
function writeRow_(sheet, spec, id, cells) {
  const headers = headers_(sheet);
  let row = findRow_(sheet, spec, id);
  if (!row) { row = sheet.getLastRow() + 1; cells[spec.id] = id; }
  const range = sheet.getRange(row, 1, 1, headers.length);
  const values = range.getValues()[0];
  const formats = range.getNumberFormats()[0];
  headers.forEach(function (h, j) {
    if (!(h in cells)) return;
    if (typeof cells[h] === "number") { values[j] = cells[h]; formats[j] = "0.000000"; }
    else { values[j] = clean_(cells[h]); formats[j] = "@"; }
  });
  range.setNumberFormats([formats]).setValues([values]);
  return row;
}

function renameInVisits_(ss, partnerId, name) {
  const sheet = tab_(ss, VISITS);
  const headers = headers_(sheet);
  const pidCol = headers.indexOf("Partner ID"), nameCol = headers.indexOf("Partner");
  const lastRow = sheet.getLastRow();
  if (pidCol < 0 || nameCol < 0 || lastRow < 2) return;
  const ids = sheet.getRange(2, pidCol + 1, lastRow - 1, 1).getValues();
  ids.forEach(function (r, i) {
    if (String(r[0]) === partnerId) sheet.getRange(i + 2, nameCol + 1).setNumberFormat("@").setValue(clean_(name));
  });
}

/** First run on an empty sheet: add the starting partner list. */
function seedIfEmpty_(sheet) {
  if (sheet.getLastRow() > 1) return;
  const headers = headers_(sheet);
  const now = new Date().toISOString();
  const rows = SEED.map(function (p) {
    const cells = { "Name": p.name, "Address": p.address, "City": p.city, "State": p.state, "Zip": p.zip, "Notes": "",
      "Removed": "", "Partner ID": p.id, "Updated": now, "Lat": p.lat, "Lng": p.lng, "Approx": p.approx ? "Yes" : "" };
    return headers.map(function (h) { return h in cells ? (typeof cells[h] === "number" ? cells[h] : clean_(cells[h])) : ""; });
  });
  if (rows.length) sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

/** Partners from the starting list get their saved map position, unless their address changed. */
function fillSeedPositions_(sheet, partners) {
  const seed = {};
  SEED.forEach(function (s) { seed[s.id] = s; });
  const streetNo = function (a) { return (String(a || "").match(/^\s*(\d+)/) || [])[1]; };
  const found = {};
  partners.forEach(function (p) {
    const s = seed[p.id];
    if (p.lat != null || !s || s.lat == null) return;
    if (streetNo(s.address) !== streetNo(p.address) || s.city.toLowerCase() !== String(p.city || "").toLowerCase()) return;
    p.lat = s.lat; p.lng = s.lng; p.approx = !!s.approx;
    found[p.id] = p;
  });
  if (!Object.keys(found).length) return;
  // Write the three columns in one go each (much faster than row by row).
  const headers = headers_(sheet);
  const n = sheet.getLastRow() - 1;
  const ids = sheet.getRange(2, headers.indexOf(PARTNERS.id) + 1, n, 1).getValues();
  [["Lat", "lat"], ["Lng", "lng"], ["Approx", "approx"]].forEach(function (pair) {
    const range = sheet.getRange(2, headers.indexOf(pair[0]) + 1, n, 1);
    const values = range.getValues();
    ids.forEach(function (r, i) {
      const p = found[String(r[0])];
      if (p) values[i][0] = pair[1] === "approx" ? (p.approx ? "Yes" : "") : p[pair[1]];
    });
    range.setValues(values);
  });
}

function audit_(action, partner, details) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = tab_(ss, AUDIT);
    let user = "";
    try { user = Session.getActiveUser().getEmail(); } catch (err) { /* unknown */ }
    const time = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), "yyyy-MM-dd HH:mm:ss");
    sheet.appendRow([time, user, action, clean_(partner), clean_(details)]);
  } catch (err) { /* never stop a save because the log couldn't be written */ }
}

// ---------- Map positions ----------
function geocodePartner_(p) {
  const street = String(p.address || "").replace(/,?\s*(#|\b(ste|suite|unit|apt|bldg|building|room|rm)\b\.?)\s*[\w-]+\s*$/i, "").trim();
  const line = street + ", " + p.city + ", " + p.state + " " + (p.zip || "");
  let hit = census_(line) || nominatim_({ street: street, city: p.city, state: p.state, postalcode: p.zip || "" }) ||
    nominatim_({ q: line });
  if (!hit && p.zip) { hit = nominatim_({ postalcode: p.zip, country: "us" }); if (hit) hit.approx = true; }
  if (!hit) { hit = nominatim_({ city: p.city, state: p.state }); if (hit) hit.approx = true; }
  return hit;
}

// US Census geocoder (free, no key).
function census_(line) {
  try {
    const res = UrlFetchApp.fetch("https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=" +
      encodeURIComponent(line), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return null;
    const m = JSON.parse(res.getContentText()).result.addressMatches;
    if (!m || !m.length) return null;
    return { lat: Number(m[0].coordinates.y), lng: Number(m[0].coordinates.x), approx: false };
  } catch (err) { return null; }
}

// OpenStreetMap Nominatim (free, at most one request a second).
function nominatim_(params) {
  try {
    Utilities.sleep(1100);
    const q = Object.keys(params).filter(function (k) { return params[k]; })
      .map(function (k) { return k + "=" + encodeURIComponent(params[k]); }).join("&");
    const res = UrlFetchApp.fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&" + q,
      { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return null;
    const j = JSON.parse(res.getContentText());
    return j && j[0] ? { lat: Number(j[0].lat), lng: Number(j[0].lon), approx: false } : null;
  } catch (err) { return null; }
}

// ---------- Small helpers ----------
function newId_() { return Utilities.getUuid().replace(/-/g, "").slice(0, 12); }

function text_(v, max) { return String(v == null ? "" : v).trim().slice(0, max); }

function num_(v) {
  const s = String(v == null ? "" : v).trim();
  if (!s) return null;
  const n = Number(s);
  return isFinite(n) ? n : null;
}

function cellText_(v, header, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, DATE_HEADERS[header] || "yyyy-MM-dd'T'HH:mm:ss");
  if (v === true) return "Yes";
  if (v === false) return "";
  let s = String(v == null ? "" : v).trim();
  if (/^'[=+\-@]/.test(s)) s = s.slice(1); // undo the formula guard from clean_()
  if (DATE_HEADERS[header] === "yyyy-MM-dd") s = normDate_(s);
  if (header === "Time") s = normTime_(s);
  return s;
}

// Dates typed by hand, e.g. 11/8/2026, become 2026-11-08.
function normDate_(s) {
  if (!s || /^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if (!m) return s;
  const y = m[3].length === 2 ? "20" + m[3] : m[3];
  return y + "-" + ("0" + m[1]).slice(-2) + "-" + ("0" + m[2]).slice(-2);
}

// Times typed by hand, e.g. 2:30 PM, become 14:30.
function normTime_(s) {
  const m = String(s).match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([ap])?\.?m?\.?$/i);
  if (!m) return s;
  let h = Number(m[1]);
  if (m[3]) { h = h % 12 + (/p/i.test(m[3]) ? 12 : 0); }
  return ("0" + h).slice(-2) + ":" + (m[2] || "00");
}

function yes_(v) { return /^(yes|y|true|x|✓|done)$/i.test(String(v || "").trim()); }

// Plain text only, at most 5000 characters, and never read as a formula.
function clean_(v) {
  let s = String(v == null ? "" : v).slice(0, 5000);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function escapeHtml_(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

// ---------- Starting partner list ----------
// Used only when the Partners tab is empty, and for the map positions of these partners.
// lat/lng were looked up once (OpenStreetMap / US Census). "approx" means only the area is known.
const SEED = [
  {"id":"brookdale-boulder-creek","name":"Brookdale Boulder Creek","address":"3375 34th St","city":"Boulder","state":"CO","zip":"80301","lat":40.035711,"lng":-105.249789},
  {"id":"winding-trails","name":"Winding Trails","address":"2800 Palo Pkwy","city":"Boulder","state":"CO","zip":"80301","lat":40.042617,"lng":-105.257617},
  {"id":"cedallion-health","name":"Cedallion Health","address":"1650 38th St #102W","city":"Boulder","state":"CO","zip":"80301","lat":40.01558,"lng":-105.244687},
  {"id":"flatirons-terrace","name":"Flatirons Terrace","address":"930 28th St","city":"Boulder","state":"CO","zip":"80303","lat":40.004837,"lng":-105.257668},
  {"id":"boulder-post-acute","name":"Boulder Post Acute","address":"2121 Mesa Dr","city":"Boulder","state":"CO","zip":"80304","lat":40.02522,"lng":-105.269434},
  {"id":"anchor-point-primary-care","name":"Anchor Point Primary Care","address":"1645 Broadway","city":"Boulder","state":"CO","zip":"80302","lat":40.013316,"lng":-105.279195},
  {"id":"the-academy-assisted-living","name":"The Academy - Assisted Living","address":"970 Aurora Ave","city":"Boulder","state":"CO","zip":"80302","lat":40.003169,"lng":-105.280526},
  {"id":"boulder-canyon-rehab","name":"Boulder Canyon Rehab","address":"4685 Baseline Rd","city":"Boulder","state":"CO","zip":"80303","lat":40.000916,"lng":-105.237517},
  {"id":"rocky-mountain-cancer-center-bch","name":"Rocky Mountain Cancer Center + BCH","address":"4715 Arapahoe Ave","city":"Boulder","state":"CO","zip":"80303","lat":40.014585,"lng":-105.235771},
  {"id":"bch-hospital","name":"BCH Hospital","address":"4747 Arapahoe Ave","city":"Boulder","state":"CO","zip":"80303","lat":40.014586,"lng":-105.235457},
  {"id":"balfour-cherrywood","name":"Balfour Cherrywood","address":"282 McCaslin Blvd","city":"Louisville","state":"CO","zip":"80027","lat":39.966363,"lng":-105.162482},
  {"id":"lafayette-clinic-neurology","name":"Lafayette Clinic - Neurology","address":"300 Exempla Cir Suite 300","city":"Lafayette","state":"CO","zip":"80026","lat":39.969343,"lng":-105.087238},
  {"id":"coal-creek","name":"Coal Creek","address":"329 Exempla Cir","city":"Lafayette","state":"CO","zip":"80026","lat":39.972411,"lng":-105.086968},
  {"id":"accel","name":"Accel","address":"1960 S Fordham St","city":"Longmont","state":"CO","zip":"80503","lat":40.134672,"lng":-105.14096},
  {"id":"at-home-healthcare","name":"At Home Healthcare","address":"1375 Ken Pratt Blvd Ste 400","city":"Longmont","state":"CO","zip":"80501","lat":40.151646,"lng":-105.11612},
  {"id":"alta-vita-independent-living-assisted-memory-care","name":"Alta Vita Independent Living, Assisted, Memory Care","address":"1002 Alta Vita Ct","city":"Longmont","state":"CO","zip":"80503","lat":40.149622,"lng":-105.160426,"approx":true},
  {"id":"hover-rehab","name":"Hover Rehab","address":"1495 Hover St","city":"Longmont","state":"CO","zip":"80503","lat":40.184845,"lng":-105.130979},
  {"id":"hover-manor","name":"Hover Manor","address":"1401 Elmhurst Dr APT W402","city":"Longmont","state":"CO","zip":"80503","lat":40.18303,"lng":-105.133432},
  {"id":"longmont-pulmonary-multiple-clinics","name":"Longmont Pulmonary (multiple clinics)","address":"1551 Professional Pkwy Unit 102","city":"Longmont","state":"CO","zip":"80501","lat":40.139075,"lng":-105.100816},
  {"id":"solista","name":"Solista","address":"2210 Main St","city":"Longmont","state":"CO","zip":"80501","lat":40.198301,"lng":-105.101165},
  {"id":"uchealth-neurology-clinic-longmont-multiple-clinics","name":"UCHealth Neurology Clinic - Longmont (multiple clinics)","address":"1925 Mountain View Ave","city":"Longmont","state":"CO","zip":"80501","lat":40.180721,"lng":-105.124943},
  {"id":"pain-specialists","name":"Pain Specialists","address":"2030 Mountain View Ave, #310","city":"Longmont","state":"CO","zip":"80501","lat":40.182347,"lng":-105.127591},
  {"id":"mcintosh","name":"McIntosh","address":"1800 Stroh Place","city":"Longmont","state":"CO","zip":"80501","lat":40.18269,"lng":-105.121948},
  {"id":"long-peaks-family-practice","name":"Long Peaks Family Practice","address":"1309 Sunset St","city":"Longmont","state":"CO","zip":"80501","lat":40.181814,"lng":-105.121654},
  {"id":"centura-primary-care","name":"Centura Primary Care","address":"2101 Ken Pratt Blvd Ste 200","city":"Longmont","state":"CO","zip":"80501","lat":40.145021,"lng":-105.125741},
  {"id":"life-care-center-of-longmont","name":"Life Care Center of Longmont","address":"2451 Pratt St","city":"Longmont","state":"CO","zip":"80501","lat":40.202439,"lng":-105.107252},
  {"id":"senior-health-first-julia","name":"Senior Health First (Julia)","address":"500 W 144th Ave #140","city":"Westminster","state":"CO","zip":"80023","lat":39.957018,"lng":-104.993273},
  {"id":"the-center-at-northridge","name":"The Center at Northridge","address":"12285 N Pecos St","city":"Westminster","state":"CO","zip":"80234","lat":39.92147,"lng":-105.006685},
  {"id":"pam","name":"PAM","address":"6500 W 104th Ave","city":"Westminster","state":"CO","zip":"80020","lat":39.88747,"lng":-105.068339},
  {"id":"broomfield-senior-center","name":"Broomfield Senior Center","address":"280 Spader Way","city":"Broomfield","state":"CO","zip":"80020","lat":39.921127,"lng":-105.065553},
  {"id":"the-grand-at-broomfield","name":"The Grand at Broomfield","address":"450 W 169th Ave","city":"Broomfield","state":"CO","zip":"80023","lat":40.003912,"lng":-104.996898,"approx":true},
  {"id":"adara","name":"Adara","address":"12975 Sheridan Blvd","city":"Broomfield","state":"CO","zip":"80020","lat":39.930892,"lng":-105.053822},
  {"id":"cogir-at-broomfield","name":"Cogir at Broomfield","address":"4275 W 121st Ave","city":"Broomfield","state":"CO","zip":"80020","lat":39.916263,"lng":-105.042318},
  {"id":"uchealth-broomfield-rehab","name":"UCHealth Broomfield Rehab","address":"11820 Destination Dr","city":"Broomfield","state":"CO","zip":"80021","lat":39.910389,"lng":-105.09145},
  {"id":"uc-health-broomfield-medical-center-ortho","name":"UC Health Broomfield Medical Center (Ortho)","address":"875 W 136th Ave","city":"Broomfield","state":"CO","zip":"80023","lat":39.943729,"lng":-104.99864},
  {"id":"craft-home-health","name":"Craft Home Health","address":"1650 38th St #101e","city":"Boulder","state":"CO","zip":"80301","lat":40.01558,"lng":-105.244687},
  {"id":"bayada-home-health","name":"Bayada Home Health","address":"2095 W 6th Ave Ste 210","city":"Broomfield","state":"CO","zip":"80020","lat":39.927082,"lng":-105.094302},
  {"id":"canyon-hospice","name":"Canyon Hospice","address":"4850 Hahns Peak Dr Ste 100","city":"Loveland","state":"CO","zip":"80538","lat":40.412073,"lng":-105.007995},
  {"id":"accentcare-hospice","name":"AccentCare Hospice","address":"9191 Sheridan Blvd #103","city":"Westminster","state":"CO","zip":"80031","lat":39.863056,"lng":-105.053757},
  {"id":"tru-hospice","name":"Tru Hospice","address":"2594 Trailridge Dr E","city":"Lafayette","state":"CO","zip":"80026","lat":40.011234,"lng":-105.127759},
  {"id":"trailwinds","name":"Trailwinds","address":"4710 Table Mesa Dr B","city":"Boulder","state":"CO","zip":"80305","lat":39.98506,"lng":-105.239},
  {"id":"bristol-hospice","name":"Bristol Hospice","address":"3770 Puritan Way E","city":"Frederick","state":"CO","zip":"80516","lat":40.084045,"lng":-104.984255}
];
