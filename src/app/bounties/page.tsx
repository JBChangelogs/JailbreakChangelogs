"use client";

import { trackWebEvent } from "@/utils/analytics/web";
import NitroInlineVideoPlayer from "@/components/Ads/NitroInlineVideoPlayer";

import {
  memo,
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
  type CSSProperties,
} from "react";
import Breadcrumb from "@/components/Layout/Breadcrumb";
import ExplorePageLinks from "@/components/Layout/ExplorePageLinks";
import { useRobberyTrackerBountiesWebSocket } from "@/hooks/useRobberyTrackerBountiesWebSocket";

import { Icon } from "@/components/ui/IconWrapper";
import ServerBountyGroup from "@/components/RobberyTracker/ServerBountyGroup";
import {
  BOUNTY_SORTS,
  filterBountyServers,
  groupBountyServers,
  sortBountyServers,
  type BountyServerFilters,
  type BountySort,
} from "@/components/RobberyTracker/bountyServers";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import LocationFilter, {
  useLocationFilter,
} from "@/components/RobberyTracker/LocationFilter";
import RobberyGrid from "@/components/RobberyTracker/RobberyGrid";
import RobberyPlayersModal from "@/components/RobberyTracker/RobberyPlayersModal";
import {
  getBankVaults,
  getLatestScans,
} from "@/components/RobberyTracker/bankVaults";
import { useServerRegions } from "@/hooks/useServerRegions";
import { ServerRegionData } from "@/hooks/useRobberyTrackerWebSocket";
import RobberyTrackerAuthWrapper from "@/components/RobberyTracker/RobberyTrackerAuthWrapper";
import TrackerSwitcher from "@/components/RobberyTracker/TrackerSwitcher";
import RecentJoins, {
  type RecentJoinEvent,
} from "@/components/RobberyTracker/RecentJoins";
import type {
  TrackerJoinReport,
  TrackerJoinUser,
} from "@/hooks/trackerJoinHistory";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/Spinner";
import NitroRailAd from "@/components/Ads/NitroRailAd";

const BOUNTY_RANGE_MAX = 200_000;
const REGION_RETRY_MS = 6 * 60_000;
const BOUNTIES_RAIL_WIDE_SIZES: [string, string][] = [
  ["300", "600"],
  ["300", "250"],
  ["160", "600"],
];

function StatusPageAction({ className = "" }: { className?: string }) {
  return (
    <div className={`mt-2 flex flex-col items-center gap-2 ${className}`}>
      <p className="text-secondary-text text-sm">
        Taking longer than usual? Check our status page.
      </p>
      <Button asChild variant="secondary" size="sm">
        <a
          href="https://status.jailbreakchangelogs.com"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon icon="heroicons:signal" className="h-4 w-4" />
          View Status Page
        </a>
      </Button>
    </div>
  );
}

interface BountyRangeFilterProps {
  range: [number, number];
  onCommit: (range: [number, number]) => void;
}

