export function agricoErrorMessage(error: unknown, fallback: string): string {
  const message = typeof error === "string" ? error : (error as { message?: unknown } | null)?.message;
  if (typeof message !== "string") return fallback;

  return message.trim().replace(/^Error:\s*/i, "").split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !/^(?:ORA-06512:|at\s)/i.test(line))
    .map(line => line.replace(/^ORA-\d{5}:\s*/i, ""))
    .join(" ").trim() || fallback;
}
