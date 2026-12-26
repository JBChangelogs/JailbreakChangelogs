"use client";

import { createLogger } from "@/services/logger";
import { memo, useCallback, useEffect, useMemo, useState } from "react";

const log = createLogger("UI");
import Image from "next/image";
import { IMAGE_PLACEHOLDER } from "@/utils/ui/imagePlaceholder";
import { handleImageError } from "@/utils/ui/images";
import { Icon } from "@/components/ui/IconWrapper";
import { Button } from "@/components/ui/button";
import { RobberyRelativeTime } from "./RobberyTime";
import {
  type RobberyData,
  type ServerRegionData,
} from "@/hooks/useRobberyTrackerWebSocket";
import { useServerRegions } from "@/hooks/useServerRegions";
import { toast } from "sonner";
import { buildRobloxServerDeepLink } from "./deepLink";
import InlineTeamPlayers from "./InlineTeamPlayers";
import CriminalTeamFullNotice from "./CriminalTeamFullNotice";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useRobberyTrackerLastJoinedServer } from "@/hooks/useRobberyTrackerLastJoinedServer";
import { Spinner } from "@/components/ui/Spinner";
import JoinedUsers from "./JoinedUsers";
import RobberyMarkerIcon from "./RobberyMarkerIcon";
import type {
  TrackerJoinUser,
  TrackerJoinReport,
} from "@/hooks/trackerJoinHistory";
import {
  formatServerTime,
  getStatusBadgeClass,
  getRobberyDetail,
  getVaultCriminals,
  isValidCasinoCode,
  robberyMarkerToImageName,
  robberyMarkerToDisplayName,
  ROBBERY_PRIORITY_MAP,
} from "./utils";

function getChipDetail(robbery: RobberyData) {
  const criminals = getVaultCriminals(robbery);
  const parts = [
    getRobberyDetail(robbery)?.text,
    criminals > 0 &&
      `${criminals} ${criminals === 1 ? "criminal" : "criminals"} in vault`,
  ].filter(Boolean);
  return parts.length > 0 ? ` (${parts.join(", ")})` : "";
}

function getStatusText(status: number) {
  switch (status) {
    case 1:
      return "Open";
    case 2:
      return "Active";
    case 3:
      return "Completed";
    default:
      return "Unknown";
  }
}

