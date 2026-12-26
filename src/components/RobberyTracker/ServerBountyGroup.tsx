"use client";

import { memo, useEffect, useState } from "react";
import Image from "next/image";
import { Icon } from "@/components/ui/IconWrapper";
import { Button } from "@/components/ui/button";
import { BountyData } from "@/hooks/useRobberyTrackerBountiesWebSocket";
import { getUserAvatar, handleImageError } from "@/utils/ui/images";
import { IMAGE_PLACEHOLDER } from "@/utils/ui/imagePlaceholder";
import { useOptimizedRealTimeRelativeDate } from "@/hooks/useSharedTimer";
import { toast } from "sonner";
import { useServerRegions } from "@/hooks/useServerRegions";
import { ServerRegionData } from "@/hooks/useRobberyTrackerWebSocket";
import { buildRobloxServerDeepLink } from "./deepLink";
import { formatServerTime } from "./utils";
import JoinedUsers from "./JoinedUsers";
import BountyInventory from "./BountyInventory";
import type { BankVault } from "./bankVaults";
import type {
  TrackerJoinUser,
  TrackerJoinReport,
} from "@/hooks/trackerJoinHistory";
import { useRobberyTrackerLastJoinedServer } from "@/hooks/useRobberyTrackerLastJoinedServer";

interface ServerBountyGroupProps {
  serverId: string;
  bounties: BountyData[];
  bankVault?: BankVault;
  regionData?: ServerRegionData | null;
  useExternalRegionData?: boolean;
  joinedUsers: TrackerJoinUser[];
  onJoin: (report: TrackerJoinReport) => void;
  onViewPlayers: (
    players: NonNullable<BountyData["server"]>["players"],
  ) => void;
}

