"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { HoverCard } from "radix-ui";
import { Icon } from "@/components/ui/IconWrapper";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { useOptimizedRealTimeRelativeDate } from "@/hooks/useSharedTimer";
import { AirdropData } from "@/hooks/useRobberyTrackerAirdropsWebSocket";
import { useServerRegions } from "@/hooks/useServerRegions";
import { ServerRegionData } from "@/hooks/useRobberyTrackerWebSocket";
import { INVENTORY_API_URL } from "@/utils/api/api";
import { trackWebEvent } from "@/utils/analytics/web";
import { toast } from "sonner";
import { buildRobloxServerDeepLink } from "./deepLink";
import InlineTeamPlayers from "./InlineTeamPlayers";
import CriminalTeamFullNotice from "./CriminalTeamFullNotice";
import { formatServerTime } from "./utils";
import { useRobberyTrackerLastJoinedServer } from "@/hooks/useRobberyTrackerLastJoinedServer";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/Spinner";
import JoinedUsers from "./JoinedUsers";
import type {
  TrackerJoinReport,
  TrackerJoinUser,
} from "@/hooks/trackerJoinHistory";

interface AirdropCardProps {
  airdrop: AirdropData;
  regionData?: ServerRegionData | null;
  useExternalRegionData?: boolean;
  onMap?: boolean;
  joinedUsers: TrackerJoinUser[];
  onJoin: (report: TrackerJoinReport) => void;
}

