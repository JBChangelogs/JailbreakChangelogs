import { afterEach, expect, spyOn, test } from "bun:test";
import {
  fetchVisitorCountry,
  getNearestServerCountry,
} from "./nearestLocation";

const servers: [string, number][] = [
  ["US", 5543],
  ["DE", 1115],
  ["SG", 1085],
  ["NL", 912],
  ["PL", 759],
  ["BR", 504],
  ["HK", 310],
  ["IN", 240],
  ["AU", 212],
  ["JP", 4],
];

test.each([
  ["US", "US"],
  ["DE", "DE"],
  ["CA", "US"],
  ["MX", "US"],
  ["GB", "NL"],
  ["FR", "NL"],
  ["UA", "PL"],
  ["AR", "BR"],
  ["PH", "HK"],
  ["ID", "SG"],
  ["MY", "SG"],
  ["NZ", "AU"],
  ["PK", "IN"],
])("a visitor in %s gets %s", (visitor, expected) => {
  expect(getNearestServerCountry(visitor, servers)).toBe(expected);
});

test("a country with almost no servers is never picked", () => {
  expect(getNearestServerCountry("JP", servers)).toBe("HK");
  expect(getNearestServerCountry("KR", servers)).toBe("HK");
});

test("unknown visitors and missing stats pick nothing", () => {
  expect(getNearestServerCountry("XX", servers)).toBeNull();
  expect(getNearestServerCountry(null, servers)).toBeNull();
  expect(getNearestServerCountry("US", [])).toBeNull();
});

const fetchTarget = globalThis as {
  fetch: (...args: Parameters<typeof fetch>) => ReturnType<typeof fetch>;
};
let fetchSpy: ReturnType<typeof spyOn<typeof fetchTarget, "fetch">>;
afterEach(() => fetchSpy?.mockRestore());

test("the visitor country falls back to the time zone when the lookup is blocked", async () => {
  const zoneSpy = spyOn(Intl, "DateTimeFormat").mockReturnValue({
    resolvedOptions: () => ({ timeZone: "Asia/Calcutta" }),
  } as Intl.DateTimeFormat);
  fetchSpy = spyOn(fetchTarget, "fetch");
  try {
    fetchSpy.mockResolvedValueOnce(new Response("colo=ORD\nloc=GB\ntls=1.3\n"));
    expect(await fetchVisitorCountry()).toBe("GB");
    fetchSpy.mockResolvedValueOnce(new Response("loc=T1\n"));
    expect(await fetchVisitorCountry()).toBe("IN");
    fetchSpy.mockResolvedValueOnce(new Response("loc=XX\n"));
    expect(await fetchVisitorCountry()).toBe("IN");
    fetchSpy.mockResolvedValueOnce(new Response("nope", { status: 500 }));
    expect(await fetchVisitorCountry()).toBe("IN");
    fetchSpy.mockRejectedValueOnce(new Error("blocked"));
    expect(await fetchVisitorCountry()).toBe("IN");
  } finally {
    zoneSpy.mockRestore();
  }
});
