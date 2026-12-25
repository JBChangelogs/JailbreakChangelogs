import routes from "@/lib/robberyRoutes.json";
import {
  getAirdropKey,
  type AirdropData,
} from "@/hooks/useRobberyTrackerAirdropsWebSocket";
import {
  getRobberyKey,
  type RobberyData,
  type RobberyMapKind,
} from "@/hooks/useRobberyTrackerWebSocket";
import { robberyMarkerToDisplayName } from "./utils";

export type Point = readonly [number, number];

const MAP_CENTER: Point = [169, -1550];
const MAP_SIZE = 9984;

export function toMapFraction([x, z]: Point): Point {
  return [
    (x - MAP_CENTER[0]) / MAP_SIZE + 0.5,
    (z - MAP_CENTER[1]) / MAP_SIZE + 0.5,
  ];
}

export function fromMapFraction([x, y]: Point): Point {
  return [
    (x - 0.5) * MAP_SIZE + MAP_CENTER[0],
    (y - 0.5) * MAP_SIZE + MAP_CENTER[1],
  ];
}

export const FIXED_ROBBERIES: Record<
  string,
  { at: Point; color: string; lift?: number; note?: string }
> = {
  Bank: { at: [28, 793], color: "#22c55e" },
  MoneyTruck: {
    at: [28, 793],
    color: "#a3e635",
    lift: 36,
    note: "Trucks wait at the bank until someone starts one.",
  },
  Jewelry: { at: [87, 1352], color: "#06b6d4" },
  Museum: { at: [1082, 1311], color: "#f59e0b" },
  PowerPlant: { at: [549, 2675], color: "#a855f7" },
  Tomb: { at: [539, -480], color: "#ef4444" },
  OilRig: { at: [-1257, -4296], color: "#94a3b8" },
  Dealership: { at: [1635, -3442], color: "#60a5fa" },
  Grocery: { at: [1567, -4178], color: "#84cc16" },
  Mansion: { at: [1302, -4723], color: "#f472b6" },
  Casino: { at: [1002, -3796], color: "#ec4899" },
};

export type RouteKey =
  | RobberyMapKind
  | "cargo_train_coast"
  | "passenger_train_loop";

export const ROUTE_COLORS: Record<RouteKey, string> = {
  cargo_ship: "#38bdf8",
  cargo_plane: "#fbbf24",
  cargo_train: "#fb923c",
  cargo_train_coast: "#fb923c",
  passenger_train: "#4ade80",
  passenger_train_loop: "#4ade80",
};

export const AIRDROP_COLORS: Record<AirdropData["color"], string> = {
  Brown: "#d69e2e",
  Blue: "#60a5fa",
  Red: "#f87171",
};

const MOVING_KINDS: Record<string, RobberyMapKind | undefined> = {
  CargoShip: "cargo_ship",
  CargoPlane: "cargo_plane",
  TrainCargo: "cargo_train",
  TrainPassenger: "passenger_train",
};

export const AIRDROP_LIFETIME = 300;

export const MOVING_ROBBERIES: Record<string, string> = {
  CargoShip: ROUTE_COLORS.cargo_ship,
  CargoPlane: ROUTE_COLORS.cargo_plane,
  TrainCargo: ROUTE_COLORS.cargo_train,
  TrainPassenger: ROUTE_COLORS.passenger_train,
};

const { ship, plane } = routes;
const TRAIN_SPEED = 65;
const STATION_STOP = 15.5;

function trackLength(rows: number[][]) {
  const last = rows[rows.length - 1];
  return last[0] + last[1];
}

function reverseTrack(rows: number[][]) {
  const total = trackLength(rows);
  return rows
    .toReversed()
    .map(([start, length, x, z, endX, endZ]) => [
      total - start - length,
      length,
      endX,
      endZ,
      x,
      z,
    ]);
}

const cityTrack = routes.cargo_train.rows;
const coastTrack = routes.passenger_train.rows;
const coastStation = 5767;
const TRAINS = {
  cargo_train: { rows: cityTrack, station: Infinity },
  cargo_train_coast: {
    rows: reverseTrack(coastTrack),
    station: trackLength(coastTrack) - coastStation,
  },
  passenger_train: { rows: coastTrack, station: coastStation },
  passenger_train_loop: { rows: reverseTrack(cityTrack), station: Infinity },
};

