import { formatUnits, parseUnits } from "viem";

/** Trims to a readable length without ever rounding up. */
export function amount(value: bigint, decimals: number, significant = 6): string {
  const [whole, fraction = ""] = formatUnits(value, decimals).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (value === 0n) return "0";
  const leading = whole === "0" ? (fraction.match(/^0*/)?.[0].length ?? 0) : 0;
  const keep = whole === "0" ? leading + 4 : Math.max(0, significant - whole.length);
  if (leading > 7) return "<0.0000001";
  const cut = fraction.slice(0, keep).replace(/0+$/, "");
  return cut ? `${grouped}.${cut}` : grouped;
}

/** Phones set to Arabic or Persian type ١٠٠ or ۱۰۰ for 100, with ٫ or ، as the decimal mark. */
export const plainDigits = (typed: string) => {
  const text = typed.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/[٬\s\u200e\u200f]/g, "");
  // A pasted 1,000 or 1,234,567.5 has thousands commas. A lone comma is a decimal mark, as in 0,5.
  return (/^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(text) ? text.replaceAll(",", "") : text).replace(/[٫،,]/g, ".");
};

/** Null when the text is not a plain positive amount the token can represent. */
export function parseAmount(text: string, decimals: number): bigint | null {
  const clean = text.replace(",", ".");
  if (!/^\d*\.?\d*$/.test(clean) || !/\d/.test(clean)) return null;
  if ((clean.split(".")[1]?.length ?? 0) > decimals) return null;
  return parseUnits(clean as `${number}`, decimals);
}

export const percent = (bps: number) => (bps > 0 && bps < 1 ? "<0.01%" : `${(bps / 100).toFixed(2)}%`);
export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
/** For created tokens. Many end in 5555, so four characters at the end would tell nothing apart. */
export const shortToken = (a: string) => `${a.slice(0, 10)}…${a.slice(-8)}`;

/** A display total in the unit token. */
export const units = (value: number) =>
  value === 0 ? "0" : value < 0.01 ? "<0.01" : value.toLocaleString("en-US", { maximumFractionDigits: value < 1_000 ? 2 : 0 });

/** A price keeps five significant digits, so 1.0033 is not shown as 1. */
export const price = (value: number) => value.toLocaleString("en-US", { maximumSignificantDigits: Math.max(5, Math.trunc(Math.abs(value)).toString().length) });
/** A setting written in dollars, such as "$10,000" or "$0.50". Never used for a market price. */
export const testDollars = (s: string) => Number(s).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(Number(s)) ? 0 : 2 });

/** A market cap in few characters: 950, 5.2K, 1.35M. */
export const short = (value: number) => value.toLocaleString("en-US", { notation: "compact", minimumFractionDigits: value < 1_000 && value % 1 ? 2 : 0, maximumFractionDigits: 2 });
/** A price far below one, written out in full: 0.00000000641. */
export const tinyPrice = (value: number) => value.toLocaleString("en-US", { maximumSignificantDigits: 4, maximumFractionDigits: 20 });