function ServerBountyGroup({
  serverId,
  bounties,
  bankVault,
  regionData: externalRegionData,
  useExternalRegionData = false,
  joinedUsers,
  onJoin,
  onViewPlayers,
}: ServerBountyGroupProps) {
  const [isJoining, setIsJoining] = useState(false);
  const [internalRegionData, setInternalRegionData] =
    useState<ServerRegionData | null>(null);

  const { fetchRegionData } = useServerRegions();
  const regionData = useExternalRegionData
    ? (externalRegionData ?? null)
    : internalRegionData;

  // Calculate total bounty value for the server
  const totalBounty = bounties.reduce((sum, b) => sum + b.bounty, 0);

  const jobId = bounties[0]?.server?.job_id || "";
  const { lastJoined, setLastJoined } =
    useRobberyTrackerLastJoinedServer(serverId);
  const isLastJoined = Boolean(jobId && lastJoined?.jobId === jobId);
  const lastJoinedRelative = useOptimizedRealTimeRelativeDate(
    isLastJoined ? lastJoined?.joinedAt : null,
    `bounty-last-joined-${jobId || "unknown"}`,
  );

  // Get unique cop count from server players
  const players = bounties[0]?.server?.players || [];
  const copCount = players.filter((p) => p.team === "Police").length;

  // Get latest timestamp for "Last update"
  const latestTimestamp = bounties.reduce(
    (max, b) => (b.timestamp > max ? b.timestamp : max),
    bounties[0].timestamp,
  );
  const timerId = `server-group-${serverId}-${latestTimestamp}`;
  const relativeTime = useOptimizedRealTimeRelativeDate(
    latestTimestamp,
    timerId,
  );

  const serverTime = bounties[0]?.server_time;

  useEffect(() => {
    if (useExternalRegionData || !jobId) return;

    fetchRegionData([jobId]).then((results) => {
      const data = results[jobId];
      if (data) setInternalRegionData(data);
    });
  }, [useExternalRegionData, jobId, fetchRegionData]);

  const hasRegionResult = useExternalRegionData && externalRegionData === null;
  const region = regionData
    ? `${regionData.city}, ${regionData.regionName}, ${regionData.country}`
    : null;

  return (
    <article className="border-border-card bg-secondary-bg min-w-0 overflow-hidden rounded-xl border">
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 className="text-status-warning text-2xl leading-tight font-bold tabular-nums">
              {`$${totalBounty.toLocaleString("en-US")}`}
            </h2>
            <p className="text-secondary-text text-sm">
              {`${bounties.length} ${bounties.length === 1 ? "bounty" : "bounties"}, ${copCount} ${copCount === 1 ? "cop" : "cops"}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {players.length > 0 && (
              <Button
                onClick={() => onViewPlayers(players)}
                variant="secondary"
                size="sm"
              >
                <Icon icon="heroicons-outline:users" />
                <span>{`${players.length} ${players.length === 1 ? "player" : "players"}`}</span>
              </Button>
            )}
            {jobId && (
              <Button
                variant="default"
                size="sm"
                disabled={isJoining}
                data-rybbit-event="Join Server"
                data-rybbit-prop-tracker="Bounty_Tracker"
                data-rybbit-prop-term="Bounty"
                onClick={() => {
                  setIsJoining(true);
                  onJoin({
                    server_id: jobId,
                    marker_name: "Bounty",
                    display_name: "Bounty",
                    tracker_type: "bounty",
                  });
                  setLastJoined({
                    kind: "bounty",
                    jobId,
                    joinedAt: Math.floor(Date.now() / 1000),
                    label: "Bounty",
                    tracker: "bounties",
                  });
                  const joiningToastId = toast.loading("Joining server...");
                  window.setTimeout(() => {
                    toast.dismiss(joiningToastId);
                    setIsJoining(false);
                  }, 5000);
                  window.location.assign(buildRobloxServerDeepLink(jobId));
                }}
              >
                <Icon
                  icon="heroicons:arrow-top-right-on-square"
                  className="h-3.5 w-3.5"
                />
                <span>
                  {isJoining
                    ? "Joining..."
                    : isLastJoined
                      ? "Rejoin Server"
                      : "Join Server"}
                </span>
              </Button>
            )}
          </div>
        </div>

        <div className="text-secondary-text flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Icon icon="heroicons:map-pin" className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {region ??
                (hasRegionResult ? "Unknown region" : "Loading region...")}
            </span>
          </span>
          {serverTime && (
            <span className="inline-flex items-center gap-1.5">
              <Icon icon="heroicons:clock" className="h-4 w-4 shrink-0" />
              <span className="tabular-nums">
                {formatServerTime(serverTime)}
              </span>
            </span>
          )}
          <span className="tabular-nums">{`Logged ${relativeTime || "just now"}`}</span>
          {isLastJoined && lastJoinedRelative && (
            <span className="text-status-success font-semibold">
              Last joined {lastJoinedRelative}
            </span>
          )}
        </div>

        {bankVault && (
          <div className="flex items-center gap-2 text-sm font-medium">
            <Icon
              icon="lucide:vault"
              className="text-status-warning h-4 w-4 shrink-0"
            />
            <p>
              <span className="text-primary-text">
                {`${bankVault.criminals} ${bankVault.criminals === 1 ? "criminal" : "criminals"} in the bank vault${bankVault.total > 0 ? ", worth " : ""}`}
              </span>
              {bankVault.total > 0 && (
                <span className="text-status-warning font-bold tabular-nums">
                  {`$${bankVault.total.toLocaleString("en-US")}+`}
                </span>
              )}
            </p>
          </div>
        )}
        <JoinedUsers users={joinedUsers} variant="bounty" />
      </div>

      <ul className="border-border-card grid gap-x-6 gap-y-5 border-t p-4 sm:grid-cols-2 lg:grid-cols-3">
        {bounties.map((bounty) => (
          <li key={bounty.userid} className="flex min-w-0 items-start gap-3">
            <Image
              placeholder={IMAGE_PLACEHOLDER}
              src={getUserAvatar(String(bounty.userid))}
              alt=""
              width={48}
              height={48}
              unoptimized
              onError={handleImageError}
              className="bg-quaternary-bg size-12 shrink-0 rounded-full object-cover"
            />
            <div className="min-w-0 flex-1">
              <a
                href={`https://www.roblox.com/users/${bounty.userid}/profile`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary-text hover:text-link block truncate text-sm font-semibold transition-colors"
              >
                {bounty.display_name}
              </a>
              <p className="text-status-warning text-base leading-tight font-bold tabular-nums">
                {`$${bounty.bounty.toLocaleString("en-US")}`}
              </p>
              <BountyInventory items={bounty.inventory} />
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}

export default memo(ServerBountyGroup);
