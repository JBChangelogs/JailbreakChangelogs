import { expect, test } from "bun:test";
import type { AirdropData } from "@/hooks/useRobberyTrackerAirdropsWebSocket";
import type {
  RobberyData,
  RobberyMapKind,
} from "@/hooks/useRobberyTrackerWebSocket";
import {
  buildMovers,
  classifyWheel,
  dropFinishedRoutes,
  clusterMarkers,
  getMoverPosition,
  getRoutePoints,
  getRoutePosition,
  getRouteStatus,
  getSelectedMovers,
  ROUTE_DURATIONS,
  toMapFraction,
  type RouteKey,
} from "./mapMarkers";

const ship: RobberyData = {
  marker_name: "CargoShip",
  name: "Cargo Ship",
  status: 1,
  progress: null,
  metadata: { map_kind: "cargo_ship", map_born: 1000 },
  job_id: "server-1",
  server_time: 12,
  timestamp: 1000,
};
const drop: AirdropData = {
  location: "CactusValley",
  color: "Blue",
  x: 0.45,
  z: 0.27,
  gone_at: 2000,
  server_time: 12,
  timestamp: 1000,
};

test("world coordinates map onto the image", () => {
  expect(toMapFraction([169, -1550])).toEqual([0.5, 0.5]);
  expect(toMapFraction([169 + 4992, -1550 - 4992])).toEqual([1, 0]);
});

test.each(Object.keys(ROUTE_DURATIONS) as RouteKey[])(
  "%s starts and ends on its route and is dropped when finished",
  (kind) => {
    const duration = ROUTE_DURATIONS[kind];
    const points = getRoutePoints(kind);
    const [startX, startZ] = getRoutePosition(kind, 0)!;
    const [endX, endZ] = getRoutePosition(kind, duration - 0.001)!;
    expect(startX).toBeCloseTo(points[0][0], 0);
    expect(startZ).toBeCloseTo(points[0][1], 0);
    expect(Math.abs(endX - points.at(-1)![0])).toBeLessThan(1);
    expect(Math.abs(endZ - points.at(-1)![1])).toBeLessThan(1);
    expect(getRoutePosition(kind, -5)).toEqual(getRoutePosition(kind, 0));
    expect(getRoutePosition(kind, duration)).toBeNull();
    expect(getRoutePosition(kind, Number.NaN)).toBeNull();
  },
);

test("trains move at a steady speed without jumps", () => {
  for (const kind of [
    "cargo_train",
    "cargo_train_coast",
    "passenger_train",
    "passenger_train_loop",
  ] as const) {
    for (let time = 0; time < ROUTE_DURATIONS[kind] - 1; time++) {
      const [x, z] = getRoutePosition(kind, time)!;
      const [nextX, nextZ] = getRoutePosition(kind, time + 1)!;
      expect(Math.hypot(nextX - x, nextZ - z)).toBeLessThan(100);
    }
  }
});

test("trains wait at the station only on the coast track", () => {
  const cargo = {
    ...ship,
    marker_name: "TrainCargo",
    name: "Cargo Train",
    metadata: { map_kind: "cargo_train" as const, map_born: 1000 },
  };
  const [city, coast] = buildMovers(
    [
      cargo,
      { ...cargo, job_id: "b", metadata: { ...cargo.metadata, map_route: 1 } },
    ],
    [],
  );
  expect(getMoverPosition(city, 1090)).not.toEqual(
    getMoverPosition(city, 1100),
  );
  const [x, z] = getMoverPosition(coast, 1090)!;
  expect(getMoverPosition(coast, 1099)).toEqual([x, z]);
  expect(x).toBeGreaterThan(1400);
  expect(Math.abs(z - 150)).toBeLessThan(5);
  expect(getMoverPosition(coast, 1101)).not.toEqual([x, z]);
  expect(ROUTE_DURATIONS.cargo_train).toBeCloseTo(171.8, 0);
  expect(ROUTE_DURATIONS.cargo_train_coast).toBeCloseTo(188.3, 0);
});

test("the plane holds still while it is landed", () => {
  expect(getRoutePosition("cargo_plane", 103)).toEqual(
    getRoutePosition("cargo_plane", 129),
  );
  expect(getRoutePosition("cargo_plane", 140)).not.toEqual(
    getRoutePosition("cargo_plane", 129),
  );
  expect(getRouteStatus("cargo_plane", 42.2)).toBe("Lands in 1:00");
  expect(getRouteStatus("cargo_plane", 110)).toBe("Landed, robbable now");
  expect(getRouteStatus("cargo_plane", 140)).toBe("Leaving the map");
});

test("moving robberies without a position wait where they enter the map", () => {
  const train = { ...ship, marker_name: "TrainCargo", name: "Cargo Train" };
  const movers = buildMovers(
    [
      ship,
      { ...train, job_id: "a", metadata: null },
      { ...train, job_id: "b", metadata: { map_kind: "cargo_train" } },
      { ...train, job_id: "c", metadata: { map_born: 1000 } },
      {
        ...train,
        job_id: "d",
        metadata: { map_kind: "submarine" as RobberyMapKind, map_born: 1000 },
      },
      { ...ship, marker_name: "Bank", name: "Bank", metadata: null },
    ],
    [],
  );
  expect(movers).toHaveLength(5);
  expect(getMoverPosition(movers[0], 1000)).toEqual(
    getRoutePosition("cargo_ship", 0),
  );
  expect(getMoverPosition(movers[0], 2000)).toBeNull();
  for (const mover of movers.slice(1)) {
    expect(mover.type).toBe("train");
    expect(getMoverPosition(mover, 9999)).toEqual(
      getRoutePosition("cargo_train", 0),
    );
  }
});

