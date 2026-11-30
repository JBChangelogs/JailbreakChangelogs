import { expect, test } from "bun:test";

test("money leaderboard helpers build the right requests and separate failures from empty data", () => {
  const result = Bun.spawnSync({
    cmd: [
      process.execPath,
      "--eval",
      `
      import { strict as assert } from "node:assert";
      import {
        fetchMoneyLeaderboard, fetchMoneyLeaderboardCount, fetchUserMoneyRank,
        requestUserMoneyHistory, fetchUserMoneyHistory,
      } from "./src/utils/api/api.ts";

      const calls = [];
      let body = [];
      let status = 200;
      globalThis.fetch = async (url, options) => {
        calls.push({ url, options });
        return Response.json(body, { status });
      };
      const api = "https://inventory.example/v2/";

      const row = { user_id: "123", money: 5, rank: 1, last_scanned: 1, rank_change: null, earned: null, earned_percent: null };
      body = [row];
      assert.deepEqual(await fetchMoneyLeaderboard(), [row]);
      assert.equal(calls.at(-1).url, api + "leaderboards/money?limit=1000");
      assert.equal(calls.at(-1).options.headers["X-Source"], "test-source");
      body = { not: "an array" };
      assert.deepEqual(await fetchMoneyLeaderboard(), []);
      status = 500;
      await assert.rejects(fetchMoneyLeaderboard());

      status = 200;
      body = { total: 101437 };
      assert.equal(await fetchMoneyLeaderboardCount(), 101437);
      assert.equal(calls.at(-1).url, api + "leaderboards/money/count");
      body = { total: "lots" };
      assert.equal(await fetchMoneyLeaderboardCount(), null);
      status = 404;
      assert.equal(await fetchMoneyLeaderboardCount(), null);

      status = 200;
      body = { ...row, rank: 48211, updated_at: 1 };
      for (const [input, path] of [["123", "123"], ["v3kmw", "%40v3kmw"], ["@v3kmw", "%40v3kmw"]]) {
        assert.equal((await fetchUserMoneyRank(input)).rank, 48211);
        assert.equal(calls.at(-1).url, api + "users/" + path + "/money/rank");
        assert.equal(calls.at(-1).options.credentials, "include");
      }
      status = 404;
      body = { detail: "No data found." };
      assert.equal(await fetchUserMoneyRank("v3kmw"), null);
      status = 500;
      await assert.rejects(fetchUserMoneyRank("v3kmw"));

      const history = [{ money: 5, updated_at: 1 }];
      status = 200;
      body = history;
      assert.deepEqual(await requestUserMoneyHistory("v3kmw"), history);
      assert.equal(calls.at(-1).url, api + "users/%40v3kmw/money/history");
      status = 404;
      assert.deepEqual(await requestUserMoneyHistory("v3kmw"), []);
      status = 500;
      await assert.rejects(requestUserMoneyHistory("v3kmw"));
      assert.deepEqual(await fetchUserMoneyHistory("v3kmw"), []);
      `,
    ],
    cwd: process.cwd(),
    env: {
      ...process.env,
      NEXT_PUBLIC_INVENTORY_API_URL: "https://inventory.example",
      NEXT_PUBLIC_INVENTORY_API_SOURCE_HEADER: "test-source",
      NEXT_PUBLIC_RAILWAY_ENVIRONMENT_NAME: "development",
      NEXT_PUBLIC_DEV_TOKEN: "local-test-session",
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  expect(result.exitCode, result.stderr.toString()).toBe(0);
});
