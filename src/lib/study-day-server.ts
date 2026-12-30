import { cookies } from "next/headers";
import { studyDayIn, TIMEZONE_COOKIE } from "@/lib/study-day";

/** Today's study day for the current request (YYYY-MM-DD, student's time zone). */
export async function getStudyDay(): Promise<string> {
  const raw = (await cookies()).get(TIMEZONE_COOKIE)?.value;
  return studyDayIn(raw ? safeDecode(raw) : null);
}

function safeDecode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}
