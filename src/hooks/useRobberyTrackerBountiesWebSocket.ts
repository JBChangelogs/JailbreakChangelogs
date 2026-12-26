"use client";

import { useTrackerWebSocket } from "./useTrackerWebSocket";

export interface BountyBank {
  status: number;
  floor?: string;
  floor_surplus?: number;
  vault_players?: { userid: number; bounty: number }[];
  vault_bounty?: number;
}

export interface BountyData {
  bank?: BountyBank;
  bounty: number;
  display_name: string;
  userid: number;
  inventory: string[];
  server?: {
    job_id: string;
    server_time: number;
    timestamp: number;
    bot_id: number;
    players: {
      user_id: string;
      username: string | null;
      team: string;
      level: number;
      has_season_pass: boolean;
      money: number;
      xp: number;
      gamepasses: string[];
    }[];
  };
  server_time: number;
  timestamp: number;
}

export function getBountyKey(bounty: BountyData): string {
  return `${bounty.server?.job_id}-${bounty.userid}`;
}

export function useRobberyTrackerBountiesWebSocket(
  enabled: boolean = true,
  userId?: string | null,
) {
  const { data: bounties, ...rest } = useTrackerWebSocket<BountyData>({
    endpoint: "/tracker?type=bounties",
    messageAction: "recent_bounties",
    enabled,
    userId,
    logPrefix: "Bounty tracker",
    getItemKey: getBountyKey,
  });

  return { bounties, ...rest };
}
