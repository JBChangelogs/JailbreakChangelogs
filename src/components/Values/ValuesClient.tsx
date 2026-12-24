"use client";

import { VERIFICATION_REQUIRED_MESSAGE } from "@/utils/api/verificationRequired";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { useQueryStates, parseAsInteger, parseAsString } from "nuqs";

const EMPTY_FAVORITES: number[] = [];
const EMPTY_ITEMS: Item[] = [];
const FILTER_SORT_STORAGE_KEY = "valuesFilterSort";
const FILTER_SORT_PREFERENCE_KEY = "values_filter_sorts";
const VALUE_SORT_PREFERENCE_KEY = "values_value_sort";
const PAGE_SIZE = 32;
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Item, FilterSort, ValueSort, FavoriteItem } from "@/types";
import { useUserFavorites } from "@/hooks/useUserFavorites";
import { filterFavoriteItems } from "@/utils/items/favorites";
import CategoryIcons from "@/components/Items/CategoryIcons";
import {
  fetchItemsClientPage,
  ItemSearchQueryTooShortError,
  searchItemsClientPage,
  fetchLatestItem,
} from "@/utils/api/api";
import { useAuthContext, useIsAuthenticated } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { safeSessionStorage } from "@/utils/storage/safeStorage";
import { getCachedPreference } from "@/utils/preferences/realtimePreferencesCache";
import TradingGuides from "./TradingGuides";
import ValuesSearchControls from "./ValuesSearchControls";
import ValuesItemsGrid from "./ValuesItemsGrid";
import ValuesErrorBoundary from "./ValuesErrorBoundary";
import { useValueSortState } from "@/hooks/useValueSortState";
import { useValuesFilterMode } from "@/hooks/useValuesFilterMode";
import { useValuesRangePreference } from "@/hooks/useValuesRangePreference";
import {
  dropUnofferedFilters,
  getServerFilters,
  isValidFilterSort,
  keepSingleTypeFilter,
  toggleFilterSort,
} from "./valuesFilterOptions";
import NitroInlineVideoPlayer from "@/components/Ads/NitroInlineVideoPlayer";
import { useSearchTracking } from "@/hooks/useSearchTracking";
import { useItemSortGroups } from "@/hooks/useItemSortGroups";
import {
  useAdvancedFilterGroups,
  useSeasonFilterGroups,
} from "@/hooks/useAdvancedFilterGroups";
import RelatedValuePages from "./RelatedValuePages";
import LatestItemUpdate, { LatestItemUpdateSkeleton } from "./LatestItemUpdate";

const parseFilterSorts = (raw: string | null): FilterSort[] =>
  raw ? raw.split(",").filter(isValidFilterSort) : [];

const MAX_VALUE_RANGE = 50_000_000;

