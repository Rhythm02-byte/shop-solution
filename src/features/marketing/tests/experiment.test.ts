import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../server/actions/check-public-rate-limit", () => ({
  checkPublicRateLimit: vi.fn(async () => null),
}));
const session = vi.hoisted(() => vi.fn());
vi.mock("../server/session", () => ({ checkMarketingManager: session }));
const db = vi.hoisted(() => ({
  marketingExperiment: {
    create: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  marketingExperimentVisitor: {
    upsert: vi.fn(),
    updateMany: vi.fn(),
    count: vi.fn(),
    groupBy: vi.fn(),
  },
}));
vi.mock("@/server/db", () => ({ db }));

import { checkPublicRateLimit } from "../server/actions/check-public-rate-limit";
import { experimentCreateSchema } from "../schemas/experiment.schema";
import { assignExperimentVariantHandler } from "../server/actions/assign-experiment-variant";
import { createExperimentHandler } from "../server/actions/create-experiment";
import { listExperiments } from "../server/actions/list-experiments";
import { recordExperimentConversionHandler } from "../server/actions/record-experiment-conversion";
import { assignVariant } from "../utils/assign-variant";

const context = { params: Promise.resolve({ id: "e1" }) };
const url = "http://localhost/api/v1/marketing/experiments";
const post = (body: unknown) =>
  new Request(url, { method: "POST", body: JSON.stringify(body) });
const experiment = { id: "e1", variantA: "Old", variantB: "New", percentA: 50 };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(checkPublicRateLimit).mockResolvedValue(null);
  session.mockResolvedValue({ ok: true });
});

describe("assignment", () => {
  it("an experiment has 2 variants and a traffic split", () => {
    const input = { name: "Headline", variantA: "Old", variantB: "New" };
    expect(experimentCreateSchema.parse(input).percentA).toBe(50);
    expect(
      experimentCreateSchema.safeParse({ ...input, percentA: 100 }).success,
    ).toBe(false);
  });

  it("gives the same visitor the same variant every time", () => {
    const seen = new Set(
      Array.from({ length: 20 }, () => assignVariant("e1", "visitor-1", 50)),
    );
    expect(seen.size).toBe(1);
  });

  it.each([50, 80, 20])(
    "splits 1,000 visitors within 5 %% of a %i %% target",
    (percentA) => {
      const a = Array.from({ length: 1000 }, (_, i) =>
        assignVariant("e1", `visitor-${i}`, percentA),
      ).filter((variant) => variant === "A").length;
      expect(Math.abs(a / 10 - percentA)).toBeLessThanOrEqual(5);
    },
  );
});

describe("experiment routes", () => {
  it("returns the text of the assigned variant and records the visit", async () => {
    db.marketingExperiment.findUnique.mockResolvedValue(experiment);
    db.marketingExperimentVisitor.upsert.mockResolvedValue({ variant: "B" });
    const response = await assignExperimentVariantHandler(
      new Request(`${url}?visitorId=visitor-1`),
      context,
    );
    expect((await response.json()).data).toMatchObject({
      variant: "B",
      text: "New",
    });
    expect(db.marketingExperimentVisitor.upsert).toHaveBeenCalledOnce();
  });

  it("records a conversion once, only for a visitor who saw a variant", async () => {
    db.marketingExperimentVisitor.count.mockResolvedValue(1);
    const body = { visitorId: "visitor-1" };
    expect(
      (await recordExperimentConversionHandler(post(body), context)).status,
    ).toBe(200);
    expect(
      db.marketingExperimentVisitor.updateMany.mock.calls[0][0].where,
    ).toMatchObject({ convertedAt: null });
    db.marketingExperimentVisitor.count.mockResolvedValue(0);
    expect(
      (await recordExperimentConversionHandler(post(body), context)).status,
    ).toBe(404);
  });

  it("counts conversions per variant", async () => {
    db.marketingExperiment.findMany.mockResolvedValue([experiment]);
    db.marketingExperimentVisitor.groupBy.mockResolvedValue([
      {
        experimentId: "e1",
        variant: "A",
        _count: { _all: 4, convertedAt: 1 },
      },
    ]);
    const [result] = await listExperiments();
    expect(result.results).toEqual([
      { variant: "A", visitors: 4, conversions: 1, conversionRate: 0.25 },
      { variant: "B", visitors: 0, conversions: 0, conversionRate: 0 },
    ]);
  });

  it("needs a login to create", async () => {
    session.mockResolvedValue({ ok: false, status: 401 });
    expect((await createExperimentHandler(post({}))).status).toBe(401);
    expect(db.marketingExperiment.create).not.toHaveBeenCalled();
  });
});

it("rate-limits assignment and conversions before updating analytics", async () => {
  vi.mocked(checkPublicRateLimit).mockImplementation(
    async () => new Response(null, { status: 429 }),
  );
  expect(
    (
      await assignExperimentVariantHandler(
        new Request(url + "?visitorId=visitor-1"),
        context,
      )
    ).status,
  ).toBe(429);
  expect(
    (
      await recordExperimentConversionHandler(
        post({ visitorId: "visitor-1" }),
        context,
      )
    ).status,
  ).toBe(429);
  expect(db.marketingExperimentVisitor.upsert).not.toHaveBeenCalled();
  expect(db.marketingExperimentVisitor.updateMany).not.toHaveBeenCalled();
});
