"use client";

import { useTrackerWebSocket } from "./useTrackerWebSocket";

export interface ServerRegionData {
  status: string;
  country: string;
  countryCode: string;
  region: string;
  regionName: string;
  city: string;
  zip: string;
  lat: number;
  lon: number;
  timezone: string;
  isp: string;
  org: string;
  as: string;
  query: string;
}

export type RobberyMapKind =
  | "cargo_ship"
  | "cargo_plane"
  | "cargo_train"
  | "passenger_train";

export interface RobberyData {
  marker_name: string;
  name: string;
  status: number;
  progress: number | null;
  metadata: {
    casino_code?: string;
    plane_time?: number;
    casino_time?: number;
    map_kind?: RobberyMapKind;
    map_born?: number;
    map_route?: number;
    floor?: string;
    vault_players?: { userid: number; bounty: number }[];
    truck_x?: number;
    truck_z?: number;
    gems_left?: number;
    gems_total?: number;
  } | null;
  job_id: string;
  server_time: number;
  timestamp: number;
  region_id?: string;
  region_data?: ServerRegionData;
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
}

export function getRobberyKey(robbery: RobberyData): string {
  return `${robbery.marker_name}-${robbery.server?.job_id || robbery.job_id}`;
}

export function useRobberyTrackerWebSocket(
  enabled: boolean = true,
  userId?: string | null,
) {
  const { data: robberies, ...rest } = useTrackerWebSocket<RobberyData>({
    endpoint: "/tracker",
    messageAction: "recent_robberies",
    enabled,
    userId,
    logPrefix: "Robbery tracker",
    getItemKey: getRobberyKey,
  });

  return { robberies, ...rest };
}
