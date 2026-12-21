// Settings for the Shift Schedule page. See README.md.
window.SCHEDULE_CONFIG = {
  // The schedule file's clock-in/out times are UTC; they are shown in this time zone.
  // "America/Denver" is US Mountain Time and switches between MST and MDT automatically.
  timeZone: "America/Denver",

  // First day of the week view: 0 = Sunday, 1 = Monday, ... 6 = Saturday.
  weekStartsOn: 0,

  // Shifts for these client names are agency time (on-call, training), not billable visits.
  // The "On-call & training" checkbox shows or hides them.
  internalClients: ["RAH On-Call", "RAH Training"]
};
