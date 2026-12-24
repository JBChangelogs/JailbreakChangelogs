import coordinates from "@/lib/countryCoordinates.json";
import { INVENTORY_API_URL } from "@/utils/api/api";

const MIN_SERVER_SHARE = 0.01;

const positions = new Map(Object.entries(coordinates));

async function getTimeZoneCountry(): Promise<string | null> {
  const { default: countries } = await import("@/lib/timeZoneCountries.json");
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return (countries as Record<string, string>)[timeZone] ?? null;
}

export async function fetchVisitorCountry(): Promise<string | null> {
  try {
    const response = await fetch(`${INVENTORY_API_URL}/cdn-cgi/trace`, {
      signal: AbortSignal.timeout(5000),
    });
    const country = /^loc=([A-Z]{2})$/m.exec(await response.text())?.[1];
    if (response.ok && country && positions.has(country)) return country;
  } catch {}
  return getTimeZoneCountry();
}

function getDistance(from: number[], to: number[]): number {
  const [lat1, lon1, lat2, lon2] = [...from, ...to].map(
    (degrees) => (degrees * Math.PI) / 180,
  );
  return Math.acos(
    Math.min(
      1,
      Math.sin(lat1) * Math.sin(lat2) +
        Math.cos(lat1) * Math.cos(lat2) * Math.cos(lon1 - lon2),
    ),
  );
}

export function getNearestServerCountry(
  visitorCountry: string | null | undefined,
  serverCountries: ReadonlyArray<readonly [string, number]>,
): string | null {
  const from = visitorCountry && positions.get(visitorCountry);
  if (!from) return null;
  const total = serverCountries.reduce((sum, [, count]) => sum + count, 0);
  let nearest: string | null = null;
  let shortest = Infinity;
  for (const [country, count] of serverCountries) {
    const to = positions.get(country);
    if (!to || count < total * MIN_SERVER_SHARE) continue;
    const distance = country === visitorCountry ? -1 : getDistance(from, to);
    if (distance < shortest) {
      shortest = distance;
      nearest = country;
    }
  }
  return nearest;
}
