// Carries the success message from S2 to S1 across the navigation (this browser tab only).

const KEY = "marketing.discount-codes.flash";

export function setFlash(text: string) {
  try {
    window.sessionStorage.setItem(KEY, text);
  } catch {
    // Storage blocked: the list still shows the new code, just without the message.
  }
}

export function takeFlash(): string | null {
  try {
    const text = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return text;
  } catch {
    return null;
  }
}
