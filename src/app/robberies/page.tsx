"use client";

import {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
  useDeferredValue,
  type CSSProperties,
} from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { trackWebEvent } from "@/utils/analytics/web";
import AirdropCard from "@/components/RobberyTracker/AirdropCard";
import AirdropList, {
  filterAirdrops,
} from "@/components/RobberyTracker/AirdropList";
import {
  useRobberyTrackerAirdropsWebSocket,
  type AirdropData,
} from "@/hooks/useRobberyTrackerAirdropsWebSocket";
import { useQuery } from "@tanstack/react-query";
import Breadcrumb from "@/components/Layout/Breadcrumb";
import ExplorePageLinks from "@/components/Layout/ExplorePageLinks";
import {
  useRobberyTrackerWebSocket,
  getRobberyKey,
  type RobberyData,
  type ServerRegionData,
} from "@/hooks/useRobberyTrackerWebSocket";
import { Icon } from "@/components/ui/IconWrapper";
import HyperchromePresets from "@/components/RobberyTracker/HyperchromePresets";
import RobberyFilterList, {
  type RobberyFilterGroup,
} from "@/components/RobberyTracker/RobberyFilterList";
import RobberyMarkerDisc, {
  AirdropDisc,
} from "@/components/RobberyTracker/RobberyMarkerDisc";
import {
  AIRDROP_COLORS,
  MOVING_ROBBERIES,
  dropFinishedRoutes,
} from "@/components/RobberyTracker/mapMarkers";
import RobberyGrid from "@/components/RobberyTracker/RobberyGrid";
import RobberyCard from "@/components/RobberyTracker/RobberyCard";
import {
  getRobberyFilterTypes,
  getStoredRobberiesView,
  getStoredNearestLocation,
  storeNearestLocation,
  storeRobberiesView,
  WORKSPACE_CLASS,
  type RobberiesView,
} from "@/components/RobberyTracker/utils";
import {
  fetchVisitorCountry,
  getNearestServerCountry,
} from "@/components/RobberyTracker/nearestLocation";
import RobberyComboCard from "@/components/RobberyTracker/RobberyComboCard";
import RobberyServerGroupCard from "@/components/RobberyTracker/RobberyServerGroupCard";
import RobberyTrackerAuthWrapper from "@/components/RobberyTracker/RobberyTrackerAuthWrapper";
import TrackerSwitcher from "@/components/RobberyTracker/TrackerSwitcher";
import RecentJoins, {
  type RecentJoinEvent,
} from "@/components/RobberyTracker/RecentJoins";
import type {
  TrackerJoinReport,
  TrackerJoinUser,
} from "@/hooks/trackerJoinHistory";
import { useServerRegions } from "@/hooks/useServerRegions";
import { Button } from "@/components/ui/button";
import NitroRailAd from "@/components/Ads/NitroRailAd";
import NitroInlineVideoPlayer from "@/components/Ads/NitroInlineVideoPlayer";
import TotalRobberiesLoggedPolling from "@/components/RobberyTracker/TotalRobberiesLoggedPolling";
import { useAuthContext } from "@/contexts/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/Spinner";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { safeSessionStorage } from "@/utils/storage/safeStorage";
import { HYPERCHROMES } from "@/utils/items/hyperchrome";
import { fetchRobberyServerRegionStats } from "@/utils/api/api";

const RobberyMap = dynamic(
  () => import("@/components/RobberyTracker/RobberyMap"),
  {
    ssr: false,
    loading: () => (
      <Skeleton
        role="status"
        aria-label="Loading map"
        className="h-[78svh] min-h-96 rounded-xl"
      />
    ),
  },
);

type TimeSort = "newest" | "oldest";
type ServerSize = "all" | "big" | "small";
type RobberyFilterMode = "any" | "all";
type RobberiesDisplayMode = "individual" | "grouped";

const ROBBERIES_RAIL_WIDE_SIZES: [string, string][] = [
  ["300", "600"],
  ["300", "250"],
  ["160", "600"],
];

const EMPTY_JOINED_USERS: TrackerJoinUser[] = [];

const ROBBERIES_TIME_SORT_STORAGE_KEY = "robberiesTimeSort";
const ROBBERIES_SELECTED_TYPES_STORAGE_KEY = "robberiesSelectedTypes";
const ROBBERIES_FILTER_MODE_STORAGE_KEY = "robberiesFilterMode";
const ROBBERIES_COMBO_PRESET_IDS_STORAGE_KEY = "robberiesComboPresetIds";
const ROBBERIES_DISPLAY_MODE_STORAGE_KEY = "robberiesDisplayMode";
const ROBBERIES_SELECTED_COUNTRIES_STORAGE_KEY = "robberiesSelectedCountries";

const ROBBERY_COMBO_PRESETS = [
  {
    id: "museum-power",
    label: "Museum + Power",
    types: ["Museum", "PowerPlant"],
  },
  {
    id: "jewelry-power",
    label: "Jewelry + Power",
    types: ["Jewelry", "PowerPlant"],
  },
] as const;

type RobberyComboResult = {
  comboId: string;
  comboLabel: string;
  serverId: string;
  robberies: RobberyData[];
  latestTimestamp: number;
};

const getComboKey = (combo: RobberyComboResult) =>
  `${combo.comboId}-${combo.serverId}`;
const AIRDROP_FILTERS: { color: AirdropData["color"]; label: string }[] = [
  { color: "Brown", label: "Easy Airdrop" },
  { color: "Blue", label: "Medium Airdrop" },
  { color: "Red", label: "Hard Airdrop" },
];

const hyperchromeByMarker = new Map(
  HYPERCHROMES.flatMap(({ name, markers }) =>
    markers.map((marker) => [marker, name] as const),
  ),
);

const SEGMENT_CLASS = "h-full px-4";

const getGroupKey = (group: { jobId: string }) => group.jobId;

