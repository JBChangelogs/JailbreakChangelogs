import { safeLocalStorage } from "@/utils/storage/safeStorage";

const ROBBERIES_VIEW_STORAGE_KEY = "robberiesView";

export const WORKSPACE_CLASS =
  "lg:h-[calc(100svh-var(--header-height)-2rem)] lg:min-h-112";

export type RobberiesView = "map" | "list";

export function getStoredRobberiesView(): RobberiesView {
  return safeLocalStorage.getItem(ROBBERIES_VIEW_STORAGE_KEY) === "list"
    ? "list"
    : "map";
}

export function storeRobberiesView(view: RobberiesView) {
  safeLocalStorage.setItem(ROBBERIES_VIEW_STORAGE_KEY, view);
}

const NEAREST_LOCATION_STORAGE_KEY = "robberiesNearestLocation";

export function getStoredNearestLocation(): boolean {
  return safeLocalStorage.getItem(NEAREST_LOCATION_STORAGE_KEY) === "on";
}

export function storeNearestLocation(enabled: boolean) {
  safeLocalStorage.setItem(
    NEAREST_LOCATION_STORAGE_KEY,
    enabled ? "on" : "off",
  );
}

export function formatServerTime(serverTime: number): string {
  const hours24 = Math.floor(serverTime);
  const minutes = Math.floor((serverTime % 1) * 60);
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")} ${period}`;
}

export function getStatusBadgeClass(status: number): string {
  switch (status) {
    case 1:
      return "text-primary-text border-status-success/30 bg-status-success/20";
    case 2:
      return "text-primary-text border-status-warning/30 bg-status-warning/20";
    default:
      return "text-primary-text border-border-card bg-tertiary-bg";
  }
}

export function isValidCasinoCode(code: string | null | undefined): boolean {
  return typeof code === "string" && /^\d+$/.test(code.trim());
}

export function getVaultCriminals({
  marker_name,
  status,
  metadata,
}: {
  marker_name: string;
  status: number;
  metadata: { vault_players?: unknown[] } | null;
}): number {
  return marker_name === "Bank" && status === 2
    ? (metadata?.vault_players?.length ?? 0)
    : 0;
}

export function getRobberyDetail({
  marker_name,
  metadata,
}: {
  marker_name: string;
  metadata: {
    floor?: string;
    gems_left?: number;
    gems_total?: number;
  } | null;
}): { icon: string; text: string } | null {
  if (marker_name === "Tomb") {
    const { gems_left, gems_total } = metadata ?? {};
    return Number.isInteger(gems_left) && Number.isInteger(gems_total)
      ? { icon: "lucide:gem", text: `${gems_left} of ${gems_total} gems left` }
      : null;
  }
  if (marker_name !== "Bank") return null;
  const name = /^\d+([A-Z][A-Za-z]+)$/.exec(metadata?.floor ?? "")?.[1];
  return name
    ? {
        icon: "lucide:layers",
        text: name.replace(/([a-z])([A-Z])/g, "$1 $2"),
      }
    : null;
}

export function robberyMarkerToImageName(markerName: string): string {
  return markerName === "MoneyTruck" ? "Bank Truck" : markerName;
}

export function robberyMarkerToDisplayName(
  markerName: string,
  apiName: string,
): string {
  return markerName === "MoneyTruck" ? "Bank Truck" : apiName;
}

const ROBBERY_IMAGE_PRIORITY: readonly string[] = [
  "Jewelry",
  "TrainCargo",
  "PowerPlant",
  "Museum",
  "Casino",
  "Tomb",
  "MoneyTruck",
  "TrainPassenger",
  "CargoPlane",
  "Bank",
  "OilRig",
];

export const ROBBERY_PRIORITY_MAP: ReadonlyMap<string, number> = new Map(
  ROBBERY_IMAGE_PRIORITY.map((marker, i) => [marker, i]),
);

const KNOWN_ROBBERY_TYPES = [
  { marker_name: "Bank", name: "Bank" },
  { marker_name: "CargoPlane", name: "Cargo Plane" },
  { marker_name: "CargoShip", name: "Cargo Ship" },
  { marker_name: "Casino", name: "Crown Jewel" },
  { marker_name: "Dealership", name: "Dealership" },
  { marker_name: "Jewelry", name: "Jewelry Store" },
  { marker_name: "Grocery", name: "Grocery Store" },
  { marker_name: "Mansion", name: "Mansion" },
  { marker_name: "MoneyTruck", name: "Bank Truck" },
  { marker_name: "Museum", name: "Museum" },
  { marker_name: "OilRig", name: "Oil Rig" },
  { marker_name: "PowerPlant", name: "Power Plant" },
  { marker_name: "Tomb", name: "Tomb" },
  { marker_name: "TrainCargo", name: "Cargo Train" },
  { marker_name: "TrainPassenger", name: "Passenger Train" },
];

export function getRobberyFilterTypes(
  robberies: ReadonlyArray<{ marker_name: string; name: string }>,
  selected: readonly string[],
) {
  const names = new Map([
    ...selected.map((marker) => [marker, marker] as const),
    ...robberies.map((r) => [r.marker_name, r.name] as const),
    ...KNOWN_ROBBERY_TYPES.map((t) => [t.marker_name, t.name] as const),
  ]);
  return [...names]
    .map(([marker_name, name]) => ({ marker_name, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
