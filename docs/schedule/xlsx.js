// Reads the first worksheet of an .xlsx file (or a .csv file) into rows of cell values,
// entirely in the browser. No library: .xlsx is a zip of XML files, unzipped here with the
// browser's built-in DecompressionStream.
(function () {
  "use strict";

  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  // Lists the files in a zip: name -> {method, offset, size}.
  function zipEntries(bytes) {
    var eocd = -1;
    for (var i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (u32(bytes, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("This doesn't look like an .xlsx file.");
    var count = u16(bytes, eocd + 10);
    var p = u32(bytes, eocd + 16);
    var dec = new TextDecoder();
    var out = {};
    for (var n = 0; n < count; n++) {
      if (u32(bytes, p) !== 0x02014b50) throw new Error("The .xlsx file looks damaged.");
      var method = u16(bytes, p + 10);
      var csize = u32(bytes, p + 20);
      var nameLen = u16(bytes, p + 28), extraLen = u16(bytes, p + 30), commentLen = u16(bytes, p + 32);
      var local = u32(bytes, p + 42);
      var name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
      out[name] = { method: method, local: local, size: csize };
      p += 46 + nameLen + extraLen + commentLen;
    }
    return out;
  }

  async function readEntry(bytes, entries, name) {
    var e = entries[name];
    if (!e) return null;
    var lh = e.local;
    var start = lh + 30 + u16(bytes, lh + 26) + u16(bytes, lh + 28);
    var data = bytes.subarray(start, start + e.size);
    if (e.method === 0) return new TextDecoder().decode(data);
    if (e.method !== 8) throw new Error("The .xlsx file uses an unsupported compression.");
    var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return await new Response(stream).text();
  }

  function parseXml(text) {
    var doc = new DOMParser().parseFromString(text, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("The .xlsx file looks damaged.");
    return doc;
  }

  function textOf(el) {
    // Joins every <t> inside (rich text has several runs), skipping phonetic hints.
    var ts = el.getElementsByTagName("t"), s = "";
    for (var i = 0; i < ts.length; i++) {
      if (ts[i].parentNode && ts[i].parentNode.localName === "rPh") continue;
      s += ts[i].textContent;
    }
    return s;
  }

  function colIndex(ref) {
    var m = /^([A-Z]+)/.exec(ref || ""), n = 0;
    if (!m) return -1;
    for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64);
    return n - 1;
  }

  async function readXlsx(buffer) {
    var bytes = new Uint8Array(buffer);
    var entries = zipEntries(bytes);

    // Find the first sheet through workbook.xml and its relationships.
    var sheetPath = "xl/worksheets/sheet1.xml";
    var wbText = await readEntry(bytes, entries, "xl/workbook.xml");
    var relText = await readEntry(bytes, entries, "xl/_rels/workbook.xml.rels");
    if (wbText && relText) {
      var sheet = parseXml(wbText).getElementsByTagName("sheet")[0];
      var rid = sheet && (sheet.getAttribute("r:id") ||
        sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id"));
      var rels = parseXml(relText).getElementsByTagName("Relationship");
      for (var r = 0; r < rels.length; r++) {
        if (rels[r].getAttribute("Id") === rid) {
          var t = rels[r].getAttribute("Target");
          sheetPath = t.charAt(0) === "/" ? t.slice(1) : "xl/" + t.replace(/^\.\//, "");
        }
      }
    }

    var shared = [];
    var ssText = await readEntry(bytes, entries, "xl/sharedStrings.xml");
    if (ssText) {
      var sis = parseXml(ssText).getElementsByTagName("si");
      for (var s = 0; s < sis.length; s++) shared.push(textOf(sis[s]));
    }

    var sheetText = await readEntry(bytes, entries, sheetPath);
    if (!sheetText) throw new Error("Couldn't find a worksheet in the .xlsx file.");
    var rowsEl = parseXml(sheetText).getElementsByTagName("row");
    var rows = [];
    for (var i = 0; i < rowsEl.length; i++) {
      var cells = rowsEl[i].getElementsByTagName("c"), row = [];
      for (var j = 0; j < cells.length; j++) {
        var c = cells[j], type = c.getAttribute("t"), col = colIndex(c.getAttribute("r"));
        if (col < 0) col = row.length;
        var vEl = c.getElementsByTagName("v")[0], v = vEl ? vEl.textContent : null, val;
        if (type === "s") val = v == null ? null : shared[+v];
        else if (type === "inlineStr") val = textOf(c);
        else if (type === "str" || type === "e") val = v;
        else if (type === "b") val = v === "1";
        else val = v == null || v === "" ? null : Number(v);
        row[col] = val;
      }
      rows.push(row);
    }
    return rows;
  }

  function readCsv(text) {
    var rows = [], row = [], field = "", q = false;
    text = text.replace(/^\uFEFF/, "");
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += ch;
      } else if (ch === '"') q = true;
      else if (ch === ",") { row.push(field); field = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(field); rows.push(row); row = []; field = "";
      } else field += ch;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  window.ScheduleFile = {
    read: async function (file) {
      if (/\.csv$/i.test(file.name)) return readCsv(await file.text());
      if (/\.xls$/i.test(file.name)) throw new Error("Old .xls files can't be read. Save it as .xlsx or .csv and try again.");
      return readXlsx(await file.arrayBuffer());
    }
  };
})();
