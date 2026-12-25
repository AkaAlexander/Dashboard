"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { navigationDone } from "@/lib/motion";

/** Tells a smooth navigation that the new page is on screen, so the cross-fade can run. */
export function RouteSignal() {
  const path = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => navigationDone(), [path, search]);
  return null;
}
