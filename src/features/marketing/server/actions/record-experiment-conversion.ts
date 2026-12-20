import "server-only";

import { checkPublicRateLimit } from "./check-public-rate-limit";

import { db } from "@/server/db";
import {
  experimentIdSchema,
  visitorSchema,
} from "../../schemas/experiment.schema";
import { fail, invalidInput, ok, readJsonBody } from "../../utils/http";

/** Counts a visitor's first conversion; repeats change nothing. */
export async function recordExperimentConversion(
  experimentId: string,
  visitorId: string,
) {
  const where = { experimentId, visitorId };
  await db.marketingExperimentVisitor.updateMany({
    where: { ...where, convertedAt: null },
    data: { convertedAt: new Date() },
  });
  return (await db.marketingExperimentVisitor.count({ where })) > 0;
}

// POST /experiments/{id}/conversions (public)
export async function recordExperimentConversionHandler(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const limited = await checkPublicRateLimit(request, "conversion");
  if (limited) return limited;
  const id = experimentIdSchema.safeParse((await context.params).id);
  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch {
    return fail(400, "invalid_input", "Invalid JSON.");
  }
  const input = visitorSchema.safeParse(body);
  if (!input.success) return invalidInput(input.error);
  const recorded =
    id.success &&
    (await recordExperimentConversion(id.data, input.data.visitorId));
  return recorded
    ? ok({ recorded: true })
    : fail(
        404,
        "visitor_not_found",
        "This visitor has not seen the experiment.",
      );
}
