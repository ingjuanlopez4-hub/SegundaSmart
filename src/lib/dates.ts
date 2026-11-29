const DEFAULT_TIME_ZONE = "America/Mexico_City";

// Servers (Vercel) run in UTC: formatting without an explicit zone shows a sale
// made at 19:00 in Mexico as the next day. APP_TIME_ZONE overrides the default.
function appTimeZone() {
  const configured = process.env.APP_TIME_ZONE?.trim();
  if (!configured) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("es-MX", { timeZone: configured });
    return configured;
  } catch {
    return DEFAULT_TIME_ZONE; // An invalid zone must not break the sales page.
  }
}

export function formatSaleDate(date: Date) {
  return new Intl.DateTimeFormat("es-MX", {
    timeZone: appTimeZone(),
    day: "numeric",
    month: "numeric",
    year: "numeric",
  }).format(date);
}
