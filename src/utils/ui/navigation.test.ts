import { expect, test } from "bun:test";
import {
  getNavigationHref,
  getNavigationSection,
  getNavigationViewportCenter,
} from "./navigation";

test("highlights the section containing a page, including nested routes", () => {
  for (const [path, section] of [
    ["/changelogs/timeline", "updates"],
    ["/dev/changelogs/2026/update", "updates"],
    ["/seasons", "updates"],
    ["/seasons/30", "updates"],
    ["/seasons/contracts", "updates"],
    ["/seasons/will-i-make-it", "updates"],
    ["/values/calculator", "trading"],
    ["/item/vehicle/Torpedo", "trading"],
    ["/items/suggestions/123", "trading"],
    ["/trading/ad/123", "trading"],
    ["/inventories/123", "trackers"],
    ["/users/123", "community"],
    ["/supporting", "community"],
    ["/themes", "community"],
    ["/", null],
    ["/settings", null],
    ["/values-other", null],
    ["/ogden", null],
  ] as const) {
    expect(getNavigationSection(path)).toBe(section);
  }
});

test("sidebar selects the most specific link in the destination's section", () => {
  for (const [path, href] of [
    ["/values", "/values"],
    ["/values/calculator", "/values/calculator"],
    ["/changelogs/timeline", "/changelogs/timeline"],
    ["/changelogs/123", "/changelogs"],
    ["/seasons/contracts", "/seasons"],
    ["/seasons/will-i-make-it", "/seasons"],
    ["/items/suggestions/123", "/items/suggestions"],
    ["/items/changelogs/91", "/items/changelogs"],
    ["/servers", "/servers"],
    ["/themes", "/themes"],
    ["/trading/ad/123", "/trading"],
    ["/inventories/123", "/inventories"],
    ["/", null],
    ["/settings", null],
    ["/values-other", null],
  ] as const) {
    expect(getNavigationHref(path)).toBe(href);
  }
});

test("navigation dropdowns keep a viewport gutter at both edges", () => {
  expect(getNavigationViewportCenter(250, 540, 1280)).toBe(286);
  expect(getNavigationViewportCenter(800, 540, 1280)).toBe(800);
  expect(getNavigationViewportCenter(1200, 540, 1280)).toBe(994);
  expect(getNavigationViewportCenter(1200, 600, 1280)).toBe(964);
});
