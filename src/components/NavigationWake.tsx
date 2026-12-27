"use client";

import { startTransition, useEffect, useState } from "react";

const every = 400;
const during = 15_000;

/**
 * En Next 15.5 una navegación puede quedar suspendida aunque su respuesta ya haya llegado.
 * Cualquier actualización de React la retoma, así que se provoca una periódicamente tras cada
 * interacción. Va como transición para no interrumpir la escritura ni un render en curso.
 */
export function NavigationWake() {
  const [, wake] = useState(0);
  useEffect(() => {
    let timer = 0;
    let until = 0;
    const tick = () => {
      startTransition(() => wake(count => count + 1));
      timer = Date.now() < until ? window.setTimeout(tick, every) : 0;
    };
    const start = () => {
      until = Date.now() + during;
      if (!timer) timer = window.setTimeout(tick, every);
    };
    const events = ["click", "submit", "popstate"] as const;
    for (const event of events) window.addEventListener(event, start, true);
    return () => {
      window.clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, start, true);
    };
  }, []);
  return null;
}