function RobberyServerGroupCard({
  serverId,
  robberies,
  regionData: externalRegionData,
  useExternalRegionData = false,
  onRegionData,
  joinedUsers,
  onJoin,
}: {
  serverId: string;
  robberies: RobberyData[];
  regionData?: ServerRegionData | null;
  useExternalRegionData?: boolean;
  onRegionData?: (jobId: string, data: ServerRegionData | null) => void;
  joinedUsers: TrackerJoinUser[];
  onJoin: (report: TrackerJoinReport) => void;
}) {
  const [isJoining, setIsJoining] = useState(false);
  const [regionData, setRegionData] = useState<ServerRegionData | null>(null);
  const { fetchRegionData } = useServerRegions();
  const { lastJoined, setLastJoined } =
    useRobberyTrackerLastJoinedServer(serverId);
  const isLastJoined = Boolean(serverId && lastJoined?.jobId === serverId);

  const latestTimestamp = useMemo(
    () =>
      robberies.reduce(
        (max, r) => (r.timestamp > max ? r.timestamp : max),
        robberies[0].timestamp,
      ),
    [robberies],
  );
  const timerId = `server-group-${serverId}-${latestTimestamp}`;

  const representative = robberies[0];
  const players = representative?.server?.players || [];

  const uniqueRobberies = useMemo(() => {
    const byMarker = new Map<string, RobberyData>();
    for (const robbery of robberies) {
      const existing = byMarker.get(robbery.marker_name);
      if (!existing || robbery.timestamp > existing.timestamp) {
        byMarker.set(robbery.marker_name, robbery);
      }
    }
    return Array.from(byMarker.values());
  }, [robberies]);

  const sortedUniqueRobberies = useMemo(() => {
    const statusIndex = (status: number) => {
      if (status === 1) return 0;
      if (status === 2) return 1;
      return 2;
    };

    return [...uniqueRobberies].sort((a, b) => {
      const statusDiff = statusIndex(a.status) - statusIndex(b.status);
      if (statusDiff !== 0) return statusDiff;

      const aPriority = ROBBERY_PRIORITY_MAP.get(a.marker_name) ?? Infinity;
      const bPriority = ROBBERY_PRIORITY_MAP.get(b.marker_name) ?? Infinity;
      if (aPriority !== bPriority) return aPriority - bPriority;

      return b.timestamp - a.timestamp;
    });
  }, [uniqueRobberies]);

  // Merge chipRobberies, prioritizedImages, and casinoRobberyInTop into one memo
  const { chipRobberies, prioritizedImages, casinoRobberyInTop } =
    useMemo(() => {
      const top4 = sortedUniqueRobberies.slice(0, 4);
      return {
        chipRobberies: top4,
        prioritizedImages: top4.map((robbery) => ({
          imageUrl: `https://assets.jailbreakchangelogs.com/assets/images/robberies/${robberyMarkerToImageName(robbery.marker_name)}.webp`,
          alt: robberyMarkerToDisplayName(robbery.marker_name, robbery.name),
        })),
        casinoRobberyInTop:
          top4.find((r) => r.marker_name === "Casino") ?? null,
      };
    }, [sortedUniqueRobberies]);

  const remainingChipCount = Math.max(0, sortedUniqueRobberies.length - 4);
  const remainingRobberies = useMemo(
    () => sortedUniqueRobberies.slice(4),
    [sortedUniqueRobberies],
  );

  const handleCopyCasinoCode = useCallback(async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Casino code ${code} copied!`, { duration: 2000 });
    } catch (err) {
      log.error("Failed to copy casino code", err);
      toast.error("Failed to copy casino code");
    }
  }, []);

  useEffect(() => {
    if (useExternalRegionData) return;
    if (!serverId) return;
    if (regionData) return;
    fetchRegionData([serverId]).then((results) => {
      const data = results[serverId];
      if (data) {
        setRegionData(data);
        onRegionData?.(serverId, data);
      }
    });
  }, [
    serverId,
    fetchRegionData,
    onRegionData,
    regionData,
    useExternalRegionData,
  ]);

  const displayedRegionData = useExternalRegionData
    ? (externalRegionData ?? null)
    : regionData;

  return (
    <div className="border-border-card bg-secondary-bg @container flex flex-col overflow-hidden rounded-xl border transition-all duration-200 hover:shadow-lg">
      <div className="flex flex-col gap-3 p-3 @[28rem]:flex-row">
        {/* Thumbnail (adaptive layout) */}
        <div className="aspect-video w-full shrink-0 overflow-hidden rounded-lg border border-white/5 @[28rem]:aspect-auto @[28rem]:h-24 @[28rem]:w-40">
          {prioritizedImages.length === 0 ? (
            <div className="bg-tertiary-bg border-border-card flex h-full w-full items-center justify-center border text-sm font-semibold">
              Server
            </div>
          ) : prioritizedImages.length === 1 ? (
            <div className="relative h-full w-full">
              <Image
                draggable={false}
                placeholder={IMAGE_PLACEHOLDER}
                src={prioritizedImages[0].imageUrl}
                alt={prioritizedImages[0].alt}
                fill
                onError={handleImageError}
                className="object-cover"
              />
            </div>
          ) : prioritizedImages.length === 2 ? (
            <div className="grid h-full w-full grid-cols-2 gap-1">
              {prioritizedImages.map((img, idx) => (
                <div
                  key={`${img.imageUrl}-${idx}`}
                  className="bg-tertiary-bg relative h-full w-full overflow-hidden"
                >
                  <Image
                    draggable={false}
                    placeholder={IMAGE_PLACEHOLDER}
                    src={img.imageUrl}
                    alt={img.alt}
                    fill
                    onError={handleImageError}
                    className="object-cover"
                  />
                </div>
              ))}
            </div>
          ) : prioritizedImages.length === 3 ? (
            <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-1">
              <div className="bg-tertiary-bg relative col-span-1 row-span-2 overflow-hidden">
                <Image
                  draggable={false}
                  placeholder={IMAGE_PLACEHOLDER}
                  src={prioritizedImages[0].imageUrl}
                  alt={prioritizedImages[0].alt}
                  fill
                  onError={handleImageError}
                  className="object-cover"
                />
              </div>
              <div className="bg-tertiary-bg relative overflow-hidden">
                <Image
                  draggable={false}
                  placeholder={IMAGE_PLACEHOLDER}
                  src={prioritizedImages[1].imageUrl}
                  alt={prioritizedImages[1].alt}
                  fill
                  onError={handleImageError}
                  className="object-cover"
                />
              </div>
              <div className="bg-tertiary-bg relative overflow-hidden">
                <Image
                  draggable={false}
                  placeholder={IMAGE_PLACEHOLDER}
                  src={prioritizedImages[2].imageUrl}
                  alt={prioritizedImages[2].alt}
                  fill
                  onError={handleImageError}
                  className="object-cover"
                />
              </div>
            </div>
          ) : (
            <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-1">
              {prioritizedImages.map((img, idx) => (
                <div
                  key={`${img.imageUrl}-${idx}`}
                  className="bg-tertiary-bg relative h-full w-full overflow-hidden"
                >
                  <Image
                    draggable={false}
                    placeholder={IMAGE_PLACEHOLDER}
                    src={img.imageUrl}
                    alt={img.alt}
                    fill
                    onError={handleImageError}
                    className="object-cover"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2">
            {chipRobberies.map((robbery) => (
              <span
                key={`${robbery.marker_name}-${robbery.timestamp}`}
                className={`${getStatusBadgeClass(robbery.status)} inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium`}
              >
                <RobberyMarkerIcon
                  markerName={robbery.marker_name}
                  name={robberyMarkerToDisplayName(
                    robbery.marker_name,
                    robbery.name,
                  )}
                  className="size-6"
                />
                <span className="truncate">
                  {robberyMarkerToDisplayName(
                    robbery.marker_name,
                    robbery.name,
                  )}
                  {getChipDetail(robbery)}
                </span>
                <span className="text-tertiary-text">•</span>
                <span className="shrink-0">
                  {getStatusText(robbery.status)}
                </span>
              </span>
            ))}
            {remainingChipCount > 0 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="text-primary-text border-border-card bg-tertiary-bg inline-flex cursor-help items-center rounded-md border px-2.5 py-1 text-xs font-medium">
                    +{remainingChipCount} more
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  <div className="space-y-1">
                    {remainingRobberies.slice(0, 12).map((robbery) => (
                      <div
                        key={`${robbery.marker_name}-${robbery.timestamp}`}
                        className="flex items-center gap-2 text-xs"
                      >
                        <span className="max-w-55 truncate font-medium">
                          {robberyMarkerToDisplayName(
                            robbery.marker_name,
                            robbery.name,
                          )}
                        </span>
                        <span className="text-tertiary-text">•</span>
                        <span className="font-medium">
                          {getStatusText(robbery.status)}
                        </span>
                      </div>
                    ))}
                    {remainingRobberies.length > 12 && (
                      <div className="text-tertiary-text text-xs">
                        +{remainingRobberies.length - 12} more
                      </div>
                    )}
                  </div>
                </TooltipContent>
              </Tooltip>
            )}
          </div>

          <div className="text-secondary-text mt-2 flex items-center gap-2 text-xs">
            <Icon icon="heroicons:clock" className="h-4 w-4 shrink-0" />
            <span className="text-primary-text font-mono tabular-nums">
              {formatServerTime(representative.server_time)}
            </span>
          </div>

          <InlineTeamPlayers players={players} className="mt-1" />
          <JoinedUsers users={joinedUsers} />

          <div className="text-secondary-text mt-1 flex items-center gap-2 text-xs">
            <Icon icon="heroicons:map-pin" className="h-4 w-4 shrink-0" />
            <span className="text-primary-text truncate font-medium">
              {displayedRegionData ? (
                <span>{`${displayedRegionData.city}, ${displayedRegionData.regionName}, ${displayedRegionData.country}`}</span>
              ) : (
                <span className="text-secondary-text inline-flex items-center gap-2">
                  <Spinner className="h-3.5 w-3.5" />
                  <span>Loading region...</span>
                </span>
              )}
            </span>
          </div>

          {/* Casino code (only when Crown Jewel is in top 4) */}
          {casinoRobberyInTop?.metadata?.casino_code && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
              {isValidCasinoCode(casinoRobberyInTop.metadata.casino_code) ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() =>
                        handleCopyCasinoCode(
                          casinoRobberyInTop.metadata!.casino_code!,
                        )
                      }
                      className="text-primary-text border-button-info/30 bg-button-info/20 hover:bg-button-info/30 group inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 font-mono text-xs leading-none font-medium backdrop-blur-xl transition-colors"
                    >
                      Code: {casinoRobberyInTop.metadata.casino_code}
                      <Icon
                        icon="heroicons:clipboard-document"
                        className="h-4 w-4 opacity-50 transition-opacity group-hover:opacity-100"
                      />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="left">
                    Click to copy code
                  </TooltipContent>
                </Tooltip>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="text-primary-text border-border-card bg-tertiary-bg inline-flex h-6 cursor-help items-center gap-1.5 rounded-md border px-2.5 font-mono text-xs leading-none font-medium">
                      Code: ???
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    Code not available due to a Crown Jewel rendering issue
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          )}

          <div className="mt-2">
            <CriminalTeamFullNotice players={players} />
            {isLastJoined && lastJoined && (
              <div className="border-status-success/30 bg-status-success/10 text-primary-text mb-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 align-top text-xs font-semibold">
                <span className="truncate">
                  Last joined{" "}
                  <RobberyRelativeTime
                    timestamp={lastJoined.joinedAt}
                    id={`grouped-last-joined-${serverId}`}
                  />
                </span>
              </div>
            )}
            <Button
              size="sm"
              variant="default"
              className="w-full min-w-0"
              disabled={isJoining}
              data-rybbit-event="Join Server"
              data-rybbit-prop-tracker="Robbery_Tracker_Grouped"
              data-rybbit-prop-term="Grouped_Server"
              onClick={() => {
                setIsJoining(true);
                onJoin({
                  server_id: serverId,
                  marker_name: "Grouped Server",
                  display_name: "Grouped Server",
                  tracker_type: "robbery",
                });
                setLastJoined({
                  kind: "grouped",
                  jobId: serverId,
                  joinedAt: Math.floor(Date.now() / 1000),
                  label: "Grouped Server",
                  tracker: "grouped",
                });
                const joiningToastId = toast.loading("Joining server...");
                window.setTimeout(() => {
                  toast.dismiss(joiningToastId);
                  setIsJoining(false);
                }, 5000);
                window.location.assign(buildRobloxServerDeepLink(serverId));
              }}
            >
              <Icon icon="heroicons:arrow-top-right-on-square" />
              <span>
                {isJoining ? "Joining..." : isLastJoined ? "Rejoin" : "Join"}
              </span>
            </Button>
          </div>
        </div>
      </div>

      <div className="border-border-card border-t px-3 py-2">
        <div className="text-secondary-text text-center text-xs font-medium tabular-nums">
          Logged{" "}
          <RobberyRelativeTime timestamp={latestTimestamp} id={timerId} />
        </div>
      </div>
    </div>
  );
}

export default memo(RobberyServerGroupCard);
