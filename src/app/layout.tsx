import type { Metadata, Viewport } from "next";
import { AMOUNTS_INIT_SCRIPT } from "@/lib/amount-privacy";
import { THEME_COLORS, THEME_INIT_SCRIPT } from "@/lib/theme";
import { NavigationWake } from "@/components/NavigationWake";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "SegundaSmart", template: "%s · SegundaSmart" },
  description: "Inventario y catálogo para negocios de segunda mano",
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.claro },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.oscuro },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // data-theme lo fija el script antes de hidratar; la advertencia solo aplica a <html>.
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT + AMOUNTS_INIT_SCRIPT }} />
      </head>
      <body>
        <a className="skip-link" href="#contenido">Saltar al contenido</a>
        <NavigationWake />
        {children}
      </body>
    </html>
  );
}
