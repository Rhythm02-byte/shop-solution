// Carries the "saved as a draft" message from the new-campaign page to its detail page (this tab only).

const KEY = "marketing.campaigns.flash";

export function setCampaignFlash(text: string) {
  try {
    window.sessionStorage.setItem(KEY, text);
  } catch {
    // Storage blocked: the detail page still opens, just without the message.
  }
}

export function takeCampaignFlash(): string | null {
  try {
    const text = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return text;
  } catch {
    return null;
  }
}
