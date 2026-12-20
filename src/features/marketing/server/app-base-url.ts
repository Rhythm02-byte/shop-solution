import "server-only";

/** The shop's public address, used in the links of Marketing's emails. */
export function appBaseUrl() {
  return process.env.BETTER_AUTH_URL?.trim() || "http://localhost:3000";
}
