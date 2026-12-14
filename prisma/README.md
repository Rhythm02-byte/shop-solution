# Database

Every student uses their own Neon database and this shared schema. Do not share a database URL, and do not commit one.

## Your own database

1. Create a free project at [neon.tech](https://neon.tech).
2. Copy the Postgres connection string.
3. Paste it into your local `.env` as `DATABASE_URL`. `.env` stays untracked.
4. From a current `main`, apply the migrations that are already in the repo:

```sh
pnpm db:generate
pnpm db:deploy
```

`pnpm db:deploy` only applies migration folders that are already committed. It does not invent new ones. Docker Compose remains available if you want Postgres on your machine instead of Neon. Point `DATABASE_URL` at that database and run the same two commands.

There is no shared `pnpm db:seed` yet. Do not put demo rows, permissions, or accounts inside a migration file.

## Change the schema, not a SQL file

`prisma/schema.prisma` is the file you edit. You do not write a migration SQL file yourself, and you do not edit a migration that is already on `main`.

When you need a column or a table:

1. Edit `prisma/schema.prisma`.
2. Generate the migration from that schema against your own database:

```sh
pnpm db:migrate --name add-offer-image-url
```

3. Commit both `prisma/schema.prisma` and the new folder Prisma creates under `prisma/migrations/`.
4. Say in the PR which models changed and which teams read or write them.

Prisma writes the SQL. If you create or paste a `migration.sql` without changing the schema, the schema and the database drift apart and the next person's `pnpm db:deploy` fails.

Money stays an integer number of cents plus a currency. Reuse the existing product, seller, customer, and order ids before adding a new model.

Admin & Identity owns the Better Auth models. Ask that team before changing `User`, `Session`, `Account`, `Verification`, or the role tables.

## The production database

The live site on Vercel uses one shared database. You do not migrate it by hand. When a PR merges to `main`, the production build runs `scripts/vercel-build.ts`, which applies every committed migration that is not yet applied, then builds the app. If a migration fails, the build fails and the previous deployment stays live.

Preview deployments never migrate. They read the same database, so a PR that changes the schema can show errors in its preview until it merges. Test schema changes on your own database.
