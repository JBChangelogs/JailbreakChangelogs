"use client";

import { createLogger } from "@/services/logger";
import { memo, useCallback, useEffect, useMemo, useState } from "react";

const log = createLogger("UI");
import Image from "next/image";
import { IMAGE_PLACEHOLDER } from "@/utils/ui/imagePlaceholder";
import { handleImageError } from "@/utils/ui/images";
import { Icon } from "@/components/ui/IconWrapper";
import { Button } from "@/components/ui/button";
import { RobberyRelativeTime, RobberyCountdown } from "./RobberyTime";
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
  formatServerTime,
  getRobberyDetail,
  getVaultCriminals,
  isValidCasinoCode,
  robberyMarkerToImageName,
  robberyMarkerToDisplayName,
} from "./utils";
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

interface RobberyCardProps {
  robbery: RobberyData;
  regionData?: ServerRegionData | null;
  useExternalRegionData?: boolean;
  onMap?: boolean;
  onRegionData?: (jobId: string, data: ServerRegionData | null) => void;
  joinedUsers: TrackerJoinUser[];
  onJoin: (report: TrackerJoinReport) => void;
}

function RobberyCard({
  robbery,
  regionData: externalRegionData,
  useExternalRegionData = false,
  onMap = false,
  onRegionData,
  joinedUsers,
  onJoin,
}: RobberyCardProps) {
  const [isJoining, setIsJoining] = useState(false);
  const [regionData, setRegionData] = useState(robbery.region_data || null);
  const jobId = robbery.server?.job_id || robbery.job_id;
  const { lastJoined, setLastJoined } =
    useRobberyTrackerLastJoinedServer(jobId);

  const { fetchRegionData } = useServerRegions();

  const imageName = robberyMarkerToImageName(robbery.marker_name);
  const displayName = robberyMarkerToDisplayName(
    robbery.marker_name,
    robbery.name,
  );
  const imageUrl = `https://assets.jailbreakchangelogs.com/assets/images/robberies/${imageName}.webp`;

  const timerId = `robbery-${robbery.marker_name}-${jobId}-${robbery.timestamp}`;

  const isLastJoined = Boolean(jobId && lastJoined?.jobId === jobId);

  // Check if this is a train with high progress
  const isTrainNearClose =
    (robbery.marker_name === "TrainPassenger" ||
      robbery.marker_name === "TrainCargo") &&
    robbery.progress !== null &&
    robbery.progress > 0.6;

  const displayedRegionData = useExternalRegionData
    ? (externalRegionData ?? null)
    : (robbery.region_data ?? regionData);

  useEffect(() => {
    if (useExternalRegionData) return;

    const regionId = robbery.region_id || jobId;
    if (!regionId) return;
    if (robbery.region_data || regionData) return;

    fetchRegionData([regionId]).then((results) => {
      const data = results[regionId];
      if (data) {
        setRegionData(data);
        if (jobId) onRegionData?.(jobId, data);
      }
    });
  }, [
    fetchRegionData,
    jobId,
    onRegionData,
    regionData,
    robbery.region_data,
    robbery.region_id,
    useExternalRegionData,
  ]);

  const handleCopyCasinoCode = useCallback(async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Casino code ${code} copied!`, {
        duration: 2000,
      });
    } catch (err) {
      log.error("Failed to copy casino code", err);
      toast.error("Failed to copy casino code");
    }
  }, []);

  const statusBadge = useMemo(() => {
    if (isTrainNearClose) {
      return (
        <div className="text-primary-text border-status-warning/30 bg-status-warning/20 inline-flex h-6 items-center gap-1.5 rounded-md border px-2.5 text-xs leading-none font-medium backdrop-blur-xl">
          <span>Ends Soon</span>
        </div>
      );
    }

    // Special handling for Mansion robberies
    if (robbery.marker_name === "Mansion") {
      switch (robbery.status) {
        case 1:
          return (
            <div className="text-primary-text border-status-success/30 bg-status-success/20 inline-flex h-6 items-center gap-1.5 rounded-md border px-2.5 text-xs leading-none font-medium backdrop-blur-xl">
              <span>Open</span>
            </div>
          );
        case 2:
          return (
            <div className="text-primary-text border-status-success/30 bg-status-success/20 inline-flex h-6 items-center gap-1.5 rounded-md border px-2.5 text-xs leading-none font-medium backdrop-blur-xl">
              <span>Ready to Open</span>
            </div>
          );
        default:
          return (
            <div className="flex items-center gap-1.5 rounded-full bg-gray-500/20 px-3 py-1 text-gray-400">
              <Icon icon="heroicons:exclamation-triangle" className="h-4 w-4" />
              <span className="text-sm font-medium">Unknown</span>
            </div>
          );
      }
    }

    // Default handling for other robberies
    switch (robbery.status) {
      case 1:
        if (
          robbery.marker_name === "CargoPlane" &&
          robbery.metadata?.plane_time
        ) {
          if (onMap) return null;
          return (
            <div className="text-primary-text border-status-warning/30 bg-status-warning/20 inline-flex h-6 items-center gap-1.5 rounded-md border px-2.5 text-xs leading-none font-medium backdrop-blur-xl">
              <span>
                <RobberyCountdown
                  deadline={robbery.metadata.plane_time}
                  kind="plane"
                  id={`plane-countdown-${jobId}`}
                />
              </span>
            </div>
          );
        }
        return (
          <div className="text-primary-text border-status-success/30 bg-status-success/20 inline-flex h-6 items-center gap-1.5 rounded-md border px-2.5 text-xs leading-none font-medium backdrop-blur-xl">
            <span>Open</span>
          </div>
        );
      case 2:
        return (
          <div className="text-primary-text border-status-warning/30 bg-status-warning/20 inline-flex h-6 items-center gap-1.5 rounded-md border px-2.5 text-xs leading-none font-medium backdrop-blur-xl">
            <span>Active</span>
          </div>
        );
      case 3:
        return (
          <div className="flex items-center gap-1.5 rounded-full bg-gray-500/20 px-3 py-1 text-gray-400">
            <Icon icon="heroicons-outline:check-circle" className="h-4 w-4" />
            <span className="text-sm font-medium">Completed</span>
          </div>
        );
      default:
        return (
          <div className="flex items-center gap-1.5 rounded-full bg-gray-500/20 px-3 py-1 text-gray-400">
            <Icon icon="heroicons:exclamation-triangle" className="h-4 w-4" />
            <span className="text-sm font-medium">Unknown</span>
          </div>
        );
    }
  }, [
    isTrainNearClose,
    robbery.marker_name,
    robbery.status,
    robbery.metadata?.plane_time,
    jobId,
    onMap,
  ]);

  const players = robbery.server?.players || [];
  const detail = getRobberyDetail(robbery);
  const vaultCriminals = getVaultCriminals(robbery);

  return (
    <div className="border-border-card bg-secondary-bg @container flex flex-col overflow-hidden rounded-xl border transition-all duration-200 hover:shadow-lg">
      <div className="flex flex-col gap-3 p-3 @[24rem]:flex-row">
        {/* Thumbnail */}
        {!onMap && (
          <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg border border-white/5 @[24rem]:aspect-auto @[24rem]:h-16 @[24rem]:w-24">
            <Image
              draggable={false}
              placeholder={IMAGE_PLACEHOLDER}
              src={imageUrl}
              alt={displayName}
              fill
              onError={handleImageError}
              className="object-cover"
            />
          </div>
        )}

        {/* Content */}
        <div className="min-w-0 flex-1">
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-primary-text flex min-w-0 flex-1 items-center gap-1.5 text-base font-semibold">
              <RobberyMarkerIcon
                markerName={robbery.marker_name}
                name={displayName}
                className="size-6"
              />
              <span className="truncate">{displayName}</span>
            </h3>
            <div className="shrink-0">{statusBadge}</div>
          </div>

          {/* Server time */}
          <div className="text-secondary-text mt-0.5 flex items-center gap-2 text-xs">
            <Icon icon="heroicons:clock" className="h-4 w-4 shrink-0" />
            <span className="text-primary-text font-mono tabular-nums">
              {formatServerTime(robbery.server_time)}
            </span>
          </div>

          {/* Players */}
          <InlineTeamPlayers players={players} className="mt-1" />
          <JoinedUsers users={joinedUsers} />

          {detail && (
            <div className="text-secondary-text mt-1 flex items-center gap-2 text-xs">
              <Icon icon={detail.icon} className="h-4 w-4 shrink-0" />
              <span className="text-primary-text truncate font-medium">
                {detail.text}
              </span>
            </div>
          )}

          {vaultCriminals > 0 && (
            <div className="text-secondary-text mt-1 flex items-center gap-2 text-xs">
              <Icon
                icon="lucide:vault"
                className="text-status-warning h-4 w-4 shrink-0"
              />
              <span className="text-primary-text font-medium">
                {`${vaultCriminals} ${vaultCriminals === 1 ? "criminal" : "criminals"} in the bank vault`}
              </span>
            </div>
          )}

          {/* Region */}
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

          {/* Casino extras (compact row) */}
          {(robbery.metadata?.casino_code ||
            (robbery.marker_name === "Casino" &&
              robbery.status === 2 &&
              robbery.metadata?.casino_time)) && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
              {robbery.metadata?.casino_code &&
                (isValidCasinoCode(robbery.metadata.casino_code) ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() =>
                          handleCopyCasinoCode(robbery.metadata!.casino_code!)
                        }
                        className="text-primary-text border-button-info/30 bg-button-info/20 hover:bg-button-info/30 group inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 font-mono text-xs leading-none font-medium backdrop-blur-xl transition-colors"
                      >
                        Code: {robbery.metadata.casino_code}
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
                      Code not available due to a {displayName} rendering issue
                    </TooltipContent>
                  </Tooltip>
                ))}

              {robbery.marker_name === "Casino" &&
                robbery.status === 2 &&
                robbery.metadata?.casino_time && (
                  <span className="text-secondary-text inline-flex items-center gap-1.5">
                    <Icon icon="mdi:hourglass" className="h-4 w-4" />
                    <span>
                      Closes in{" "}
                      <span className="text-primary-text font-mono font-semibold tabular-nums">
                        <RobberyCountdown
                          deadline={robbery.metadata.casino_time}
                          kind="casino"
                          id={`casino-countdown-${jobId}`}
                        />
                      </span>
                    </span>
                  </span>
                )}
            </div>
          )}

          {/* Actions */}
          {jobId && (
            <div className="mt-2">
              <CriminalTeamFullNotice players={players} />
              {isLastJoined && lastJoined && (
                <div className="border-status-success/30 bg-status-success/10 text-primary-text mb-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 align-top text-xs font-semibold">
                  <span className="truncate">
                    Last joined{" "}
                    <RobberyRelativeTime
                      timestamp={lastJoined.joinedAt}
                      id={`robbery-last-joined-${jobId}-${robbery.marker_name}`}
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
                data-rybbit-prop-tracker={
                  robbery.marker_name === "Mansion"
                    ? "Mansion_Tracker"
                    : "Robbery_Tracker"
                }
                data-rybbit-prop-term={displayName}
                onClick={() => {
                  setIsJoining(true);
                  onJoin({
                    server_id: jobId,
                    marker_name: robbery.marker_name,
                    display_name: displayName,
                    tracker_type: "robbery",
                  });
                  setLastJoined({
                    kind: "robbery",
                    jobId,
                    markerName: robbery.marker_name,
                    joinedAt: Math.floor(Date.now() / 1000),
                    label: displayName,
                    tracker:
                      robbery.marker_name === "Mansion"
                        ? "mansions"
                        : "robberies",
                  });
                  const joiningToastId = toast.loading("Joining server...");
                  window.setTimeout(() => {
                    toast.dismiss(joiningToastId);
                    setIsJoining(false);
                  }, 5000);
                  window.location.assign(buildRobloxServerDeepLink(jobId));
                }}
              >
                <Icon icon="heroicons:arrow-top-right-on-square" />
                <span>
                  {isJoining ? "Joining..." : isLastJoined ? "Rejoin" : "Join"}
                </span>
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="border-border-card border-t px-3 py-2">
        <div className="text-secondary-text text-center text-xs font-medium tabular-nums">
          Logged{" "}
          <RobberyRelativeTime timestamp={robbery.timestamp} id={timerId} />
        </div>
      </div>
    </div>
  );
}

export default memo(RobberyCard);
