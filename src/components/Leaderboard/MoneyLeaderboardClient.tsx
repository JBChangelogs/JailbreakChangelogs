"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { IMAGE_PLACEHOLDER } from "@/utils/ui/imagePlaceholder";
import { useDebounce } from "@/hooks/useDebounce";
import { useOptimizedRealTimeRelativeDate } from "@/hooks/useSharedTimer";
import { useQuery } from "@tanstack/react-query";
import {
  fetchMoneyLeaderboard,
  fetchMoneyLeaderboardCount,
  fetchRobloxUsersBatchLeaderboard,
  requestUserMoneyHistory,
  fetchUserMoneyRank,
  type MoneyLeaderboardEntry,
} from "@/utils/api/api";
import { Icon } from "@/components/ui/IconWrapper";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { DefaultAvatar } from "@/utils/ui/avatar";
import { LiveRelativeDate } from "@/components/ui/LiveRelativeDate";
import MetricHistoryChart, {
  toSeries,
} from "@/components/charts/MetricHistoryChart";
import { formatValue } from "@/components/charts/chartParts";
import { RANGES } from "@/components/Inventory/InventoryHistoryChart";
import CountUpNumber from "@/components/Home/CountUpNumber";

type UserData = Record<string, { displayName?: string; name?: string }>;

const EMPTY_LEADERBOARD: MoneyLeaderboardEntry[] = [];
const PAGE_SIZE = 100;
const COLUMNS =
  "grid grid-cols-[2.25rem_minmax(0,1fr)_auto_1rem] items-center gap-x-2 sm:grid-cols-[3rem_minmax(0,1fr)_auto_4.5rem_1.25rem] sm:gap-x-4";

function LeaderboardAvatar({
  avatarUrl,
  displayName,
}: {
  avatarUrl: string;
  displayName: string;
}) {
  const [avatarError, setAvatarError] = useState(false);
  if (avatarError) {
    return <DefaultAvatar name={displayName} />;
  }
  return (
    <Image
      placeholder={IMAGE_PLACEHOLDER}
      src={avatarUrl}
      alt=""
      width={40}
      height={40}
      className="h-full w-full object-cover"
      onError={() => setAvatarError(true)}
    />
  );
}

function ChangeChip({
  earned,
  percent,
  rankChange,
  comparisonLabel = "since last scan",
}: {
  earned: number | null;
  percent: number | null;
  rankChange: number | null;
  comparisonLabel?: string;
}) {
  if (earned === null) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="text-secondary-text text-xs font-medium sm:justify-self-start">
            New
            <span className="sr-only">, first scan</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>First scan, nothing to compare yet</TooltipContent>
      </Tooltip>
    );
  }
  const sign = earned > 0 ? "+" : earned < 0 ? "−" : "";
  const color =
    earned > 0
      ? "text-button-success"
      : earned < 0
        ? "text-button-danger"
        : "text-secondary-text";
  const label =
    percent === null
      ? `${sign}${formatValue(Math.abs(earned))}`
      : earned !== 0 && Math.abs(percent) < 0.01
        ? "<0.01%"
        : `${sign}${Number(Math.abs(percent).toFixed(2))}%`;
  const places = Math.abs(rankChange ?? 0);
  const moved = places
    ? `${rankChange! > 0 ? "Up" : "Down"} ${places} ${places === 1 ? "place" : "places"}, `
    : "";
  const full =
    earned === 0
      ? `${moved}no change ${comparisonLabel}`
      : `${moved}${sign}$${Math.abs(earned).toLocaleString()} ${comparisonLabel}`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={`text-xs font-medium tabular-nums sm:justify-self-start ${color}`}
        >
          {label}
          <span className="sr-only">, {full}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent className="tabular-nums">{full}</TooltipContent>
    </Tooltip>
  );
}

