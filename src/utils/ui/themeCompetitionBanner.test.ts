import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { ModuleKind, transpileModule } from "typescript";

const KEY = "theme_competition_banner_dismissed_id";
const code = transpileModule(
  readFileSync(new URL("./themeCompetitionBanner.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ModuleKind.CommonJS } },
).outputText;

function harness(
  options: {
    saved?: string;
    cached?: unknown;
    synced?: boolean;
    blocked?: boolean;
  } = {},
) {
  const stored = new Map<string, string>();
  if (options.saved !== undefined) stored.set(KEY, options.saved);
  const browser = new EventTarget();
  const outgoing: unknown[] = [];
  browser.addEventListener("sendRealtimePreference", (event) =>
    outgoing.push((event as CustomEvent).detail),
  );
  const exports = {} as typeof import("./themeCompetitionBanner");
  runInNewContext(code, {
    exports,
    Event,
    CustomEvent,
    window: browser,
    require: (name: string) =>
      name.includes("safeStorage")
        ? {
            safeLocalStorage: {
              getItem: (key: string) =>
                options.blocked ? null : (stored.get(key) ?? null),
              removeItem: (key: string) => stored.delete(key),
              setItem: (key: string, value: string) => {
                if (!options.blocked) stored.set(key, value);
                return !options.blocked;
              },
            },
          }
        : {
            getCachedPreference: () => options.cached,
            hasSyncedPreferences: () => options.synced ?? false,
          },
  });
  return {
    ...exports,
    stored,
    outgoing,
    send: (type: string, detail: unknown) =>
      browser.dispatchEvent(new CustomEvent(type, { detail })),
  };
}

test("dismissals default to none and restore the competition ID from storage or account", () => {
  expect(harness().getDismissedThemeCompetitionId()).toBeNull();
  expect(
    harness({ blocked: true }).getDismissedThemeCompetitionId(),
  ).toBeNull();
  expect(harness({ saved: "7" }).getDismissedThemeCompetitionId()).toBe("7");
  expect(
    harness({ saved: "7", cached: "8" }).getDismissedThemeCompetitionId(),
  ).toBe("8");
});

test("dismissing persists the ID, notifies subscribers, and syncs the account", () => {
  const view = harness();
  let updates = 0;
  const unsubscribe = view.subscribeThemeCompetitionBanner(() => updates++);
  view.dismissThemeCompetition("7");
  expect(view.getDismissedThemeCompetitionId()).toBe("7");
  expect(updates).toBe(1);
  expect(
    harness({ saved: view.stored.get(KEY) }).getDismissedThemeCompetitionId(),
  ).toBe("7");
  expect(view.outgoing).toEqual([{ key: KEY, value: "7" }]);
  unsubscribe();
  view.dismissThemeCompetition("8");
  expect(updates).toBe(1);
  const blocked = harness({ blocked: true });
  blocked.dismissThemeCompetition("7");
  expect(blocked.getDismissedThemeCompetitionId()).toBe("7");
});

test("account updates and deletion apply without echoing or accepting old boolean preferences", () => {
  const view = harness();
  const cleanup = view.syncThemeCompetitionBannerPreferences();
  view.send("realtimePreference", { key: KEY, value: "7" });
  expect(view.getDismissedThemeCompetitionId()).toBe("7");
  view.send("realtimePreference", {
    key: "theme_competition_banner_enabled",
    value: false,
  });
  view.send("realtimePreference", { key: KEY, value: false });
  expect(view.getDismissedThemeCompetitionId()).toBe("7");
  view.send("realtimePreferences", { [KEY]: "8" });
  expect(view.getDismissedThemeCompetitionId()).toBe("8");
  view.send("realtimePreferenceDeleted", { key: KEY });
  expect(view.getDismissedThemeCompetitionId()).toBeNull();
  expect(view.stored.has(KEY)).toBe(false);
  view.send("realtimePreferences", { [KEY]: "7" });
  view.send("realtimePreferences", {});
  expect(view.getDismissedThemeCompetitionId()).toBeNull();
  expect(view.outgoing).toEqual([]);
  cleanup();
  view.send("realtimePreferences", { [KEY]: "7" });
  expect(view.getDismissedThemeCompetitionId()).toBeNull();
  const cached = harness({ cached: "8", synced: true });
  const cleanupCached = cached.syncThemeCompetitionBannerPreferences();
  expect(cached.getDismissedThemeCompetitionId()).toBe("8");
  cleanupCached();
});
