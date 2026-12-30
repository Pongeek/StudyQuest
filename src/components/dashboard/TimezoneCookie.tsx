"use client";

import { useEffect } from "react";
import { TIMEZONE_COOKIE } from "@/lib/study-day";

/** Tells the server the browser's time zone so streak days end at local midnight. */
export default function TimezoneCookie() {
  useEffect(() => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timeZone) return;
    document.cookie = `${TIMEZONE_COOKIE}=${encodeURIComponent(timeZone)}; path=/; max-age=31536000; samesite=lax`;
  }, []);
  return null;
}
