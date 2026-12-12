import { afterEach, describe, expect, it, vi } from "vitest";
import { formatSaleDate } from "./dates";

afterEach(() => vi.unstubAllEnvs());

describe("formatSaleDate", () => {
  it("muestra el día de México aunque en UTC ya sea el día siguiente", () => {
    // 19:30 del 28 de noviembre en Ciudad de México (UTC-6) = 01:30 UTC del 29.
    expect(formatSaleDate(new Date("2026-11-29T01:30:00Z"))).toBe("28/11/2026");
    expect(formatSaleDate(new Date("2026-11-29T06:00:00Z"))).toBe("29/11/2026");
  });

  it("respeta APP_TIME_ZONE y vuelve a México si la zona no es válida", () => {
    vi.stubEnv("APP_TIME_ZONE", "UTC");
    expect(formatSaleDate(new Date("2026-11-29T01:30:00Z"))).toBe("29/11/2026");
    vi.stubEnv("APP_TIME_ZONE", "Marte/Olympus");
    expect(formatSaleDate(new Date("2026-11-29T01:30:00Z"))).toBe("28/11/2026");
  });
});
