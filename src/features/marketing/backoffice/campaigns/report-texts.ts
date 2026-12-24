// User-facing texts of the report screens (MAR-28). Kept in one place so tests use them.

export const reportTexts = {
  heading: "Reports",
  intro:
    "Results per campaign. Orders, revenue and discounts count only orders credited to the campaign; cancelled orders and orders with a rejected payment are left out.",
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
    "ROI",
    "Accounting data",
  ],
  stat: {
    emailsSent: "Emails sent",
    clicks: "Clicks",
    uniqueClicks: "Unique clickers",
    orders: "Orders",
    revenue: "Revenue",
    discountGiven: "Discount given",
    refunds: "Refunds",
    netRevenue: "Net revenue",
    cost: "Campaign cost",
    roi: "ROI",
  },
  roiHeading: "Return on investment",
  roiNote:
    "Net revenue is revenue minus refunds. Revenue is what customers paid, so discounts are already taken off. ROI compares net revenue with the campaign cost. It is not profit, because the shop does not store purchase prices.",
  noCost: "Not entered",
  chart: {
    revenue: "Net revenue and cost per campaign",
    revenueNote: (limit: number) =>
      `Sent campaigns, newest first, at most ${limit}. The table lists all campaigns.`,
    response: "Response to the email",
    responseNote: "Recipients who opened the email and who clicked its link.",
  },
  cost: {
    label: "Campaign cost (EUR)",
    hint: "What you spent on this campaign, for example 49.90. Leave it empty to remove the cost.",
    invalid:
      "Enter an amount with at most 2 decimal places, for example 49.90.",
    forbidden: "You do not have permission to change the cost.",
    saved: "Cost saved.",
  },
} as const;
