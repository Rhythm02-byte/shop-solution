/** Resolve a link within the configured shop origin; strip any caller-supplied attribution. */
export function getSafeDestination(raw: string | null, baseUrl: string) {
  const root = new URL("/", baseUrl);
  try {
    const destination = new URL(raw ?? "/", root);
    if (
      destination.origin === root.origin &&
      ["http:", "https:"].includes(destination.protocol) &&
      !destination.username &&
      !destination.password
    ) {
      destination.searchParams.delete("mkt");
      return destination;
    }
  } catch {
    // Invalid URLs use the shop's home page.
  }
  return root;
}