export default function AirdropCard({
  airdrop,
  regionData: externalRegionData,
  useExternalRegionData = false,
  onMap = false,
  joinedUsers,
  onJoin,
}: AirdropCardProps) {
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);
  const previewTimer = useRef<number | undefined>(undefined);
  const [isMapPreviewOpen, setIsMapPreviewOpen] = useState(false);
  const [isMapImageLoading, setIsMapImageLoading] = useState(true);
  const [isJoining, setIsJoining] = useState(false);
  const [despawnCountdown, setDespawnCountdown] = useState<string | null>(null);
  const [internalRegionData, setInternalRegionData] =
    useState<ServerRegionData | null>(null);
  const { fetchRegionData } = useServerRegions();
  const regionData = useExternalRegionData
    ? (externalRegionData ?? null)
    : internalRegionData;

  const getDifficulty = (color: string): string => {
    switch (color) {
      case "Brown":
        return "easy";
      case "Blue":
        return "medium";
      case "Red":
        return "hard";
      default:
        return "easy";
    }
  };

  const difficulty = getDifficulty(airdrop.color);
  const locationLower = airdrop.location.toLowerCase();
  const imageUrl = `https://assets.jailbreakchangelogs.com/assets/images/robberies/location/${locationLower}/${difficulty}.webp`;

  const jobId = airdrop.server?.job_id || "";
  const timerId = `airdrop-${airdrop.location}-${airdrop.color}-${jobId}-${airdrop.timestamp}`;
  const { lastJoined, setLastJoined } =
    useRobberyTrackerLastJoinedServer(jobId);
  const isLastJoined = Boolean(
    jobId &&
    lastJoined?.kind === "airdrop" &&
    lastJoined.jobId === jobId &&
    lastJoined.location === airdrop.location &&
    lastJoined.color === airdrop.color,
  );
  const lastJoinedRelative = useOptimizedRealTimeRelativeDate(
    isLastJoined ? lastJoined?.joinedAt : null,
    `airdrop-last-joined-${jobId || "unknown"}-${airdrop.location}-${airdrop.color}`,
  );

  const relativeTime = useOptimizedRealTimeRelativeDate(
    airdrop.timestamp,
    timerId,
  );

  useEffect(() => {
    if (airdrop.gone_at) {
      const updateCountdown = () => {
        const now = Math.floor(Date.now() / 1000);
        const diff = airdrop.gone_at - now;

        if (diff > 0) {
          const hours = Math.floor(diff / 3600);
          const minutes = Math.floor((diff % 3600) / 60);
          const seconds = diff % 60;

          if (hours > 0) {
            setDespawnCountdown(`${hours}h ${minutes}m ${seconds}s`);
          } else if (minutes > 0) {
            setDespawnCountdown(`${minutes}m ${seconds}s`);
          } else {
            setDespawnCountdown(`${seconds}s`);
          }
        } else {
          const absoluteDiff = Math.abs(diff);
          const hours = Math.floor(absoluteDiff / 3600);
          const minutes = Math.floor((absoluteDiff % 3600) / 60);
          const seconds = absoluteDiff % 60;

          if (hours > 0) {
            setDespawnCountdown(`Despawned ${hours}h ${minutes}m ago`);
          } else if (minutes > 0) {
            setDespawnCountdown(`Despawned ${minutes}m ${seconds}s ago`);
          } else {
            setDespawnCountdown(`Despawned ${seconds}s ago`);
          }
        }
      };

      updateCountdown();
      const interval = setInterval(updateCountdown, 1000);

      return () => clearInterval(interval);
    }
  }, [airdrop.gone_at]);

  useEffect(() => {
    if (useExternalRegionData || !jobId) return;

    fetchRegionData([jobId]).then((results) => {
      const data = results[jobId];
      if (data) setInternalRegionData(data);
    });
  }, [useExternalRegionData, jobId, fetchRegionData]);

  const getDifficultyBadge = () => {
    switch (airdrop.color) {
      case "Brown":
        return (
          <div className="text-primary-text inline-flex h-6 items-center gap-1.5 rounded-lg border border-amber-700/30 bg-amber-700/20 px-2.5 text-xs leading-none font-medium backdrop-blur-xl">
            <span>Easy</span>
          </div>
        );
      case "Blue":
        return (
          <div className="text-primary-text inline-flex h-6 items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/20 px-2.5 text-xs leading-none font-medium backdrop-blur-xl">
            <span>Medium</span>
          </div>
        );
      case "Red":
        return (
          <div className="text-primary-text inline-flex h-6 items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/20 px-2.5 text-xs leading-none font-medium backdrop-blur-xl">
            <span>Hard</span>
          </div>
        );
      default:
        return null;
    }
  };

  const players = airdrop.server?.players || [];
  const mapImageUrl = `${INVENTORY_API_URL}/v2/maps/airdrop?x=${airdrop.x}&z=${airdrop.z}`;
  const mapImage = (
    <div className="relative aspect-square">
      {isMapImageLoading && (
        <Skeleton
          role="status"
          aria-label="Loading map"
          className="absolute inset-0 rounded-lg"
        />
      )}
      <Image
        src={mapImageUrl}
        alt="Airdrop Map Location"
        width={1200}
        height={1200}
        className={cn(
          "h-auto w-full rounded-lg shadow-md",
          isMapImageLoading && "opacity-0",
        )}
        onLoad={() => setIsMapImageLoading(false)}
        onError={() => setIsMapImageLoading(false)}
      />
    </div>
  );

  return (
    <>
      <HoverCard.Root
        open={!onMap && isMapPreviewOpen && !isMapModalOpen}
        onOpenChange={setIsMapPreviewOpen}
      >
        <HoverCard.Trigger
          asChild
          onFocus={(e) => e.preventDefault()}
          // React can skip pointerenter when a modal closes above the card.
          onPointerEnter={(e) => e.preventDefault()}
          onPointerOver={(e) => {
            if (e.pointerType === "touch") return;
            previewTimer.current ??= window.setTimeout(
              () => setIsMapPreviewOpen(true),
              200,
            );
          }}
          // Radix won't close on leave while page text is selected.
          onPointerLeave={() => {
            window.clearTimeout(previewTimer.current);
            previewTimer.current = undefined;
            setIsMapPreviewOpen(false);
          }}
        >
          <div
            className={cn(
              "border-border-card bg-secondary-bg flex flex-col overflow-hidden rounded-xl border transition-all duration-200 hover:bg-tertiary-bg hover:shadow-lg",
              isLastJoined && "bg-tertiary-bg",
            )}
          >
            <div className="flex flex-col gap-3 p-3 sm:flex-row">
              {!onMap && (
                <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg border border-white/5 sm:aspect-auto sm:h-16 sm:w-24">
                  <Image
                    draggable={false}
                    src={imageUrl}
                    alt={`${airdrop.color} Airdrop at ${airdrop.location}`}
                    fill
                    className="object-cover"
                  />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-primary-text min-w-0 flex-1 truncate text-base font-semibold">
                    {airdrop.location.replace(/([A-Z])/g, " $1").trim()} Airdrop
                  </h3>
                  <div className="shrink-0">{getDifficultyBadge()}</div>
                </div>

                {!onMap && despawnCountdown && (
                  <div className="text-secondary-text mt-0.5 flex items-center gap-2 text-xs">
                    <Icon icon="heroicons:clock" className="h-4 w-4 shrink-0" />
                    <span className="text-primary-text font-mono font-semibold tabular-nums">
                      {despawnCountdown.includes("Despawned")
                        ? despawnCountdown
                        : `Despawns in ${despawnCountdown}`}
                    </span>
                  </div>
                )}

                <div className="text-secondary-text mt-1 flex items-center gap-2 text-xs">
                  <Icon icon="heroicons:clock" className="h-4 w-4 shrink-0" />
                  <span className="text-primary-text font-mono tabular-nums">
                    {formatServerTime(airdrop.server_time)}
                  </span>
                </div>

                <InlineTeamPlayers players={players} className="mt-1" />
                <JoinedUsers users={joinedUsers} />

                <div className="text-secondary-text mt-1 flex items-center gap-2 text-xs">
                  <Icon icon="heroicons:map-pin" className="h-4 w-4 shrink-0" />
                  <span className="text-primary-text truncate font-medium">
                    {regionData ? (
                      `${regionData.city}, ${regionData.regionName}, ${regionData.country}`
                    ) : (
                      <span className="text-secondary-text inline-flex items-center gap-2">
                        <Spinner className="h-3.5 w-3.5" />
                        Loading region...
                      </span>
                    )}
                  </span>
                </div>

                <div className="mt-2">
                  <CriminalTeamFullNotice players={players} />
                  {isLastJoined && lastJoinedRelative && (
                    <div className="border-status-success/30 bg-status-success/10 text-primary-text mb-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 align-top text-xs font-semibold">
                      <span className="truncate">
                        Last joined {lastJoinedRelative}
                      </span>
                    </div>
                  )}

                  <div
                    className={cn(
                      "grid min-w-0 gap-2",
                      !onMap && "grid-cols-2",
                    )}
                  >
                    {jobId ? (
                      <Button
                        size="sm"
                        variant="default"
                        className="w-full min-w-0"
                        disabled={isJoining}
                        data-rybbit-event="Join Server"
                        data-rybbit-prop-tracker="Airdrop_Tracker"
                        data-rybbit-prop-term={`${airdrop.color} Airdrop`}
                        onClick={() => {
                          setIsJoining(true);
                          onJoin({
                            server_id: jobId,
                            marker_name: `Airdrop:${locationLower}:${difficulty}`,
                            display_name: `${airdrop.location.replace(/([A-Z])/g, " $1").trim()} Airdrop`,
                            tracker_type: "robbery",
                          });
                          setLastJoined({
                            kind: "airdrop",
                            jobId,
                            location: airdrop.location,
                            color: airdrop.color,
                            joinedAt: Math.floor(Date.now() / 1000),
                            label: `${airdrop.color} Airdrop`,
                            tracker: "airdrops",
                          });
                          const joiningToastId =
                            toast.loading("Joining server...");
                          window.setTimeout(() => {
                            toast.dismiss(joiningToastId);
                            setIsJoining(false);
                          }, 5000);
                          window.location.assign(
                            buildRobloxServerDeepLink(jobId),
                          );
                        }}
                      >
                        <Icon icon="heroicons:arrow-top-right-on-square" />
                        {isJoining
                          ? "Joining..."
                          : isLastJoined
                            ? "Rejoin"
                            : "Join"}
                      </Button>
                    ) : (
                      <div />
                    )}

                    {!onMap && (
                      <Button
                        size="sm"
                        onClick={() => {
                          trackWebEvent("airdrop_map_open", {
                            location: airdrop.location,
                          });
                          setIsMapModalOpen(true);
                        }}
                        variant="secondary"
                        className="w-full min-w-0"
                        data-rybbit-event="View Airdrop Map"
                        data-rybbit-prop-location={airdrop.location}
                      >
                        <Icon icon="heroicons:map-pin" />
                        Location
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="border-border-card border-t px-3 py-2">
              <div className="text-secondary-text text-center text-xs font-medium tabular-nums">
                Logged {relativeTime || "Just now"}
              </div>
            </div>
          </div>
        </HoverCard.Trigger>
        <HoverCard.Portal>
          <HoverCard.Content
            side="right"
            sideOffset={8}
            collisionPadding={12}
            onPointerDownOutside={(e) => e.preventDefault()}
            className="border-border-card bg-primary-bg data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 pointer-events-none z-1300 w-96 max-w-(--radix-hover-card-content-available-width) rounded-lg border p-2 shadow-lg motion-reduce:animate-none max-sm:hidden"
          >
            {mapImage}
          </HoverCard.Content>
        </HoverCard.Portal>
      </HoverCard.Root>

      <Dialog
        open={isMapModalOpen}
        onOpenChange={(open) => !open && setIsMapModalOpen(false)}
      >
        <DialogContent
          showClose
          className="bg-secondary-bg flex max-h-[90vh] max-w-4xl flex-col overflow-hidden rounded-lg p-0 backdrop-blur-none"
          aria-describedby={undefined}
        >
          <div className="shrink-0 px-6 pt-6 pr-12 pb-2">
            <div className="flex flex-wrap items-center gap-3">
              <DialogTitle className="text-primary-text truncate text-xl font-semibold">
                {airdrop.location.replace(/([A-Z])/g, " $1").trim()} Airdrop
              </DialogTitle>
              {getDifficultyBadge()}
            </div>
          </div>

          <div className="flex-1 overflow-auto p-4">{mapImage}</div>

          <DialogFooter className="shrink-0 px-6 pt-2 pb-6">
            <DialogClose asChild>
              <Button variant="ghost" size="sm">
                Close
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
