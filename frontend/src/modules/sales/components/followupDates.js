// Local-time date helpers for the follow-up forms. toISOString() would give the UTC date,
// which is "yesterday" for early-morning IST users.
export const toLocalDateStr = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const toLocalTimeStr = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export const addDays = (days, base = new Date()) => {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
};

export const QUICK_DATES = [
  { label: "Tomorrow", days: 1 },
  { label: "In 3 days", days: 3 },
  { label: "Next week", days: 7 },
];

export const FOLLOWUP_TYPES = ["Call", "WhatsApp", "Email", "Meeting"];

export const LEAD_STATUSES = ["New", "Contacted", "Follow-up", "Interested", "Converted", "Lost"];

export const isClosedStatus = (status) => status === "Converted" || status === "Lost";
