import { expect, test } from "bun:test";
import type { BountyData } from "@/hooks/useRobberyTrackerBountiesWebSocket";
import { getLatestScans } from "./bankVaults";
import {
  filterBountyServers,
  groupBountyServers as groupServers,
  sortBountyServers,
  type BountyServerFilters,
  type BountySort,
} from "./bountyServers";

const groupBountyServers = (
  bounties: BountyData[],
  vaults: Parameters<typeof groupServers>[2],
) => groupServers(bounties, getLatestScans(bounties), vaults);

function server(
  jobId: string,
  timestamp: number,
  amounts: number[],
  cops: number,
  criminals: number,
): BountyData[] {
  const player = (team: string) => ({
    user_id: "1",
    username: null,
    team,
    level: 1,
    has_season_pass: false,
    money: 0,
    xp: 0,
    gamepasses: [],
  });
  return amounts.map((bounty, index) => ({
    bounty,
    display_name: "Player",
    userid: index,
    inventory: [],
    server_time: 12,
    timestamp,
    server: {
      job_id: jobId,
      server_time: 12,
      timestamp,
      bot_id: 1,
      players: [
        ...Array.from({ length: cops }, () => player("Police")),
        ...Array.from({ length: criminals }, () => player("Criminal")),
      ],
    },
  }));
}

const servers = groupBountyServers(
  [
    ...server("old-rich", 100, [250_000], 3, 9),
    ...server("vault-small", 200, [11_000, 1_000], 1, 4),
    ...server("vault-big", 150, [20_000], 0, 12),
    ...server("newest", 300, [10_000, 2_000, 1_000], 2, 6),
  ],
  new Map([
    ["vault-small", { criminals: 1, total: 0 }],
    ["vault-big", { criminals: 2, total: 20_000 }],
  ]),
);
const everything: BountyServerFilters = {
  size: "all",
  vaultOnly: false,
  noCops: false,
  minBounty: 0,
  maxBounty: Infinity,
  countries: new Set(),
  regions: {
    "old-rich": { countryCode: "US" },
    "vault-big": { countryCode: "DE" },
    "vault-small": null,
  },
};
const ids = (list: { serverId: string }[]) => list.map((s) => s.serverId);

test("each sort puts the right servers first and breaks ties by newest", () => {
  const expected: Record<BountySort, string[]> = {
    vault: ["vault-big", "vault-small", "newest", "old-rich"],
    bounty: ["old-rich", "vault-big", "newest", "vault-small"],
    newest: ["newest", "vault-small", "vault-big", "old-rich"],
    count: ["newest", "vault-small", "vault-big", "old-rich"],
    cops: ["vault-big", "vault-small", "newest", "old-rich"],
  };
  for (const [sort, order] of Object.entries(expected))
    expect(ids(sortBountyServers(servers, sort as BountySort))).toEqual(order);
});

test("filters narrow servers and combine", () => {
  const filtered = (filters: Partial<BountyServerFilters>) =>
    ids(filterBountyServers(servers, { ...everything, ...filters }));

  expect(filtered({})).toHaveLength(4);
  expect(filtered({ vaultOnly: true })).toEqual(["vault-small", "vault-big"]);
  expect(filtered({ noCops: true })).toEqual(["vault-big"]);
  expect(filtered({ size: "small" })).toEqual(["vault-small", "newest"]);
  expect(filtered({ size: "big" })).toEqual(["old-rich", "vault-big"]);
  expect(filtered({ minBounty: 200_000 })).toEqual(["old-rich"]);
  expect(filtered({ maxBounty: 12_000 })).toEqual(["vault-small"]);
  expect(filtered({ countries: new Set(["US"]) })).toEqual(["old-rich"]);
  expect(filtered({ countries: new Set(["US", "DE"]) })).toEqual([
    "old-rich",
    "vault-big",
  ]);
  expect(filtered({ vaultOnly: true, size: "small", noCops: true })).toEqual(
    [],
  );
});

test("servers with no player list match no cop or size filter", () => {
  const unknown = groupBountyServers(
    server("unknown", 400, [15_000], 0, 0),
    new Map(),
  );
  const narrowed: Partial<BountyServerFilters>[] = [
    { noCops: true },
    { size: "small" },
    { size: "big" },
  ];
  for (const filters of narrowed)
    expect(filterBountyServers(unknown, { ...everything, ...filters })).toEqual(
      [],
    );
  expect(ids(sortBountyServers([...unknown, ...servers], "cops")).at(-1)).toBe(
    "unknown",
  );
});

test("player and cop counts come from the newest scan, even when searching", () => {
  const older = server("moving", 100, [50_000], 5, 10);
  const newer = server("moving", 200, [10_000], 0, 4);
  const scans = getLatestScans([...older, ...newer]);
  for (const visible of [[...older, ...newer], older]) {
    const [group] = groupServers(visible, scans, new Map());
    expect(group.copCount).toBe(0);
    expect(group.playerCount).toBe(4);
    expect(group.lastUpdated).toBe(200);
  }
});
