import { expect, it } from "vitest";
import { buildCampaignEmail } from "../utils/campaign-email";

it("renders a plain-text alternative and escapes authored campaign content in the HTML template", () => {
  const mail = buildCampaignEmail(
    {
      campaignId: "c1",
      subject: "<script>alert(1)</script>",
      body: "<img src=x onerror=alert(1)> Shop now",
    },
    "https://shop.example",
    { id: "s1", token: "t1" },
  );
  expect(mail.body).toContain("Marketing newsletter");
  expect(mail.body).toContain("The Marketing team");
  expect(mail.body).toContain("newsletter/unsubscribe?token=t1");
  expect(mail.htmlBody).toContain("&lt;script&gt;");
  expect(mail.htmlBody).toContain("&lt;img");
  expect(mail.htmlBody).not.toContain("<img");
  expect(mail.htmlBody).toContain("Content-Security-Policy");
  expect(mail.htmlBody).toContain("/m/c/c1?s=s1");
  expect(mail.htmlBody).toContain("newsletter/unsubscribe?token=t1");
});
