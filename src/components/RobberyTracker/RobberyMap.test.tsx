import { afterEach, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { RobberyData } from "@/hooks/useRobberyTrackerWebSocket";
import RobberyMap from "./RobberyMap";
import { getStoredRobberiesView, storeRobberiesView } from "./utils";

const bank: RobberyData = {
  marker_name: "Bank",
  name: "Rising City Bank",
  status: 1,
  progress: null,
  metadata: null,
  job_id: "server-1",
  server_time: 12,
  timestamp: 1000,
};

const renderMap = (robberies: RobberyData[], selectedTypes: string[] = []) =>
  renderToStaticMarkup(
    <RobberyMap
      robberies={robberies}
      airdrops={[]}
      selectedTypes={selectedTypes}
      filters={null}
      renderRobbery={() => null}
      renderAirdrop={() => null}
    />,
  );

test("fixed robberies get one labelled marker with their server count", () => {
  const markup = renderMap([
    bank,
    { ...bank, job_id: "server-2" },
    { ...bank, marker_name: "Museum", name: "Museum" },
    { ...bank, marker_name: "MoneyTruck", name: "Money Truck" },
  ]);
  expect(markup.match(/data-map-marker="fixed"/g)).toHaveLength(3);
  expect(markup).toContain('aria-label="Rising City Bank, 2 servers"');
  expect(markup).toContain('aria-label="Museum, 1 server"');
  expect(markup).toContain('aria-label="Bank Truck, 1 server"');
});

test("a route is only drawn while its robbery is in focus", () => {
  const ship: RobberyData = {
    ...bank,
    marker_name: "CargoShip",
    name: "Cargo Ship",
    metadata: { map_kind: "cargo_ship", map_born: 1000 },
  };
  expect(renderMap([bank, ship])).not.toContain("data-route");
  const focused = renderMap([ship], ["CargoShip", "CargoPlane"]);
  expect(focused).toContain('data-route="cargo_ship"');
  expect(focused).not.toContain('data-route="cargo_plane"');
});

test("trucks on the road are not counted at the bank", () => {
  const truck = { ...bank, marker_name: "MoneyTruck", name: "Money Truck" };
  const moving = {
    ...truck,
    job_id: "server-2",
    status: 2,
    metadata: { truck_x: 900, truck_z: -300 },
  };
  expect(renderMap([truck, moving])).toContain(
    'aria-label="Bank Truck, 1 server"',
  );
  expect(renderMap([moving])).not.toContain('data-map-marker="fixed"');
});

test("an empty map says so", () => {
  expect(renderMap([])).toContain("No servers match these filters");
  expect(renderMap([bank])).not.toContain("No servers match these filters");
});

const originalWindow = globalThis.window;
const originalStorage = globalThis.localStorage;
afterEach(() => {
  Object.assign(globalThis, {
    window: originalWindow,
    localStorage: originalStorage,
  });
});

test("the map is on by default and the choice is remembered", () => {
  const stored = new Map<string, string>();
  Object.assign(globalThis, {
    window: globalThis,
    localStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    },
  });
  expect(getStoredRobberiesView()).toBe("map");
  storeRobberiesView("list");
  expect(getStoredRobberiesView()).toBe("list");
  storeRobberiesView("map");
  expect(getStoredRobberiesView()).toBe("map");
});