function MoneyHistoryPanel({ userId }: { userId: string }) {
  const {
    data = [],
    isPending,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["moneyHistory", userId],
    queryFn: () => requestUserMoneyHistory(userId),
    staleTime: 60_000,
    retry: 1,
  });

  return (
    <div className="border-border-card border-t px-4 py-4 sm:px-6">
      {isPending && !isError ? (
        <div className="bg-quaternary-bg/50 h-[25rem] animate-pulse rounded-lg" />
      ) : isError ? (
        <div className="py-6 text-center" role="alert">
          <p className="text-secondary-text mb-3 text-sm">
            Couldn&apos;t load this player&apos;s money history.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="border-border-card bg-tertiary-bg text-primary-text hover:border-border-focus cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-default disabled:opacity-60"
          >
            {isFetching ? "Retrying…" : "Try again"}
          </button>
        </div>
      ) : (
        <MetricHistoryChart
          title="Money history"
          caption="Updates each time this player's inventory is scanned."
          compact
          ranges={RANGES}
          metrics={[
            {
              key: "money",
              label: "Money",
              color: "var(--color-chart-2)",
              format: formatValue,
              series: toSeries(
                data.map((d) => ({ t: d.updated_at * 1000, v: d.money })),
              ),
            },
          ].filter((m) => m.series.length > 0)}
          emptyState={
            <p className="text-secondary-text py-6 text-center text-sm">
              No money history for this player yet.
            </p>
          }
        />
      )}
      <Link
        href={`/inventories/${userId}`}
        prefetch={false}
        className="text-link mt-3 inline-flex items-center gap-1 text-sm font-medium hover:underline"
      >
        View inventory
        <Icon icon="heroicons:arrow-up-right" className="h-4 w-4" />
      </Link>
    </div>
  );
}

function LeaderboardRow({
  user,
  userData,
}: {
  user: MoneyLeaderboardEntry;
  userData?: { displayName?: string; name?: string };
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const displayName =
    userData?.displayName || userData?.name || `User ${user.user_id}`;
  const username = userData?.name || user.user_id;
  const rank = user.rank;
  const panelId = `money-history-${user.user_id}`;

  return (
    <li className="border-border-card border-b last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen(!open);
          setLoaded(true);
        }}
        className={`${COLUMNS} group hover:bg-tertiary-bg focus-visible:outline-border-focus w-full cursor-pointer px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 sm:px-6 ${open ? "bg-tertiary-bg" : ""}`}
      >
        <span className="flex flex-col items-center justify-self-start">
          <span
            className={`flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-sm font-semibold tabular-nums ${
              rank === 1
                ? "bg-amber-400/15 text-amber-400"
                : rank === 2
                  ? "bg-slate-300/15 text-slate-300"
                  : rank === 3
                    ? "bg-orange-400/15 text-orange-400"
                    : "text-secondary-text"
            }`}
          >
            <span className="sr-only">Rank </span>
            {rank}
          </span>
          {!!user.rank_change && (
            <span
              className={`text-[11px] leading-none font-semibold tabular-nums ${user.rank_change > 0 ? "text-button-success" : "text-button-danger"}`}
            >
              <span aria-hidden="true">
                {user.rank_change > 0 ? "+" : "−"}
                {Math.abs(user.rank_change)}
              </span>
              <span className="sr-only">
                , {user.rank_change > 0 ? "up" : "down"}{" "}
                {Math.abs(user.rank_change)}
              </span>
            </span>
          )}
        </span>

        <span className="flex min-w-0 items-center gap-3">
          <span className="bg-quaternary-bg hidden h-10 w-10 shrink-0 overflow-hidden rounded-full min-[400px]:block">
            <LeaderboardAvatar
              avatarUrl={`${process.env.NEXT_PUBLIC_INVENTORY_API_URL}/v2/users/${user.user_id}/avatar-headshot`}
              displayName={displayName}
            />
          </span>
          <span className="min-w-0">
            <span className="text-primary-text block truncate text-sm font-semibold">
              {displayName}
            </span>
            <span className="text-secondary-text block truncate text-xs">
              @{username}
              {user.last_scanned !== null && (
                <span className="hidden md:inline">
                  , scanned <LiveRelativeDate timestamp={user.last_scanned} />
                </span>
              )}
            </span>
          </span>
        </span>

        <span className="flex flex-col items-end sm:contents">
          <span className="text-primary-text text-right text-sm font-semibold tabular-nums sm:text-base">
            ${user.money.toLocaleString()}
          </span>
          <ChangeChip
            earned={user.earned}
            percent={user.earned_percent}
            rankChange={user.rank_change}
          />
        </span>

        <Icon
          icon="heroicons:chevron-down"
          className={`text-secondary-text group-hover:text-primary-text h-4 w-4 transition-transform duration-300 motion-reduce:transition-none sm:h-5 sm:w-5 ${open ? "rotate-180" : ""}`}
        />
      </button>

      <div
        id={panelId}
        inert={!open}
        className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
      >
        <div className="min-h-0 overflow-hidden">
          {loaded && <MoneyHistoryPanel userId={user.user_id} />}
        </div>
      </div>
    </li>
  );
}

