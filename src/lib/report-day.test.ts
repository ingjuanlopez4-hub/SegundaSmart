import { expect, it } from "vitest";
import { reportDay } from "./report-day";

it("cambia el día de agenda a medianoche de Hermosillo", () => {
  expect(reportDay(new Date("2027-01-01T06:59:59Z"))).toBe("2026-12-31");
  expect(reportDay(new Date("2027-01-01T07:00:00Z"))).toBe("2027-01-01");
});
