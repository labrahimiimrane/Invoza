export { cn } from "cn"

const DATE_FORMAT = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })

// "2026-11-18" -> "Nov 18, 2026". Formatted in UTC so a date-only value never shifts a day.
export function formatDate(value: string): string {
  return DATE_FORMAT.format(new Date(`${value}T00:00:00Z`))
}
