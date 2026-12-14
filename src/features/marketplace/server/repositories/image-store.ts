import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { UTApi, UTFile } from "uploadthing/server";
import { IMAGE_KEY } from "../../schemas/marketplace.schema";

// Where listing image bytes live. `OfferImage` keeps only the storage key and
// metadata (docs/commerce/README.md: "move image bytes to the approved storage
// adapter"). Bytes go to UploadThing (docs/uploads.md) under `customId = key`;
// the local disk adapter is only for development without UPLOADTHING_TOKEN.
// Swap the implementation, not the callers.

export type ImageMeta = { mediaType: string; byteSize: number };
export type StoredImage = ImageMeta & { bytes: Uint8Array };

export interface ImageStore {
  put(key: string, bytes: Uint8Array, meta: ImageMeta): Promise<void>;
  head(key: string): Promise<ImageMeta | null>;
  get(key: string): Promise<StoredImage | null>;
}

const isMissing = (error: unknown) =>
  (error as NodeJS.ErrnoException)?.code === "ENOENT";

/** Files `<dir>/<key>` and `<dir>/<key>.json`. Keys are validated, never paths. */
export function localImageStore(dir: string): ImageStore {
  const file = (key: string) => {
    if (!IMAGE_KEY.test(key)) throw new Error("Invalid image key.");
    return path.join(dir, key);
  };
  const head = async (key: string): Promise<ImageMeta | null> => {
    try {
      const meta = JSON.parse(await readFile(file(key) + ".json", "utf8"));
      return {
        mediaType: String(meta.mediaType),
        byteSize: Number(meta.byteSize),
      };
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  };
  return {
    async put(key, bytes, meta) {
      await mkdir(dir, { recursive: true });
      await writeFile(file(key), bytes, { flag: "wx" });
      await writeFile(file(key) + ".json", JSON.stringify(meta), {
        flag: "wx",
      });
    },
    head,
    async get(key) {
      const meta = await head(key);
      if (!meta) return null;
      try {
        return { ...meta, bytes: new Uint8Array(await readFile(file(key))) };
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
  };
}

const UPLOADTHING_TIMEOUT_MS = 10_000;

/**
 * UploadThing files whose `customId` is the image key. Reads go through a
 * signed URL, so they work whether the app's files are public or private, and
 * `getListingImage` still decides who may see an image.
 */
export function uploadThingImageStore(utapi: UTApi = new UTApi()): ImageStore {
  const urlOf = async (key: string) => {
    if (!IMAGE_KEY.test(key)) throw new Error("Invalid image key.");
    const { ufsUrl } = await utapi.generateSignedURL(key, {
      keyType: "customId",
    });
    return ufsUrl;
  };
  const request = async (key: string, method: "HEAD" | "GET") => {
    const response = await fetch(await urlOf(key), {
      method,
      cache: "no-store",
      signal: AbortSignal.timeout(UPLOADTHING_TIMEOUT_MS),
    });
    if (response.status === 404) return null;
    if (!response.ok)
      throw new Error(`UploadThing answered ${response.status} for ${key}.`);
    return response;
  };
  const metaOf = (response: Response): ImageMeta => ({
    mediaType:
      response.headers.get("content-type")?.split(";")[0]?.trim() ||
      "application/octet-stream",
    byteSize: Number(response.headers.get("content-length") ?? 0),
  });
  return {
    async put(key, bytes, meta) {
      if (!IMAGE_KEY.test(key)) throw new Error("Invalid image key.");
      const file = new UTFile([new Uint8Array(bytes)], key, {
        type: meta.mediaType,
        customId: key,
      });
      const result = await utapi.uploadFiles(file);
      if (result.error)
        throw new Error(`UploadThing upload failed: ${result.error.message}`);
    },
    async head(key) {
      const response = await request(key, "HEAD");
      return response && metaOf(response);
    },
    async get(key) {
      const response = await request(key, "GET");
      if (!response) return null;
      const bytes = new Uint8Array(await response.arrayBuffer());
      return { ...metaOf(response), byteSize: bytes.length, bytes };
    },
  };
}

let store: ImageStore | null = null;

/**
 * The configured store: UploadThing when UPLOADTHING_TOKEN is set. Without it,
 * development uses MARKETPLACE_IMAGE_DIR (default `.data/marketplace-images`);
 * production refuses, because serverless disks are neither shared nor kept.
 */
export function imageStore(): ImageStore {
  if (store) return store;
  if (process.env.UPLOADTHING_TOKEN?.trim()) {
    store = uploadThingImageStore();
  } else if (process.env.NODE_ENV === "production") {
    throw new Error("Set UPLOADTHING_TOKEN to store marketplace images.");
  } else {
    store = localImageStore(
      process.env.MARKETPLACE_IMAGE_DIR?.trim() ||
        path.join(process.cwd(), ".data", "marketplace-images"),
    );
  }
  return store;
}
