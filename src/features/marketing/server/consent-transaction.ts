import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";

function isRetryable(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError)
    return ["P2034", "P2002"].includes(error.code);

  // The PostgreSQL driver adapter can report a serialization failure during
  // transaction commit before Prisma converts it into P2034.
  if (!(error instanceof Error) || error.name !== "DriverAdapterError")
    return false;
  const cause = error.cause;
  return (
    typeof cause === "object" &&
    cause !== null &&
    "kind" in cause &&
    cause.kind === "TransactionWriteConflict"
  );
}

/** Keep subscriber state, history, and confirmation emails consistent during concurrent requests. */
export async function consentTransaction<T>(
  work: (transaction: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(work, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (!isRetryable(error) || attempt >= 3) throw error;
    }
  }
}
