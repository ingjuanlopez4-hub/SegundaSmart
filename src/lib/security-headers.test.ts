import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config.mjs";
import { securityHeaders } from "../../security-headers.mjs";

const asMap = (dev: boolean) => Object.fromEntries(securityHeaders({ dev }).map(({ key, value }) => [key, value]));
const directives = (csp: string) =>
  Object.fromEntries(csp.split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]));

describe("cabeceras de seguridad", () => {
  it("se aplican a todas las rutas y ocultan X-Powered-By", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toEqual([{ source: "/:path*", headers: expect.any(Array) }]);
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("bloquea el enmarcado, plugins, <base> y formularios hacia otros orígenes", () => {
    const headers = asMap(false);
    const csp = directives(headers["Content-Security-Policy"]);
    expect(csp["frame-ancestors"]).toEqual(["'none'"]);
    expect(csp["object-src"]).toEqual(["'none'"]);
    expect(csp["base-uri"]).toEqual(["'self'"]);
    expect(csp["form-action"]).toEqual(["'self'"]);
    expect(csp["default-src"]).toEqual(["'self'"]);
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
  });

  it("solo permite scripts y conexiones del propio origen; eval únicamente en desarrollo", () => {
    const prod = directives(asMap(false)["Content-Security-Policy"]);
    const dev = directives(asMap(true)["Content-Security-Policy"]);
    expect(prod["script-src"]).toEqual(["'self'", "'unsafe-inline'"]);
    expect(prod["connect-src"]).toEqual(["'self'"]);
    expect(dev["script-src"]).toContain("'unsafe-eval'");
  });

  it("permite lo que la app usa: vista previa blob:, fotos de Blob y cámara propia para el escáner", () => {
    const headers = asMap(false);
    const csp = directives(headers["Content-Security-Policy"]);
    expect(csp["img-src"]).toEqual(
      expect.arrayContaining(["blob:", "data:", "https://*.public.blob.vercel-storage.com"]),
    );
    expect(csp["worker-src"]).toContain("'self'");
    expect(headers["Permissions-Policy"]).toMatch(/camera=\(self\)/);
    expect(headers["Permissions-Policy"]).toMatch(/geolocation=\(\)/);
  });
});