export default function ValuesClient() {
  const { user } = useAuthContext();
  const searchParams = useSearchParams();
  // `query` is written through nuqs but read from Next directly: once nuqs
  // flushes its queue it re-reads useSearchParams, which lags the URL and
  // briefly reports the old query (refetching the grid, wiping the input)
  const [{ page }, setSearchParams] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    query: parseAsString.withDefault(""),
  });
  const urlSearchQuery = (searchParams.get("query") ?? "").trim();
  const [pendingSearchQuery, setPendingSearchQuery] = useState<string | null>(
    null,
  );
  if (pendingSearchQuery !== null && pendingSearchQuery === urlSearchQuery) {
    setPendingSearchQuery(null);
  }
  const searchQuery = pendingSearchQuery ?? urlSearchQuery;
  const searchQueryRef = useRef(searchQuery);
  useEffect(() => {
    searchQueryRef.current = searchQuery;
  }, [searchQuery]);
  const handleSearchChange = useCallback(
    (term: string) => {
      const nextQuery = term.trim();
      if (nextQuery === searchQueryRef.current) return;
      searchQueryRef.current = nextQuery;
      setPendingSearchQuery(nextQuery);
      void setSearchParams({ query: nextQuery || null, page: null });
    },
    [setSearchParams],
  );

  const valueSortGroups = useItemSortGroups();
  const advancedFilterGroups = useAdvancedFilterGroups();
  const seasonFilterGroups = useSeasonFilterGroups();
  const valueSortOptions = useMemo(
    () => valueSortGroups.flatMap((group) => group.options),
    [valueSortGroups],
  );
  const {
    data: latestItem,
    isPending: isLatestItemPending,
    refetch: refetchLatestItem,
  } = useQuery({
    queryKey: ["latest-item"],
    queryFn: ({ signal }) => fetchLatestItem(signal),
    staleTime: 60_000,
    retry: false,
  });

  const [clearSearchTrigger, setClearSearchTrigger] = useState(0);

  const validValueSorts = useMemo(
    () => valueSortOptions.map((option) => option.value as ValueSort),
    [valueSortOptions],
  );

  const { valueSort, setValueSort } = useValueSortState({
    defaultValueSort: "cash-desc",
    storageKeys: {
      valueSort: "valuesValueSort",
    },
    validValueSorts,
    urlSync: {
      enabled: true,
      cleanupPath: "/values",
    },
    valuePreferenceKey: VALUE_SORT_PREFERENCE_KEY,
  });

  const isAuthenticated = useIsAuthenticated();
  const {
    filterMode,
    setFilterMode,
    isResolved: isFilterModeResolved,
  } = useValuesFilterMode();

  const [selectedFilterSorts, setSelectedFilterSortsState] = useState<
    FilterSort[]
  >([]);
  const didRestoreFilterSortsRef = useRef(false);

  const persistFilterSorts = useCallback((next: FilterSort[]) => {
    if (next.length > 0) {
      safeSessionStorage.setItem(FILTER_SORT_STORAGE_KEY, next.join(","));
    } else {
      safeSessionStorage.removeItem(FILTER_SORT_STORAGE_KEY);
    }
  }, []);

  const publishFilterSorts = useCallback((next: FilterSort[]) => {
    window.dispatchEvent(
      new CustomEvent("sendRealtimePreference", {
        detail: { key: FILTER_SORT_PREFERENCE_KEY, value: next },
      }),
    );
  }, []);

  useEffect(() => {
    if (didRestoreFilterSortsRef.current) return;
    didRestoreFilterSortsRef.current = true;

    const fromUrl = parseFilterSorts(searchParams.get("filterSort"));
    const cached = getCachedPreference(FILTER_SORT_PREFERENCE_KEY);
    const hasCachedFilters = Array.isArray(cached);
    const fromCache = hasCachedFilters
      ? cached.filter(
          (value): value is FilterSort =>
            typeof value === "string" && isValidFilterSort(value),
        )
      : [];
    const restored =
      fromUrl.length > 0
        ? fromUrl
        : hasCachedFilters
          ? fromCache
          : parseFilterSorts(
              safeSessionStorage.getItem(FILTER_SORT_STORAGE_KEY),
            );
    setSelectedFilterSortsState(restored);
    if (fromUrl.length > 0) {
      persistFilterSorts(fromUrl);
      publishFilterSorts(fromUrl);
    }
  }, [persistFilterSorts, publishFilterSorts, searchParams]);

  useEffect(() => {
    const applyFilters = (value: unknown) => {
      if (!Array.isArray(value)) return;
      const next = value.filter(
        (filter): filter is FilterSort =>
          typeof filter === "string" && isValidFilterSort(filter),
      );
      setSelectedFilterSortsState(next);
      persistFilterSorts(next);
    };
    const resetFilters = () => {
      setSelectedFilterSortsState([]);
      persistFilterSorts([]);
    };
    const handlePreference = (event: Event) => {
      const { key, value } = (
        event as CustomEvent<{ key: string; value?: unknown }>
      ).detail;
      if (key === FILTER_SORT_PREFERENCE_KEY) applyFilters(value);
    };
    const handlePreferences = (event: Event) => {
      const preferences = (event as CustomEvent<Record<string, unknown>>)
        .detail;
      if (FILTER_SORT_PREFERENCE_KEY in preferences) {
        applyFilters(preferences[FILTER_SORT_PREFERENCE_KEY]);
      } else {
        resetFilters();
      }
    };
    const handleDeleted = (event: Event) => {
      const { key } = (event as CustomEvent<{ key: string }>).detail;
      if (key === FILTER_SORT_PREFERENCE_KEY) resetFilters();
    };

    window.addEventListener("realtimePreference", handlePreference);
    window.addEventListener("realtimePreferences", handlePreferences);
    window.addEventListener("realtimePreferenceDeleted", handleDeleted);
    return () => {
      window.removeEventListener("realtimePreference", handlePreference);
      window.removeEventListener("realtimePreferences", handlePreferences);
      window.removeEventListener("realtimePreferenceDeleted", handleDeleted);
    };
  }, [persistFilterSorts]);

  // Once /filters loads, drop saved demand/trend/season keys it no longer offers.
  useEffect(() => {
    if (advancedFilterGroups.length === 0) return;
    setSelectedFilterSortsState((prev) => {
      const next = dropUnofferedFilters(prev, [
        ...advancedFilterGroups,
        ...seasonFilterGroups,
      ]);
      if (next.length === prev.length) return prev;
      persistFilterSorts(next);
      publishFilterSorts(next);
      return next;
    });
  }, [
    advancedFilterGroups,
    seasonFilterGroups,
    persistFilterSorts,
    publishFilterSorts,
  ]);

  const handleToggleFilterSort = useCallback(
    (value: FilterSort) => {
      if (value === "favorites" && !isAuthenticated) {
        toast.info("Please log in to view your favorites");
        return;
      }
      setSelectedFilterSortsState((prev) => {
        const next = toggleFilterSort(prev, value, filterMode);
        persistFilterSorts(next);
        publishFilterSorts(next);
        return next;
      });
    },
    [filterMode, isAuthenticated, persistFilterSorts, publishFilterSorts],
  );

  useEffect(() => {
    if (!isFilterModeResolved || filterMode !== "single") return;
    setSelectedFilterSortsState((prev) => {
      const next = keepSingleTypeFilter(prev);
      if (next.length === prev.length) return prev;
      persistFilterSorts(next);
      publishFilterSorts(next);
      return next;
    });
  }, [
    filterMode,
    isFilterModeResolved,
    persistFilterSorts,
    publishFilterSorts,
  ]);

  const handleClearFilterSorts = useCallback(
    (subset?: FilterSort[]) => {
      setSelectedFilterSortsState((prev) => {
        const next = subset ? prev.filter((v) => !subset.includes(v)) : [];
        persistFilterSorts(next);
        publishFilterSorts(next);
        return next;
      });
    },
    [persistFilterSorts, publishFilterSorts],
  );

  const queryClient = useQueryClient();
  const favoritesQuery = useUserFavorites(user?.id);
  const favorites =
    favoritesQuery.data?.map((favorite) => favorite.item.id) ?? EMPTY_FAVORITES;
  const searchSectionRef = useRef<HTMLDivElement>(null);
  const {
    rangeValue,
    setRangeValue,
    appliedMinValue,
    setAppliedMinValue,
    appliedMaxValue,
    setAppliedMaxValue,
  } = useValuesRangePreference(MAX_VALUE_RANGE, true);

  const serverFilters = useMemo(
    () => getServerFilters(selectedFilterSorts),
    [selectedFilterSorts],
  );
  const serverMinValue = appliedMinValue > 0 ? appliedMinValue : undefined;
  const serverMaxValue =
    appliedMaxValue < MAX_VALUE_RANGE ? appliedMaxValue : undefined;
  const favoritesSelected = selectedFilterSorts.includes("favorites");
  const catalogQuery = useInfiniteQuery({
    queryKey: [
      "values-items-infinite",
      page,
      searchQuery,
      valueSort,
      serverFilters,
      serverMinValue,
      serverMaxValue,
    ],
    initialPageParam: Math.max(1, page),
    queryFn: ({ pageParam, signal }) => {
      const options = {
        sort: valueSort,
        filters: serverFilters,
        minValue: serverMinValue,
        maxValue: serverMaxValue,
      };
      return searchQuery
        ? searchItemsClientPage(searchQuery, pageParam, signal, options)
        : fetchItemsClientPage(pageParam, signal, options);
    },
    getNextPageParam: (last) =>
      last.items.length > 0 && last.page < last.total_pages
        ? last.page + 1
        : undefined,
    enabled: !favoritesSelected,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: false,
  });
  const matchingFavorites = useMemo(
    () =>
      filterFavoriteItems(
        favoritesQuery.data ?? [],
        searchQuery,
        selectedFilterSorts,
        valueSort,
        serverMinValue,
        serverMaxValue,
      ),
    [
      favoritesQuery.data,
      searchQuery,
      selectedFilterSorts,
      valueSort,
      serverMinValue,
      serverMaxValue,
    ],
  );
  const favoriteKey = JSON.stringify([
    searchQuery,
    selectedFilterSorts,
    valueSort,
    serverMinValue,
    serverMaxValue,
  ]);
  const [favoriteWindow, setFavoriteWindow] = useState({
    key: favoriteKey,
    size: Math.max(1, page) * PAGE_SIZE,
  });
  const favoriteSize =
    favoriteWindow.key === favoriteKey
      ? favoriteWindow.size
      : Math.max(1, page) * PAGE_SIZE;
  const data = catalogQuery.data?.pages.at(-1);
  useSearchTracking(
    "values",
    searchQuery,
    favoritesSelected
      ? favoritesQuery.isPending || favoritesQuery.isError
        ? undefined
        : matchingFavorites.length
      : catalogQuery.isSuccess
        ? data?.total
        : undefined,
  );
  useEffect(() => {
    if (page < 1) {
      void setSearchParams({ page: null });
    } else if (
      !favoritesSelected &&
      data &&
      data.total_pages > 0 &&
      page > data.total_pages
    ) {
      void setSearchParams({ page: data.total_pages });
    }
  }, [favoritesSelected, data, page, setSearchParams]);
  const items = useMemo(
    () =>
      favoritesSelected
        ? matchingFavorites.slice(0, favoriteSize)
        : catalogQuery.data
          ? Array.from(
              new Map(
                catalogQuery.data.pages
                  .flatMap((result) => result.items)
                  .map((item) => [item.id, item]),
              ).values(),
            )
          : EMPTY_ITEMS,
    [favoritesSelected, matchingFavorites, favoriteSize, catalogQuery.data],
  );
  const hasMore = favoritesSelected
    ? favoriteSize < matchingFavorites.length
    : catalogQuery.hasNextPage;
  const isFetching = favoritesSelected
    ? favoritesQuery.isFetching
    : catalogQuery.isFetching;
  const { fetchNextPage } = catalogQuery;
  const loadMore = useCallback(() => {
    if (!hasMore || isFetching) return;
    if (favoritesSelected) {
      setFavoriteWindow({ key: favoriteKey, size: favoriteSize + PAGE_SIZE });
    } else {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [
    hasMore,
    isFetching,
    favoritesSelected,
    favoriteKey,
    favoriteSize,
    fetchNextPage,
  ]);
  const isLoading = favoritesSelected
    ? Boolean(user?.id) && favoritesQuery.isPending
    : catalogQuery.isLoading;
  const selectedQuery = favoritesSelected ? favoritesQuery : catalogQuery;
  const visibleError =
    selectedQuery.data &&
    selectedQuery.error?.message !== VERIFICATION_REQUIRED_MESSAGE
      ? null
      : selectedQuery.error;
  const refetch = favoritesSelected
    ? favoritesQuery.refetch
    : catalogQuery.refetch;

  useEffect(() => {
    const handleRealtimeValues = () => {
      void refetch();
      void refetchLatestItem();
    };
    window.addEventListener("realtimeValues", handleRealtimeValues);
    return () =>
      window.removeEventListener("realtimeValues", handleRealtimeValues);
  }, [refetch, refetchLatestItem]);

  const handleCategorySelect = (filter: FilterSort) => {
    handleToggleFilterSort(filter);

    if (searchSectionRef.current) {
      const headerOffset = 80;
      const elementPosition =
        searchSectionRef.current.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.scrollY - headerOffset;

      window.scrollTo({
        top: offsetPosition,
        behavior: "smooth",
      });
    }
  };

  const handleFavoriteChange = useCallback(
    (itemId: number, isFavorited: boolean) => {
      const item = items.find((entry) => entry.id === itemId);
      const queryKey = ["user-favorites", user?.id];
      void queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<FavoriteItem[]>(queryKey, (previous = []) => {
        const remaining = previous.filter(
          (favorite) => favorite.item.id !== itemId,
        );
        return isFavorited && item
          ? [
              ...remaining,
              {
                created_at: Date.now(),
                item,
              },
            ]
          : remaining;
      });
    },
    [items, queryClient, user?.id],
  );

  return (
    <ValuesErrorBoundary>
      <div className="mb-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <div className="flex-1">
            <div className="mb-2 flex items-center justify-between">
              <h1 className="page-heading">Roblox Jailbreak Value List</h1>
            </div>
            <p className="text-secondary-text mb-3">
              Welcome to our Roblox Jailbreak trading values database.
              We&apos;ve partnered with{" "}
              <a
                href="https://discord.com/invite/jailbreaktrading"
                target="_blank"
                rel="noopener noreferrer"
                className="text-link hover:text-link-hover transition-colors"
              >
                Trading Core
              </a>{" "}
              to bring you the most accurate and up-to-date values for all
              tradeable items in Roblox Jailbreak, from limited vehicles to rare
              cosmetics.
            </p>

            <RelatedValuePages current="values" />
            {(latestItem || isLatestItemPending) && (
              <div className="mt-3">
                {latestItem ? (
                  <LatestItemUpdate item={latestItem} />
                ) : (
                  <LatestItemUpdateSkeleton />
                )}
              </div>
            )}
          </div>

          <NitroInlineVideoPlayer
            slotId="values-header-video"
            className="w-full self-center lg:self-start"
          />
        </div>
      </div>

      <div className="mb-6">
        <CategoryIcons
          onSelect={handleCategorySelect}
          selectedFilters={selectedFilterSorts}
          onValueSort={setValueSort}
        />

        <TradingGuides
          selectedFilterSorts={selectedFilterSorts}
          onToggleFilterSort={handleToggleFilterSort}
          onScrollToSearch={() => {
            if (searchSectionRef.current) {
              const headerOffset = 80;
              const elementPosition =
                searchSectionRef.current.getBoundingClientRect().top;
              const offsetPosition =
                elementPosition + window.scrollY - headerOffset;
              window.scrollTo({
                top: offsetPosition,
                behavior: "smooth",
              });
            }
          }}
        />
      </div>

      <ValuesSearchControls
        onDebouncedSearchChange={handleSearchChange}
        initialSearchTerm={searchQuery}
        clearTrigger={clearSearchTrigger}
        selectedFilterSorts={selectedFilterSorts}
        onToggleFilterSort={handleToggleFilterSort}
        onClearFilterSorts={handleClearFilterSorts}
        filterMode={filterMode}
        onFilterModeChange={setFilterMode}
        valueSort={valueSort}
        setValueSort={setValueSort}
        valueSortGroups={valueSortGroups}
        advancedFilterGroups={advancedFilterGroups}
        seasonFilterGroups={seasonFilterGroups}
        rangeValue={rangeValue}
        setRangeValue={setRangeValue}
        setAppliedMinValue={setAppliedMinValue}
        appliedMaxValue={appliedMaxValue}
        setAppliedMaxValue={setAppliedMaxValue}
        searchSectionRef={searchSectionRef}
        maxValueRange={MAX_VALUE_RANGE}
      />

      <div className="grid grid-cols-1 gap-8">
        <div className="space-y-6">
          <ValuesItemsGrid
            items={isLoading ? EMPTY_ITEMS : items}
            isLoading={isLoading}
            searchErrorMessage={
              visibleError?.message === VERIFICATION_REQUIRED_MESSAGE ||
              visibleError instanceof ItemSearchQueryTooShortError
                ? visibleError.message
                : visibleError
                  ? "Could not load items. Please try again."
                  : null
            }
            favorites={favorites}
            onFavoriteChange={handleFavoriteChange}
            appliedMinValue={appliedMinValue}
            appliedMaxValue={appliedMaxValue}
            MAX_VALUE_RANGE={MAX_VALUE_RANGE}
            onResetValueRange={() => {
              setRangeValue([0, MAX_VALUE_RANGE]);
              setAppliedMinValue(0);
              setAppliedMaxValue(MAX_VALUE_RANGE);
            }}
            onClearAllFilters={() => {
              handleClearFilterSorts();
              setValueSort("cash-desc");
              setClearSearchTrigger((prev) => prev + 1);
              setRangeValue([0, MAX_VALUE_RANGE]);
              setAppliedMinValue(0);
              setAppliedMaxValue(MAX_VALUE_RANGE);
            }}
            onClearCategoryFilter={() => handleClearFilterSorts()}
            selectedFilterSorts={selectedFilterSorts}
            totalItemsCount={
              favoritesSelected ? matchingFavorites.length : (data?.total ?? 0)
            }
            hasMore={hasMore}
            isFetching={isFetching}
            loadMoreError={
              !favoritesSelected && catalogQuery.isFetchNextPageError
            }
            onLoadMore={loadMore}
            onRetry={() => {
              void refetch();
            }}
            pageSize={data?.size ?? PAGE_SIZE}
            valueSort={valueSort}
            debouncedSearchTerm={searchQuery}
          />
        </div>
      </div>
    </ValuesErrorBoundary>
  );
}
