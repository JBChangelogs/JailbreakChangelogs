"use client";

import VerificationRequiredNotice from "@/components/HumanVerification/VerificationRequiredNotice";
import {
  throwIfVerificationRequired,
  VERIFICATION_REQUIRED_MESSAGE,
} from "@/utils/api/verificationRequired";
import NotFoundIllustration from "@/components/ui/NotFoundIllustration";
import { getUserAvatar } from "@/utils/ui/images";
import { useRef, useMemo, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useQuery } from "@tanstack/react-query";
import { useBatchUserData } from "@/hooks/useBatchUserData";
import {
  ItemHoarder,
  ItemHoardersResponse,
  ItemHoarderSupply,
  INVENTORY_API_URL,
  INVENTORY_API_SOURCE_HEADER,
} from "@/utils/api/api";
import { formatRelativeDate } from "@/utils/helpers/timestamp";
import Image from "next/image";
import { IMAGE_PLACEHOLDER } from "@/utils/ui/imagePlaceholder";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/IconWrapper";
import { createLogger } from "@/services/logger";

const log = createLogger("UI");
const EMPTY_HOARDERS: ItemHoarder[] = [];

const getUserDisplay = (
  userId: string,
  robloxUsers: Record<string, { displayName?: string; name?: string }>,
): string => {
  const user = robloxUsers[userId];
  if (!user) return userId;
  return user.displayName || user.name || userId;
};

const getUserName = (
  userId: string,
  robloxUsers: Record<string, { displayName?: string; name?: string }>,
): string => {
  const user = robloxUsers[userId];
  if (!user) return userId;
  return user.name || user.displayName || userId;
};

