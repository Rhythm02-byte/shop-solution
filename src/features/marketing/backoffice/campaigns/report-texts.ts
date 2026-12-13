// User-facing texts of the report screens (MAR-28). Kept in one place so tests use them.

export const reportTexts = {
  heading: "Reports",
  intro:
    "Results per campaign. Orders, revenue and discounts count only orders credited to the campaign; cancelled orders are left out.",
  loading: "Loading reports …",
  loadingOne: "Loading report …",
  empty:
    "No campaigns yet. Create and send a campaign to see its results here.",
  unavailable:
    "The marketing service is not available. Please try again later.",
  forbidden: "You do not have permission to view reports.",
  notFound: "This campaign does not exist.",
  notSent: "Not sent",
  draftNote: "This campaign has not been sent yet, so all numbers are 0.",
  uniqueClicksNote:
    "Clicks counts every click; unique clickers are different recipients who clicked.",
  columns: [
    "Campaign",
    "Status",
    "Sent",
    "Emails sent",
    "Opens",
    "Clicks",
    "Orders",
    "Revenue",
  ],
  stat: {
    emailsSent: "Emails sent",
    clicks: "Clicks",
    uniqueClicks: "Unique clickers",
    orders: "Orders",
    revenue: "Revenue",
    discountGiven: "Discount given",
  },
} as const;
