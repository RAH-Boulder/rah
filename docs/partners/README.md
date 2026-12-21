# Referral Partners (moved)

The Referral Partners page (check-ins, visit notes, follow-ups, driving routes) now runs
inside Google from the partners Google Sheet's own script, and only the owner's Google
account can open it. Its code is in `apps-script/partners/` (`Code.gs` and `Index.html`),
with setup steps in `apps-script/README.md` ("Referral partners page").

This folder only holds a "moved" notice. `erase.js` removes the copy of visits, notes and
the sync passcode that the old version of this page saved in the browser
(`rah-partners-v1` and `rah-partners-geo-v1`).

To change the page: edit `apps-script/partners/Index.html` (the page) or `Code.gs` (saving
to the sheet), test in a browser with a stand-in for `google.script.run`, then the owner
pastes the files into Apps Script and deploys a **New version** of the existing deployment.
