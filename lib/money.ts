// Money and rates stay strings end to end: validated by pattern, stored in
// Decimal columns, and formatted from the string, never through a JS number.

// Unit price: up to 10 integer digits (fits Decimal(12, 2)) and 2 decimals.
export const DECIMAL_2DP = /^\d{1,10}(\.\d{1,2})?$/;

// Percentage rate: up to 3 integer digits and 2 decimals; range checked separately.
export const RATE_2DP = /^\d{1,3}(\.\d{1,2})?$/;

// True when a RATE_2DP string is between 0 and 100 inclusive.
export function isRateInRange(rate: string): boolean {
  const [whole, fraction = ""] = rate.split(".");
  const integer = whole.replace(/^0+(?=\d)/, "");
  if (integer.length < 3) return true;
  return integer === "100" && /^0*$/.test(fraction);
}

export function formatMoney(amount: string, currency: string | null): string {
  // Amounts are stored with 2 decimals, so always show exactly 2 whatever the
  // currency's usual minor units (e.g. JPY shows "¥150.50", not "¥151").
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  const format = currency
    ? new Intl.NumberFormat("en", { style: "currency", currency, ...digits })
    : new Intl.NumberFormat("en", digits);
  // Intl formats numeric strings exactly, so no float conversion is needed.
  return format.format(amount as Intl.StringNumericLiteral);
}

// "20.00" -> "20%", "5.50" -> "5.5%", "0.00" -> "0%", "010" -> "10%".
export function formatPercent(rate: string): string {
  const trimmed = rate.includes(".") ? rate.replace(/\.?0+$/, "") : rate;
  return `${trimmed.replace(/^0+(?=\d)/, "")}%`;
}
