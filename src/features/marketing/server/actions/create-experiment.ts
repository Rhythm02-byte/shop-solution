import "server-only";

import { db } from "@/server/db";
import {
  experimentCreateSchema,
  type CreateExperimentInput,
} from "../../schemas/experiment.schema";
import { invalidInput, ok, readJsonBody } from "../../utils/http";
import { asManager } from "./api-handlers";

export function createExperiment(input: CreateExperimentInput) {
  return db.marketingExperiment.create({ data: input });
}

// POST /experiments
export function createExperimentHandler(request: Request) {
  return asManager(request, "promotions:write", async () => {
    const input = experimentCreateSchema.safeParse(await readJsonBody(request));
    if (!input.success) return invalidInput(input.error);
    return ok(await createExperiment(input.data), 201);
  });
}
