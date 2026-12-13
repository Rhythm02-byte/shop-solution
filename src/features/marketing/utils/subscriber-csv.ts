// Excel and similar programs run a cell that starts with = + - @ as a formula, and an email
// address may start with those, so such cells get a leading apostrophe.
function cell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function subscribersToCsv(
  rows: {
    email: string;
    status: string;
    consentAt: string | null;
    createdAt: string;
  }[],
) {
  return [
    ["email", "status", "consentAt", "createdAt"],
    ...rows.map((r) => [r.email, r.status, r.consentAt ?? "", r.createdAt]),
  ]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
