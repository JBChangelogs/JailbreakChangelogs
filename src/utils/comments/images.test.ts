import { expect, test } from "bun:test";
import {
  getCommentImageLimit,
  getCommentImages,
  getTierForImageCount,
  uploadCommentImage,
} from "./images";

const url =
  "https://uploads.jailbreakchangelogs.com/comment-images/123/0123456789abcdef.webp";

test("image limits follow the supporter tier", () => {
  expect([undefined, 0, 1, 2, 3, 4].map(getCommentImageLimit)).toEqual([
    0, 0, 1, 2, 4, 0,
  ]);
  expect([1, 2, 3, 4, 9].map(getTierForImageCount)).toEqual([1, 2, 3, 3, 3]);
});

test("only unique comment uploads are rendered", () => {
  expect(
    getCommentImages([
      url,
      url,
      null,
      "javascript:alert(1)",
      "https://uploads.jailbreakchangelogs.com.evil.test/comment-images/1/a.webp",
      url.replace("comment-images", "message-images"),
    ]),
  ).toEqual([url]);
  expect(getCommentImages(undefined)).toEqual([]);
});

test("uploads post the image and explain a supporter rejection", async () => {
  const realFetch = globalThis.fetch;
  const realApiUrl = process.env.NEXT_PUBLIC_API_URL;
  process.env.NEXT_PUBLIC_API_URL = "https://api.test";
  const file = new File(["image"], "a.png", { type: "image/png" });
  const signal = new AbortController().signal;
  let response = Response.json({ url });
  let sent: { path: string; body: unknown } | undefined;
  globalThis.fetch = (async (path: string, init: RequestInit) => {
    sent = { path: String(path), body: init.body };
    return response;
  }) as unknown as typeof fetch;
  try {
    expect(await uploadCommentImage(file, signal)).toBe(url);
    expect(sent?.path).toEndWith("/v2/comments/images");
    expect((sent?.body as FormData).get("image")).toBeInstanceOf(File);
    response = Response.json({ error: "supporter_required" }, { status: 403 });
    await expect(uploadCommentImage(file, signal)).rejects.toThrow(
      "Only supporters",
    );
  } finally {
    globalThis.fetch = realFetch;
    if (realApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = realApiUrl;
  }
});
