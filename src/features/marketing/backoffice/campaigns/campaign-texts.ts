// User-facing texts of the campaign and Outbox screens (MAR-24). Kept in one place so tests use them.

export const campaignTexts = {
  heading: "Campaigns",
  newHeading: "New campaign",
  editHeading: "Edit campaign",
  loading: "Loading campaigns …",
  loadingOne: "Loading campaign …",
  empty: "No campaigns yet.",
  emptyFiltered: "No campaigns match this filter.",
  unavailable:
    "The marketing service is not available. Please try again later.",
  forbidden: "You do not have permission to manage campaigns.",
  notFound: "This campaign does not exist.",
  checkFields: "Please check the marked fields.",
  created: (name: string) => `Campaign "${name}" was saved as a draft.`,
  saved: "Changes saved.",
  notEditable:
    "This campaign was already sent and can no longer be edited. The page now shows its current state.",
  previewNote:
    'When sent, each email gets a tracked shop link ("Visit our shop: …/m/c/…") and an unsubscribe link. Links you write in the body are sent as they are.',
  confirmTitle: (name: string) => `Send "${name}"?`,
  confirmCount: (count: number) =>
    `This will email ${count} ${count === 1 ? "subscriber" : "subscribers"} (status: subscribed). This cannot be undone.`,
  noRecipients: "No subscribed recipients. Nobody would receive this campaign.",
  countLoading: "Counting recipients …",
  countUnavailable:
    "The number of recipients could not be loaded. Close the dialog and try again.",
  alreadySent:
    "This campaign has already been sent. It was not sent again. The page now shows its current state.",
  sent: (count: number) =>
    `Sent to ${count} ${count === 1 ? "recipient" : "recipients"}.`,
  field: {
    nameRequired: "Enter a name.",
    nameLong: "Use at most 200 characters.",
    subjectRequired: "Enter a subject.",
    subjectLong: "Use at most 300 characters.",
    bodyRequired: "Enter the email text.",
  },
} as const;

export const outboxTexts = {
  heading: "Outbox",
  intro:
    "Every email the marketing module has stored instead of sending it to a mail server.",
  loading: "Loading emails …",
  empty: "No emails yet. Sign up a subscriber or send a campaign.",
  emptyFiltered: "No emails match these filters.",
  unavailable:
    "The marketing service is not available. Please try again later.",
  forbidden: "You do not have permission to view the Outbox.",
  notFound: "This email does not exist.",
  searchHint: "Part of the recipient's email address",
  kind: { confirmation: "Confirmation", campaign: "Campaign" },
} as const;
