const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatMoney(cents) {
  return currency.format(cents / 100);
}

export function parseCents(text) {
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return cents <= 100_000_000 ? cents : null;
}
