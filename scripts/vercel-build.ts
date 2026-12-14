import { execFileSync } from "node:child_process";

// Vercel runs this instead of `pnpm build` (see vercel.json).
// Production deploys apply committed migrations to the shared database first.
// Preview deploys use the same DATABASE_URL, so they must never migrate:
// a preview of an unmerged PR would change the live schema.

function run(command: string, args: string[], env = process.env) {
  execFileSync(command, args, { stdio: "inherit", env });
}

// Neon's pooled host ("-pooler") runs through PgBouncer, which does not keep
// the session lock `prisma migrate deploy` takes. Migrate over the direct host.
export function directDatabaseUrl(url: string) {
  return url.replace("-pooler.", ".");
}

if (process.env.VERCEL_ENV === "production") {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set for the production build.");
  }
  console.log("Production deploy: applying committed migrations.");
  // If a migration fails, the build fails and the current deployment stays live.
  run("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    ...process.env,
    DATABASE_URL: directDatabaseUrl(url),
  });
} else {
  console.log(
    `Skipping migrations: VERCEL_ENV is "${process.env.VERCEL_ENV ?? "unset"}".`,
  );
}

run("pnpm", ["build"]);