function computeComboResults(
  robberies: RobberyData[],
  presets: ReadonlyArray<{
    id: string;
    label: string;
    types: ReadonlyArray<string>;
  }>,
): RobberyComboResult[] {
  const results: RobberyComboResult[] = [];

  for (const preset of presets) {
    const presetTypeSet = new Set<string>(preset.types);
    const openByServer = new Map<string, Map<string, RobberyData>>();

    for (const robbery of robberies) {
      if (robbery.status !== 1 && robbery.status !== 2) continue;
      if (!presetTypeSet.has(robbery.marker_name)) continue;

      const serverId = robbery.server?.job_id || robbery.job_id;
      if (!serverId) continue;

      let serverMap = openByServer.get(serverId);
      if (!serverMap) {
        serverMap = new Map<string, RobberyData>();
        openByServer.set(serverId, serverMap);
      }

      const current = serverMap.get(robbery.marker_name);
      if (!current || robbery.timestamp > current.timestamp) {
        serverMap.set(robbery.marker_name, robbery);
      }
    }

    for (const [serverId, robberyMap] of openByServer.entries()) {
      if (!preset.types.every((type) => robberyMap.has(type))) continue;

      const comboRobberies = preset.types
        .map((type) => robberyMap.get(type))
        .filter(Boolean) as RobberyData[];

      results.push({
        comboId: preset.id,
        comboLabel: preset.label,
        serverId,
        robberies: comboRobberies,
        latestTimestamp: Math.max(...comboRobberies.map((r) => r.timestamp)),
      });
    }
  }

  return results;
}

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

