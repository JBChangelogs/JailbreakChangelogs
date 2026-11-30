import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";

const originalFetch = globalThis.fetch;
// Bun loads .env into tests, so clear anything a local setup might provide.
const envKeys = [
  "RAILWAY_ENVIRONMENT_NAME",
  "RAILWAY_INTERNAL_API_URL",
  "NEXT_PUBLIC_RAILWAY_ENVIRONMENT_NAME",
  "NEXT_PUBLIC_DEV_TOKEN",
  "NEXT_PUBLIC_API_URL",
];
const originalEnv = Object.fromEntries(
  envKeys.map((key) => [key, process.env[key]]),
);

beforeEach(() => {
  for (const key of envKeys) delete process.env[key];
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of envKeys) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

test("local development signs in to experiments with the dev token", async () => {
  process.env.NEXT_PUBLIC_RAILWAY_ENVIRONMENT_NAME = "development";
  process.env.NEXT_PUBLIC_DEV_TOKEN = "dev-token";
  process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
  const fetchMock = spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ flags: [{ flag: "is_owner", enabled: true }] }),
  );
  const response = await proxy(
    new NextRequest("http://localhost:5500/experiments"),
  );
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
    headers: { Authorization: "dev-token" },
  });
});

test("local experiments access prefers the newly signed-in session over the env token", async () => {
  process.env.NEXT_PUBLIC_RAILWAY_ENVIRONMENT_NAME = "development";
  process.env.NEXT_PUBLIC_DEV_TOKEN = "revoked-env-token";
  process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
  const fetchMock = spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ flags: [{ flag: "is_owner", enabled: true }] }),
  );
  const response = await proxy(
    new NextRequest("http://localhost:5500/experiments", {
      headers: { cookie: "jbcl_token=fresh-session" },
    }),
  );
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
    headers: { Authorization: "fresh-session" },
  });
});

test("production experiments routes require a session, including subpaths and token query strings", async () => {
  process.env.RAILWAY_ENVIRONMENT_NAME = "production";
  const fetchMock = spyOn(globalThis, "fetch");
  for (const path of [
    "/experiments",
    "/experiments/",
    "/experiments/test",
    "/experiments?token=unverified",
  ]) {
    const response = await proxy(
      new NextRequest(`https://jailbreakchangelogs.com${path}`),
    );
    expect(response.headers.get("location")).toBe(
      "https://jailbreakchangelogs.com/",
    );
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

test("production experiments access uses enabled flags from the backend, not the session cookie alone", async () => {
  process.env.RAILWAY_ENVIRONMENT_NAME = "production";
  process.env.RAILWAY_INTERNAL_API_URL = "https://internal.example.com";
  const fetchMock = spyOn(globalThis, "fetch");
  const request = () =>
    new NextRequest("https://jailbreakchangelogs.com/experiments", {
      headers: { cookie: "jbcl_token=session" },
    });
  for (const [flag, enabled, allowed] of [
    ["is_owner", true, true],
    ["is_owner", false, false],
    ["website_moderator", true, false],
    ["is_owner", undefined, false],
  ] as const) {
    fetchMock.mockResolvedValueOnce(
      Response.json({ flags: [{ flag, enabled }] }),
    );
    const response = await proxy(request());
    if (allowed) expect(response.headers.get("x-middleware-next")).toBe("1");
    else
      expect(response.headers.get("location")).toBe(
        "https://jailbreakchangelogs.com/",
      );
    expect(fetchMock.mock.calls.at(-1)).toEqual([
      "https://internal.example.com/v2/users/me",
      {
        cache: "no-store",
        headers: {
          Authorization: "session",
          "User-Agent": "JailbreakChangelogs-Auth/1.0",
        },
      },
    ]);
  }
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }));
  expect((await proxy(request())).headers.get("location")).toBe(
    "https://jailbreakchangelogs.com/",
  );
  fetchMock.mockRejectedValueOnce(new Error("API unavailable"));
  expect((await proxy(request())).headers.get("location")).toBe(
    "https://jailbreakchangelogs.com/",
  );
});

test("other production routes remain public", async () => {
  process.env.RAILWAY_ENVIRONMENT_NAME = "production";
  const fetchMock = spyOn(globalThis, "fetch");
  expect(
    (
      await proxy(new NextRequest("https://jailbreakchangelogs.com/users"))
    ).headers.get("x-middleware-next"),
  ).toBe("1");
  expect(fetchMock).not.toHaveBeenCalled();
});

test("proxy forwards each visitor's verification cookie without forwarding stale session cookies", async () => {
  process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
  const fetchMock = spyOn(globalThis, "fetch");
  for (const verification of ["visitor-one", "visitor-two", undefined]) {
    const cookie = `jbcl_token=session; analytics=private${verification ? `; jbcl_verified_human=${verification}` : ""}`;
    fetchMock.mockResolvedValueOnce(
      Response.json({ flags: [{ flag: "is_owner", enabled: true }] }),
    );
    await proxy(
      new NextRequest("https://jailbreakchangelogs.com/experiments", {
        headers: { cookie },
      }),
    );
    const options = fetchMock.mock.calls.at(-1)![1]!;
    const headers = new Headers(options.headers);
    expect(headers.get("Cookie")).toBe(
      verification ? `jbcl_verified_human=${verification}` : null,
    );
    expect(headers.get("Authorization")).toBe("session");
    expect(options.cache).toBe("no-store");

    fetchMock.mockResolvedValueOnce(
      Response.json({ name: "Test Item", type: "Vehicle" }),
    );
    const redirect = await proxy(
      new NextRequest("https://jailbreakchangelogs.com/vehicle/123", {
        headers: { cookie },
      }),
    );
    expect(redirect.status).toBe(308);
    const redirectHeaders = new Headers(
      fetchMock.mock.calls.at(-1)![1]!.headers,
    );
    expect(redirectHeaders.get("Cookie")).toBe(
      verification ? `jbcl_verified_human=${verification}` : null,
    );
    expect(redirectHeaders.has("Authorization")).toBe(false);
  }
});

test("normal and shared pages never wipe browser caches or set reset cookies", async () => {
  for (const path of [
    "/values",
    "/values/calculator?share=ABCD2345",
    "/?theme=ABCD2345",
  ]) {
    for (const cookie of [undefined, "jbcl_cache_reset=1"]) {
      const response = await proxy(
        new NextRequest(`https://example.com${path}`, {
          headers: cookie ? { cookie } : undefined,
        }),
      );
      expect(response.headers.has("clear-site-data")).toBe(false);
      expect(response.headers.has("set-cookie")).toBe(false);
      if (path.includes("share="))
        expect(response.headers.get("x-middleware-rewrite")).toBe(
          "https://example.com/values/calculator/share/ABCD2345",
        );
      if (path.includes("theme="))
        expect(response.headers.get("x-middleware-rewrite")).toBe(
          "https://example.com/theme/ABCD2345",
        );
    }
  }
});
