/* Shift Schedule: reads a WellSky shift export (.xlsx or .csv) in the browser and shows the
 * shifts by week and by day, in US Mountain Time, with pay and bill rates.
 * The file never leaves this computer and nothing about it is saved; only the view settings
 * (week/day, week start) are remembered. No server, no build step. */
(function () {
  "use strict";

  const TZ = "America/Denver"; // US Mountain Time, follows daylight saving
  const PREFS_KEY = "rah-schedule-prefs-v1";
  const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const $ = (id) => document.getElementById(id);
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const fmtMoney = (n) => money.format(n || 0);
  const fmtHours = (h) => (Math.round(h * 100) / 100).toFixed(2);

  // ---------- Preferences (no client data) ----------
  let prefs = { view: "week", weekStart: 0 };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREFS_KEY)) || {}); } catch (e) { /* ignore */ }
  const savePrefs = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ } };

  // ---------- State ----------
  let shifts = [];        // parsed shifts
  let current = "";       // "YYYY-MM-DD" the view is anchored on
  const filters = { client: "", caregiver: "" };

  // ---------- Date helpers ("YYYY-MM-DD" keys, calendar math in UTC) ----------
  const keyToDate = (k) => new Date(k + "T00:00:00Z");
  const dateToKey = (d) => d.toISOString().slice(0, 10);
  const addDays = (k, n) => { const d = keyToDate(k); d.setUTCDate(d.getUTCDate() + n); return dateToKey(d); };
  const weekday = (k) => keyToDate(k).getUTCDay();
  const weekStartOf = (k) => addDays(k, -((weekday(k) - prefs.weekStart + 7) % 7));
  const shortDate = (k) => { const d = keyToDate(k); return MONTHS[d.getUTCMonth()] + " " + d.getUTCDate(); };
  const longDate = (k) => { const d = keyToDate(k); return DAY_NAMES[d.getUTCDay()] + ", " + MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear(); };

  const mtParts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const tzName = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "short" });
  // UTC milliseconds -> Mountain Time { key: "YYYY-MM-DD", min: minutes after midnight, zone: "MST"/"MDT" }
  function toMountain(ms) {
    const p = {};
    for (const part of mtParts.formatToParts(new Date(ms))) p[part.type] = part.value;
    const zone = (tzName.formatToParts(new Date(ms)).find((x) => x.type === "timeZoneName") || {}).value || "MT";
    return { key: p.year + "-" + p.month + "-" + p.day, min: (+p.hour % 24) * 60 + +p.minute, zone };
  }
  function clock(min) {
    min = ((min % 1440) + 1440) % 1440;
    const h = Math.floor(min / 60), m = min % 60;
    if (h === 0 && m === 0) return "12:00 AM";
    return ((h % 12) || 12) + ":" + String(m).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM");
  }

  // A UTC date/time cell -> milliseconds. Accepts "2026-11-14 20:15:00(.000)", ISO text, or an Excel date number.
  function parseUtc(v) {
    if (v === null || v === undefined || v === "") return null;
    let ms;
    if (typeof v === "number") ms = Math.round((v - 25569) * 86400000);
    else if (v instanceof Date) ms = v.getTime();
    else {
      const s = String(v).trim();
      const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?/);
      if (m) ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0), +((m[7] || "0") + "00").slice(0, 3));
      else {
        const m2 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);
        if (!m2) return null;
        let h = +m2[4];
        if (m2[7]) h = (h % 12) + (m2[7].toUpperCase() === "PM" ? 12 : 0);
        ms = Date.UTC(+m2[3], +m2[1] - 1, +m2[2], h, +m2[5], +(m2[6] || 0));
      }
    }
    if (!isFinite(ms)) return null;
    return Math.round(ms / 60000) * 60000; // to the nearest minute (06:59:59.999 -> 07:00)
  }

  // WellSky's SHIFT_DATE (already a local date). Overnight shifts that start at midnight are filed under the day before.
  function wellskyDate(v) {
    if (v === null || v === undefined || v === "") return "";
    if (typeof v === "number") return dateToKey(new Date(Math.round((v - 25569) * 86400000)));
    const m = String(v).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    return m ? m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0") : "";
  }
  const wsNote = (s) => (s.wsDate && s.wsDate !== s.date ? "WellSky shift date: " + shortDate(s.wsDate) : "");

  const num = (v) => { const n = typeof v === "number" ? v : parseFloat(String(v == null ? "" : v).replace(/[$,]/g, "")); return isFinite(n) ? n : 0; };
  const text = (v) => String(v == null ? "" : v).trim();

  function rateLabel(type, amount, unit) {
    const t = text(type).toLowerCase();
    if (t === "salary") return "Salary";
    if (t === "per visit") return fmtMoney(amount) + "/visit";
    return fmtMoney(amount) + "/" + unit;
  }

  // ---------- Reading the file ----------
  const REQUIRED = ["CLIENT_FIRST_NAME", "CLIENT_LAST_NAME", "CAREGIVER_FIRST_NAME", "CAREGIVER_LAST_NAME", "CLOCK_IN_DATE"];

  function parseRows(rows) {
    if (!rows.length) throw new Error("The file has no rows.");
    const cols = {};
    Object.keys(rows[0]).forEach((k) => { cols[k.trim().toUpperCase()] = k; });
    const missing = REQUIRED.filter((c) => !(c in cols));
    if (missing.length) throw new Error("This doesn't look like the WellSky shift export. Missing column(s): " + missing.join(", ") + ".");
    const get = (r, c) => (c in cols ? r[cols[c]] : undefined);

    const out = [];
    let skipped = 0;
    rows.forEach((r, i) => {
      const startMs = parseUtc(get(r, "CLOCK_IN_DATE"));
      if (startMs === null) { skipped++; return; }
      const endMs = parseUtc(get(r, "CLOCK_OUT_DATE"));
      const start = toMountain(startMs);
      const end = endMs === null ? null : toMountain(endMs);
      const hours = endMs === null ? 0 : Math.max(0, (endMs - startMs) / 3600000);
      const payType = text(get(r, "PAY_RATE_TYPE")).toLowerCase() || "hourly";
      const billType = text(get(r, "BILL_RATE_TYPE")).toLowerCase() || "hourly";
      const payRate = num(get(r, "PAY_RATE_AMOUNT"));
      const billRate = num(get(r, "BILL_RATE_AMOUNT"));
      const rawBill = get(r, "BILL_AMOUNT");
      const billAmount = rawBill === undefined || rawBill === null || rawBill === ""
        ? (billType === "hourly" ? hours * billRate : billType === "per visit" ? billRate : 0)
        : num(rawBill);
      const pay = payType === "hourly" ? hours * payRate : 0;
      const client = (text(get(r, "CLIENT_FIRST_NAME")) + " " + text(get(r, "CLIENT_LAST_NAME"))).trim() || "(no client)";
      const caregiver = (text(get(r, "CAREGIVER_FIRST_NAME")) + " " + text(get(r, "CAREGIVER_LAST_NAME"))).trim() || "(no caregiver)";
      // End minute on the start's day; a shift ending exactly at midnight ends at 24:00.
      let endMin = null;
      if (end) endMin = end.key === start.key ? end.min : end.min + 1440 * Math.round((keyToDate(end.key) - keyToDate(start.key)) / 86400000);
      out.push({
        id: i,
        date: start.key, startMin: start.min, endMin, zone: start.zone, startMs, endMs,
        client, clientId: text(get(r, "CLIENT_ID")) || client,
        caregiver, caregiverId: text(get(r, "CAREGIVER_ID")) || caregiver,
        hours, open: endMs === null,
        service: text(get(r, "BILL_RATE_NAME")) || text(get(r, "PAY_RATE_NAME")),
        billType, billRate, billAmount,
        payType, payRate, pay,
        payer: text(get(r, "PAYER_TYPE_NAME")) || text(get(r, "PAYER_NAME")),
        wsDate: wellskyDate(get(r, "SHIFT_DATE")),
      });
    });
    out.sort((a, b) => a.startMs - b.startMs || a.client.localeCompare(b.client));
    return { shifts: out, skipped };
  }

  function readFile(file) {
    if (!file) return;
    hideError();
    const reader = new FileReader();
    reader.onerror = () => showError("Couldn't read that file.");
    reader.onload = () => {
      try {
        if (typeof XLSX === "undefined") throw new Error("The spreadsheet reader didn't load. Reload the page and try again.");
        const wb = XLSX.read(new Uint8Array(reader.result), { type: "array", cellDates: false });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { defval: null, raw: true });
        const res = parseRows(rows);
        if (!res.shifts.length) throw new Error("No shifts with a clock-in time were found in this file.");
        shifts = res.shifts;
        $("file-name").textContent = file.name + " · " + shifts.length + " shifts · times in US Mountain Time" +
          (res.skipped ? " · " + res.skipped + " row(s) without a clock-in skipped" : "");
        $("open-label").textContent = "Open another file";
        fillFilters();
        const today = toMountain(Date.now()).key;
        const dates = shifts.map((s) => s.date);
        const first = dates[0], last = dates[dates.length - 1];
        current = today >= first && today <= last ? today : last;
        $("jump").min = first; $("jump").max = last;
        $("intro").hidden = true; $("app").hidden = false; $("controls").hidden = false;
        render();
      } catch (e) {
        showError(e && e.message ? e.message : "Couldn't open that file.");
      }
    };
    reader.readAsArrayBuffer(file);
  }

  function showError(msg) { const el = $("error"); el.textContent = msg; el.hidden = false; }
  function hideError() { $("error").hidden = true; }

  // ---------- Filters ----------
  function fillFilters() {
    const fill = (sel, key, label, all) => {
      const names = new Map();
      shifts.forEach((s) => names.set(s[key + "Id"], s[key]));
      const list = [...names].sort((a, b) => a[1].localeCompare(b[1]));
      sel.textContent = "";
      sel.append(new Option(all, ""));
      list.forEach(([id, name]) => sel.append(new Option(name, id)));
      if (!names.has(filters[key])) filters[key] = "";
      sel.value = filters[key];
    };
    fill($("f-client"), "client", "Client", "All clients");
    fill($("f-caregiver"), "caregiver", "Caregiver", "All caregivers");
  }
  const visible = (s) => (!filters.client || s.clientId === filters.client) && (!filters.caregiver || s.caregiverId === filters.caregiver);

  // ---------- Small DOM helper ----------
  function el(tag, cls, content) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (content !== undefined && content !== null) {
      if (Array.isArray(content)) content.forEach((c) => c != null && e.append(c));
      else e.append(content);
    }
    return e;
  }
  const timeRange = (s) => clock(s.startMin) + " – " + (s.open ? "no clock-out" : clock(s.endMin));

  function totals(list) {
    const t = { shifts: list.length, hours: 0, bill: 0, pay: 0 };
    list.forEach((s) => { t.hours += s.hours; t.bill += s.billAmount; t.pay += s.pay; });
    t.margin = t.bill - t.pay;
    return t;
  }

  function renderTiles(list) {
    const t = totals(list);
    const tiles = $("tiles");
    tiles.textContent = "";
    [["Shifts", String(t.shifts)], ["Hours", fmtHours(t.hours)], ["Bill amount", fmtMoney(t.bill)],
      ["Caregiver pay (est.)", fmtMoney(t.pay)], ["Margin (est.)", fmtMoney(t.margin)]].forEach(([label, value]) => {
      tiles.append(el("div", "tile", [el("span", "tile-num", value), el("span", "tile-label", label)]));
    });
  }

  // ---------- Week view ----------
  function renderWeek() {
    const start = weekStartOf(current);
    const days = [...Array(7)].map((_, i) => addDays(start, i));
    const end = days[6];
    $("range-label").textContent = shortDate(start) + " – " + shortDate(end) + ", " + keyToDate(end).getUTCFullYear();
    const list = shifts.filter((s) => s.date >= start && s.date <= end && visible(s));
    renderTiles(list);

    const grid = $("week-grid");
    grid.textContent = "";
    const todayKey = toMountain(Date.now()).key;
    days.forEach((k) => {
      const dayShifts = list.filter((s) => s.date === k);
      const t = totals(dayShifts);
      const head = el("button", "day-head", [
        el("span", "day-name", DAY_NAMES[weekday(k)].slice(0, 3) + " " + shortDate(k)),
        el("span", "day-sum", dayShifts.length ? dayShifts.length + " shift" + (dayShifts.length === 1 ? "" : "s") + " · " + fmtHours(t.hours) + " h · " + fmtMoney(t.bill) : "No shifts"),
      ]);
      head.type = "button";
      head.title = "Open " + longDate(k) + " in the day view";
      head.addEventListener("click", () => { current = k; setView("day"); });
      const col = el("div", "day-col" + (k === todayKey ? " today" : ""), head);
      dayShifts.forEach((s) => col.append(shiftCard(s)));
      grid.append(col);
    });

    renderGroup($("by-client"), list, "client", "Client", true);
    renderGroup($("by-caregiver"), list, "caregiver", "Caregiver", false);
  }

  function shiftCard(s) {
    const card = el("div", "shift" + (s.open ? " open" : ""));
    card.append(
      el("div", "shift-time", [el("span", "nowrap", timeRange(s)), el("span", "shift-hrs", s.open ? "" : fmtHours(s.hours) + " h")]),
      el("div", "shift-client", s.client),
      el("div", "shift-cg", s.caregiver),
      el("div", "shift-rates", [
        el("span", "rate bill", "Bill " + rateLabel(s.billType, s.billRate, "h")),
        el("span", "rate pay", "Pay " + rateLabel(s.payType, s.payRate, "h")),
      ]),
    );
    if (s.service) card.append(el("div", "shift-svc", s.service + (s.payer && s.payer !== "Private Pay" ? " · " + s.payer : "")));
    if (wsNote(s)) card.append(el("div", "shift-svc", wsNote(s)));
    return card;
  }

  // Totals grouped by client (billing) or caregiver (pay), split by rate.
  function renderGroup(table, list, key, label, billing) {
    table.textContent = "";
    const groups = new Map();
    list.forEach((s) => {
      const rate = billing ? rateLabel(s.billType, s.billRate, "h") : rateLabel(s.payType, s.payRate, "h");
      const gk = s[key + "Id"];
      if (!groups.has(gk)) groups.set(gk, { name: s[key], rates: new Map(), all: [] });
      const g = groups.get(gk);
      g.all.push(s);
      const rk = rate + "|" + (billing ? s.service : "");
      if (!g.rates.has(rk)) g.rates.set(rk, { rate, service: s.service, list: [] });
      g.rates.get(rk).list.push(s);
    });
    const headers = billing
      ? [label, "Service", "Bill rate", "Shifts", "Hours", "Bill amount", "Pay (est.)", "Margin (est.)"]
      : [label, "Pay rate", "Shifts", "Hours", "Pay (est.)", "Bill amount"];
    const thead = el("thead", null, el("tr", null, headers.map((h, i) => el("th", i >= (billing ? 3 : 2) ? "num" : null, h))));
    const tbody = el("tbody");
    const sorted = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
    if (!sorted.length) tbody.append(el("tr", null, Object.assign(el("td", "empty", "No shifts this week."), { colSpan: headers.length })));
    sorted.forEach((g) => {
      const rates = [...g.rates.values()];
      rates.forEach((r, i) => {
        const t = totals(r.list);
        const cells = [el("td", "name", i === 0 ? g.name : "")];
        if (billing) cells.push(el("td", null, r.service || "—"));
        cells.push(el("td", null, r.rate), el("td", "num", String(t.shifts)), el("td", "num", fmtHours(t.hours)));
        if (billing) cells.push(el("td", "num", fmtMoney(t.bill)), el("td", "num", fmtMoney(t.pay)), el("td", "num", fmtMoney(t.margin)));
        else cells.push(el("td", "num", fmtMoney(t.pay)), el("td", "num", fmtMoney(t.bill)));
        tbody.append(el("tr", i === 0 ? "group-first" : null, cells));
      });
      if (rates.length > 1) {
        const t = totals(g.all);
        const cells = [el("td", "name", g.name + " total"), el("td", null, "")];
        if (billing) cells.push(el("td", null, ""));
        cells.push(el("td", "num", String(t.shifts)), el("td", "num", fmtHours(t.hours)));
        if (billing) cells.push(el("td", "num", fmtMoney(t.bill)), el("td", "num", fmtMoney(t.pay)), el("td", "num", fmtMoney(t.margin)));
        else cells.push(el("td", "num", fmtMoney(t.pay)), el("td", "num", fmtMoney(t.bill)));
        tbody.append(el("tr", "subtotal", cells));
      }
    });
    const t = totals(list);
    const foot = [el("td", null, "Week total"), el("td", null, "")];
    if (billing) foot.push(el("td", null, ""));
    foot.push(el("td", "num", String(t.shifts)), el("td", "num", fmtHours(t.hours)));
    if (billing) foot.push(el("td", "num", fmtMoney(t.bill)), el("td", "num", fmtMoney(t.pay)), el("td", "num", fmtMoney(t.margin)));
    else foot.push(el("td", "num", fmtMoney(t.pay)), el("td", "num", fmtMoney(t.bill)));
    table.append(thead, tbody, el("tfoot", null, el("tr", null, foot)));
  }

  // ---------- Day view ----------
  function renderDay() {
    $("range-label").textContent = longDate(current);
    const list = shifts.filter((s) => s.date === current && visible(s));
    renderTiles(list);
    renderTimeline(list);

    const table = $("day-table");
    table.textContent = "";
    const headers = ["Time (MT)", "Hours", "Client", "Caregiver", "Service", "Bill rate", "Bill amount", "Pay rate", "Pay (est.)", "Margin (est.)", "Payer"];
    const numCols = new Set([1, 6, 8, 9]);
    table.append(el("thead", null, el("tr", null, headers.map((h, i) => el("th", numCols.has(i) ? "num" : null, h)))));
    const tbody = el("tbody");
    if (!list.length) tbody.append(el("tr", null, Object.assign(el("td", "empty", "No shifts on this day."), { colSpan: headers.length })));
    list.forEach((s) => {
      tbody.append(el("tr", s.open ? "open" : null, [
        el("td", "time", wsNote(s) ? [timeRange(s), el("span", "ws-note", wsNote(s))] : timeRange(s)),
        el("td", "num", s.open ? "—" : fmtHours(s.hours)),
        el("td", "name", s.client),
        el("td", null, s.caregiver),
        el("td", null, s.service || "—"),
        el("td", null, rateLabel(s.billType, s.billRate, "h")),
        el("td", "num", fmtMoney(s.billAmount)),
        el("td", null, rateLabel(s.payType, s.payRate, "h")),
        el("td", "num", s.payType === "hourly" ? fmtMoney(s.pay) : "—"),
        el("td", "num", fmtMoney(s.billAmount - s.pay)),
        el("td", null, s.payer || "—"),
      ]));
    });
    const t = totals(list);
    table.append(tbody, el("tfoot", null, el("tr", null, [
      el("td", null, "Day total"), el("td", "num", fmtHours(t.hours)), el("td", null, t.shifts + " shifts"), el("td"), el("td"), el("td"),
      el("td", "num", fmtMoney(t.bill)), el("td"), el("td", "num", fmtMoney(t.pay)), el("td", "num", fmtMoney(t.margin)), el("td"),
    ])));
  }

  function renderTimeline(list) {
    const box = $("timeline");
    box.textContent = "";
    if (!list.length) { box.append(el("p", "empty", "No shifts on this day.")); return; }
    const axis = el("div", "tl-row tl-axis", [el("div", "tl-label", "")]);
    const scale = el("div", "tl-track");
    for (let h = 0; h <= 24; h += 3) {
      const tick = el("span", "tl-tick", h === 24 ? "" : clock(h * 60).replace(":00", ""));
      tick.style.left = (h / 24 * 100) + "%";
      scale.append(tick);
    }
    axis.append(scale);
    box.append(axis);

    const byClient = new Map();
    list.forEach((s) => { if (!byClient.has(s.clientId)) byClient.set(s.clientId, { name: s.client, list: [] }); byClient.get(s.clientId).list.push(s); });
    [...byClient.values()].sort((a, b) => a.name.localeCompare(b.name)).forEach((c) => {
      const track = el("div", "tl-track");
      for (let h = 3; h < 24; h += 3) { const g = el("span", "tl-grid"); g.style.left = (h / 24 * 100) + "%"; track.append(g); }
      c.list.forEach((s) => {
        const end = s.open ? Math.min(s.startMin + 60, 1440) : Math.min(s.endMin, 1440);
        const bar = el("div", "tl-bar" + (s.open ? " open" : ""), el("span", null, s.caregiver));
        bar.style.left = (s.startMin / 1440 * 100) + "%";
        bar.style.width = (Math.max(end - s.startMin, 15) / 1440 * 100) + "%";
        bar.title = s.caregiver + "\n" + timeRange(s) + "\nBill " + rateLabel(s.billType, s.billRate, "h") + " · Pay " + rateLabel(s.payType, s.payRate, "h");
        track.append(bar);
      });
      box.append(el("div", "tl-row", [el("div", "tl-label", c.name), track]));
    });
  }

  // ---------- CSV download of the shifts in view ----------
  function downloadCsv(which) {
    let list, name;
    if (which === "day") { list = shifts.filter((s) => s.date === current && visible(s)); name = "shifts-" + current; }
    else { const start = weekStartOf(current), end = addDays(start, 6); list = shifts.filter((s) => s.date >= start && s.date <= end && visible(s)); name = "shifts-week-of-" + start; }
    const q = (v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [["Date (MT)", "Day", "Start (MT)", "End (MT)", "Hours", "Client", "Caregiver", "Service", "Bill rate type", "Bill rate", "Bill amount", "Pay rate type", "Pay rate", "Pay (est.)", "Margin (est.)", "Payer", "WellSky shift date"]];
    list.forEach((s) => rows.push([s.date, DAY_NAMES[weekday(s.date)], clock(s.startMin), s.open ? "" : clock(s.endMin), s.open ? "" : fmtHours(s.hours),
      s.client, s.caregiver, s.service, s.billType, s.billRate.toFixed(2), s.billAmount.toFixed(2), s.payType, s.payRate.toFixed(2), s.pay.toFixed(2), (s.billAmount - s.pay).toFixed(2), s.payer, s.wsDate]));
    const blob = new Blob([rows.map((r) => r.map(q).join(",")).join("\r\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name + ".csv";
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- View switching ----------
  function setView(v) { prefs.view = v; savePrefs(); render(); window.scrollTo(0, 0); }
  function render() {
    if (!shifts.length) return;
    const week = prefs.view !== "day";
    document.querySelectorAll(".seg-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === prefs.view)));
    $("week-view").hidden = !week; $("day-view").hidden = week;
    $("jump").value = current;
    $("week-start").value = String(prefs.weekStart);
    if (week) renderWeek(); else renderDay();
  }

  // ---------- Events ----------
  $("file").addEventListener("change", (e) => { readFile(e.target.files[0]); e.target.value = ""; });
  document.querySelectorAll(".seg-btn").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  $("prev").addEventListener("click", () => { current = addDays(current, prefs.view === "day" ? -1 : -7); render(); });
  $("next").addEventListener("click", () => { current = addDays(current, prefs.view === "day" ? 1 : 7); render(); });
  $("jump").addEventListener("change", (e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { current = e.target.value; render(); } });
  $("f-client").addEventListener("change", (e) => { filters.client = e.target.value; render(); });
  $("f-caregiver").addEventListener("change", (e) => { filters.caregiver = e.target.value; render(); });
  $("week-start").addEventListener("change", (e) => { prefs.weekStart = +e.target.value; savePrefs(); render(); });
  document.querySelectorAll("[data-csv]").forEach((b) => b.addEventListener("click", () => downloadCsv(b.dataset.csv)));
  document.addEventListener("keydown", (e) => {
    if (!shifts.length || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === "ArrowLeft") $("prev").click();
    if (e.key === "ArrowRight") $("next").click();
  });

  // Drag and drop a file anywhere on the page.
  let dragDepth = 0;
  window.addEventListener("dragenter", (e) => { e.preventDefault(); dragDepth++; $("drop-hint").hidden = false; });
  window.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; $("drop-hint").hidden = true; } });
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => {
    e.preventDefault(); dragDepth = 0; $("drop-hint").hidden = true;
    if (e.dataTransfer && e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]);
  });

  $("week-start").value = String(prefs.weekStart);
})();
