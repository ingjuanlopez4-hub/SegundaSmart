// Sin dependencias de servidor: también se usa en la demo del navegador.
export const reportZone = "America/Hermosillo";
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: reportZone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", hourCycle: "h23",
});

export function parts(date: Date) {
  return Object.fromEntries(calendar.formatToParts(date).map(part => [part.type, part.value]));
}

export function reportDay(now = new Date()) {
  const { year, month, day } = parts(now);
  return `${year}-${month}-${day}`;
}

// Convierte la medianoche del calendario local a su instante UTC.
export function midnight(utc: number) {
  const local = parts(new Date(utc));
  const represented = Date.UTC(+local.year, +local.month - 1, +local.day, +local.hour);
  return utc + (utc - represented);
}

/** Día actual en Hermosillo, como rango UTC [start, end). */
export function todayRange(now = new Date()) {
  const local = parts(now);
  const day = Date.UTC(+local.year, +local.month - 1, +local.day);
  return {
    start: midnight(day), end: midnight(day + 86_400_000),
    label: new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(day),
  };
}

