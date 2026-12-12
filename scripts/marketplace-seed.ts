// Fills a LOCAL database with verified sample shops and approved products.
//   pnpm marketplace:seed
// Needs DATABASE_URL (localhost only), BETTER_AUTH_SECRET and
// MARKETPLACE_SEED_PASSWORD (from the environment or .env). Uses the real
// Marketplace services, so the same rules apply as for the API. Safe to run
// again: existing sample shops and products are skipped. See the Marketplace README.
import sharp from "sharp";
import {
  createOfferSchema,
  registerSellerSchema,
} from "../src/features/marketplace/schemas/marketplace.schema";
import type { Actor } from "../src/features/marketplace/server/access";
import { uploadListingImage } from "../src/features/marketplace/server/services/images";
import { approveSeller } from "../src/features/marketplace/server/actions/approve-seller";
import { createOffer } from "../src/features/marketplace/server/actions/create-offer";
import {
  approveOffer,
  listOffers,
} from "../src/features/marketplace/server/services/offers";
import {
  getMyShop,
  registerSeller,
} from "../src/features/marketplace/server/services/sellers";
import {
  isLocalDatabase,
  SAMPLE_CATEGORIES,
  SAMPLE_SHOPS,
  sampleOfferInput,
  sampleSellerEmail,
} from "../src/features/marketplace/utils/sample-catalog";
import { auth } from "../src/server/auth";
import { db } from "../src/server/db";

if (
  process.env.NODE_ENV === "production" ||
  !isLocalDatabase(process.env.DATABASE_URL)
) {
  console.error(
    "Refused: sample data is only for a local database. DATABASE_URL must point at localhost.",
  );
  process.exit(2);
}
const password = process.env.MARKETPLACE_SEED_PASSWORD ?? "";
if (password.length < 8) {
  console.error(
    "Set MARKETPLACE_SEED_PASSWORD in .env (at least 8 characters). The sample sellers sign in with it.",
  );
  process.exit(2);
}

const PALETTE: Record<string, [string, string]> = {
  clothing: ["#2f5d8a", "#8fb8d8"],
  shoes: ["#6b4a35", "#cfa98a"],
  electronics: ["#26323d", "#7f97ab"],
  "home-kitchen": ["#00696d", "#8cd0cc"],
  "books-stationery": ["#7a3b4b", "#dba5b1"],
  "sports-outdoors": ["#2f6b3f", "#a3d1a4"],
  "beauty-personal-care": ["#8a5a83", "#e3bfdc"],
  "toys-games": ["#a8641a", "#f2cb88"],
};
const xml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A labelled placeholder picture (800 × 800 WEBP), drawn locally. */
async function picture(
  name: string,
  category: string,
  view: number,
): Promise<Uint8Array> {
  const [dark, light] = PALETTE[category];
  const [from, to] = view === 0 ? [dark, light] : [light, dark];
  const lines: string[] = [];
  for (const word of name.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && (last + " " + word).length <= 16)
      lines[lines.length - 1] = last + " " + word;
    else lines.push(word);
  }
  const top = 400 - (lines.length - 1) * 36;
  const label = lines
    .map(
      (line, i) =>
        `<text x="400" y="${top + i * 72}" font-size="60" font-weight="700">${xml(line)}</text>`,
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
    <rect width="800" height="800" fill="url(#g)"/>
    <circle cx="${view ? 180 : 620}" cy="190" r="230" fill="#fff" opacity=".12"/>
    <rect x="60" y="230" width="680" height="350" rx="28" fill="#12222c" opacity=".55"/>
    <g fill="#fff" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">${label}
    <text x="400" y="735" font-size="26">Sample image ${view + 1}</text></g></svg>`;
  return new Uint8Array(
    await sharp(Buffer.from(svg)).webp({ quality: 82 }).toBuffer(),
  );
}

// Repeatable "random" stock: about one item in eight is sold out.
let state = 7;
const next = (max: number) =>
  (state = (state * 1103515245 + 12345) % 2147483648) % max;
const stockOf = () => (next(1000) < 125 ? 0 : 3 + next(38));

// This script approves its own sample data; no account gets these permissions.
const moderator: Actor = {
  userId: "marketplace-seed",
  email: "marketplace-seed@example.test",
  permissions: new Set([
    "marketplace:verify-sellers",
    "marketplace:moderate-offers",
  ]),
};

async function sellerActor(email: string, name: string): Promise<Actor> {
  let user = await db.user.findUnique({ where: { email } });
  if (!user) {
    await auth.api.signUpEmail({ body: { email, password, name } });
    user = await db.user.findUniqueOrThrow({ where: { email } });
  }
  return {
    userId: user.id,
    email,
    permissions: new Set(["marketplace:sell"]),
  };
}

const created = { shops: 0, products: 0, skipped: 0 };
let exitCode = 0;
try {
  for (const [slug, name] of SAMPLE_CATEGORIES)
    await db.category.upsert({
      where: { slug },
      create: { slug, name },
      update: {},
    });

  for (const [index, shop] of SAMPLE_SHOPS.entries()) {
    const email = sampleSellerEmail(index);
    const actor = await sellerActor(email, `${shop.name} (sample)`);
    let account = (await getMyShop(actor)).seller;
    if (!account) {
      account = await registerSeller(
        actor,
        registerSellerSchema.parse({
          displayName: shop.name,
          legalName: `${shop.name} (sample shop)`,
          contactEmail: email,
          address: {
            street: `Musterstraße ${index + 1}`,
            postalCode: shop.zip,
            city: shop.city,
            country: "DE",
          },
        }),
      );
      created.shops++;
    }
    const { sellerId } = account;
    if (account.status === "pending") await approveSeller(moderator, sellerId);

    const existing = new Map(
      (await listOffers(actor, { sellerId })).map((o) => [o.name, o]),
    );
    for (const product of shop.products) {
      const [name, categorySlug] = product;
      let offer = existing.get(name);
      if (offer) created.skipped++;
      else {
        const imageKeys: string[] = [];
        for (const view of [0, 1]) {
          const bytes = await picture(name, categorySlug, view);
          const image = await uploadListingImage(actor, sellerId, bytes);
          imageKeys.push(image.imageKey);
        }
        offer = await createOffer(
          actor,
          sellerId,
          createOfferSchema.parse(
            sampleOfferInput(shop, product, imageKeys, stockOf),
          ),
        );
        created.products++;
      }
      // Also finishes a run that stopped between creating and approving.
      if (offer.status === "pending")
        await approveOffer(moderator, offer.offerId);
    }
    console.log(`${shop.name}: ${email}`);
  }
  console.log(
    `Created ${created.shops} shops and ${created.products} products; skipped ${created.skipped} existing products.`,
  );
} catch (error) {
  console.error("Marketplace seed failed:", (error as Error).message);
  exitCode = 1;
} finally {
  await db.$disconnect();
}
process.exit(exitCode);
