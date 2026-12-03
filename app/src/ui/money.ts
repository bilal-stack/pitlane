/** "€2.05", or the amount with its code if Intl does not know the currency. */
export function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** Reads "1,85" or "1.85" (a phone set to a comma region types a comma). Blank or junk → null. */
export function parsePrice(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,3})?$/.test(t)) return null;
  const v = Number(t);
  return v > 0 ? v : null;
}

/** An amount of money such as a repair bill: "450", "1250,50", "1250.5". Blank or junk → null. */
export function parseAmount(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) return null;
  return Number(t);
}