const formatPercent = (value: number) =>
  `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;

const barWidth = (value: number) => `${Math.min(Math.max(value, 0), 100)}%`;

function SupplyBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <span className="text-secondary-text">{label}</span>
        <span className="text-primary-text font-semibold">
          {formatPercent(value)}
        </span>
      </div>
      <div className="bg-quaternary-bg h-2 w-full overflow-hidden rounded-full">
        <div
          className="bg-button-info h-full rounded-full"
          style={{ width: barWidth(value) }}
        />
      </div>
    </div>
  );
}

function SupplyConcentrationCard({ supply }: { supply: ItemHoarderSupply }) {
  return (
    <div className="border-border-card bg-secondary-bg rounded-lg border p-4">
      <h4 className="text-primary-text mb-1 text-lg font-semibold">
        Supply concentration
      </h4>
      <p className="text-secondary-text mb-4 text-sm">
        {supply.hoarder_count.toLocaleString()} hoarders hold{" "}
        {supply.copies_held.toLocaleString()} copies
      </p>
      <div className="space-y-4">
        <SupplyBar
          label={`Total copies (${supply.total_copies.toLocaleString()})`}
          value={supply.percent_of_copies_held}
        />
        <SupplyBar
          label={`Circulation (${supply.circulation.toLocaleString()} seen in the last 30 days)`}
          value={supply.percent_of_circulation_held}
        />
      </div>
      <p className="text-tertiary-text mt-4 text-xs">
        Computed {formatRelativeDate(supply.computed_at)}
      </p>
    </div>
  );
}

function HoarderRowSkeleton() {
  return (
    <div className="flex items-center gap-2 px-4 py-3 sm:gap-4">
      <div className="bg-quaternary-bg h-4 w-6 shrink-0 rounded" />
      <div className="bg-quaternary-bg h-10 w-10 shrink-0 rounded-full sm:h-12 sm:w-12" />
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="bg-quaternary-bg h-4 w-36 rounded" />
        <div className="bg-quaternary-bg h-3 w-24 rounded" />
      </div>
      <div className="bg-quaternary-bg h-5 w-16 shrink-0 rounded" />
    </div>
  );
}

function HoardersTabSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="bg-quaternary-bg/70 h-8 w-40 rounded" />
      <div className="bg-quaternary-bg/70 h-12 w-full rounded-lg" />
      <div className="border-border-card bg-secondary-bg divide-border-card divide-y rounded-lg border">
        {Array.from({ length: 8 }).map((_, i) => (
          <HoarderRowSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

interface HoardersTabProps {
  itemName: string;
  itemType: string;
}

export default function HoardersTab({ itemName, itemType }: HoardersTabProps) {
  "use no memo";
  const parentRef = useRef<HTMLDivElement>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const {
    data: hoardersData,
    isLoading: isLoadingHoarders,
    error: hoardersError,
  } = useQuery({
    queryKey: ["item-hoarders", itemName, itemType],
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    queryFn: async (): Promise<ItemHoardersResponse> => {
      if (!INVENTORY_API_URL) {
        throw new Error("Missing NEXT_PUBLIC_INVENTORY_API_URL");
      }

      const response = await fetch(
        `${INVENTORY_API_URL}/v2/items/${encodeURIComponent(itemType)}/${encodeURIComponent(itemName)}/hoarders`,
        {
          headers: {
            "X-Source": INVENTORY_API_SOURCE_HEADER || "",
          },
        },
      );
      await throwIfVerificationRequired(response);
      if (!response.ok) {
        if (response.status === 404) {
          return { supply: null, hoarders: [] };
        }
        const body = await response.json().catch(() => ({}));
        log.error("fetch hoarders failed", { status: response.status, body });
        throw new Error("Failed to fetch hoarders");
      }
      const data = (await response.json()) as Partial<ItemHoardersResponse>;
      return {
        supply: data.supply ?? null,
        hoarders: Array.isArray(data.hoarders) ? data.hoarders : [],
      };
    },
  });
  const hoarders = hoardersData?.hoarders ?? EMPTY_HOARDERS;
  const supply = hoardersData?.supply ?? null;

  const userIds = useMemo(
    () => hoarders.map((h) => h.user_id).filter(Boolean),
    [hoarders],
  );

  const { robloxUsers } = useBatchUserData(userIds, {
    enabled: userIds.length > 0,
  });

  const hoarderRankMap = useMemo(
    () => new Map(hoarders.map((h, i) => [h.user_id, i + 1])),
    [hoarders],
  );

  const filteredHoarders = useMemo(() => {
    if (!searchTerm.trim()) {
      return hoarders;
    }
    const searchLower = searchTerm.toLowerCase();
    return hoarders.filter((hoarder) => {
      const user = robloxUsers[hoarder.user_id];
      const displayName = user?.displayName || user?.name || "";
      const username = user?.name || "";
      const userId = hoarder.user_id || "";
      return (
        displayName.toLowerCase().includes(searchLower) ||
        username.toLowerCase().includes(searchLower) ||
        userId.toLowerCase().includes(searchLower)
      );
    });
  }, [hoarders, searchTerm, robloxUsers]);

  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: filteredHoarders.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 100,
    overscan: 5,
  });

  if (isLoadingHoarders) {
    return <HoardersTabSkeleton />;
  }

  if (
    hoardersError?.message === VERIFICATION_REQUIRED_MESSAGE &&
    !hoardersData
  ) {
    return <VerificationRequiredNotice />;
  }

  if (hoardersError && !hoardersData) {
    return (
      <div className="border-border-card bg-secondary-bg rounded-lg border p-8 text-center">
        <h3 className="text-primary-text mb-2 text-xl font-semibold">
          Error Loading Hoarders
        </h3>
        <p className="text-secondary-text mx-auto max-w-md text-sm leading-relaxed">
          Failed to load hoarders data. Please try again later.
        </p>
      </div>
    );
  }

  if (hoarders.length === 0) {
    return (
      <div className="border-border-card bg-secondary-bg rounded-lg border p-4">
        <h2 className="text-primary-text mb-3 text-lg font-semibold">
          Hoarders{" "}
          <span className="text-secondary-text ml-1 text-sm font-normal">
            0
          </span>
        </h2>
        <div className="py-6 text-center">
          <NotFoundIllustration
            alt="No hoarders"
            width={160}
            height={128}
            className="mx-auto mb-4"
          />
          <p className="text-primary-text mb-1 font-semibold">
            No Hoarders Found
          </p>
          <p className="text-secondary-text mx-auto mb-6 max-w-md text-sm leading-relaxed">
            No users with multiple copies of this item have been tracked yet.
          </p>
          <Button asChild variant="default" size="sm">
            <Link href="/inventories">Open Inventory Checker</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-primary-text text-2xl font-bold">
          Hoarders{" "}
          <span className="text-secondary-text ml-1 text-sm font-normal">
            {hoarders.length}
          </span>
        </h3>
        <Button asChild size="sm" variant="default">
          <Link href="/inventories">Inventory Checker</Link>
        </Button>
      </div>

      {supply && <SupplyConcentrationCard supply={supply} />}

      <div className="relative">
        <input
          type="text"
          placeholder="Search hoarders..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="border-border-card bg-secondary-bg text-primary-text placeholder-tertiary-text focus:border-border-focus w-full rounded-lg border px-4 py-3 pr-10 pl-10 font-medium transition-all duration-300 focus:outline-none"
        />
        <Icon
          icon="heroicons:magnifying-glass"
          className="text-tertiary-text absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2"
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => setSearchTerm("")}
            className="text-tertiary-text hover:text-primary-text absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 cursor-pointer transition-colors"
            aria-label="Clear search"
          >
            <Icon icon="heroicons:x-mark" />
          </button>
        )}
      </div>

      {filteredHoarders.length === 0 && searchTerm.trim() && (
        <div className="border-border-card bg-secondary-bg rounded-lg border p-4 text-center">
          <div className="py-6">
            <NotFoundIllustration
              alt="No results"
              width={160}
              height={128}
              className="mx-auto mb-4"
            />
            <p className="text-primary-text mb-1 font-semibold">
              No Results Found
            </p>
            <p className="text-secondary-text mx-auto max-w-md text-sm leading-relaxed">
              No hoarders found matching &quot;{searchTerm}&quot;
            </p>
            <Button
              type="button"
              onClick={() => setSearchTerm("")}
              className="mt-4"
            >
              Clear search
            </Button>
          </div>
        </div>
      )}

      {filteredHoarders.length > 0 && (
        <div
          ref={parentRef}
          className="scrollbar-thumb-border-primary hover:scrollbar-thumb-border-focus border-border-card bg-secondary-bg max-h-150 scrollbar-thin scrollbar-track-transparent overflow-y-auto rounded-lg border pr-2"
          style={{
            scrollbarWidth: "thin",
            scrollbarColor: "var(--color-border-primary) transparent",
          }}
        >
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: "100%",
              position: "relative",
            }}
          >
            {virtualizer.getVirtualItems().map((virtualItem) => {
              const hoarder = filteredHoarders[virtualItem.index];
              const rank =
                hoarderRankMap.get(hoarder.user_id) ?? virtualItem.index + 1;
              const displayName = getUserDisplay(hoarder.user_id, robloxUsers);
              const username = getUserName(hoarder.user_id, robloxUsers);
              const avatar = getUserAvatar(hoarder.user_id);

              return (
                <div
                  key={`${hoarder.user_id}-${virtualItem.index}`}
                  data-index={virtualItem.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${virtualItem.start}px)`,
                  }}
                  className="group hover:bg-tertiary-bg flex flex-col gap-2 rounded-lg border border-transparent px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-0"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4">
                    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                      <span className="text-tertiary-text text-xs font-semibold tracking-wide uppercase sm:text-sm">
                        #{rank}
                      </span>
                      <div className="bg-tertiary-bg relative h-10 w-10 shrink-0 overflow-hidden rounded-full sm:h-12 sm:w-12">
                        <Image
                          placeholder={IMAGE_PLACEHOLDER}
                          src={avatar}
                          alt={displayName}
                          width={48}
                          height={48}
                          className="h-full w-full object-cover"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            target.style.display = "none";
                            const parent = target.parentElement;
                            if (parent && !parent.querySelector("svg")) {
                              const defaultAvatar =
                                document.createElement("div");
                              defaultAvatar.className =
                                "flex h-full w-full items-center justify-center";
                              defaultAvatar.innerHTML = `<svg class="h-6 w-6 text-tertiary-text" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clip-rule="evenodd" /></svg>`;
                              parent.appendChild(defaultAvatar);
                            }
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <Link
                        href={`/inventories/${hoarder.user_id}`}
                        prefetch={false}
                        className="text-primary-text group-hover:text-link-hover truncate text-sm font-bold transition-colors after:absolute after:inset-0 after:rounded-lg sm:text-lg"
                      >
                        {displayName}
                      </Link>
                      <span className="text-secondary-text truncate text-xs sm:text-sm">
                        @{username}
                      </span>
                    </div>
                  </div>
                  <div className="text-primary-text flex shrink-0 flex-col gap-1.5 text-left sm:w-56 sm:text-right">
                    <div>
                      <span className="text-base font-bold sm:text-lg">
                        {hoarder.count.toLocaleString()}
                      </span>
                      <span className="text-secondary-text ml-1 text-xs sm:text-sm">
                        copies
                      </span>
                    </div>
                    <div className="bg-quaternary-bg relative h-1.5 w-full overflow-hidden rounded-full">
                      <div
                        className="bg-button-info/40 absolute inset-y-0 left-0 rounded-full"
                        style={{
                          width: barWidth(hoarder.percent_of_circulation),
                        }}
                      />
                      <div
                        className="bg-button-info absolute inset-y-0 left-0 rounded-full"
                        style={{ width: barWidth(hoarder.percent_of_copies) }}
                      />
                    </div>
                    <span className="text-secondary-text text-xs">
                      {formatPercent(hoarder.percent_of_copies)} copies ·{" "}
                      {formatPercent(hoarder.percent_of_circulation)} circ
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
