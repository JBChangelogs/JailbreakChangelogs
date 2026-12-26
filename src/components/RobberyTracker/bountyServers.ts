import type { BountyData } from "@/hooks/useRobberyTrackerBountiesWebSocket";
import type { BankVault } from "./bankVaults";

export interface BountyServer {
  serverId: string;
  scan: BountyData;
  bounties: BountyData[];
  totalBounty: number;
  lastUpdated: number;
  playerCount: number;
  copCount: number;
  vault?: BankVault;
}

export const BOUNTY_SORTS = {
  newest: "Newest first",
  vault: "Bank vault first",
  bounty: "Highest bounty",
  count: "Most bounties",
  cops: "Fewest cops",
} as const;

export type BountySort = keyof typeof BOUNTY_SORTS;

export interface BountyServerFilters {
  size: "all" | "small" | "big";
  vaultOnly: boolean;
  noCops: boolean;
  minBounty: number;
  maxBounty: number;
  countries: ReadonlySet<string>;
  regions: Readonly<Record<string, { countryCode: string } | null>>;
}

export function groupBountyServers(
  bounties: readonly BountyData[],
  scans: ReadonlyMap<string, BountyData>,
  vaults: ReadonlyMap<string, BankVault>,
): BountyServer[] {
  const groups = new Map<string, BountyData[]>();
  for (const bounty of bounties) {
    const serverId = bounty.server?.job_id;
    if (!serverId) continue;
    const group = groups.get(serverId);
    if (group) group.push(bounty);
    else groups.set(serverId, [bounty]);
  }
  return Array.from(groups, ([serverId, group]) => {
    const scan = scans.get(serverId) ?? group[0];
    const players = scan.server?.players ?? [];
    return {
      serverId,
      scan,
      bounties: group,
      totalBounty: group.reduce((sum, b) => sum + b.bounty, 0),
      lastUpdated: scan.timestamp,
      playerCount: players.length,
      copCount:
        players.length > 0
          ? players.filter((p) => p.team === "Police").length
          : Infinity,
      vault: vaults.get(serverId),
    };
  });
}

export function filterBountyServers(
  servers: readonly BountyServer[],
  filters: BountyServerFilters,
): BountyServer[] {
  return servers.filter(
    (server) =>
      (filters.size === "all" ||
        (server.playerCount > 0 &&
          (filters.size === "big") === server.playerCount >= 9)) &&
      (!filters.vaultOnly || server.vault !== undefined) &&
      (!filters.noCops || server.copCount === 0) &&
      server.totalBounty >= filters.minBounty &&
      server.totalBounty <= filters.maxBounty &&
      (filters.countries.size === 0 ||
        filters.countries.has(
          filters.regions[server.serverId]?.countryCode ?? "",
        )),
  );
}

const comparators: Record<
  BountySort,
  (a: BountyServer, b: BountyServer) => number
> = {
  vault: (a, b) =>
    Number(b.vault !== undefined) - Number(a.vault !== undefined) ||
    (b.vault?.total ?? 0) - (a.vault?.total ?? 0),
  bounty: (a, b) => b.totalBounty - a.totalBounty,
  newest: () => 0,
  count: (a, b) => b.bounties.length - a.bounties.length,
  cops: (a, b) => a.copCount - b.copCount,
};

export function sortBountyServers(
  servers: readonly BountyServer[],
  sort: BountySort,
): BountyServer[] {
  return [...servers].sort(
    (a, b) => comparators[sort](a, b) || b.lastUpdated - a.lastUpdated,
  );
}
