import { toCsv } from "./csv";

export function subscribersToCsv(
  rows: {
    email: string;
    status: string;
    consentAt: string | null;
    createdAt: string;
  }[],
) {
  return toCsv([
    ["email", "status", "consentAt", "createdAt"],
    ...rows.map((r) => [r.email, r.status, r.consentAt ?? "", r.createdAt]),
  ]);
}
