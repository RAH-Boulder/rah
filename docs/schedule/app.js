// Shift Schedule: reads the WellSky scheduling export (.xlsx or .csv) in the browser and shows
// the shifts by day, in Mountain Time, with pay and bill rates. Nothing leaves this computer.
(function () {
  "use strict";

  var CFG = window.SCHEDULE_CONFIG || {};
  var TZ = CFG.timeZone || "America/Denver";
  var WEEK_START = CFG.weekStartsOn == null ? 0 : CFG.weekStartsOn;
  var INTERNAL = (CFG.internalClients || []).map(function (s) { return s.toLowerCase(); });
  var STORE_KEY = "rah-schedule-v1";
  var DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  var state = { shifts: [], fileName: "", view: "week", day: null, search: "", showInternal: true };

  // ---------- small helpers ----------
  function $(id) { return document.getElementById(id); }
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x != null && x !== false) el.append(x); });
      else el.append(c);
    }
    return el;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  var moneyFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  function money(n) { return n == null || isNaN(n) ? "" : moneyFmt.format(n); }
  function hrs(n) {
    if (n == null || isNaN(n)) return "";
    return (Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  function num(v) {
    if (v == null || v === "") return null;
    if (typeof v === "number") return v;
    var n = Number(String(v).replace(/[$,\s]/g, ""));
    return isNaN(n) ? null : n;
  }
  function str(v) { return v == null ? "" : String(v).trim(); }

  // ---------- dates (day keys are "YYYY-MM-DD" in Mountain Time) ----------
  var partsFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short"
  });
  function local(ms) {
    var p = {};
    partsFmt.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return {
      day: p.year + "-" + p.month + "-" + p.day,
      hour: +p.hour, minute: +p.minute, tz: p.timeZoneName
    };
  }
  function timeLabel(l) {
    var hr = l.hour % 12 || 12;
    return hr + ":" + String(l.minute).padStart(2, "0") + " " + (l.hour < 12 ? "AM" : "PM");
  }
  function keyToUtc(key) { var a = key.split("-"); return Date.UTC(+a[0], +a[1] - 1, +a[2]); }
  function utcToKey(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function addDays(key, n) { return utcToKey(keyToUtc(key) + n * 86400000); }
  function weekday(key) { return new Date(keyToUtc(key)).getUTCDay(); }
  function weekStart(key) { return addDays(key, -((weekday(key) - WEEK_START + 7) % 7)); }
  function prettyDay(key, long) {
    var d = new Date(keyToUtc(key));
    var name = DAY_NAMES[d.getUTCDay()];
    return (long ? name : name.slice(0, 3)) + ", " + MONTHS[d.getUTCMonth()] + " " + d.getUTCDate() +
      (long ? ", " + d.getUTCFullYear() : "");
  }
  function todayKey() { return local(Date.now()).day; }

  // The file's times are UTC: "2026-11-14 20:15:00", "2026-11-14 20:15:00.000",
  // an ISO string, or an Excel date number.
  function parseUtc(v) {
    if (v == null || v === "") return null;
    if (typeof v === "number") return Math.round((v - 25569) * 86400000);
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|UTC)?$/i.exec(str(v));
    if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i.exec(str(v));
    if (m) {
      var hr = +m[4];
      if (m[7]) hr = (hr % 12) + (/pm/i.test(m[7]) ? 12 : 0);
      return Date.UTC(+m[3], +m[1] - 1, +m[2], hr, +m[5], +(m[6] || 0));
    }
    var t = Date.parse(str(v));
    return isNaN(t) ? null : t;
  }

  // ---------- turning the file into shifts ----------
  function amountFor(type, rate, hours) {
    if (rate == null) return null;
    if (/visit/i.test(type)) return rate;
    if (/hour/i.test(type)) return hours == null ? null : rate * hours;
    return null; // salary or unknown
  }

  function buildShifts(rows) {
    var head = -1;
    for (var i = 0; i < Math.min(rows.length, 20); i++) {
      if ((rows[i] || []).some(function (c) { return /^CLOCK_IN_DATE$/i.test(str(c)); })) { head = i; break; }
    }
    if (head < 0) throw new Error("Couldn't find the CLOCK_IN_DATE column. Is this the WellSky scheduling export?");
    var cols = {};
    rows[head].forEach(function (c, i) { cols[str(c).toUpperCase()] = i; });
    function get(row, name) { var i = cols[name]; return i == null ? null : row[i]; }

    var out = [];
    for (var r = head + 1; r < rows.length; r++) {
      var row = rows[r] || [];
      var start = parseUtc(get(row, "CLOCK_IN_DATE"));
      if (start == null) continue;
      var end = parseUtc(get(row, "CLOCK_OUT_DATE"));
      var hours = num(get(row, "SERVICE_HOURS"));
      if (hours == null && end != null) hours = Math.round((end - start) / 36000) / 100;
      var client = [str(get(row, "CLIENT_FIRST_NAME")), str(get(row, "CLIENT_LAST_NAME"))].filter(Boolean).join(" ");
      var caregiver = [str(get(row, "CAREGIVER_FIRST_NAME")), str(get(row, "CAREGIVER_LAST_NAME"))].filter(Boolean).join(" ");
      var billType = str(get(row, "BILL_RATE_TYPE")), payType = str(get(row, "PAY_RATE_TYPE"));
      var billRate = num(get(row, "BILL_RATE_AMOUNT")), payRate = num(get(row, "PAY_RATE_AMOUNT"));
      var billAmt = num(get(row, "BILL_AMOUNT"));
      if (billAmt == null) billAmt = amountFor(billType, billRate, hours);
      var s = local(start), e = end == null ? null : local(end);
      out.push({
        start: start, end: end, day: s.day,
        startLabel: timeLabel(s), endLabel: e ? timeLabel(e) : "",
        endNextDay: !!(e && e.day !== s.day), tz: s.tz,
        startMin: s.hour * 60 + s.minute,
        endMin: e ? (e.day !== s.day ? 24 * 60 : e.hour * 60 + e.minute) : null,
        client: client || "(no client)", clientId: str(get(row, "CLIENT_ID")),
        caregiver: caregiver || "(no caregiver)",
        hours: hours,
        billType: billType, billName: str(get(row, "BILL_RATE_NAME")), billRate: billRate, billAmt: billAmt,
        payType: payType, payName: str(get(row, "PAY_RATE_NAME")), payRate: payRate,
        payAmt: amountFor(payType, payRate, hours),
        payer: str(get(row, "PAYER_TYPE_NAME")) || str(get(row, "PAYER_NAME")),
        internal: INTERNAL.indexOf(client.toLowerCase()) >= 0
      });
    }
    if (!out.length) throw new Error("The file has no shifts with a clock-in time.");
    out.sort(function (a, b) { return a.start - b.start || a.client.localeCompare(b.client); });
    return out;
  }

  // ---------- rate labels ----------
  function rateLabel(type, rate) {
    if (/salary/i.test(type)) return "Salary";
    if (rate == null) return "";
    if (/visit/i.test(type)) return money(rate) + "/visit";
    if (/hour/i.test(type)) return money(rate) + "/hr";
    return money(rate);
  }
  function serviceName(s) { return s.billName || s.payName || ""; }

  // ---------- filtering ----------
  function visible(s) {
    if (!state.showInternal && s.internal) return false;
    if (state.search) {
      var q = state.search.toLowerCase();
      if (s.client.toLowerCase().indexOf(q) < 0 && s.caregiver.toLowerCase().indexOf(q) < 0) return false;
    }
    return true;
  }
  function range() {
    if (state.view === "day") return [state.day, state.day];
    var a = weekStart(state.day);
    return [a, addDays(a, 6)];
  }
  function shiftsIn(from, to) {
    return state.shifts.filter(function (s) { return s.day >= from && s.day <= to && visible(s); });
  }
  function totals(list) {
    var t = { n: list.length, hours: 0, bill: 0, pay: 0 };
    list.forEach(function (s) { t.hours += s.hours || 0; t.bill += s.billAmt || 0; t.pay += s.payAmt || 0; });
    return t;
  }

  // ---------- rendering ----------
  function render() {
    var loaded = state.shifts.length > 0;
    $("start").hidden = loaded;
    $("content").hidden = !loaded;
    $("toolbar").hidden = !loaded;
    if (!loaded) return;

    $("view-week").setAttribute("aria-pressed", state.view === "week");
    $("view-day").setAttribute("aria-pressed", state.view === "day");
    $("date-pick").value = state.day;

    var r = range(), list = shiftsIn(r[0], r[1]);
    $("range-label").textContent = state.view === "day" ? prettyDay(state.day, true)
      : "Week of " + prettyDay(r[0]) + " – " + prettyDay(r[1]);

    renderTiles(list);
    $("week-view").hidden = state.view !== "week";
    $("day-view").hidden = state.view !== "day";
    if (state.view === "week") renderWeek(r[0]); else renderDay(list);
    renderBilling(list);
    renderPay(list);
    renderNotes(list);
  }

  function renderTiles(list) {
    var t = totals(list);
    var label = state.view === "day" ? "this day" : "this week";
    clear($("tiles")).append(
      tile(String(t.n), "Shifts " + label),
      tile(hrs(t.hours), "Service hours"),
      tile(money(t.bill), "Billed to clients"),
      tile(money(t.pay), "Caregiver pay")
    );
  }
  function tile(n, label) {
    return h("div", { class: "tile" }, h("span", { class: "tile-num", text: n }), h("span", { class: "tile-label", text: label }));
  }

  function renderWeek(from) {
    var grid = h("div", { class: "week" });
    var today = todayKey();
    for (var i = 0; i < 7; i++) {
      var key = addDays(from, i), list = shiftsIn(key, key), t = totals(list);
      var col = h("div", { class: "day-col" + (key === today ? " is-today" : "") });
      col.append(h("button", {
        type: "button", class: "day-head", "aria-label": "Open " + prettyDay(key, true),
        onclick: (function (k) { return function () { state.view = "day"; state.day = k; render(); window.scrollTo(0, 0); }; })(key)
      },
        h("span", { class: "dh-name", text: prettyDay(key) }),
        h("span", { class: "dh-sum", text: t.n ? t.n + " shift" + (t.n === 1 ? "" : "s") + " · " + hrs(t.hours) + " h · " + money(t.bill) : "No shifts" })
      ));
      list.forEach(function (s) { col.append(shiftCard(s)); });
      grid.append(col);
    }
    clear($("week-view")).append(grid);
  }

  function timeRange(s) {
    if (s.end == null) return s.startLabel + " – (no clock-out)";
    return s.startLabel + " – " + s.endLabel + (s.endNextDay ? " (+1 day)" : "");
  }

  function shiftCard(s) {
    return h("div", { class: "shift" + (s.internal ? " internal" : "") + (s.end == null ? " open" : "") },
      h("div", { class: "sh-time", text: timeRange(s) }),
      h("div", { class: "sh-client", text: s.client }),
      h("div", { class: "sh-cg", text: s.caregiver }),
      h("div", { class: "sh-meta" },
        h("span", { text: serviceName(s) + (s.hours != null ? " · " + hrs(s.hours) + " h" : "") })),
      h("div", { class: "sh-rates" },
        h("span", { class: "pay", title: "Caregiver pay rate", text: "Pay " + (rateLabel(s.payType, s.payRate) || "—") }),
        h("span", { class: "bill", title: "Client bill rate", text: "Bill " + (rateLabel(s.billType, s.billRate) || "—") }))
    );
  }

  function renderDay(list) {
    var box = clear($("day-view"));
    var card = h("section", { class: "card" });
    card.append(h("div", { class: "card-head" }, h("h2", { text: "Shifts by time" }),
      h("span", { class: "small muted", text: list.length ? "Times in Mountain Time (" + list[0].tz + ")" : "" })));
    if (!list.length) {
      card.append(h("p", { class: "empty", text: "No shifts on this day." }));
      box.append(card);
      return;
    }
    card.append(timeline(list));
    var t = totals(list);
    var table = h("table", { class: "grid" },
      h("thead", null, h("tr", null,
        ["Time", "Client", "Caregiver", "Service", "Payer", "Hours", "Pay rate", "Pay", "Bill rate", "Bill"].map(function (c, i) {
          return h("th", { class: i >= 5 ? "num" : null, text: c });
        }))),
      h("tbody", null, list.map(function (s) {
        return h("tr", { class: (s.internal ? "internal" : "") + (s.end == null ? " open" : "") },
          h("td", { class: "nowrap", text: timeRange(s) }),
          h("td", { class: "strong", text: s.client }),
          h("td", { text: s.caregiver }),
          h("td", { text: serviceName(s) }),
          h("td", { text: s.payer }),
          h("td", { class: "num", text: hrs(s.hours) }),
          h("td", { class: "num", text: rateLabel(s.payType, s.payRate) }),
          h("td", { class: "num", text: money(s.payAmt) }),
          h("td", { class: "num", text: rateLabel(s.billType, s.billRate) }),
          h("td", { class: "num", text: money(s.billAmt) }));
      })),
      h("tfoot", null, h("tr", null,
        h("td", { colspan: "5", text: "Total (" + t.n + " shifts)" }),
        h("td", { class: "num", text: hrs(t.hours) }), h("td"),
        h("td", { class: "num", text: money(t.pay) }), h("td"),
        h("td", { class: "num", text: money(t.bill) })))
    );
    card.append(h("div", { class: "table-wrap" }, table));
    box.append(card);
  }

  // A bar per shift on a 24-hour line, grouped by caregiver.
  function timeline(list) {
    var minH = 24, maxH = 0;
    list.forEach(function (s) {
      minH = Math.min(minH, Math.floor(s.startMin / 60));
      maxH = Math.max(maxH, Math.ceil((s.endMin == null ? s.startMin + 60 : s.endMin) / 60));
    });
    minH = Math.max(0, minH - 1); maxH = Math.min(24, Math.max(maxH, minH + 4));
    var span = (maxH - minH) * 60;
    function pct(m) { return ((m - minH * 60) / span * 100) + "%"; }

    var byCg = {};
    list.forEach(function (s) { (byCg[s.caregiver] = byCg[s.caregiver] || []).push(s); });
    var names = Object.keys(byCg).sort(function (a, b) { return a.localeCompare(b); });

    var axis = h("div", { class: "tl-axis" });
    for (var hr = minH; hr <= maxH; hr += (maxH - minH > 12 ? 2 : 1)) {
      var tick = h("span", { class: "tl-tick", text: (hr % 12 || 12) + (hr < 12 || hr === 24 ? "a" : "p") });
      tick.style.left = pct(hr * 60);
      axis.append(tick);
    }
    var rows = names.map(function (n) {
      var track = h("div", { class: "tl-track" });
      byCg[n].forEach(function (s) {
        var endMin = s.endMin == null ? s.startMin + 60 : s.endMin;
        var bar = h("div", {
          class: "tl-bar" + (s.internal ? " internal" : "") + (s.end == null ? " open" : ""),
          title: timeRange(s) + "\n" + s.client + "\n" + s.caregiver
        }, h("span", { text: s.client }));
        bar.style.left = pct(s.startMin);
        bar.style.width = "calc(" + ((endMin - s.startMin) / span * 100) + "% - 2px)";
        track.append(bar);
      });
      return h("div", { class: "tl-row" }, h("div", { class: "tl-name", text: n }), track);
    });
    return h("div", { class: "timeline", "aria-hidden": "true" },
      h("div", { class: "tl-row tl-head" }, h("div", { class: "tl-name" }), axis), rows);
  }

  // Groups shifts by a key, then by rate, for the billing and pay tables.
  function groupBy(list, who, rateKey) {
    var map = {};
    list.forEach(function (s) {
      var k = who(s);
      var g = map[k] = map[k] || { name: k, payer: s.payer, lines: {}, hours: 0, amt: 0, n: 0 };
      var rk = rateKey(s);
      var l = g.lines[rk.key] = g.lines[rk.key] || { service: rk.service, rate: rk.rate, n: 0, hours: 0, amt: 0 };
      l.n++; l.hours += s.hours || 0; l.amt += rk.amt || 0;
      g.n++; g.hours += s.hours || 0; g.amt += rk.amt || 0;
      if (g.payer !== s.payer) g.payer = "Mixed";
    });
    return Object.keys(map).sort(function (a, b) { return a.localeCompare(b); }).map(function (k) {
      var g = map[k];
      g.lines = Object.keys(g.lines).sort().map(function (x) { return g.lines[x]; });
      return g;
    });
  }

  function billingGroups(list) {
    return groupBy(list.filter(function (s) { return !s.internal; }), function (s) { return s.client; }, function (s) {
      var rate = rateLabel(s.billType, s.billRate);
      return { key: s.billName + "|" + rate, service: s.billName || "(no bill rate)", rate: rate, amt: s.billAmt };
    });
  }
  function payGroups(list) {
    return groupBy(list, function (s) { return s.caregiver; }, function (s) {
      var rate = rateLabel(s.payType, s.payRate);
      return { key: s.payName + "|" + rate, service: s.payName || "(no pay rate)", rate: rate, amt: s.payAmt };
    });
  }

  function groupTable(groups, firstCol, withPayer, amtLabel) {
    var head = [firstCol].concat(withPayer ? ["Payer"] : [], ["Service", "Rate", "Shifts", "Hours", amtLabel]);
    var numFrom = head.length - 3;
    var body = h("tbody");
    var grand = { n: 0, hours: 0, amt: 0 };
    groups.forEach(function (g) {
      g.lines.forEach(function (l, i) {
        var first = i === 0;
        body.append(h("tr", { class: first ? "group-first" : null },
          h("td", { class: "strong", text: first ? g.name : "" }),
          withPayer ? h("td", { text: first ? g.payer : "" }) : null,
          h("td", { text: l.service }), h("td", { class: "nowrap", text: l.rate }),
          h("td", { class: "num", text: String(l.n) }), h("td", { class: "num", text: hrs(l.hours) }),
          h("td", { class: "num", text: money(l.amt) })));
      });
      if (g.lines.length > 1) {
        body.append(h("tr", { class: "subtotal" },
          h("td", { colspan: String(numFrom), text: g.name + " total" }),
          h("td", { class: "num", text: String(g.n) }), h("td", { class: "num", text: hrs(g.hours) }),
          h("td", { class: "num", text: money(g.amt) })));
      }
      grand.n += g.n; grand.hours += g.hours; grand.amt += g.amt;
    });
    return [
      h("thead", null, h("tr", null, head.map(function (c, i) { return h("th", { class: i >= numFrom ? "num" : null, text: c }); }))),
      body,
      h("tfoot", null, h("tr", null,
        h("td", { colspan: String(numFrom), text: "Total" }),
        h("td", { class: "num", text: String(grand.n) }), h("td", { class: "num", text: hrs(grand.hours) }),
        h("td", { class: "num", text: money(grand.amt) })))
    ];
  }

  function periodText() {
    var r = range();
    return r[0] === r[1] ? prettyDay(r[0], true) : prettyDay(r[0]) + " – " + prettyDay(r[1], true);
  }

  function renderBilling(list) {
    var groups = billingGroups(list);
    $("billing-sub").textContent = periodText() + ". Hours × bill rate, from the schedule file. On-call and training shifts are left out.";
    var table = clear($("billing-table"));
    if (!groups.length) { table.append(h("tbody", null, h("tr", null, h("td", { class: "empty", text: "No billable shifts." })))); return; }
    table.append.apply(table, groupTable(groups, "Client", true, "Bill amount"));
  }
  function renderPay(list) {
    var groups = payGroups(list);
    $("pay-sub").textContent = periodText() + ". Hours × pay rate (per-visit rates count once per visit; salaried shifts show no amount).";
    var table = clear($("pay-table"));
    if (!groups.length) { table.append(h("tbody", null, h("tr", null, h("td", { class: "empty", text: "No shifts." })))); return; }
    table.append.apply(table, groupTable(groups, "Caregiver", false, "Pay amount"));
  }

  function renderNotes(list) {
    var open = list.filter(function (s) { return s.end == null; }).length;
    var parts = ["Clock-in/out times in the file are UTC and are shown here in Mountain Time (MST/MDT). Each shift is listed on the day it starts."];
    if (open) parts.push(open + " shift" + (open === 1 ? " has" : "s have") + " no clock-out yet (dashed outline); their hours and amounts may be missing.");
    $("notes").textContent = parts.join(" ");
  }

  // ---------- CSV download ----------
  function csvCell(v) {
    v = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; // keep spreadsheets from treating it as a formula
    return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function download(name, rows) {
    var text = rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n");
    var url = URL.createObjectURL(new Blob(["\uFEFF" + text], { type: "text/csv" }));
    var a = h("a", { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function exportGroups(kind) {
    var r = range(), list = shiftsIn(r[0], r[1]);
    var groups = kind === "billing" ? billingGroups(list) : payGroups(list);
    var rows = [[kind === "billing" ? "Client" : "Caregiver"].concat(kind === "billing" ? ["Payer"] : [],
      ["Service", "Rate", "Shifts", "Hours", kind === "billing" ? "Bill amount" : "Pay amount"])];
    groups.forEach(function (g) {
      g.lines.forEach(function (l) {
        rows.push([g.name].concat(kind === "billing" ? [g.payer] : [],
          [l.service, l.rate, l.n, Math.round(l.hours * 100) / 100, (Math.round(l.amt * 100) / 100).toFixed(2)]));
      });
    });
    var suffix = r[0] === r[1] ? r[0] : r[0] + "_to_" + r[1];
    download((kind === "billing" ? "billing_" : "pay_") + suffix + ".csv", rows);
  }

  // ---------- loading ----------
  function showError(msg) {
    var el = $("load-error");
    el.textContent = msg; el.hidden = !msg;
  }
  function chooseStartDay() {
    var today = todayKey();
    var first = state.shifts[0].day, last = state.shifts[state.shifts.length - 1].day;
    return today >= first && today <= addDays(last, 6) ? today : last;
  }
  function setFileInfo() {
    var first = state.shifts[0].day, last = state.shifts[state.shifts.length - 1].day;
    $("file-info").textContent = state.fileName + " · " + state.shifts.length + " shifts, " +
      prettyDay(first) + " – " + prettyDay(last) + ", " + last.slice(0, 4) + " · Mountain Time";
  }
  async function loadFile(file) {
    showError("");
    try {
      var rows = await window.ScheduleFile.read(file);
      state.shifts = buildShifts(rows);
      state.fileName = file.name;
      state.day = chooseStartDay();
      save();
      setFileInfo();
      render();
    } catch (err) {
      state.shifts = [];
      render();
      showError("Couldn't open " + file.name + ": " + (err && err.message ? err.message : err));
    }
  }
  // Kept only for this browser tab (sessionStorage), so a refresh doesn't lose it.
  function save() {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify({ fileName: state.fileName, shifts: state.shifts })); } catch (e) { /* too big or blocked: fine */ }
  }
  function restore() {
    try {
      var d = JSON.parse(sessionStorage.getItem(STORE_KEY) || "null");
      if (d && d.shifts && d.shifts.length) { state.shifts = d.shifts; state.fileName = d.fileName; state.day = chooseStartDay(); setFileInfo(); }
    } catch (e) { /* ignore */ }
  }

  // ---------- events ----------
  $("file-input").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0];
    if (f) loadFile(f);
    e.target.value = "";
  });
  ["dragover", "dragenter"].forEach(function (t) {
    document.addEventListener(t, function (e) { e.preventDefault(); document.body.classList.add("dragging"); });
  });
  ["dragleave", "drop"].forEach(function (t) {
    document.addEventListener(t, function (e) { e.preventDefault(); if (t === "drop" || !e.relatedTarget) document.body.classList.remove("dragging"); });
  });
  document.addEventListener("drop", function (e) {
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) loadFile(f);
  });

  $("view-week").addEventListener("click", function () { state.view = "week"; render(); });
  $("view-day").addEventListener("click", function () { state.view = "day"; render(); });
  $("prev").addEventListener("click", function () { state.day = addDays(state.day, state.view === "day" ? -1 : -7); render(); });
  $("next").addEventListener("click", function () { state.day = addDays(state.day, state.view === "day" ? 1 : 7); render(); });
  $("today-btn").addEventListener("click", function () { state.day = todayKey(); render(); });
  $("date-pick").addEventListener("change", function (e) { if (e.target.value) { state.day = e.target.value; render(); } });
  $("search").addEventListener("input", function (e) { state.search = e.target.value.trim(); render(); });
  $("show-internal").addEventListener("change", function (e) { state.showInternal = e.target.checked; render(); });
  $("billing-csv").addEventListener("click", function () { exportGroups("billing"); });
  $("pay-csv").addEventListener("click", function () { exportGroups("pay"); });
  document.addEventListener("keydown", function (e) {
    if (!state.shifts.length || /input|select|textarea/i.test((e.target.tagName || ""))) return;
    if (e.key === "ArrowLeft") $("prev").click();
    else if (e.key === "ArrowRight") $("next").click();
  });

  restore();
  render();
})();