export default function MoneyLeaderboardClient() {
  "use memo";
  const {
    data: leaderboard = EMPTY_LEADERBOARD,
    isPending,
    isError,
    isFetching,
    dataUpdatedAt,
  } = useQuery({
    queryKey: ["moneyLeaderboard"],
    queryFn: fetchMoneyLeaderboard,
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
  });
  const lastUpdated = useOptimizedRealTimeRelativeDate(
    dataUpdatedAt,
    "money-leaderboard-updated",
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const { data: playerCount } = useQuery({
    queryKey: ["moneyLeaderboardCount"],
    queryFn: fetchMoneyLeaderboardCount,
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
  });
  const totalPlayers = playerCount ?? leaderboard.length;
  const totalCash = leaderboard.reduce((total, user) => total + user.money, 0);
  const [cashSnapshot, setCashSnapshot] = useState<{
    updatedAt: number;
    total: number;
    previousTotal: number | null;
  } | null>(null);
  if (
    !isPending &&
    !isError &&
    dataUpdatedAt > 0 &&
    cashSnapshot?.updatedAt !== dataUpdatedAt
  ) {
    setCashSnapshot({
      updatedAt: dataUpdatedAt,
      total: totalCash,
      previousTotal: cashSnapshot?.total ?? null,
    });
  }
  const cashChange =
    cashSnapshot?.previousTotal == null
      ? null
      : cashSnapshot.total - cashSnapshot.previousTotal;
  const cashRef = useRef<HTMLSpanElement>(null);
  // Each refresh: fade the indicator in; flash the total green/red if it moved.
  useEffect(() => {
    const el = cashRef.current;
    if (!el || cashChange === null) return;
    if (cashChange) {
      const color = `var(--color-status-${cashChange > 0 ? "success" : "error"})`;
      el.animate([{ color }, { color }, {}], {
        duration: 2500,
        easing: "ease-in",
        fill: "forwards",
      });
    }
    el.querySelector("[data-cash-arrow]")?.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      { duration: 400, easing: "ease-out" },
    );
  }, [cashSnapshot?.updatedAt, cashChange]);

  const userIds = leaderboard.map((user) => user.user_id);

  const { data: userDataMap = {}, isSuccess: userDataReady } = useQuery({
    queryKey: ["moneyLeaderboardUserData", [...userIds].sort()],
    queryFn: async () => {
      const BATCH_SIZE = 500;
      let allUserData: UserData = {};
      for (let i = 0; i < userIds.length; i += BATCH_SIZE) {
        const userData = await fetchRobloxUsersBatchLeaderboard(
          userIds.slice(i, i + BATCH_SIZE),
        );
        if (userData && typeof userData === "object") {
          allUserData = { ...allUserData, ...(userData as UserData) };
        }
      }
      return allUserData;
    },
    enabled: userIds.length > 0,
  });

  const lookupTerm = debouncedSearchTerm.trim().replace(/^@/, "");
  const filteredLeaderboard = (() => {
    const query = lookupTerm.toLowerCase();
    if (!query) return leaderboard;
    return leaderboard.filter((user) => {
      const userData = userDataMap[user.user_id];
      return (
        (userData?.displayName || "").toLowerCase().includes(query) ||
        (userData?.name || "").toLowerCase().includes(query) ||
        user.user_id.includes(query)
      );
    });
  })();

  const exactInBoard = leaderboard.some(
    (user) =>
      user.user_id === lookupTerm ||
      userDataMap[user.user_id]?.name?.toLowerCase() ===
        lookupTerm.toLowerCase(),
  );
  const lookup = useQuery({
    queryKey: ["moneyRank", lookupTerm.toLowerCase()],
    queryFn: async () => {
      const entry = await fetchUserMoneyRank(lookupTerm);
      if (!entry) return null;
      const userData = (await fetchRobloxUsersBatchLeaderboard([
        entry.user_id,
      ])) as UserData | null;
      return { entry, userData: userData?.[entry.user_id] };
    },
    enabled:
      /^[A-Za-z0-9_]{3,20}$/.test(lookupTerm) &&
      !isPending &&
      userDataReady &&
      !exactInBoard,
    staleTime: 60_000,
    retry: false,
  });
  const exactResult =
    lookup.data &&
    !filteredLeaderboard.some(
      (user) => user.user_id === lookup.data?.entry.user_id,
    )
      ? lookup.data
      : null;

  const hasMore = filteredLeaderboard.length > visible;
  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || !hasMore || typeof IntersectionObserver === "undefined")
      return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible((v) => v + PAGE_SIZE);
      },
      { rootMargin: "400px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, visible, isPending]);

  if (isPending) {
    return (
      <div className="border-border-card bg-secondary-bg mt-6 space-y-3 rounded-xl border p-4 sm:p-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="bg-quaternary-bg/70 h-12 animate-pulse rounded-md"
          />
        ))}
      </div>
    );
  }

  if (!isError && leaderboard.length === 0) {
    return (
      <div className="border-border-card bg-secondary-bg mt-6 rounded-xl border p-6 text-center">
        <h2 className="text-primary-text mb-2 text-lg font-semibold">
          No ranked players yet
        </h2>
        <p className="text-secondary-text">
          Players show up here after their inventory is scanned.
        </p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="border-border-card bg-secondary-bg mt-6 rounded-xl border p-6 text-center">
        <Icon
          icon="heroicons:exclamation-triangle"
          className="text-status-error mx-auto mb-3 h-8 w-8"
        />
        <h2 className="text-primary-text mb-2 text-lg font-semibold">
          Couldn&apos;t load the leaderboard
        </h2>
        <p className="text-secondary-text">Refresh the page to try again.</p>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative sm:w-96">
          <input
            type="search"
            placeholder="Search by username or ID"
            aria-label="Search players by username or ID"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setVisible(PAGE_SIZE);
            }}
            className="border-border-card bg-secondary-bg text-primary-text placeholder-secondary-text hover:border-border-focus focus:border-button-info w-full rounded-lg border px-4 py-2 pr-10 pl-10 transition-colors focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          <Icon
            icon="heroicons:magnifying-glass"
            className="text-secondary-text absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                setVisible(PAGE_SIZE);
              }}
              className="text-secondary-text hover:text-primary-text absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 cursor-pointer"
              aria-label="Clear search"
            >
              <Icon icon="heroicons:x-mark" />
            </button>
          )}
        </div>
        <div className="text-secondary-text text-sm tabular-nums">
          <dl className="flex flex-wrap items-baseline gap-x-2">
            <dt>{`Top ${leaderboard.length.toLocaleString()} total cash:`}</dt>
            <dd className="text-primary-text flex items-baseline gap-2 font-semibold">
              <span ref={cashRef} className="inline-flex items-baseline">
                $<CountUpNumber value={totalCash} />
                {cashChange !== null && (
                  <span
                    data-cash-arrow
                    className={`ml-0.5 text-xs ${cashChange > 0 ? "text-status-success" : cashChange < 0 ? "text-status-error" : "text-secondary-text"}`}
                  >
                    <span aria-hidden>
                      {cashChange > 0 ? "▲" : cashChange < 0 ? "▼" : "–"}
                    </span>
                    <span className="sr-only">
                      {cashChange > 0
                        ? "up"
                        : cashChange < 0
                          ? "down"
                          : "no change"}{" "}
                      since previous refresh
                    </span>
                  </span>
                )}
              </span>
            </dd>
          </dl>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <p>
              {exactResult && filteredLeaderboard.length === 0
                ? `Rank ${exactResult.entry.rank.toLocaleString()} of ${totalPlayers.toLocaleString()}`
                : searchTerm
                  ? `${filteredLeaderboard.length.toLocaleString()} in the top ${leaderboard.length.toLocaleString()}`
                  : `${totalPlayers.toLocaleString()} players`}
            </p>
            <p className="text-tertiary-text flex items-baseline gap-x-2">
              {(isFetching || lastUpdated) && <span aria-hidden="true">·</span>}
              <span className="grid">
                <span
                  aria-hidden="true"
                  className="invisible col-start-1 row-start-1"
                >
                  Updated 59 seconds ago
                </span>
                <span className="col-start-1 row-start-1">
                  {isFetching
                    ? "Updating…"
                    : lastUpdated
                      ? `Updated ${lastUpdated}`
                      : ""}
                </span>
              </span>
            </p>
          </div>
        </div>
      </div>

      <div className="border-border-card bg-secondary-bg overflow-hidden rounded-xl border">
        <div
          className={`${COLUMNS} border-border-card text-secondary-text hidden border-b px-6 py-2.5 text-xs font-medium sm:grid`}
          aria-hidden="true"
        >
          <span>Rank</span>
          <span>Player</span>
          <span className="text-right">Cash</span>
          <span>Change</span>
          <span />
        </div>

        {exactResult && (
          <>
            <p className="text-secondary-text border-border-card border-b px-6 py-2.5 text-xs">
              {exactResult.entry.rank > leaderboard.length
                ? `Exact match, outside the top ${leaderboard.length.toLocaleString()}`
                : "Exact match"}
            </p>
            <ol aria-label="Exact match">
              <LeaderboardRow
                user={exactResult.entry}
                userData={exactResult.userData}
              />
            </ol>
          </>
        )}
        {filteredLeaderboard.length === 0 ? (
          !exactResult && (
            <p
              className="text-secondary-text px-6 py-10 text-center"
              aria-live="polite"
            >
              {lookup.isFetching || searchTerm !== debouncedSearchTerm
                ? `Looking up "${searchTerm}"…`
                : lookup.isError
                  ? `Couldn't look up "${searchTerm}". Try again in a moment.`
                  : lookup.data === null
                    ? `"${searchTerm}" is unranked. Players appear here after an inventory scan in the last 30 days.`
                    : `No players match "${searchTerm}". Search an exact username or ID to find their rank.`}
            </p>
          )
        ) : (
          <>
            {exactResult && (
              <p className="text-secondary-text border-border-card border-y px-6 py-2.5 text-xs">
                Other matches
              </p>
            )}
            <ol aria-label="Money leaderboard">
              {filteredLeaderboard.slice(0, visible).map((user) => (
                <LeaderboardRow
                  key={user.user_id}
                  user={user}
                  userData={userDataMap[user.user_id]}
                />
              ))}
            </ol>
          </>
        )}
      </div>

      {hasMore && <div ref={loadMoreRef} className="h-px" aria-hidden="true" />}
    </div>
  );
}
