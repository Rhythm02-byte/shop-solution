// User-facing texts from docs/ui-spec.md, sections 5 and 6. Kept in one place so tests can use them.

export const texts = {
  unavailable:
    "The marketing service is not available. Please try again later.",
  forbidden: "You do not have permission to manage discount codes.",
  checkFields: "Please check the marked fields.",
  codeExists: "This code already exists. Choose a different code.",
  codeGone: "This code no longer exists. Please reload the list.",
  loading: "Loading discount codes …",
  empty: "No discount codes yet.",
  emptyFiltered: "No codes match this filter.",
  created: (code: string) => `Code ${code} was created.`,
  deactivated: (code: string) => `Code ${code} was deactivated.`,
  field: {
    codeRequired: "Enter a code.",
    codeFormat: "Use 3 to 32 letters, digits, - or _.",
    percent: "Enter a percentage between 0.01 and 100.",
    fixed: "Enter an amount greater than 0, with at most 2 decimals.",
    currency: "Enter a 3-letter currency code, such as EUR.",
    validTo: "The end date must be after the start date.",
    wholeNumber: "Enter a whole number of 1 or more.",
    perCustomer: "Uses per customer cannot be higher than total uses.",
    minOrderTotal: "Enter an amount of 0 or more, with at most 2 decimals.",
    scopeTooMany: "Enter at most 100 IDs.",
    scopeIds: "Enter IDs separated by commas, such as p-1, p-2.",
  },
} as const;
