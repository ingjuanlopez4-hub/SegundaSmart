"use client";

import { useEffect } from "react";

export function FlashNotice({ param, children, error = false }: { param: string; error?: boolean; children: React.ReactNode }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete(param);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, [param]);

  return <div className={error ? "alert" : "alert success"} role={error ? "alert" : "status"}>{children}</div>;
}
