import { expect, test } from "bun:test";
import type {
  BountyBank,
  BountyData,
} from "@/hooks/useRobberyTrackerBountiesWebSocket";
import { getBankVaults, getLatestScans } from "./bankVaults";

const vaultsOf = (bounties: BountyData[]) =>
  getBankVaults(getLatestScans(bounties));

function entry(
  jobId: string,
  timestamp: number,
  bank?: BountyBank,
): BountyData {
  return {
    bounty: 10_000,
    display_name: "Player",
    userid: 1,
    inventory: [],
    server: {
      job_id: jobId,
      server_time: 12,
      timestamp,
      bot_id: 1,
      players: [],
    },
    server_time: 12,
    timestamp,
    ...(bank && { bank }),
  };
}

const occupied: BountyBank = {
  status: 2,
  vault_players: [
    { userid: 1, bounty: 12_000 },
    { userid: 2, bounty: 0 },
  ],
  vault_bounty: 12_000,
};

test("only banks in progress with criminals inside are included", () => {
  const vaults = vaultsOf([
    entry("occupied", 100, occupied),
    entry("empty", 100, { status: 2, vault_players: [], vault_bounty: 0 }),
    entry("unchecked", 100, { status: 2 }),
    entry("open", 100, { status: 1, floor: "01TheMint" }),
    entry("closed", 100, { status: 3 }),
    entry("none", 100),
  ]);
  expect([...vaults]).toEqual([["occupied", { criminals: 2, total: 12_000 }]]);
});

test("only the newest scan of a server counts", () => {
  expect(
    vaultsOf([
      entry("a", 200, { status: 3 }),
      entry("a", 100, occupied),
      entry("b", 100, occupied),
      entry("b", 200),
    ]).size,
  ).toBe(0);
});