function RobberiesInitialEmptyState() {
  const [showInitialLoading, setShowInitialLoading] = useState(true);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setShowInitialLoading(false);
    }, 10000);

    return () => window.clearTimeout(timeoutId);
  }, []);

  if (showInitialLoading) {
    return (
      <>
        <Spinner className="mx-auto mb-4 h-12 w-12" />
        <h3 className="text-secondary-text mb-2 text-lg font-medium">
          Loading robberies...
        </h3>
        <StatusPageAction />
      </>
    );
  }

  return (
    <>
      <div className="border-status-neutral/30 bg-status-neutral/20 mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border">
        <Icon
          icon="heroicons:signal-slash"
          className="text-secondary-text h-7 w-7"
        />
      </div>
      <h3 className="text-secondary-text mb-2 text-lg font-medium">
        No robberies tracked in the last 30 seconds
      </h3>
      <StatusPageAction />
    </>
  );
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function RobberyTrackerContent() {
  const { user } = useAuthContext();
  const searchParams = useSearchParams();
  const isAirdrops = searchParams.has("airdrops");
  const linkedHyperchrome = HYPERCHROMES.find(
    ({ name }) => name === searchParams.get("hyperchrome"),
  );
  const [robberiesView, setRobberiesView] = useState(getStoredRobberiesView);
  const isMapView = !isAirdrops && robberiesView === "map";
  const [selectedAirdropColors, setSelectedAirdropColors] = useState<
    AirdropData["color"][]
  >([]);
  const robberyTracker = useRobberyTrackerWebSocket(!isAirdrops, user?.id);
  const airdropTracker = useRobberyTrackerAirdropsWebSocket(
    isAirdrops || isMapView,
    user?.id,
  );
  const robberies = useMemo(
    () => dropFinishedRoutes(robberyTracker.robberies),
    [robberyTracker.robberies],
  );
  const { airdrops } = airdropTracker;
  const [recentJoin, setRecentJoin] = useState<RecentJoinEvent | null>(null);
  const {
    joinHistory,
    reportJoin,
    isConnected,
    isConnecting,
    isIdle,
    error,
    requiresManualReconnect,
    reconnect: handleManualReconnect,
    isBanned,
    banRemainingSeconds,
    checkBanStatus: handleBanStatusCheck,
  } = isAirdrops ? airdropTracker : robberyTracker;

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

  const hasData = isAirdrops
    ? airdrops.length > 0
    : robberies.length > 0 || (isMapView && airdrops.length > 0);
  const hasLostMapAirdrops =
    isMapView &&
    isConnected &&
    !airdropTracker.isConnected &&
    !airdropTracker.isIdle &&
    Boolean(airdropTracker.error);

  const [robberiesTimeSort, setRobberiesTimeSort] = useState<TimeSort>(() => {
    const storedTimeSort = safeSessionStorage.getItem(
      ROBBERIES_TIME_SORT_STORAGE_KEY,
    );
    return storedTimeSort === "oldest" ? "oldest" : "newest";
  });
  const [serverSize, setServerSize] = useState<ServerSize>("all");
  const [selectedRobberyTypes, setSelectedRobberyTypes] = useState<string[]>(
    () => {
      if (linkedHyperchrome) return linkedHyperchrome.markers;

      const storedTypes = safeSessionStorage.getItem(
        ROBBERIES_SELECTED_TYPES_STORAGE_KEY,
      );
      if (!storedTypes) return [];

      try {
        const parsedTypes = JSON.parse(storedTypes);
        if (!Array.isArray(parsedTypes)) return [];

        return parsedTypes.filter(
          (type): type is string => typeof type === "string",
        );
      } catch {
        return [];
      }
    },
  );
  const [selectedComboPresetIds, setSelectedComboPresetIds] = useState<
    string[]
  >(() => {
    if (linkedHyperchrome) return [];

    const storedPresetIds = safeSessionStorage.getItem(
      ROBBERIES_COMBO_PRESET_IDS_STORAGE_KEY,
    );
    if (!storedPresetIds) return [];

    try {
      const parsedPresetIds = JSON.parse(storedPresetIds);
      if (!Array.isArray(parsedPresetIds)) return [];

      const validPresetIdSet = new Set<string>(
        ROBBERY_COMBO_PRESETS.map((preset) => preset.id),
      );

      return parsedPresetIds.filter(
        (presetId): presetId is string =>
          typeof presetId === "string" && validPresetIdSet.has(presetId),
      );
    } catch {
      return [];
    }
  });
  const [robberyFilterMode, setRobberyFilterMode] = useState<RobberyFilterMode>(
    () => {
      if (linkedHyperchrome) return "any";

      const storedFilterMode = safeSessionStorage.getItem(
        ROBBERIES_FILTER_MODE_STORAGE_KEY,
      );
      return storedFilterMode === "all" ? "all" : "any";
    },
  );
  const [robberiesDisplayMode, setRobberiesDisplayMode] =
    useState<RobberiesDisplayMode>(() => {
      const storedDisplayMode = safeSessionStorage.getItem(
        ROBBERIES_DISPLAY_MODE_STORAGE_KEY,
      );
      return storedDisplayMode === "grouped" ? "grouped" : "individual";
    });
  const [manualCountryCodes, setManualCountryCodes] = useState<string[]>(() => {
    const storedCountryCodes = safeSessionStorage.getItem(
      ROBBERIES_SELECTED_COUNTRIES_STORAGE_KEY,
    );
    if (!storedCountryCodes) return [];

    try {
      const parsedCountryCodes = JSON.parse(storedCountryCodes);
      if (!Array.isArray(parsedCountryCodes)) return [];
      return parsedCountryCodes.filter(
        (code): code is string => typeof code === "string",
      );
    } catch {
      return [];
    }
  });
  const [usesNearestLocation, setUsesNearestLocation] = useState(
    () => manualCountryCodes.length === 0 && getStoredNearestLocation(),
  );
  const timeSort = robberiesTimeSort;

  // Drop the param so a reload keeps later filter changes.
  useEffect(() => {
    if (searchParams.has("hyperchrome"))
      window.history.replaceState(null, "", "/robberies");
  }, [searchParams]);

  const [serverRegionsByJobId, setServerRegionsByJobId] = useState<
    Record<string, ServerRegionData | null>
  >({});
  const { fetchRegionData } = useServerRegions();
  const fetchedRegionIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    safeSessionStorage.setItem(
      ROBBERIES_TIME_SORT_STORAGE_KEY,
      robberiesTimeSort,
    );
  }, [robberiesTimeSort]);

  useEffect(() => {
    safeSessionStorage.setItem(
      ROBBERIES_SELECTED_TYPES_STORAGE_KEY,
      JSON.stringify(selectedRobberyTypes),
    );
  }, [selectedRobberyTypes]);

  useEffect(() => {
    safeSessionStorage.setItem(
      ROBBERIES_FILTER_MODE_STORAGE_KEY,
      robberyFilterMode,
    );
  }, [robberyFilterMode]);

  useEffect(() => {
    safeSessionStorage.setItem(
      ROBBERIES_COMBO_PRESET_IDS_STORAGE_KEY,
      JSON.stringify(selectedComboPresetIds),
    );
  }, [selectedComboPresetIds]);

  useEffect(() => {
    safeSessionStorage.setItem(
      ROBBERIES_DISPLAY_MODE_STORAGE_KEY,
      robberiesDisplayMode,
    );
  }, [robberiesDisplayMode]);

  useEffect(() => {
    safeSessionStorage.setItem(
      ROBBERIES_SELECTED_COUNTRIES_STORAGE_KEY,
      JSON.stringify(manualCountryCodes),
    );
  }, [manualCountryCodes]);

  const {
    data: serverRegionStats,
    isLoading: isLoadingServerRegionStats,
    isError: isServerRegionStatsError,
  } = useQuery({
    queryKey: ["robberies-server-region-stats"],
    queryFn: fetchRobberyServerRegionStats,
    refetchInterval: 5 * 60_000,
    refetchIntervalInBackground: true,
    staleTime: 60_000,
  });

  const countryOptions = useMemo(() => {
    const displayNames =
      typeof Intl !== "undefined" && "DisplayNames" in Intl
        ? new Intl.DisplayNames(["en"], { type: "region" })
        : null;
    return (serverRegionStats?.top_countries ?? []).map(
      ([countryCode, count]) => ({
        countryCode,
        count,
        label: displayNames?.of(countryCode) ?? countryCode,
      }),
    );
  }, [serverRegionStats]);

  const { data: visitorCountry } = useQuery({
    queryKey: ["visitor-country"],
    queryFn: fetchVisitorCountry,
    enabled: !isAirdrops,
    staleTime: Infinity,
  });
  const nearestCountryCode = useMemo(
    () =>
      getNearestServerCountry(
        visitorCountry,
        serverRegionStats?.top_countries ?? [],
      ),
    [visitorCountry, serverRegionStats],
  );
  const selectedCountryCodes = useMemo(
    () =>
      usesNearestLocation
        ? nearestCountryCode
          ? [nearestCountryCode]
          : []
        : manualCountryCodes,
    [usesNearestLocation, nearestCountryCode, manualCountryCodes],
  );
  const chooseCountries = (codes: string[]) => {
    setUsesNearestLocation(false);
    storeNearestLocation(false);
    setManualCountryCodes(codes);
  };
  const toggleNearestLocation = (enabled: boolean) => {
    setUsesNearestLocation(enabled);
    storeNearestLocation(enabled);
    setManualCountryCodes([]);
  };

  const mergedServerRegionsByJobId = useMemo(() => {
    let hasNew = false;
    for (const robbery of robberies) {
      const jobId = robbery.server?.job_id || robbery.job_id;
      if (
        isNonEmptyString(jobId) &&
        robbery.region_data &&
        serverRegionsByJobId[jobId] == null
      ) {
        hasNew = true;
        break;
      }
    }
    if (!hasNew) return serverRegionsByJobId;

    const next = { ...serverRegionsByJobId };
    for (const robbery of robberies) {
      const jobId = robbery.server?.job_id || robbery.job_id;
      if (!isNonEmptyString(jobId)) continue;
      if (robbery.region_data && next[jobId] == null) {
        next[jobId] = robbery.region_data;
      }
    }
    return next;
  }, [robberies, serverRegionsByJobId]);

  const mergeRegionResults = useCallback(
    (results: Record<string, ServerRegionData | null>) => {
      setServerRegionsByJobId((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const [id, data] of Object.entries(results)) {
          if (!(id in next)) {
            next[id] = data;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    },
    [],
  );

  useEffect(() => {
    const ids: string[] = [];
    for (const robbery of robberies) {
      if (robbery.region_data) continue;
      const id = robbery.region_id || robbery.server?.job_id || robbery.job_id;
      if (!id || fetchedRegionIdsRef.current.has(id)) continue;
      ids.push(id);
      fetchedRegionIdsRef.current.add(id);
    }
    for (const airdrop of airdrops) {
      const id = airdrop.server?.job_id;
      if (!id || fetchedRegionIdsRef.current.has(id)) continue;
      ids.push(id);
      fetchedRegionIdsRef.current.add(id);
    }
    if (ids.length === 0) return;
    fetchRegionData(ids).then(mergeRegionResults);
  }, [robberies, airdrops, fetchRegionData, mergeRegionResults]);

  const countryCodeSet = useMemo(
    () => new Set(selectedCountryCodes),
    [selectedCountryCodes],
  );

  const matchesCountryFilter = useCallback(
    (robbery: RobberyData) => {
      if (countryCodeSet.size === 0) return true;
      const jobId = robbery.server?.job_id || robbery.job_id;
      const countryCode =
        robbery.region_data?.countryCode ??
        (jobId ? mergedServerRegionsByJobId[jobId]?.countryCode : undefined);
      return countryCode ? countryCodeSet.has(countryCode) : false;
    },
    [countryCodeSet, mergedServerRegionsByJobId],
  );

  const isPowerComboMode = robberyFilterMode === "all";

  const robberyTypes = useMemo(
    () => getRobberyFilterTypes(robberies, selectedRobberyTypes),
    [robberies, selectedRobberyTypes],
  );

  const robberyTypeCounts = useMemo(() => {
    const counts = new Map<string, number>();

    for (const robbery of robberies) {
      if (robbery.status !== 1 && robbery.status !== 2) continue;

      if (serverSize !== "all") {
        const playerCount = robbery.server?.players?.length || 0;
        const matchesServerSize =
          serverSize === "big" ? playerCount >= 9 : playerCount < 9;
        if (!matchesServerSize) continue;
      }

      if (!matchesCountryFilter(robbery)) continue;

      counts.set(
        robbery.marker_name,
        (counts.get(robbery.marker_name) || 0) + 1,
      );
    }

    return counts;
  }, [robberies, serverSize, matchesCountryFilter]);

  const activeComboPresetIds = useMemo(
    () =>
      robberyFilterMode === "all"
        ? selectedComboPresetIds.length > 0
          ? selectedComboPresetIds
          : ROBBERY_COMBO_PRESETS.map((preset) => preset.id)
        : [],
    [robberyFilterMode, selectedComboPresetIds],
  );

  const comboPresetCounts = useMemo(() => {
    let base = robberies;
    if (serverSize !== "all") {
      base = base.filter((robbery) => {
        const playerCount = robbery.server?.players?.length || 0;
        return serverSize === "big" ? playerCount >= 9 : playerCount < 9;
      });
    }
    base = base.filter(matchesCountryFilter);
    const results = computeComboResults(base, ROBBERY_COMBO_PRESETS);
    const counts = new Map<string, number>();
    for (const result of results) {
      counts.set(result.comboId, (counts.get(result.comboId) ?? 0) + 1);
    }
    return counts;
  }, [robberies, serverSize, matchesCountryFilter]);

  const filteredRobberies = useMemo(() => {
    const typeSet = new Set(selectedRobberyTypes);

    let filtered = robberies.filter(
      (robbery) => robbery.status === 1 || robbery.status === 2,
    );

    if (serverSize !== "all") {
      filtered = filtered.filter((robbery) => {
        const playerCount = robbery.server?.players?.length || 0;
        return serverSize === "big" ? playerCount >= 9 : playerCount < 9;
      });
    }

    filtered = filtered.filter(matchesCountryFilter);

    if (typeSet.size > 0) {
      if (robberyFilterMode === "all" && typeSet.size > 1) {
        const eligibleByServer = new Map<string, Set<string>>();

        for (const robbery of filtered) {
          const serverId = robbery.server?.job_id || robbery.job_id;
          if (!serverId) continue;

          let serverTypes = eligibleByServer.get(serverId);
          if (!serverTypes) {
            serverTypes = new Set<string>();
            eligibleByServer.set(serverId, serverTypes);
          }
          serverTypes.add(robbery.marker_name);
        }

        const comboServers = new Set<string>();
        for (const [serverId, serverTypes] of eligibleByServer.entries()) {
          if (selectedRobberyTypes.every((t) => serverTypes.has(t))) {
            comboServers.add(serverId);
          }
        }

        filtered = filtered.filter((robbery) => {
          const serverId = robbery.server?.job_id || robbery.job_id;
          return comboServers.has(serverId) && typeSet.has(robbery.marker_name);
        });
      } else {
        filtered = filtered.filter((robbery) =>
          typeSet.has(robbery.marker_name),
        );
      }
    }

    return filtered.sort((a, b) => {
      if (a.status !== b.status) {
        return a.status - b.status;
      }
      if (timeSort === "newest") {
        return b.timestamp - a.timestamp;
      }
      return a.timestamp - b.timestamp;
    });
  }, [
    robberies,
    selectedRobberyTypes,
    robberyFilterMode,
    timeSort,
    serverSize,
    matchesCountryFilter,
  ]);

  // Keep groups ready so switching views does not unmount the deferred grid.
  const groupedRobberies = useMemo(() => {
    if (isPowerComboMode) return [];

    const groups = new Map<string, RobberyData[]>();
    for (const robbery of filteredRobberies) {
      const jobId = robbery.server?.job_id || robbery.job_id;
      if (!jobId) continue;
      const existing = groups.get(jobId);
      if (existing) existing.push(robbery);
      else groups.set(jobId, [robbery]);
    }

    return Array.from(groups.entries())
      .map(([jobId, group]) => ({
        jobId,
        robberies: group,
        latestTimestamp: group.reduce(
          (max, r) => (r.timestamp > max ? r.timestamp : max),
          group[0].timestamp,
        ),
      }))
      .sort((a, b) => b.latestTimestamp - a.latestTimestamp);
  }, [filteredRobberies, isPowerComboMode]);

  const baselineStats = useMemo(() => {
    let total = 0;
    const uniqueServers = new Set<string>();
    for (const robbery of robberies) {
      if (robbery.status !== 1 && robbery.status !== 2) continue;
      if (serverSize !== "all") {
        const playerCount = robbery.server?.players?.length || 0;
        const isBig = playerCount >= 9;
        if (serverSize === "big" && !isBig) continue;
        if (serverSize === "small" && isBig) continue;
      }
      total++;
      const jobId = robbery.server?.job_id || robbery.job_id;
      if (jobId) uniqueServers.add(jobId);
    }
    return { total, groupedTotal: uniqueServers.size };
  }, [robberies, serverSize]);

  const filteredRobberyCombos = useMemo<RobberyComboResult[]>(() => {
    if (!isPowerComboMode) return [];

    let base = robberies;
    if (serverSize !== "all") {
      base = base.filter((robbery) => {
        const playerCount = robbery.server?.players?.length || 0;
        return serverSize === "big" ? playerCount >= 9 : playerCount < 9;
      });
    }
    base = base.filter(matchesCountryFilter);

    const activePresets = ROBBERY_COMBO_PRESETS.filter((preset) =>
      activeComboPresetIds.includes(preset.id),
    );

    return computeComboResults(base, activePresets).sort((a, b) =>
      timeSort === "newest"
        ? b.latestTimestamp - a.latestTimestamp
        : a.latestTimestamp - b.latestTimestamp,
    );
  }, [
    isPowerComboMode,
    robberies,
    serverSize,
    activeComboPresetIds,
    timeSort,
    matchesCountryFilter,
  ]);

  const mapAirdrops = useMemo(() => {
    if (!isMapView) return [];
    return filterAirdrops(airdrops, "all", "all", serverSize, timeSort).filter(
      (airdrop) => {
        if (countryCodeSet.size === 0) return true;
        const countryCode =
          mergedServerRegionsByJobId[airdrop.server?.job_id ?? ""]?.countryCode;
        return countryCode ? countryCodeSet.has(countryCode) : false;
      },
    );
  }, [
    isMapView,
    airdrops,
    serverSize,
    timeSort,
    countryCodeSet,
    mergedServerRegionsByJobId,
  ]);

  const visibleMapAirdrops = useMemo(() => {
    if (selectedAirdropColors.length > 0) {
      return mapAirdrops.filter(({ color }) =>
        selectedAirdropColors.includes(color),
      );
    }
    return isPowerComboMode || selectedRobberyTypes.length > 0
      ? []
      : mapAirdrops;
  }, [
    mapAirdrops,
    selectedAirdropColors,
    isPowerComboMode,
    selectedRobberyTypes,
  ]);

  const mapRobberies = useMemo(() => {
    if (isPowerComboMode) {
      return Array.from(
        new Map(
          filteredRobberyCombos
            .flatMap((combo) => combo.robberies)
            .map((robbery) => [getRobberyKey(robbery), robbery]),
        ).values(),
      );
    }
    return selectedAirdropColors.length > 0 && selectedRobberyTypes.length === 0
      ? []
      : filteredRobberies;
  }, [
    isPowerComboMode,
    filteredRobberyCombos,
    filteredRobberies,
    selectedAirdropColors,
    selectedRobberyTypes,
  ]);

  const renderRobberyCard = (robbery: RobberyData) => {
    const jobId = robbery.server?.job_id || robbery.job_id;
    return (
      <RobberyCard
        robbery={robbery}
        joinedUsers={joinHistory[jobId] ?? EMPTY_JOINED_USERS}
        onJoin={handleJoin}
        regionData={mergedServerRegionsByJobId[jobId]}
        useExternalRegionData
        onMap={isMapView}
      />
    );
  };

  // Keep controls responsive while React renders the updated cards.
  const visibleRobberies = useDeferredValue(filteredRobberies);
  const visibleGroups = useDeferredValue(groupedRobberies);
  const visibleCombos = useDeferredValue(filteredRobberyCombos);

  const robberyStats = useMemo(() => {
    if (isPowerComboMode) {
      return {
        total: filteredRobberyCombos.length,
        baselineTotal: filteredRobberyCombos.length,
        nounSingular: "Combo Server",
        nounPlural: "Combo Servers",
      };
    }

    if (robberiesDisplayMode === "grouped" && !isMapView) {
      return {
        total: groupedRobberies.length,
        baselineTotal: baselineStats.groupedTotal,
        nounSingular: "Server",
        nounPlural: "Servers",
      };
    }

    let open = 0;
    let inProgress = 0;
    for (const r of filteredRobberies) {
      if (r.status === 1) open++;
      else if (r.status === 2) inProgress++;
    }
    return {
      total: filteredRobberies.length,
      statusCounts: { open, inProgress },
      baselineTotal: baselineStats.total,
      nounSingular: "Robbery",
      nounPlural: "Robberies",
    };
  }, [
    baselineStats,
    filteredRobberies,
    filteredRobberyCombos.length,
    groupedRobberies.length,
    isMapView,
    isPowerComboMode,
    robberiesDisplayMode,
  ]);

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
      return () => {
        if (resetTimer) clearTimeout(resetTimer);
      };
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

  let banTimeLeft: {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
  } | null = null;
  if (banCountdownSeconds !== null) {
    const t = Math.max(0, banCountdownSeconds);
    banTimeLeft = {
      days: Math.floor(t / 86400),
      hours: Math.floor((t % 86400) / 3600),
      minutes: Math.floor((t % 3600) / 60),
      seconds: t % 60,
    };
  }

  useEffect(() => {
    if (isBanned && banCountdownSeconds === 0) {
      if (banReconnectTriggeredRef.current) return;
      banReconnectTriggeredRef.current = true;
      const beginCheck = setTimeout(() => {
        setIsCheckingBanStatus(true);
      }, 0);
      void handleBanStatusCheck().finally(() => {
        setTimeout(() => {
          setIsCheckingBanStatus(false);
        }, 0);
      });
      return () => clearTimeout(beginCheck);
    }
    if (!isBanned) {
      banReconnectTriggeredRef.current = false;
    }
  }, [isBanned, banCountdownSeconds, handleBanStatusCheck]);

  if (isBanned) {
    return (
      <main className="text-primary-text min-h-screen">
        <div className="container mx-auto flex min-h-screen items-center justify-center px-4 py-8">
          <div className="border-border-card bg-secondary-bg w-full max-w-2xl rounded-lg border p-6 text-center shadow-sm">
            <h2 className="text-primary-text text-2xl font-semibold">
              You have been temporarily banned
            </h2>
            <p className="text-secondary-text mx-auto mt-3 max-w-xl text-base leading-relaxed">
              Your access to the robbery tracker was suspended due to abusive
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
              <Button onClick={handleManualReconnect}>Reconnect Here</Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const hasActiveRobberyFilters =
    selectedRobberyTypes.length > 0 ||
    serverSize !== "all" ||
    selectedCountryCodes.length > 0;

  const isLocationFilterUnavailable =
    !isLoadingServerRegionStats &&
    (isServerRegionStatsError || countryOptions.length === 0);

  const locationLabel = isLoadingServerRegionStats
    ? "Loading Locations..."
    : selectedCountryCodes.length === 0
      ? isLocationFilterUnavailable
        ? "Locations Unavailable"
        : "All Locations"
      : selectedCountryCodes.length === 1
        ? (countryOptions.find(
            (option) => option.countryCode === selectedCountryCodes[0],
          )?.label ?? selectedCountryCodes[0])
        : `${selectedCountryCodes.length} Locations Selected`;

  const MAX_VISIBLE_COUNTRY_LABELS = 3;
  const selectedCountryLabels = countryOptions
    .filter((option) => countryCodeSet.has(option.countryCode))
    .map((option) => option.label);
  const visibleCountryLabels = selectedCountryLabels.slice(
    0,
    MAX_VISIBLE_COUNTRY_LABELS,
  );
  const hiddenCountryLabelCount =
    selectedCountryLabels.length - visibleCountryLabels.length;

  const activeFilterCount =
    (isPowerComboMode
      ? activeComboPresetIds.length
      : selectedRobberyTypes.length) +
    (isMapView ? selectedAirdropColors.length : 0);

  const selectedTypeSetForRender = new Set(selectedRobberyTypes);

  const toFilterRow = (type: { marker_name: string; name: string }) => ({
    key: type.marker_name,
    label: type.name,
    count: robberyTypeCounts.get(type.marker_name) ?? 0,
    selected: selectedTypeSetForRender.has(type.marker_name),
    icon: <RobberyMarkerDisc markerName={type.marker_name} name={type.name} />,
    hyperchrome: hyperchromeByMarker.get(type.marker_name),
    onToggle: () => {
      if (robberyFilterMode === "all") {
        setRobberyFilterMode("any");
        setSelectedComboPresetIds([]);
      }
      setSelectedRobberyTypes((prev) =>
        prev.includes(type.marker_name)
          ? prev.filter((t) => t !== type.marker_name)
          : [...prev, type.marker_name],
      );
    },
  });

  const filterGroups: RobberyFilterGroup[] = [
    {
      label: "Places",
      rows: robberyTypes
        .filter(({ marker_name }) => !(marker_name in MOVING_ROBBERIES))
        .map(toFilterRow),
    },
    {
      label: "On the move",
      rows: robberyTypes
        .filter(({ marker_name }) => marker_name in MOVING_ROBBERIES)
        .map(toFilterRow),
    },
    {
      label: "Both open in one server",
      rows: ROBBERY_COMBO_PRESETS.map((preset) => ({
        key: preset.id,
        label: preset.label,
        count: comboPresetCounts.get(preset.id) ?? 0,
        selected:
          robberyFilterMode === "all" &&
          activeComboPresetIds.includes(preset.id),
        icon: null,
        onToggle: () => {
          if (
            robberyFilterMode === "all" &&
            selectedComboPresetIds.length === 1 &&
            selectedComboPresetIds.includes(preset.id)
          ) {
            setRobberyFilterMode("any");
            setSelectedComboPresetIds([]);
            return;
          }

          setRobberyFilterMode("all");
          setSelectedRobberyTypes([]);
          setSelectedComboPresetIds((prev) =>
            prev.includes(preset.id)
              ? prev.filter((id) => id !== preset.id)
              : [...prev, preset.id],
          );
        },
      })),
    },
  ];
  if (isMapView) {
    filterGroups.push({
      label: "Airdrops",
      rows: AIRDROP_FILTERS.map(({ color, label }) => ({
        key: color,
        label,
        count: mapAirdrops.filter((airdrop) => airdrop.color === color).length,
        selected: selectedAirdropColors.includes(color),
        icon: <AirdropDisc color={AIRDROP_COLORS[color]} />,
        onToggle: () =>
          setSelectedAirdropColors((prev) =>
            prev.includes(color)
              ? prev.filter((c) => c !== color)
              : [...prev, color],
          ),
      })),
    });
  }

  const filters = (
    <div className="flex flex-col gap-4">
      <HyperchromePresets
        selectedTypes={
          isPowerComboMode
            ? ROBBERY_COMBO_PRESETS.filter((preset) =>
                activeComboPresetIds.includes(preset.id),
              ).flatMap((preset) => [...preset.types])
            : selectedRobberyTypes
        }
        typeCounts={robberyTypeCounts}
        onChange={(types) => {
          setRobberyFilterMode("any");
          setSelectedComboPresetIds([]);
          setSelectedRobberyTypes(types);
        }}
      />
      <RobberyFilterList
        groups={filterGroups}
        activeCount={activeFilterCount}
        onClear={() => {
          setSelectedRobberyTypes([]);
          setSelectedComboPresetIds([]);
          setSelectedAirdropColors([]);
          setRobberyFilterMode("any");
        }}
      />
    </div>
  );

  return (
    <>
      <NitroRailAd
        adIdSmall="np-rail-left-robberies"
        adIdWide="np-rail-left-robberies-wide"
        wideSizes={ROBBERIES_RAIL_WIDE_SIZES}
      />
      <NitroRailAd
        adIdSmall="np-rail-right-robberies"
        adIdWide="np-rail-right-robberies-wide"
        side="right"
        wideSizes={ROBBERIES_RAIL_WIDE_SIZES}
      />
      <main className="text-primary-text min-h-screen">
        <div className="container mx-auto mb-8 px-4">
          <Breadcrumb />

          <div className="mb-4 flex flex-col gap-5 xl:flex-row xl:items-start">
            <div className="min-w-0 flex-1">
              <TrackerSwitcher className="mb-5" />
              <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h1 className="page-heading">
                    {isAirdrops ? "Airdrop Tracker" : "Robbery Tracker"}
                  </h1>
                  <p className="text-secondary-text flex flex-wrap items-center gap-x-3 text-sm tabular-nums">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 font-semibold",
                        isConnected && !hasLostMapAirdrops
                          ? "text-status-success"
                          : isConnected || isIdle
                            ? "text-status-warning"
                            : "text-status-error",
                      )}
                    >
                      <Icon icon="fluent:live-24-filled" className="size-4" />
                      {hasLostMapAirdrops
                        ? "Partly live"
                        : isConnected
                          ? "Live"
                          : isIdle
                            ? "Idle"
                            : "Offline"}
                    </span>
                    {!isAirdrops && (
                      <span>
                        {hasActiveRobberyFilters
                          ? `${robberyStats.total.toLocaleString()} of ${robberyStats.baselineTotal.toLocaleString()}`
                          : robberyStats.total.toLocaleString()}{" "}
                        {(robberyStats.baselineTotal === 1
                          ? robberyStats.nounSingular
                          : robberyStats.nounPlural
                        ).toLowerCase()}
                      </span>
                    )}
                    {!isAirdrops && robberyStats.statusCounts && (
                      <span>
                        {robberyStats.statusCounts.open.toLocaleString()} open,{" "}
                        {robberyStats.statusCounts.inProgress.toLocaleString()}{" "}
                        in progress
                      </span>
                    )}
                  </p>
                </div>
                {user && (
                  <RecentJoins
                    key={user.id}
                    trackerType="robbery"
                    recentJoin={recentJoin}
                    compact
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isAirdrops && (
                  <Tabs
                    radio
                    value={robberiesView}
                    onValueChange={(value) => {
                      setRobberiesView(value as RobberiesView);
                      storeRobberiesView(value as RobberiesView);
                    }}
                    className="w-full sm:w-40"
                  >
                    <TabsList
                      fullWidth
                      data-variant="filled"
                      aria-label="Robbery view"
                      className="h-10"
                    >
                      <TabsTrigger
                        value="map"
                        fullWidth
                        className={SEGMENT_CLASS}
                      >
                        Map
                      </TabsTrigger>
                      <TabsTrigger
                        value="list"
                        fullWidth
                        className={SEGMENT_CLASS}
                      >
                        List
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                )}
                <Tabs
                  radio
                  value={serverSize}
                  onValueChange={(value) => setServerSize(value as ServerSize)}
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
                    <TabsTrigger
                      value="small"
                      fullWidth
                      className="h-full px-2"
                    >
                      0-8 Players
                    </TabsTrigger>
                    <TabsTrigger value="big" fullWidth className="h-full px-2">
                      9+ Players
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
                {!isAirdrops && (
                  <div className="min-w-0 flex-1 sm:w-48 sm:flex-none">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          disabled={
                            isLoadingServerRegionStats ||
                            (isLocationFilterUnavailable &&
                              selectedCountryCodes.length === 0)
                          }
                          className="border-border-card bg-secondary-bg text-primary-text focus:border-button-info focus:ring-button-info/50 hover:border-border-focus disabled:hover:border-border-card flex h-10 w-full items-center justify-between rounded-lg border px-3 text-sm transition-all focus:ring-1 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                          aria-label="Filter by server location"
                        >
                          <span className="truncate">{locationLabel}</span>
                          <Icon
                            icon="heroicons:chevron-down"
                            className="text-secondary-text h-5 w-5"
                          />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="start"
                        className="border-border-card bg-secondary-bg text-primary-text max-h-80 w-(--radix-popper-anchor-width) min-w-(--radix-popper-anchor-width) scrollbar-thin overflow-x-hidden overflow-y-auto rounded-xl border p-1 shadow-lg"
                      >
                        {countryOptions.length === 0 ? (
                          <div className="text-secondary-text px-3 py-2 text-sm">
                            {isLoadingServerRegionStats
                              ? "Loading locations..."
                              : "Location data unavailable"}
                          </div>
                        ) : (
                          <>
                            <DropdownMenuCheckboxItem
                              disabled={!nearestCountryCode}
                              checked={usesNearestLocation}
                              onSelect={(e) => e.preventDefault()}
                              onCheckedChange={toggleNearestLocation}
                              className="focus:bg-quaternary-bg focus:text-primary-text cursor-pointer rounded-lg py-2 pr-8 pl-3 text-sm"
                            >
                              Nearest to me
                            </DropdownMenuCheckboxItem>
                            <DropdownMenuCheckboxItem
                              checked={selectedCountryCodes.length === 0}
                              onSelect={(e) => e.preventDefault()}
                              onCheckedChange={() => chooseCountries([])}
                              className="focus:bg-quaternary-bg focus:text-primary-text cursor-pointer rounded-lg py-2 pr-8 pl-3 text-sm"
                            >
                              All Locations
                            </DropdownMenuCheckboxItem>
                            <DropdownMenuSeparator />
                            {countryOptions.map((option) => (
                              <DropdownMenuCheckboxItem
                                key={option.countryCode}
                                checked={selectedCountryCodes.includes(
                                  option.countryCode,
                                )}
                                onSelect={(e) => e.preventDefault()}
                                onCheckedChange={(checked) => {
                                  chooseCountries(
                                    checked
                                      ? [
                                          ...selectedCountryCodes,
                                          option.countryCode,
                                        ]
                                      : selectedCountryCodes.filter(
                                          (code) => code !== option.countryCode,
                                        ),
                                  );
                                }}
                                className="focus:bg-quaternary-bg focus:text-primary-text cursor-pointer rounded-lg py-2 pr-8 pl-3 text-sm"
                              >
                                {option.label}
                              </DropdownMenuCheckboxItem>
                            ))}
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setRobberiesTimeSort(
                      timeSort === "newest" ? "oldest" : "newest",
                    )
                  }
                  className="border-border-card bg-secondary-bg text-primary-text focus:border-button-info focus:ring-button-info/50 hover:border-border-focus flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-sm transition-all focus:ring-1 focus:outline-none"
                >
                  <Icon
                    icon={
                      timeSort === "newest"
                        ? "heroicons:bars-arrow-down"
                        : "heroicons:bars-arrow-up"
                    }
                    className="text-secondary-text h-5 w-5"
                  />
                  <span className="sr-only">Sort by logged time: </span>
                  {timeSort === "newest" ? "Newest" : "Oldest"}
                </button>
                {!isAirdrops && !isMapView && !isPowerComboMode && (
                  <Tabs
                    radio
                    value={robberiesDisplayMode}
                    onValueChange={(value) =>
                      setRobberiesDisplayMode(value as RobberiesDisplayMode)
                    }
                    className="w-full sm:w-72"
                  >
                    <TabsList
                      fullWidth
                      data-variant="filled"
                      aria-label="Robbery display mode"
                      className="h-10"
                    >
                      <TabsTrigger
                        value="individual"
                        fullWidth
                        className={SEGMENT_CLASS}
                      >
                        Individual
                      </TabsTrigger>
                      <TabsTrigger
                        value="grouped"
                        fullWidth
                        className={SEGMENT_CLASS}
                      >
                        Grouped (Server)
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                )}
                {selectedCountryCodes.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-secondary-text">Location:</span>
                    <span className="text-primary-text font-medium">
                      {visibleCountryLabels.join(", ")}
                      {hiddenCountryLabelCount > 0 && (
                        <span>{` +${hiddenCountryLabelCount} other ${
                          hiddenCountryLabelCount === 1
                            ? "country"
                            : "countries"
                        }`}</span>
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>
            <NitroInlineVideoPlayer
              slotId="np-robberies-top"
              className="w-full self-center xl:self-start"
            />
          </div>

          {!isConnected && !hasData && !requiresManualReconnect && (
            <div className="flex min-h-screen flex-col items-center justify-start py-20 pt-24">
              <div className="text-center">
                <Spinner className="mx-auto mb-4 h-12 w-12" />
                <p className="text-secondary-text">
                  Connecting to {isAirdrops ? "airdrop" : "robbery"} tracker...
                </p>
                <StatusPageAction />
              </div>
            </div>
          )}

          {!isConnected &&
            hasData &&
            !isIdle &&
            (!isConnecting || error) &&
            !requiresManualReconnect && (
              <div className="border-border-card bg-secondary-bg mb-4 rounded-lg border p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <div>
                    <span className="text-primary-text text-base font-bold">
                      Connection Lost
                    </span>
                    <p className="text-secondary-text mt-1 text-sm">
                      Showing last known data. Connection will resume
                      automatically.
                    </p>
                    <StatusPageAction className="items-start" />
                  </div>
                </div>
              </div>
            )}

          {hasLostMapAirdrops && (
            <div className="border-border-card bg-secondary-bg mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4 shadow-sm">
              <div>
                <span className="text-primary-text text-base font-bold">
                  Airdrops Disconnected
                </span>
                <p className="text-secondary-text mt-1 text-sm">
                  Airdrops on the map may be missing or out of date. Robberies
                  are still live.
                </p>
              </div>
              <Button onClick={airdropTracker.reconnect}>
                Reconnect Airdrops
              </Button>
            </div>
          )}

          {isAirdrops ? (
            (hasData || isConnected) && (
              <AirdropList
                airdrops={airdrops}
                serverSize={serverSize}
                timeSort={timeSort}
                serverRegions={serverRegionsByJobId}
                joinHistory={joinHistory}
                onJoin={handleJoin}
              />
            )
          ) : hasData ? (
            <>
              {isMapView ? (
                <RobberyMap
                  robberies={mapRobberies}
                  airdrops={visibleMapAirdrops}
                  selectedTypes={selectedRobberyTypes}
                  filters={filters}
                  renderRobbery={renderRobberyCard}
                  renderAirdrop={(airdrop) => (
                    <AirdropCard
                      airdrop={airdrop}
                      joinedUsers={
                        joinHistory[airdrop.server?.job_id ?? ""] ??
                        EMPTY_JOINED_USERS
                      }
                      onJoin={handleJoin}
                      regionData={
                        mergedServerRegionsByJobId[airdrop.server?.job_id ?? ""]
                      }
                      useExternalRegionData
                      onMap
                    />
                  )}
                />
              ) : (
                <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
                  <aside
                    className={cn(
                      "border-border-card lg:bg-secondary-bg min-w-0 scrollbar-thin lg:sticky lg:top-[calc(var(--header-height)+1rem)] lg:self-start lg:overflow-y-auto lg:rounded-xl lg:border lg:p-3",
                      WORKSPACE_CLASS,
                    )}
                  >
                    {filters}
                  </aside>
                  <div className="min-w-0">
                    {isPowerComboMode ? (
                      visibleCombos.length > 0 ? (
                        <RobberyGrid
                          items={visibleCombos}
                          getKey={getComboKey}
                          isUpdating={visibleCombos !== filteredRobberyCombos}
                          renderItem={(combo) => (
                            <RobberyComboCard
                              comboId={combo.comboId}
                              serverId={combo.serverId}
                              robberies={combo.robberies}
                              comboLabel={combo.comboLabel}
                              joinedUsers={
                                joinHistory[combo.serverId] ??
                                EMPTY_JOINED_USERS
                              }
                              onJoin={handleJoin}
                              regionData={
                                mergedServerRegionsByJobId[combo.serverId]
                              }
                              useExternalRegionData
                            />
                          )}
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-start py-24 text-center">
                          <Icon
                            icon="heroicons:magnifying-glass"
                            className="text-tertiary-text mb-4 h-12 w-12"
                          />
                          <h3 className="text-primary-text text-lg font-medium">
                            No combo servers found
                          </h3>
                          <p className="text-secondary-text">
                            Try changing selected robberies or server size
                            filters
                          </p>
                        </div>
                      )
                    ) : robberiesDisplayMode === "grouped" ? (
                      visibleGroups.length > 0 ? (
                        <RobberyGrid
                          items={visibleGroups}
                          getKey={getGroupKey}
                          isUpdating={visibleGroups !== groupedRobberies}
                          renderItem={(group) => (
                            <RobberyServerGroupCard
                              serverId={group.jobId}
                              robberies={group.robberies}
                              joinedUsers={
                                joinHistory[group.jobId] ?? EMPTY_JOINED_USERS
                              }
                              onJoin={handleJoin}
                              regionData={
                                mergedServerRegionsByJobId[group.jobId]
                              }
                              useExternalRegionData
                            />
                          )}
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-start py-24 text-center">
                          <Icon
                            icon="heroicons:magnifying-glass"
                            className="text-tertiary-text mb-4 h-12 w-12"
                          />
                          <h3 className="text-primary-text text-lg font-medium">
                            No servers found
                          </h3>
                          <p className="text-secondary-text">
                            Try changing your filters
                          </p>
                        </div>
                      )
                    ) : visibleRobberies.length > 0 ? (
                      <RobberyGrid
                        items={visibleRobberies}
                        getKey={getRobberyKey}
                        isUpdating={visibleRobberies !== filteredRobberies}
                        renderItem={renderRobberyCard}
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-start py-24 text-center">
                        {hasActiveRobberyFilters ? (
                          <Icon
                            icon="heroicons:magnifying-glass"
                            className="text-tertiary-text mb-4 h-12 w-12"
                          />
                        ) : (
                          <div className="border-status-neutral/30 bg-status-neutral/20 mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full border">
                            <Icon
                              icon="heroicons:signal-slash"
                              className="text-secondary-text h-7 w-7"
                            />
                          </div>
                        )}
                        <h3 className="text-primary-text text-lg font-medium">
                          {hasActiveRobberyFilters
                            ? "No robberies found"
                            : "No robberies tracked in the last 30 seconds"}
                        </h3>
                        {hasActiveRobberyFilters && (
                          <p className="text-secondary-text">
                            {selectedRobberyTypes.length > 0
                              ? `No robberies logged yet for the selected type${selectedRobberyTypes.length > 1 ? "s" : ""}`
                              : "No robberies found for your current filters"}
                          </p>
                        )}
                        <StatusPageAction />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            isConnected &&
            !error && (
              <div className="flex min-h-screen flex-col items-center justify-start py-20 pt-24">
                <div className="text-center">
                  <RobberiesInitialEmptyState />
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
            {!isAirdrops && <TotalRobberiesLoggedPolling />}
          </div>
        </div>
      </main>
    </>
  );
}

export default function RobberyTrackerPage() {
  return (
    <RobberyTrackerAuthWrapper redirectOnFail={false} requireAuth>
      <RobberyTrackerContent />
    </RobberyTrackerAuthWrapper>
  );
}
