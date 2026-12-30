/**
 * PDF extraction runs in a function capped at 300 s. A row still marked
 * "processing" well past that was interrupted and will never finish, so show
 * it as failed instead of leaving the student waiting on a spinner.
 */
export const PROCESSING_TIMEOUT_MS = 10 * 60 * 1000;

export const INTERRUPTED_MESSAGE =
  "Processing was interrupted before it finished. Delete this and upload the PDF again.";

export function effectiveStatus<S extends string>(
  status: S,
  createdAt: string | null | undefined,
  now: number = Date.now(),
): S | "error" {
  if (status !== "processing" || !createdAt) return status;
  return now - Date.parse(createdAt) > PROCESSING_TIMEOUT_MS ? "error" : status;
}
