const MAX_PENCE = 2_147_483_647; // Postgres integer

/** Turns what someone typed ("£1,200", "45.5") into whole pence, or null if it isn't an amount. */
export function parsePounds(input: string): number | null {
  const match = input.trim().match(/^£?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const pence = Number(match[1].replaceAll(",", "") + (match[2] ?? "").padEnd(2, "0"));
  return pence <= MAX_PENCE ? pence : null;
}

/** 120050 becomes "£1,200.50". */
export function formatPence(pence: number): string {
  return `£${penceToInput(pence).replace(/\B(?=(\d{3})+\.)/g, ",")}`;
}

/** 120050 becomes "1200.50", for filling in a field. */
export function penceToInput(pence: number): string {
  const digits = String(pence).padStart(3, "0");
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
