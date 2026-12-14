import { afterEach, describe, expect, it, vi } from "vitest";
import type { UTApi } from "uploadthing/server";
import { uploadThingImageStore } from "../server/repositories/image-store";

vi.mock("server-only", () => ({}));

const key = `mkt_seller-1_${"a".repeat(32)}`;
const signedUrl = `https://app.ufs.sh/f/${key}?signature=x`;

function fakeUtapi(uploadError: { message: string } | null = null) {
  const uploadFiles = vi.fn(async () => ({ data: {}, error: uploadError }));
  const generateSignedURL = vi.fn(async () => ({ ufsUrl: signedUrl }));
  return {
    utapi: { uploadFiles, generateSignedURL } as unknown as UTApi,
    uploadFiles,
    generateSignedURL,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("UploadThing image store", () => {
  it("uploads bytes under the image key as customId", async () => {
    const { utapi, uploadFiles } = fakeUtapi();
    await uploadThingImageStore(utapi).put(key, new Uint8Array([1, 2, 3]), {
      mediaType: "image/png",
      byteSize: 3,
    });
    const [file] = uploadFiles.mock.calls[0] as unknown as [
      { name: string; customId: string; type: string; size: number },
    ];
    expect(file).toMatchObject({
      name: key,
      customId: key,
      type: "image/png",
      size: 3,
    });
  });

  it("throws when UploadThing rejects the upload", async () => {
    const { utapi } = fakeUtapi({ message: "quota" });
    await expect(
      uploadThingImageStore(utapi).put(key, new Uint8Array([1]), {
        mediaType: "image/png",
        byteSize: 1,
      }),
    ).rejects.toThrow("quota");
  });

  it("reads bytes and metadata through a signed customId URL", async () => {
    const { utapi, generateSignedURL } = fakeUtapi();
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(
      async () =>
        new Response(new Uint8Array([9, 8]), {
          headers: { "content-type": "image/webp", "content-length": "2" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const image = await uploadThingImageStore(utapi).get(key);
    expect(generateSignedURL).toHaveBeenCalledWith(key, {
      keyType: "customId",
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(signedUrl);
    expect(image).toEqual({
      mediaType: "image/webp",
      byteSize: 2,
      bytes: new Uint8Array([9, 8]),
    });
  });

  it("answers null for a missing file", async () => {
    const { utapi } = fakeUtapi();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 404 })),
    );
    const store = uploadThingImageStore(utapi);
    expect(await store.head(key)).toBeNull();
    expect(await store.get(key)).toBeNull();
  });

  it("rejects keys that are not image keys", async () => {
    const { utapi } = fakeUtapi();
    await expect(uploadThingImageStore(utapi).head("../x")).rejects.toThrow(
      "Invalid image key.",
    );
  });
});
