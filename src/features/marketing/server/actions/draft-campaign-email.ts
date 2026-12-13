import "server-only";

import { z } from "zod";
import { campaignDraftSchema } from "../../schemas/campaign.schema";
import { fail, invalidInput, ok, readJsonBody } from "../../utils/http";
import { asManager } from "./api-handlers";

const reply = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string() }) }))
    .min(1),
});
const draft = z.object({
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(5000),
});

const INSTRUCTION = [
  "Draft marketing campaign copy based on the user's brief. Return a JSON object with exactly two string fields: subject and body.",
  "Use the language of the brief. The subject is one line; the body is concise plain text.",
  "Do not invent prices, discount codes, deadlines, URLs, guarantees or facts not in the brief.",
  "Do not include HTML, a header, a footer, an unsubscribe link or a sign-off.",
  "A marketing manager reviews the text. Never send or publish anything.",
].join(" ");

/** Only the brief and the fixed instruction leave the shop. Null when there is no usable answer. */
export async function draftCampaignEmail(brief: string) {
  const { LLM_API_KEY, LLM_BASE_URL, LLM_MODEL } = process.env;
  if (!LLM_API_KEY || !LLM_BASE_URL?.startsWith("https://") || !LLM_MODEL)
    return null;
  try {
    const response = await fetch(
      `${LLM_BASE_URL.replace(/\/+$/, "")}/chat/completions`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${LLM_API_KEY}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: LLM_MODEL,
          messages: [
            { role: "system", content: INSTRUCTION },
            { role: "user", content: brief },
          ],
          response_format: { type: "json_object" },
          max_completion_tokens: 1000,
        }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!response.ok) return null;
    const answer = reply.parse(await response.json());
    return draft.parse(JSON.parse(answer.choices[0].message.content));
  } catch {
    return null;
  }
}

// POST /campaigns/ai-draft (a suggestion only; nothing is saved or sent)
export function draftCampaignEmailHandler(request: Request) {
  return asManager(request, "promotions:write", async () => {
    const input = campaignDraftSchema.safeParse(await readJsonBody(request));
    if (!input.success) return invalidInput(input.error);
    const suggestion = await draftCampaignEmail(input.data.brief);
    return suggestion
      ? ok(suggestion)
      : fail(503, "ai_unavailable", "No AI draft is available right now.");
  });
}
