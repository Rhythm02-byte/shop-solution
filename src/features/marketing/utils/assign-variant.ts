import { createHash } from "node:crypto";

/** The same visitor always lands in the same bucket (0-99) of an experiment. */
export function assignVariant(
  experimentId: string,
  visitorId: string,
  percentA: number,
): "A" | "B" {
  const bucket =
    createHash("sha256")
      .update(`${experimentId}:${visitorId}`)
      .digest()
      .readUInt32BE(0) % 100;
  return bucket < percentA ? "A" : "B";
}