const BountyRangeFilter = memo(function BountyRangeFilter({
  range,
  onCommit,
}: BountyRangeFilterProps) {
  const SNAP_DISTANCE = 2_500;
  const [localRange, setLocalRange] = useState<[number, number]>(range);
  const [minInput, setMinInput] = useState(range[0].toLocaleString("en-US"));
  const [maxInput, setMaxInput] = useState(range[1].toLocaleString("en-US"));

  const stripCommas = (value: string) => value.replace(/,/g, "");

  const sliderMarks = useMemo(() => {
    const points = [0, 0.25, 0.5, 0.75, 1].map(
      (ratio) => Math.round((BOUNTY_RANGE_MAX * ratio) / 1000) * 1000,
    );
    const unique = Array.from(new Set(points)).sort((a, b) => a - b);

    return unique.map((value) => ({
      value,
      label:
        value >= 1_000_000
          ? `${Math.round((value / 1_000_000) * 10) / 10}M`
          : value >= 1_000
            ? `${Math.round(value / 1_000)}K`
            : value.toString(),
    }));
  }, []);

  useEffect(() => {
    setLocalRange(range);
    setMinInput(range[0].toLocaleString("en-US"));
    setMaxInput(range[1].toLocaleString("en-US"));
  }, [range]);

  useEffect(() => {
    setMinInput(localRange[0].toLocaleString("en-US"));
    setMaxInput(localRange[1].toLocaleString("en-US"));
  }, [localRange]);

  const maybeSnapToMark = (value: number): number => {
    const nearest = sliderMarks.reduce((closest, mark) => {
      return Math.abs(mark.value - value) < Math.abs(closest - value)
        ? mark.value
        : closest;
    }, sliderMarks[0]?.value ?? 0);

    return Math.abs(nearest - value) <= SNAP_DISTANCE ? nearest : value;
  };

  return (
    <div className="p-4">
      <p className="text-primary-text mb-3 text-sm font-semibold">
        Total server bounty
      </p>

      <div className="mb-2 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={minInput}
            onFocus={(e) => {
              setMinInput(stripCommas(e.target.value));
            }}
            onChange={(e) => {
              const val = e.target.value.replace(/\D/g, "");
              setMinInput(val);
            }}
            onBlur={() => {
              let val = parseInt(stripCommas(minInput)) || 0;
              val = Math.max(0, Math.min(val, localRange[1]));
              const nextRange: [number, number] = [val, localRange[1]];
              setLocalRange(nextRange);
              onCommit(nextRange);
              setMinInput(val.toLocaleString("en-US"));
            }}
            className="border-border-card bg-tertiary-bg text-primary-text focus:border-button-info h-7 w-20 rounded border px-2 text-[11px] focus:outline-none"
            placeholder="Min"
          />
          <span className="text-secondary-text text-xs">-</span>
          <input
            type="text"
            inputMode="numeric"
            value={maxInput}
            onFocus={(e) => {
              setMaxInput(stripCommas(e.target.value));
            }}
            onChange={(e) => {
              const val = e.target.value.replace(/\D/g, "");
              setMaxInput(val);
            }}
            onBlur={() => {
              let val = parseInt(stripCommas(maxInput)) || 0;
              val = Math.max(localRange[0], Math.min(val, BOUNTY_RANGE_MAX));
              const nextRange: [number, number] = [localRange[0], val];
              setLocalRange(nextRange);
              onCommit(nextRange);
              setMaxInput(val.toLocaleString("en-US"));
            }}
            className="border-border-card bg-tertiary-bg text-primary-text focus:border-button-info h-7 w-20 rounded border px-2 text-[11px] focus:outline-none"
            placeholder="Max"
          />
        </div>
        <span className="text-secondary-text text-[11px] whitespace-nowrap">
          {localRange[0].toLocaleString("en-US")} -{" "}
          {localRange[1] >= BOUNTY_RANGE_MAX
            ? `${BOUNTY_RANGE_MAX.toLocaleString("en-US")}+`
            : localRange[1].toLocaleString("en-US")}
        </span>
      </div>

      <div className="mt-2 px-1 py-1">
        <Slider
          key="bounty-range-slider"
          value={localRange}
          onValueChange={(newValue) => {
            const snappedRange: [number, number] = [
              maybeSnapToMark(newValue[0]),
              maybeSnapToMark(newValue[1]),
            ];
            setLocalRange([
              Math.min(snappedRange[0], snappedRange[1]),
              Math.max(snappedRange[0], snappedRange[1]),
            ]);
          }}
          onValueCommit={(newValue) => {
            const snappedRange: [number, number] = [
              maybeSnapToMark(newValue[0]),
              maybeSnapToMark(newValue[1]),
            ];
            onCommit([
              Math.min(snappedRange[0], snappedRange[1]),
              Math.max(snappedRange[0], snappedRange[1]),
            ]);
          }}
          min={0}
          max={BOUNTY_RANGE_MAX}
          step={500}
          minStepsBetweenThumbs={0}
        />
        <div className="relative mt-2 h-4 w-full">
          {sliderMarks.map((mark) => (
            <div
              key={mark.value}
              className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
              style={{
                left: `${(mark.value / BOUNTY_RANGE_MAX) * 100}%`,
              }}
            >
              <div className="bg-secondary-text mb-1 h-1 w-0.5" />
              <span className="text-secondary-text text-[10px] leading-none font-medium">
                {mark.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});

const TOOLBAR_BUTTON_CLASS =
  "border-border-card bg-secondary-bg text-primary-text hover:border-border-focus focus-visible:border-button-info focus-visible:ring-button-info/50 flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm tabular-nums transition-all focus-visible:ring-1 focus:outline-none";
const TOOLBAR_ACTIVE_CLASS =
  "border-button-info bg-button-info text-form-button-text hover:border-button-info";
const NO_JOINED_USERS: TrackerJoinUser[] = [];
const getServerGroupKey = (group: { serverId: string }) => group.serverId;

function BountyTrackerContent() {
  const { user } = useAuthContext();
  const [recentJoin, setRecentJoin] = useState<RecentJoinEvent | null>(null);
  const {
    bounties,
    joinHistory,
    reportJoin,
    isConnected,
    isConnecting,
    isIdle,
    error,
    requiresManualReconnect,
    reconnect,
    isBanned,
    banRemainingSeconds,
    reconnectFromBan,
    checkBanStatus,
  } = useRobberyTrackerBountiesWebSocket(true, user?.id);

  const handleJoin = useCallback(
    (report: TrackerJoinReport) => {
      trackWebEvent("server_join_click", { source: "tracker" });
      reportJoin(report);
      setRecentJoin({
        id: crypto.randomUUID(),
        item: {
          timestamp: new Date().toISOString(),
          tracker_type: report.tracker_type,
          marker_name: report.marker_name,
          display_name: report.display_name,
        },
      });
    },
    [reportJoin],
  );

  const [viewedServerId, setViewedServerId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [serverSize, setServerSize] =
    useState<BountyServerFilters["size"]>("all");
  const [vaultOnly, setVaultOnly] = useState(false);
  const [noCops, setNoCops] = useState(false);
  const [sort, setSort] = useState<BountySort>("newest");
  const locationFilter = useLocationFilter();
  const [totalBountyRange, setTotalBountyRange] = useState<[number, number]>([
    0,
    BOUNTY_RANGE_MAX,
  ]);
  const [serverRegionsByJobId, setServerRegionsByJobId] = useState<
    Record<string, ServerRegionData | null>
  >({});
  const { fetchRegionData } = useServerRegions();
  const nextRegionLookupRef = useRef<Map<string, number>>(new Map());

  const mergeRegionResults = useCallback(
    (results: Record<string, ServerRegionData | null>) => {
      for (const [id, data] of Object.entries(results)) {
        if (data) nextRegionLookupRef.current.set(id, Infinity);
      }
      setServerRegionsByJobId((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const [id, data] of Object.entries(results)) {
          if (!next[id] && next[id] !== data) {
            next[id] = data;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    },
    [],
  );

  const formatBountyAmount = (amount: number) =>
    `$${amount.toLocaleString("en-US")}`;

  // Filter and sort bounties
  const filteredBounties = useMemo(() => {
    let filtered = bounties;

    // Apply search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (bounty) =>
          bounty.display_name.toLowerCase().includes(query) ||
          bounty.userid.toString().includes(query) ||
          bounty.inventory.some((item) => item.toLowerCase().includes(query)),
      );
    }

    // Sort by bounty amount descending for consistent display within groups
    return [...filtered].sort((a, b) => b.bounty - a.bounty);
  }, [bounties, searchQuery]);

  const latestScans = useMemo(() => getLatestScans(bounties), [bounties]);
  const bankVaults = useMemo(() => getBankVaults(latestScans), [latestScans]);
  const viewedPlayers = viewedServerId
    ? latestScans.get(viewedServerId)?.server?.players
    : undefined;
  if (viewedServerId && !viewedPlayers) setViewedServerId(null);

  const groupedServerData = useMemo(
    () => groupBountyServers(filteredBounties, latestScans, bankVaults),
    [filteredBounties, latestScans, bankVaults],
  );

  const serverGroups = useMemo(
    () =>
      sortBountyServers(
        filterBountyServers(groupedServerData, {
          size: serverSize,
          vaultOnly,
          noCops,
          minBounty: totalBountyRange[0],
          maxBounty:
            totalBountyRange[1] >= BOUNTY_RANGE_MAX
              ? Infinity
              : totalBountyRange[1],
          countries: locationFilter.countryCodeSet,
          regions: serverRegionsByJobId,
        }),
        sort,
      ),
    [
      groupedServerData,
      serverSize,
      vaultOnly,
      noCops,
      totalBountyRange,
      locationFilter.countryCodeSet,
      serverRegionsByJobId,
      sort,
    ],
  );

  useEffect(() => {
    const now = Date.now();
    const lookups = nextRegionLookupRef.current;
    const ids = groupedServerData
      .map((group) => group.serverId)
      .filter((id) => (lookups.get(id) ?? 0) <= now);
    for (const id of ids) lookups.set(id, now + REGION_RETRY_MS);
    if (ids.length === 0) return;
    fetchRegionData(ids).then(mergeRegionResults);
  }, [groupedServerData, fetchRegionData, mergeRegionResults]);

  const bountyCount = serverGroups.reduce(
    (sum, group) => sum + group.bounties.length,
    0,
  );
  const hasBountyRange =
    totalBountyRange[0] > 0 || totalBountyRange[1] < BOUNTY_RANGE_MAX;
  const bountyRangeLabel = !hasBountyRange
    ? "Any bounty"
    : totalBountyRange[1] >= BOUNTY_RANGE_MAX
      ? `${formatBountyAmount(totalBountyRange[0])}+`
      : `${formatBountyAmount(totalBountyRange[0])} - ${formatBountyAmount(totalBountyRange[1])}`;

  const hasFilters =
    hasBountyRange ||
    serverSize !== "all" ||
    vaultOnly ||
    noCops ||
    locationFilter.selectedCountryCodes.length > 0;
  const clearFilters = () => {
    setTotalBountyRange([0, BOUNTY_RANGE_MAX]);
    setServerSize("all");
    setVaultOnly(false);
    setNoCops(false);
    locationFilter.chooseCountries([]);
  };

  const hasData = bounties.length > 0;

  const [banCountdownSeconds, setBanCountdownSeconds] = useState<number | null>(
    null,
  );
  const [isCheckingBanStatus, setIsCheckingBanStatus] = useState(false);
  const banReconnectTriggeredRef = useRef(false);

  useEffect(() => {
    let resetTimer: NodeJS.Timeout | null = null;
    let initialTimer: NodeJS.Timeout | null = null;

    if (!isBanned || typeof banRemainingSeconds !== "number") {
      banReconnectTriggeredRef.current = false;
      resetTimer = setTimeout(() => {
        setBanCountdownSeconds(null);
        setIsCheckingBanStatus(false);
      }, 0);
      return;
    }

    banReconnectTriggeredRef.current = false;
    initialTimer = setTimeout(() => {
      setBanCountdownSeconds(Math.max(0, Math.floor(banRemainingSeconds)));
    }, 0);

    const interval = setInterval(() => {
      setBanCountdownSeconds((prev) => {
        if (prev === null) return null;
        return Math.max(0, prev - 1);
      });
    }, 1000);

    return () => {
      if (initialTimer) clearTimeout(initialTimer);
      if (resetTimer) clearTimeout(resetTimer);
      clearInterval(interval);
    };
  }, [isBanned, banRemainingSeconds]);

  const banTimeLeft = useMemo(() => {
    if (banCountdownSeconds === null) return null;
    const totalSeconds = Math.max(0, banCountdownSeconds);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return { days, hours, minutes, seconds };
  }, [banCountdownSeconds]);

  useEffect(() => {
    if (
      isBanned &&
      (banCountdownSeconds === 0 ||
        (typeof banRemainingSeconds === "number" &&
          banRemainingSeconds <= 0)) &&
      !banReconnectTriggeredRef.current
    ) {
      banReconnectTriggeredRef.current = true;
      if (typeof checkBanStatus === "function") {
        const beginCheck = setTimeout(() => {
          setIsCheckingBanStatus(true);
        }, 0);
        void Promise.resolve(checkBanStatus()).finally(() => {
          setTimeout(() => {
            setIsCheckingBanStatus(false);
          }, 0);
        });
        return () => clearTimeout(beginCheck);
      } else if (typeof reconnectFromBan === "function") {
        reconnectFromBan();
      }
      return;
    }
    if (!isBanned) {
      banReconnectTriggeredRef.current = false;
    }
  }, [
    isBanned,
    banCountdownSeconds,
    banRemainingSeconds,
    checkBanStatus,
    reconnectFromBan,
  ]);

  if (isBanned) {
    return (
      <main className="text-primary-text min-h-screen">
        <div className="container mx-auto flex min-h-screen items-center justify-center px-4 py-8">
          <div className="border-border-card bg-secondary-bg w-full max-w-2xl rounded-lg border p-6 text-center shadow-sm">
            <h2 className="text-primary-text text-2xl font-semibold">
              You have been temporarily banned
            </h2>
            <p className="text-secondary-text mx-auto mt-3 max-w-xl text-base leading-relaxed">
              Your access to the bounty tracker was suspended due to abusive
              behavior. Bans are temporary. Please check back later.
            </p>
            {banTimeLeft && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
                <div>
                  <span className="countdown text-primary-text text-3xl font-semibold">
                    <span
                      style={{ "--value": banTimeLeft.days } as CSSProperties}
                      aria-live="polite"
                      aria-label={`${banTimeLeft.days} days`}
                    >
                      {banTimeLeft.days}
                    </span>
                  </span>
                  <span className="text-primary-text ml-1">days</span>
                </div>
                <div>
                  <span className="countdown text-primary-text text-3xl font-semibold">
                    <span
                      style={{ "--value": banTimeLeft.hours } as CSSProperties}
                      aria-live="polite"
                      aria-label={`${banTimeLeft.hours} hours`}
                    >
                      {banTimeLeft.hours}
                    </span>
                  </span>
                  <span className="text-primary-text ml-1">hours</span>
                </div>
                <div>
                  <span className="countdown text-primary-text text-3xl font-semibold">
                    <span
                      style={
                        { "--value": banTimeLeft.minutes } as CSSProperties
                      }
                      aria-live="polite"
                      aria-label={`${banTimeLeft.minutes} minutes`}
                    >
                      {banTimeLeft.minutes}
                    </span>
                  </span>
                  <span className="text-primary-text ml-1">mins</span>
                </div>
                <div>
                  <span className="countdown text-primary-text text-3xl font-semibold">
                    <span
                      style={
                        { "--value": banTimeLeft.seconds } as CSSProperties
                      }
                      aria-live="polite"
                      aria-label={`${banTimeLeft.seconds} seconds`}
                    >
                      {banTimeLeft.seconds}
                    </span>
                  </span>
                  <span className="text-primary-text ml-1">secs</span>
                </div>
              </div>
            )}
            {isCheckingBanStatus && (
              <div className="text-secondary-text mt-4 flex items-center justify-center gap-3 text-sm">
                <Spinner className="h-5 w-5" />
                <span>Checking ban status...</span>
              </div>
            )}
          </div>
        </div>
      </main>
    );
  }

  if (requiresManualReconnect) {
    return (
      <main className="text-primary-text min-h-screen">
        <div className="container mx-auto flex min-h-screen items-center justify-center px-4 py-8">
          <div className="border-border-card bg-secondary-bg w-full max-w-2xl rounded-lg border p-6 text-center shadow-sm">
            <h2 className="text-primary-text text-2xl font-semibold">
              Connected from another device/tab
            </h2>
            <p className="text-secondary-text mx-auto mt-3 max-w-xl text-base leading-relaxed">
              This tab was disconnected because your account connected
              elsewhere. Click reconnect to take over the live tracker from this
              tab.
            </p>
            <div className="mt-6">
              <Button onClick={reconnect}>Reconnect Here</Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="text-primary-text min-h-screen">
      <div className="container mx-auto mb-8 px-4">
        <Breadcrumb />

        <div className="mb-6 flex flex-col gap-5 xl:flex-row xl:items-start">
          <div className="min-w-0 flex-1">
            <TrackerSwitcher className="mb-5" />
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h1 className="page-heading">Bounty Tracker</h1>
                <p className="text-secondary-text flex flex-wrap items-center gap-x-3 text-sm tabular-nums">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 font-semibold",
                      isConnected
                        ? "text-status-success"
                        : isIdle
                          ? "text-status-warning"
                          : "text-status-error",
                    )}
                  >
                    <Icon icon="fluent:live-24-filled" className="size-4" />
                    <span>
                      {isConnected ? "Live" : isIdle ? "Idle" : "Offline"}
                    </span>
                  </span>
                  {hasData && (
                    <span>
                      {`${bountyCount.toLocaleString("en-US")} ${bountyCount === 1 ? "bounty" : "bounties"} on ${serverGroups.length.toLocaleString("en-US")} ${serverGroups.length === 1 ? "server" : "servers"}`}
                    </span>
                  )}
                  {hasFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="text-link hover:text-link-hover focus-visible:ring-border-focus cursor-pointer rounded font-medium transition-colors outline-none focus-visible:ring-2"
                    >
                      Reset filters
                    </button>
                  )}
                </p>
              </div>
              {user && (
                <RecentJoins
                  key={user.id}
                  trackerType="bounty"
                  recentJoin={recentJoin}
                  compact
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-48 flex-1 sm:w-80 sm:flex-none">
                <Icon
                  icon="heroicons:magnifying-glass"
                  className="text-secondary-text pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2"
                />
                <input
                  type="text"
                  aria-label="Search bounties"
                  placeholder="Search player, ID or item"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="border-border-card bg-secondary-bg text-primary-text placeholder-secondary-text hover:border-border-focus focus:border-button-info h-10 w-full rounded-lg border px-10 text-sm transition-all focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="text-secondary-text hover:text-primary-text absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <Icon icon="heroicons:x-mark" className="h-5 w-5" />
                  </button>
                )}
              </div>
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Filter by total server bounty: ${bountyRangeLabel}`}
                    className={cn(TOOLBAR_BUTTON_CLASS, "justify-between")}
                  >
                    <span>{bountyRangeLabel}</span>
                    <Icon
                      icon="heroicons:chevron-down"
                      className="text-secondary-text h-5 w-5"
                    />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  aria-label="Filter by total server bounty"
                  className="w-88 max-w-[calc(100vw-2rem)]"
                >
                  <BountyRangeFilter
                    range={totalBountyRange}
                    onCommit={setTotalBountyRange}
                  />
                </PopoverContent>
              </Popover>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Sort servers: ${BOUNTY_SORTS[sort]}`}
                    className={cn(TOOLBAR_BUTTON_CLASS, "justify-between")}
                  >
                    <Icon
                      icon="heroicons:bars-arrow-down"
                      className="text-secondary-text h-5 w-5"
                    />
                    <span>{BOUNTY_SORTS[sort]}</span>
                    <Icon
                      icon="heroicons:chevron-down"
                      className="text-secondary-text h-5 w-5"
                    />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className="border-border-card bg-secondary-bg text-primary-text min-w-(--radix-popper-anchor-width) rounded-xl border p-1 shadow-lg"
                >
                  <DropdownMenuRadioGroup
                    value={sort}
                    onValueChange={(value) => setSort(value as BountySort)}
                  >
                    {Object.entries(BOUNTY_SORTS).map(([value, label]) => (
                      <DropdownMenuRadioItem
                        key={value}
                        value={value}
                        className="focus:bg-quaternary-bg focus:text-primary-text cursor-pointer rounded-lg py-2 pr-3 text-sm"
                      >
                        {label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
              <LocationFilter {...locationFilter} />
              <Tabs
                radio
                value={serverSize}
                onValueChange={(value) =>
                  setServerSize(value as BountyServerFilters["size"])
                }
                className="w-full sm:w-80"
              >
                <TabsList
                  fullWidth
                  data-variant="filled"
                  aria-label="Filter by server size"
                  className={cn(
                    "h-10",
                    serverSize === "all" &&
                      "[--color-form-button-text:var(--color-primary-text)] [--color-tab-active:var(--color-quaternary-bg)]",
                  )}
                >
                  <TabsTrigger value="all" fullWidth className="h-full px-2">
                    Any Size
                  </TabsTrigger>
                  <TabsTrigger value="small" fullWidth className="h-full px-2">
                    0-8 Players
                  </TabsTrigger>
                  <TabsTrigger value="big" fullWidth className="h-full px-2">
                    9+ Players
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <button
                type="button"
                aria-pressed={vaultOnly}
                onClick={() => setVaultOnly(!vaultOnly)}
                className={cn(
                  TOOLBAR_BUTTON_CLASS,
                  vaultOnly && TOOLBAR_ACTIVE_CLASS,
                )}
              >
                <Icon icon="lucide:vault" className="h-4 w-4" />
                <span>{`Criminals in bank vault (${bankVaults.size})`}</span>
              </button>
              <button
                type="button"
                aria-pressed={noCops}
                onClick={() => setNoCops(!noCops)}
                className={cn(
                  TOOLBAR_BUTTON_CLASS,
                  noCops && TOOLBAR_ACTIVE_CLASS,
                )}
              >
                No cops
              </button>
            </div>
          </div>
          <NitroInlineVideoPlayer
            slotId="np-bounties-top"
            className="w-full self-center xl:self-start"
          />
        </div>

        {/* Connection State - no data yet (connecting/disconnected/error) */}
        {!isConnected && !hasData && (
          <div className="flex items-center justify-center py-20">
            <div className="text-center">
              <Spinner className="mx-auto mb-4 h-12 w-12" />
              <p className="text-secondary-text">
                {isConnecting
                  ? "Connecting to bounty tracker..."
                  : error
                    ? "Connection issue detected."
                    : "Connecting to bounty tracker..."}
              </p>
              <StatusPageAction />
            </div>
          </div>
        )}

        {/* Show stale data warning for connection failures */}
        {!isConnected && hasData && !isIdle && (!isConnecting || error) && (
          <div className="bg-secondary-bg border-border-card mb-4 rounded-lg border p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <div>
                <span className="text-primary-text text-base font-bold">
                  Connection Lost
                </span>
                <p className="text-secondary-text mt-1 text-sm">
                  Showing last known data. Connection will resume automatically.
                </p>
                <StatusPageAction className="items-start" />
              </div>
            </div>
          </div>
        )}

        {hasData ? (
          <>
            {/* Server Groups */}
            {serverGroups.length > 0 ? (
              <RobberyGrid
                singleColumn
                isUpdating={false}
                items={serverGroups}
                getKey={getServerGroupKey}
                renderItem={(group) => (
                  <ServerBountyGroup
                    serverId={group.serverId}
                    scan={group.scan}
                    bounties={group.bounties}
                    bankVault={bankVaults.get(group.serverId)}
                    joinedUsers={joinHistory[group.serverId] ?? NO_JOINED_USERS}
                    onJoin={handleJoin}
                    onViewPlayers={setViewedServerId}
                    regionData={serverRegionsByJobId[group.serverId]}
                    useExternalRegionData
                  />
                )}
              />
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Icon
                  icon="heroicons:magnifying-glass"
                  className="text-tertiary-text mb-4 h-12 w-12"
                />
                <h3 className="text-primary-text text-lg font-medium">
                  No servers found
                </h3>
                <p className="text-secondary-text">
                  {searchQuery || hasFilters
                    ? "Nothing matches your search and filters right now."
                    : "No bounties tracked in the last 10 minutes"}
                </p>
                {hasFilters && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="mt-4"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </Button>
                )}
              </div>
            )}
          </>
        ) : (
          /* Empty State - only when connected with no data and no error */
          isConnected &&
          !error && (
            <div className="flex items-center justify-center py-20">
              <div className="text-center">
                <div className="border-status-neutral/30 bg-status-neutral/20 mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border">
                  <Icon
                    icon="heroicons:signal-slash"
                    className="text-secondary-text h-7 w-7"
                  />
                </div>
                <h3 className="text-secondary-text mb-2 text-lg font-medium">
                  No bounties tracked in the last 10 minutes
                </h3>
                <StatusPageAction />
              </div>
            </div>
          )
        )}

        <div className="text-secondary-text mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <ExplorePageLinks
            label="Related server pages"
            links={[{ href: "/servers", title: "Private Servers" }]}
          />
          <p>
            This tracker is experimental and can be wrong or break. Report
            issues on{" "}
            <a
              href="https://discord.jailbreakchangelogs.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-link hover:text-link-hover font-medium"
            >
              our Discord
            </a>
            .
          </p>
        </div>
        {viewedPlayers && (
          <RobberyPlayersModal
            isOpen
            onClose={() => setViewedServerId(null)}
            players={viewedPlayers}
          />
        )}
      </div>
    </main>
  );
}

export default function BountyTrackerPage() {
  return (
    <RobberyTrackerAuthWrapper
      redirectOnFail={false}
      requireAuth
      loginDescription="You must be logged in to access live bounty data. This helps prevent abuse and keeps queue times reasonable. One login unlocks both the Bounty and Robbery trackers."
      redirectToastMessage="You need to be logged in to use the Bounty Tracker."
    >
      <NitroRailAd
        adIdSmall="np-rail-left-bounties"
        adIdWide="np-rail-left-bounties-wide"
        wideSizes={BOUNTIES_RAIL_WIDE_SIZES}
      />
      <NitroRailAd
        adIdSmall="np-rail-right-bounties"
        adIdWide="np-rail-right-bounties-wide"
        side="right"
        wideSizes={BOUNTIES_RAIL_WIDE_SIZES}
      />
      <BountyTrackerContent />
    </RobberyTrackerAuthWrapper>
  );
}