function trainDuration({
  rows,
  station,
}: {
  rows: number[][];
  station: number;
}) {
  const moving = trackLength(rows) / TRAIN_SPEED;
  return Number.isFinite(station) ? moving + STATION_STOP : moving;
}

export const ROUTE_DURATIONS: Record<RouteKey, number> = {
  cargo_ship: ship.len / ship.speed,
  cargo_plane: plane.enter_time + plane.hold + plane.leave_time,
  cargo_train: trainDuration(TRAINS.cargo_train),
  cargo_train_coast: trainDuration(TRAINS.cargo_train_coast),
  passenger_train: trainDuration(TRAINS.passenger_train),
  passenger_train_loop: trainDuration(TRAINS.passenger_train_loop),
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function along(points: number[][], fraction: number): Point {
  const at = clamp01(fraction) * (points.length - 1);
  const index = Math.min(Math.floor(at), points.length - 2);
  const [x, z] = points[index];
  const [nextX, nextZ] = points[index + 1];
  return [x + (nextX - x) * (at - index), z + (nextZ - z) * (at - index)];
}

export function getRoutePosition(
  kind: RouteKey,
  elapsed: number,
): Point | null {
  if (!(elapsed < ROUTE_DURATIONS[kind])) return null;
  const time = Math.max(0, elapsed);

  if (kind === "cargo_ship") {
    return along(ship.pts, (time * ship.speed) / ship.len);
  }
  if (kind === "cargo_plane") {
    const { enter, leave, enter_time, hold, leave_time } = plane;
    return time < enter_time + hold
      ? along(enter, time / enter_time)
      : along(leave, (time - enter_time - hold) / leave_time);
  }

  const { rows, station } = TRAINS[kind];
  const distance = Math.max(
    Math.min(time * TRAIN_SPEED, station),
    (time - STATION_STOP) * TRAIN_SPEED,
  );
  const [start, length, x, z, endX, endZ] =
    rows.findLast((row) => row[0] <= distance) ?? rows[0];
  const fraction = clamp01((distance - start) / length);
  return [x + (endX - x) * fraction, z + (endZ - z) * fraction];
}

export function getRoutePoints(kind: RouteKey): number[][] {
  if (kind === "cargo_ship") return ship.pts;
  if (kind === "cargo_plane") return [...plane.enter, ...plane.leave];
  const { rows } = TRAINS[kind];
  return [
    ...rows.map((row) => [row[2], row[3]]),
    rows[rows.length - 1].slice(4),
  ];
}

export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function getRouteStatus(kind: RouteKey, elapsed: number): string {
  if (kind === "cargo_plane") {
    const { enter_time, hold } = plane;
    if (elapsed < enter_time) {
      return `Lands in ${formatClock(enter_time - elapsed)}`;
    }
    return elapsed < enter_time + hold
      ? "Landed, robbable now"
      : "Leaving the map";
  }
  return `Leaves the map in ${formatClock(ROUTE_DURATIONS[kind] - elapsed)}`;
}

interface MoverBase {
  id: string;
  type: string;
  name: string;
  color: string;
}

interface RobberyMover extends MoverBase {
  robbery: RobberyData;
  route: { kind: RouteKey; born: number };
}

interface StillMover extends MoverBase {
  robbery: RobberyData;
  at: Point;
  status: string;
}

interface AirdropMover extends MoverBase {
  airdrop: AirdropData;
}

export type Mover = RobberyMover | StillMover | AirdropMover;

export function getTruckPosition({
  marker_name,
  metadata,
}: RobberyData): Point | null {
  if (marker_name !== "MoneyTruck") return null;
  const { truck_x, truck_z } = metadata ?? {};
  return Number.isFinite(truck_x) && Number.isFinite(truck_z)
    ? [truck_x!, truck_z!]
    : null;
}

function getRouteKey(kind: RobberyMapKind, mapRoute?: number): RouteKey {
  if (mapRoute !== 1) return kind;
  if (kind === "cargo_train") return "cargo_train_coast";
  return kind === "passenger_train" ? "passenger_train_loop" : kind;
}

export function dropFinishedRoutes(
  robberies: readonly RobberyData[],
): RobberyData[] {
  const latestScan = robberies.reduce(
    (latest, { timestamp }) => Math.max(latest, timestamp),
    0,
  );
  return robberies.filter(({ marker_name, metadata, timestamp }) => {
    const kind = MOVING_KINDS[marker_name];
    if (!kind) return true;
    const born = metadata?.map_born ?? timestamp;
    return (
      latestScan - born <
      ROUTE_DURATIONS[getRouteKey(kind, metadata?.map_route)]
    );
  });
}

export function buildMovers(
  robberies: readonly RobberyData[],
  airdrops: readonly AirdropData[],
): Mover[] {
  const movers: Mover[] = [];
  for (const robbery of robberies) {
    const lastSeenAt = getTruckPosition(robbery);
    if (lastSeenAt) {
      movers.push({
        id: getRobberyKey(robbery),
        type: "truck",
        name: robberyMarkerToDisplayName(robbery.marker_name, robbery.name),
        color: FIXED_ROBBERIES.MoneyTruck.color,
        robbery,
        at: lastSeenAt,
        status: "On the road, shown where it was last seen",
      });
      continue;
    }
    const kind = MOVING_KINDS[robbery.marker_name];
    if (!kind) continue;
    const { map_kind, map_born, map_route } = robbery.metadata ?? {};
    const base = {
      id: getRobberyKey(robbery),
      type: kind.endsWith("_train") ? "train" : kind,
      name: robberyMarkerToDisplayName(robbery.marker_name, robbery.name),
      color: ROUTE_COLORS[kind],
      robbery,
    };
    if (map_kind === kind && map_born != null) {
      movers.push({
        ...base,
        route: { kind: getRouteKey(kind, map_route), born: map_born },
      });
    } else {
      const [x, z] = getRoutePoints(kind)[0];
      movers.push({
        ...base,
        at: [x, z],
        status: "Position unknown, shown where it enters the map",
      });
    }
  }
  for (const airdrop of airdrops) {
    movers.push({
      id: getAirdropKey(airdrop),
      type: `airdrop-${airdrop.location}`,
      name: `${airdrop.location.replace(/([A-Z])/g, " $1").trim()} Airdrop`,
      color: AIRDROP_COLORS[airdrop.color] ?? AIRDROP_COLORS.Brown,
      airdrop,
    });
  }
  return movers;
}

export function getSelectedMovers(
  movers: Iterable<Mover>,
  visibleIds: ReadonlySet<string>,
  ids: readonly string[],
  names: readonly string[],
): { movers: Mover[]; isFallback: boolean } {
  const visible = [...movers].filter(({ id }) => visibleIds.has(id));
  const picked = visible.filter(({ id }) => ids.includes(id));
  if (picked.length > 0) return { movers: picked, isFallback: false };
  return {
    movers: visible.filter(({ name }) => names.includes(name)),
    isFallback: true,
  };
}

export function getMoverPosition(mover: Mover, now: number): Point | null {
  if ("airdrop" in mover) {
    const { x, z, gone_at } = mover.airdrop;
    return gone_at > now ? fromMapFraction([x, z]) : null;
  }
  if ("at" in mover) return mover.at;
  return getRoutePosition(mover.route.kind, now - mover.route.born);
}

export function clusterMarkers(
  markers: ReadonlyArray<{ id: string; type: string; x: number; y: number }>,
  distance: number,
): string[][] {
  const clusters: { type: string; x: number; y: number; ids: string[] }[] = [];
  for (const { id, type, x, y } of markers.toSorted((a, b) =>
    a.id < b.id ? -1 : 1,
  )) {
    const near = clusters.find(
      (cluster) =>
        cluster.type === type &&
        Math.hypot(cluster.x - x, cluster.y - y) < distance,
    );
    if (near) near.ids.push(id);
    else clusters.push({ type, x, y, ids: [id] });
  }
  return clusters.map(({ ids }) => ids);
}

export function classifyWheel(
  { delta, time }: { delta: number; time: number },
  previous: { delta: number; time: number; scrollsPage: boolean },
  { fullyOut, pageScrolledAt }: { fullyOut: boolean; pageScrolledAt: number },
): boolean {
  const sameGesture =
    time - previous.time < 250 && delta > 0 === previous.delta > 0;
  if (sameGesture) return previous.scrollsPage;
  return time - pageScrolledAt < 250 || (fullyOut && delta > 0);
}
