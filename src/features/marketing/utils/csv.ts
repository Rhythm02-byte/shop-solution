// Excel and similar programs run a cell that starts with = + - @ as a formula, and typed text (an
// email address, a campaign name) may start with those, so such text gets a leading apostrophe.
// Numbers are written as they are: a negative ROI must stay a number.
function cell(value: string | number | null) {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function toCsv(rows: (string | number | null)[][]) {
  return rows.map((row) => row.map(cell).join(",")).join("\r\n");
}

export function csvResponse(csv: string, filename: string) {
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
