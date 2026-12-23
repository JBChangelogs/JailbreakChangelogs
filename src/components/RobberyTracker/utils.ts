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
  { marker_name: "Bank", name: "Rising City Bank" },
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
