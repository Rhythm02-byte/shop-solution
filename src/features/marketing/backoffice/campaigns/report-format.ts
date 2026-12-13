/** "107.82 EUR": the API's amount with 2 places and the currency (docs/ui-spec.md money format). */
export function formatMoney(amount: number, currency: string) {
  return `${amount.toFixed(2)} ${currency}`;
}
