// Settings for the Caregiver Compliance page. See README.md.
window.CAREGIVERS_CONFIG = {
  // The Apps Script web app URL (ends in /exec) for the private Google Sheet that holds the
  // caregiver list. Leave empty and the page asks for it on each computer instead.
  // Setup: apps-script/README.md ("Caregiver compliance sheet").
  sheetUrl: "https://script.google.com/macros/s/AKfycbxmZyT5Ea9ynf8CCWWX7Y5LiLko84JZSX89uTTL4Gk9z-o4LguPo9MKgc_Rtbfixuty/exec",

  // Show licenses and insurances that have expired or expire within this many days.
  expiringDays: 10,

  // Show annual training that is overdue or due within this many days.
  trainingDays: 30,

  // Annual training is due this many months after the hire date, then this many months after
  // each previous due date. A due date on a Saturday moves to Friday, on a Sunday to Monday.
  trainingMonths: 11,

  // "Copy message" text. {first} = first name, {item} = driver's license / car insurance,
  // {date} = MM/DD, {when} = "is expiring soon on" or "expired on".
  // Annual training "Copy text message" (shown a week after the first training email).
  // {first} = first name, {date} = e.g. Fri 1/11, {link} = the training site.
  trainingText: "Hi {first}! Friendly reminder from Right at Home: your Annual Caregiver Training is due {date}. It takes about 1.5 hours (paid): {link} Thank you!",
  trainingTextLate: "Hi {first}! Friendly reminder from Right at Home: your Annual Caregiver Training was due {date}. Please complete it as soon as you can (about 1.5 hours, paid): {link} Thank you!",
  trainingLink: "https://rah-boulder.github.io/rah/carer-training/",

  message: "Hi {first}! It looks like your {item} {when} {date}. Can you please send us your updated {item}? We need to have it to continue to assign shifts. Thank you!"
};