test("moving robberies are dropped once they have left the map", () => {
  const train = { ...ship, marker_name: "TrainCargo", name: "Cargo Train" };
  const at = (job_id: string, timestamp: number, map_born?: number) => ({
    ...train,
    job_id,
    timestamp,
    metadata: map_born ? { map_kind: "cargo_train" as const, map_born } : null,
  });
  const kept = dropFinishedRoutes([
    { ...ship, marker_name: "Bank", job_id: "bank", timestamp: 600 },
    { ...ship, marker_name: "Bank", job_id: "newest", timestamp: 1000 },
    at("moving", 900, 850),
    at("finished", 900, 800),
    at("unknown", 900),
    at("unknown and old", 800),
  ]);
  expect(kept.map(({ job_id }) => job_id)).toEqual([
    "bank",
    "newest",
    "moving",
    "unknown",
  ]);
});

test("a selection falls back to the same type once it has left the map", () => {
  const train = {
    ...ship,
    marker_name: "TrainPassenger",
    name: "Passenger Train",
    metadata: { map_kind: "passenger_train" as const, map_born: 1000 },
  };
  const movers = buildMovers(
    [ship, { ...train, job_id: "a" }, { ...train, job_id: "b" }],
    [],
  );
  const [shipId, a, b] = movers.map(({ id }) => id);
  const select = (visible: string[]) => {
    const { movers: shown, isFallback } = getSelectedMovers(
      movers,
      new Set(visible),
      [a],
      ["Passenger Train"],
    );
    return { ids: shown.map(({ id }) => id), isFallback };
  };
  expect(select([shipId, a, b])).toEqual({ ids: [a], isFallback: false });
  expect(select([shipId, b])).toEqual({ ids: [b], isFallback: true });
  expect(select([shipId])).toEqual({ ids: [], isFallback: true });
});

test("a truck is only placed on the road when its position was sent", () => {
  const truck: RobberyData = {
    ...ship,
    marker_name: "MoneyTruck",
    name: "Money Truck",
    status: 2,
    metadata: { truck_x: 900, truck_z: -300 },
  };
  const movers = buildMovers(
    [
      truck,
      { ...truck, job_id: "parked", status: 1, metadata: null },
      { ...truck, job_id: "partial", metadata: { truck_x: 900 } },
    ],
    [],
  );
  expect(movers.map(({ id, name }) => [id, name])).toEqual([
    ["MoneyTruck-server-1", "Bank Truck"],
  ]);
  expect(getMoverPosition(movers[0], 5000)).toEqual([900, -300]);
});

test("airdrops are named by location and vanish when they despawn", () => {
  const [mover] = buildMovers([], [drop]);
  expect(mover.name).toBe("Cactus Valley Airdrop");
  const [x, z] = getMoverPosition(mover, 1999)!;
  expect(toMapFraction([x, z])[0]).toBeCloseTo(0.45);
  expect(toMapFraction([x, z])[1]).toBeCloseTo(0.27);
  expect(x).toBeWithin(-430, 60);
  expect(z).toBeWithin(-3970, -3300);
  expect(getMoverPosition(mover, 2000)).toBeNull();
});

test("nearby markers of one type merge and split when zoomed in", () => {
  const markers = [
    { id: "b", type: "ship", x: 20, y: 20 },
    { id: "a", type: "ship", x: 1, y: 1 },
    { id: "c", type: "train", x: 2, y: 2 },
  ];
  expect(clusterMarkers(markers, 44)).toEqual([["a", "b"], ["c"]]);
  const zoomed = markers.map((m) => ({ ...m, x: m.x * 4, y: m.y * 4 }));
  expect(clusterMarkers(zoomed, 44)).toEqual([["a"], ["b"], ["c"]]);
});

test("the wheel zooms the map without trapping the page", () => {
  const idle = { delta: 0, time: -1000, scrollsPage: false };
  const zoomed = { fullyOut: false, pageScrolledAt: -1000 };
  const out = { fullyOut: true, pageScrolledAt: -1000 };
  expect(classifyWheel({ delta: 100, time: 0 }, idle, zoomed)).toBe(false);
  expect(classifyWheel({ delta: -100, time: 0 }, idle, out)).toBe(false);
  expect(classifyWheel({ delta: 100, time: 0 }, idle, out)).toBe(true);

  const zoomingOut = { delta: 100, time: 0, scrollsPage: false };
  expect(classifyWheel({ delta: 100, time: 50 }, zoomingOut, out)).toBe(false);
  expect(classifyWheel({ delta: 100, time: 400 }, zoomingOut, out)).toBe(true);

  const passing = { ...zoomed, pageScrolledAt: -50 };
  expect(classifyWheel({ delta: -100, time: 0 }, idle, passing)).toBe(true);
  const scrolling = { delta: 100, time: 0, scrollsPage: true };
  expect(classifyWheel({ delta: 100, time: 50 }, scrolling, out)).toBe(true);
  expect(classifyWheel({ delta: -100, time: 300 }, scrolling, out)).toBe(false);
});
