// Tailwind class sets that read the design tokens from docs/tokens.css (see docs/DESIGN.md).
// Applied on top of the components in src/components/ui/.

export const focusRing =
  "outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:shadow-[var(--focus-ring)]";

export const pageText =
  "font-[family-name:var(--font-family)] text-[length:var(--font-size-body)] text-[var(--color-text)]";

export const pageHeading =
  "text-[length:var(--font-size-heading)] font-semibold leading-tight";

const buttonBase = `h-auto min-h-10 rounded-[var(--radius)] px-[var(--space-3)] py-[var(--space-2)] text-[length:var(--font-size-body)] font-medium ${focusRing} disabled:opacity-60`;

export const primaryButton = `${buttonBase} border border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-contrast)] hover:bg-[var(--color-primary)] hover:brightness-110`;

export const secondaryButton = `${buttonBase} border border-[var(--color-primary)] bg-[var(--color-background)] text-[var(--color-primary)] hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]`;

export const inputBox = `h-auto min-h-10 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-background)] px-[var(--space-2)] py-[var(--space-1)] text-[length:var(--font-size-body)] text-[var(--color-text)] md:text-[length:var(--font-size-body)] ${focusRing} aria-invalid:border-[var(--color-error)] aria-invalid:ring-0`;
