// Shows any error in this page's code in a red box at the top, so it can be reported.
(function () {
  "use strict";
  function show(msg) {
    var box = document.getElementById("page-error");
    if (!box) {
      box = document.createElement("div");
      box.id = "page-error";
      box.setAttribute("role", "alert");
      box.style.cssText = "background:#b5303a;color:#fff;padding:12px 16px;font:600 15px/1.4 system-ui,sans-serif;position:sticky;top:0;z-index:100";
      (document.body || document.documentElement).insertBefore(box, (document.body || document.documentElement).firstChild);
    }
    box.textContent = "Something went wrong on this page. Please send a screenshot of this to Claude: " + msg;
  }
  window.addEventListener("error", function (e) { show((e.message || "error") + (e.filename ? " (" + e.filename.split("/").pop() + ":" + e.lineno + ")" : "")); });
  window.addEventListener("unhandledrejection", function (e) { show(String(e.reason && e.reason.message || e.reason)); });
})();
