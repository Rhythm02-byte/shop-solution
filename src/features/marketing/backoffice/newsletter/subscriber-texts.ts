// Every text of S4, S5 and S6, word for word from docs/ui-spec.md (sections 3, 5 and 6.4).

export const subscriberTexts = {
  heading: "Subscribers",
  searchHint: "Part of an email address or a customer ID",
  loading: "Loading subscribers …",
  empty: "No subscribers yet.",
  emptyFiltered: "No subscribers match this search.",
  unavailable:
    "The marketing service is not available. Please try again later.",
  forbidden: "You do not have permission to view subscribers.",
  guest: "Guest",
  notYet: "Not yet",
};

export const signupTexts = {
  heading: "Get our newsletter",
  intro:
    "Offers and news, about once a month. You can unsubscribe at any time.",
  label: "Email address",
  button: "Subscribe",
  submitting: "Subscribing …",
  emailRequired: "Enter your email address.",
  emailInvalid: "Enter a valid email address, such as name@example.com.",
  unavailable:
    "The newsletter service is not available. Please try again later.",
  pendingHeading: "Please check your inbox",
  pendingText: (email: string) =>
    `We sent a confirmation link to ${email}. Your subscription starts when you open it.`,
  subscribedHeading: "You are already subscribed",
  subscribedText: (email: string) =>
    `${email} already receives our newsletter.`,
};

export const demoTexts = {
  heading: "Newsletter form for the shop",
  frameTitle: "Newsletter signup",
  snippetHeading: "Paste this into a shop page",
};
