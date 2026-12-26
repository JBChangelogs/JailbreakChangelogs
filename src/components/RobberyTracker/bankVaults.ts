import type { BountyData } from "@/hooks/useRobberyTrackerBountiesWebSocket";

export interface BankVault {
  criminals: number;
  total: number;
}

export function getLatestScans(
  bounties: readonly BountyData[],
): Map<string, BountyData> {
  const latest = new Map<string, BountyData>();
  for (const bounty of bounties) {
    const serverId = bounty.server?.job_id;
    if (!serverId) continue;
    const current = latest.get(serverId);
    if (!current || bounty.timestamp > current.timestamp)
      latest.set(serverId, bounty);
  }
  return latest;
}

export function getBankVaults(
  scans: ReadonlyMap<string, BountyData>,
): Map<string, BankVault> {
  const vaults = new Map<string, BankVault>();
  for (const [serverId, { bank }] of scans) {
    if (bank?.status !== 2 || !bank.vault_players?.length) continue;
    vaults.set(serverId, {
      criminals: bank.vault_players.length,
      total: bank.vault_bounty ?? 0,
    });
  }
  return vaults;
}
