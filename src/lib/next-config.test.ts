import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { ModuleKind, transpileModule } from "typescript";
import { getCacheControlHeader } from "next/dist/server/lib/cache-control";
import nextConfig from "../../next.config.js";

test("ISR expiry keeps the five-minute origin cache and bounds stale serving", async () => {
  expect(nextConfig.expireTime).toBe(300);
  for (const [revalidate, expected] of [
    [120, "s-maxage=120, stale-while-revalidate=180"],
    [300, "s-maxage=300"],
    [600, "s-maxage=600"],
    [3600, "s-maxage=3600"],
  ] as const) {
    expect(
      getCacheControlHeader({ revalidate, expire: nextConfig.expireTime }),
    ).toBe(expected);
  }
  expect(
    getCacheControlHeader({ revalidate: 0, expire: nextConfig.expireTime }),
  ).toBe("private, no-cache, no-store, max-age=0, must-revalidate");
  const rules = await nextConfig.headers();
  expect(
    rules.find((rule) => rule.source === "/:path*")?.headers,
  ).toContainEqual({
    key: "Expires",
    value: "Thu, 01 Jan 1970 00:00:00 GMT",
  });
});

test("deployment protection uses the commit SHA when Railway has no deployment ID", () => {
  const source = transpileModule(
    readFileSync(new URL("../../next.config.js", import.meta.url), "utf8"),
    { compilerOptions: { module: ModuleKind.CommonJS } },
  ).outputText;

  for (const [deploymentId, commitSha, expected] of [
    ["deployment-123", "commit-456", "deployment-123"],
    [undefined, "commit-456", "commit-456"],
    ["", "commit-456", "commit-456"],
    [undefined, undefined, undefined],
  ]) {
    const exports = {} as {
      default: { deploymentId?: string; env: Record<string, string> };
    };
    runInNewContext(source, {
      exports,
      process: {
        env: {
          RAILWAY_DEPLOYMENT_ID: deploymentId,
          RAILWAY_GIT_COMMIT_SHA: commitSha,
        },
      },
    });
    expect(exports.default.deploymentId).toBe(expected);
    expect(exports.default.env.NEXT_PUBLIC_BUILD_COMMIT_SHA).toBe(
      commitSha || "",
    );
    expect(Number(exports.default.env.NEXT_PUBLIC_BUILD_TIME)).toBeGreaterThan(
      0,
    );
  }
});
