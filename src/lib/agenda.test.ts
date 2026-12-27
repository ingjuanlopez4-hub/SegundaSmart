import { expect, it } from "vitest";
import { groupAgenda, lastContact } from "./agenda";
import { dayKey } from "./report-day";

it("usa el día de Hermosillo aunque UTC ya haya cambiado de año", () => {
  const newYear = new Date("2027-01-01T06:59:00Z");
  expect(dayKey(newYear)).toBe("2026-12-31");
  expect(dayKey(newYear, 1)).toBe("2027-01-01");
  expect(dayKey(new Date("2027-01-01T07:00:00Z"))).toBe("2027-01-01");
  expect(dayKey(new Date("2028-02-28T12:00:00Z"), 1)).toBe("2028-02-29");
});

it("ordena por urgencia, separa pendientes heredados y omite grupos vacíos", () => {
  const row = (id: string, dueOn?: string) => ({ id, followUp: dueOn ? { dueOn } : null });
  const rows = [row("sin"), row("mañana", "2027-01-01"), row("hoy", "2026-12-31"), row("ayer", "2026-12-30"), row("antes", "2026-12-01")];
  expect(groupAgenda(rows, "2026-12-31").map(g => [g.title, g.rows.map(r => r.id)])).toEqual([
    ["Vencidos", ["antes", "ayer"]], ["Hoy", ["hoy"]], ["Próximos", ["mañana"]], ["Sin fecha", ["sin"]],
  ]);
  expect(groupAgenda([], "2026-12-31")).toEqual([]);
});

it("no cuenta los vínculos de caja como contacto", () => {
  const [created, contacted, linked] = [1, 2, 3].map(day => new Date(Date.UTC(2026, 11, day)));
  const events = [{ status: "Ganada", createdAt: linked }, { status: "Apartado vinculado", createdAt: linked },
    { status: "Contactada", createdAt: contacted }];
  expect(lastContact({ createdAt: created, events })).toBe(contacted);
  expect(lastContact({ createdAt: created, events: [] })).toBe(created);
});
