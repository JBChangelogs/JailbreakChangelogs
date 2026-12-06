import { expect, test } from "bun:test";
import { openReportIssue } from "./reportIssue";

test("opening the report dialog preserves the current route, filters and anchor", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  const urls: URL[] = [];
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: {
        href: "https://example.test/values?search=car&sort=value#results",
      },
      history: {
        pushState: (_state: unknown, _unused: string, url: URL) =>
          urls.push(url),
      },
    },
  });
  try {
    openReportIssue();
    expect(urls).toHaveLength(1);
    expect(urls[0].pathname).toBe("/values");
    expect(urls[0].searchParams.get("search")).toBe("car");
    expect(urls[0].searchParams.get("sort")).toBe("value");
    expect(urls[0].searchParams.has("report-issue")).toBe(true);
    expect(urls[0].hash).toBe("#results");
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
