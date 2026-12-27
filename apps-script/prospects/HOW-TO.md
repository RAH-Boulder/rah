# Prospect Follow-ups: step-by-step guide

**The link for everyone:**
https://script.google.com/a/macros/seniorcareboulder.com/s/AKfycbzUBEzN7eEroQA-mZo5ELa1Wb0gzW14itQsl6cTFZMRpNbLstP4BTEmA-I2LJ-4MGflFA/exec

It only opens for people signed in to a seniorcareboulder.com Google account who are listed in
the Staff tab (plus shana@ and caremanager@).

## Part 1: Set it up (once, about 15 minutes)

Do this on a computer, signed in to **shana@seniorcareboulder.com**.

### Step 1: Make the Google Sheet
1. Go to **sheets.google.com**.
2. Click **Blank spreadsheet**.
3. Click "Untitled spreadsheet" at the top left and name it **Prospect Follow-ups**.
4. Click **File → Settings**. Set **Time zone** to **(GMT-07:00) Denver**. Click **Save settings**.

### Step 2: Open the script editor
1. In the sheet, click **Extensions → Apps Script**. A new tab opens.
2. At the top left, click "Untitled project" and name it **Prospect Follow-ups**.

### Step 3: Paste in the first file (Code.gs)
1. In a new tab, open the code on GitHub:
   https://github.com/RAH-Boulder/rah/blob/main/apps-script/prospects/Code.gs
   (Until the code is merged into main, use this link instead:
   https://github.com/RAH-Boulder/rah/blob/claude/eager-planck-r32ik1/apps-script/prospects/Code.gs)
2. Click the **Copy raw file** button (two overlapping squares, top right of the code).
3. Go back to the Apps Script tab. Click inside the code area, press **Ctrl+A** (Mac: **Cmd+A**) to
   select everything, then **Ctrl+V** (Mac: **Cmd+V**) to paste over it.
4. Click the **Save** icon (the floppy disk).

### Step 4: Paste in the second file (Index)
1. In Apps Script, click the **+** next to **Files**, then **HTML**.
2. Type the name **Index** (capital I, nothing else) and press Enter.
3. Open the second file on GitHub:
   https://github.com/RAH-Boulder/rah/blob/main/apps-script/prospects/Index.html
   (or, until merged: https://github.com/RAH-Boulder/rah/blob/claude/eager-planck-r32ik1/apps-script/prospects/Index.html)
4. Click **Copy raw file**, go back to Apps Script, select everything in **Index.html**, and paste over it.
5. Click **Save**.

### Step 5: Turn it into a web page
1. Click the blue **Deploy** button (top right) → **New deployment**.
2. Click the gear ⚙ next to "Select type" → **Web app**.
3. Fill in:
   - Description: **Prospect Follow-ups**
   - Execute as: **Me**
   - Who has access: **Anyone within Senior Care Boulder** (your organization)
4. Click **Deploy**.
5. Click **Authorize access**, choose your account, and click **Allow**.
   If you see "Google hasn't verified this app", click **Advanced**, then **Go to Prospect
   Follow-ups (unsafe)**. It's safe: it's your own script.
6. Copy the **Web app URL** (it ends in `/exec`). This is the link everyone will use.

### Step 6: Open it the first time
1. Paste the Web app URL into your browser and open it. This sets up the sheet's tabs.
2. Click **Turn on daily emails** (the yellow bar at the top).

### Step 7: Send yourself a test email
1. Go back to the Google Sheet and reload the page.
2. A **Prospects** menu appears at the top (next to Help). Click **Prospects → Send a test email
   to both addresses**. Allow access if asked.
3. Check your inbox for the sample email.

### Step 8: Give access to staff
1. In the Google Sheet, click the **Staff** tab at the bottom.
2. For each person, type their work email in the **Email** column and their first name in the
   **Name** column (that's filled in as the sender's first name in their texts).
3. You and caremanager@seniorcareboulder.com already have access. You don't need to add yourselves.
4. Send everyone the Web app URL and ask them to bookmark it (on their phone too).

**Don't share the Google Sheet itself** with staff. They only need the link.

---

## Part 2: Everyday use

### Add a new prospect
1. Open the link and click **+ Add prospect**.
2. Type the prospect's **first name** and **last name**, and their **email** if you have it (for the
   welcome email). Under **Who's the care for?** choose mom, dad, yourself,
   your loved one, or **a name** (then type their name). Pick the **referral source**
   (choose "Other…" if it's not in the list).
3. **First contact (Day 1)** is always today, the day you add them. (To fix a wrong date later,
   click the prospect's name, then **Edit details**.)
4. If you've already texted them today, tick **I've already sent the Day 1 text**.
5. Click **Save**. If you didn't tick the box, the Day 1 text is emailed right away.

### Send the welcome email (Day 1)
The welcome email goes to the prospect's own email address, from shana@seniorcareboulder.com,
with the three PDFs attached (Agency Profile Sheet, Choosing the Right Home Care Agency, Client
Resource Manual).
1. Open the link. Under **Texts to send now**, the prospect's **Day 1** text has a
   **✉ Send welcome email** button. (It's also in the prospect's details: click their name.)
2. Click it and click **OK** to confirm. It's sent right away.
3. The page then shows "Welcome email sent … by you", so nobody sends it twice. To send it again
   anyway, click the prospect's name, then **Send again**.

No button? The prospect has no email address: click their name → **Edit details** and add it.
To see exactly what they'll get, click their name → **Preview the welcome email**.

### Change the welcome email's wording or attachments
- **Wording:** in the Google Sheet, open the **Welcome email** tab (it appears after the page is
  opened once) and edit the **Value** column next to **Subject** or **Message**. `{first}` is the
  prospect's first name. Lines starting with `1.` `2.` `3.` become a numbered list, lines
  starting with `* ` become bullet points, and `**words between double stars**` are bold. You can
  also make words bold right in the cell: double-click the cell, select the words, press **Ctrl+B**
  (Mac: **Cmd+B**). To go back to the standard wording, delete everything in the Message cell and
  open the website once: it's filled in again.
- **Sender's name** (what the prospect sees in their inbox): the **From name** row. It's "Shana"
  unless you change it.
- **Attachments:** they come from a saved draft in shana@seniorcareboulder.com's Gmail with the
  subject **Welcome email attachments**. Every file attached to that draft goes with each welcome
  email. To change the PDFs, open the draft in Gmail's **Drafts** folder, add or remove files, and
  close it. Never send or delete that draft.
- **Signature:** under "Warm regards, Shana" the email has the phone number, the award badges, the
  Caring.com and Google review buttons, and the website link. These are built into the code
  (Code.gs and Signature.gs); ask Claude to change them.

### When a "Text due" email arrives
1. Open the email. The text is already written, with the prospect's name filled in.
2. Send the text from your phone. On the page, **Open in Messages** fills it in for you, or use
   **Copy text** and paste it.
3. Click **✓ Mark as sent** in the email.
4. Done. If the other person clicks their button later, they'll see it was already sent and by whom.

Clicked by mistake? Click **Undo — I haven't sent it** on the page that opens.

### If the prospect responds or isn't interested: make texting inactive
1. Open the link. Find the prospect under **Texts to send now** or **All prospects**.
2. Click the **Make inactive…** box next to them and choose the reason: **Responded**,
   **Not interested**, **Became a client**, and so on.
3. That's it. No more texts will be emailed for them. (Clicked the wrong one? Click **Undo**.)

To start texting them again: tick **Show inactive and finished** under All prospects, then click
**Make active** next to their name.

### Change the wording of a text
In the Google Sheet, open the **Messages** tab and edit the **Message** column. Keep the words in
curly brackets: `{first}` (prospect's first name), `{careFor}` (who the care is for), `{source}`
(referral source) and `{sender}` (your name).

### Add a referral source
In the Google Sheet, open the **Referral sources** tab and type it in a new row.

---

## If something isn't working

- **"You don't have access"**: the page shows which email Google sees. Add exactly that email
  to the Staff tab.
- **The email button asks you to sign in**: sign in with your **@seniorcareboulder.com** account.
- **No emails are coming**:
  1. Open the link and check the top of the page for a yellow bar ("Daily emails are off" or
     "A reminder email couldn't be sent"). It says what's wrong.
  2. In the Google Sheet, click **Prospects → Send a test email to both addresses**. Check both
     inboxes, and the **Spam** folder.
  3. The script must be set up from **shana@seniorcareboulder.com**. If it was set up from a
     different Google account, emails won't go out.
- **"You do not have permission to call MailApp.sendEmail"**: Google wasn't given permission to
  send email (the "Send email as you" box wasn't ticked when you clicked Allow). To fix it:
  1. In Apps Script, paste this at the bottom of **Code.gs** and click **Save**:
     ```
     function emailCheck() {
       MailApp.sendEmail("shana@seniorcareboulder.com", "Prospect Follow-ups email test", "Email works.");
     }
     ```
  2. Choose **emailCheck** in the dropdown next to **Debug** and click **▷ Run** (not Debug).
  3. When the permission box appears, click **Review permissions**, tick **Select all**, and
     click **Continue**.
  4. Then **Deploy → Manage deployments → ✏ → New version → Deploy**.
- **"The welcome email wasn't sent"**: the red message says why. Usually the Gmail draft
  **Welcome email attachments** is missing (it was sent or deleted) or has no PDFs attached. Fix it
  and click the button again. In the sheet,
  **Prospects → Send a test welcome email to me** sends you a sample to check.
- **After changing the code**: in Apps Script click **Deploy → Manage deployments**, click the
  pencil ✏, set **Version** to **New version**, and click **Deploy**. The link stays the same.
