"use client";

import {
  SuggestionValue,
  SuggestionValueChange,
} from "@/components/Items/TrendChips";
import { UserProfilePopover } from "@/components/Users/UserProfilePopover";
import {
  type ComponentProps,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useQueryState } from "nuqs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notFound, useParams } from "next/navigation";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import Breadcrumb from "@/components/Layout/Breadcrumb";
import { Icon } from "@/components/ui/IconWrapper";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/Spinner";
import { UserAvatar } from "@/utils/ui/avatar";
import { buildApiFetchRequest } from "@/utils/api/apiDevToken";
import {
  PUBLIC_API_URL,
  fetchItemHistoryClient,
  fetchItemsClientPage,
} from "@/utils/api/api";
import { parseBan, showBanToast } from "@/utils/api/ban";
import { canHideAdsForPremiumType } from "@/utils/auth/supporterAccess";
import { BanBanner } from "@/components/ui/BanBanner";
import { RateLimitBanner } from "@/components/ui/RateLimitBanner";
import { formatMessageDate } from "@/utils/helpers/timestamp";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  getItemImagePath,
  handleImageError,
  isVideoItem,
  isDriftItem,
  getVideoPath,
} from "@/utils/ui/images";
import { getCategoryColor, getCategoryIcon } from "@/utils/items/categoryIcons";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { motion, AnimatePresence } from "motion/react";
import { tabSlideVariants, tabSlideTransition } from "@/utils/ui/tabAnimations";
import ChangelogComments from "@/components/PageComments/ChangelogComments";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import Image from "next/image";
import DriftPreview from "@/components/Items/DriftPreview";
import { IMAGE_PLACEHOLDER } from "@/utils/ui/imagePlaceholder";
import {
  SUGGESTION_CHART_METRICS,
  badgeBase,
  fieldLabel,
  statusColors,
} from "@/components/Items/Suggestions/shared";
import { itemHistoryStaleTime } from "@/components/Items/ChartUpdateNotice";
import Link from "next/link";
import type { Item } from "@/types/index";
import NitroRailAd from "@/components/Ads/NitroRailAd";
import ItemTradesTab from "@/components/Items/ItemTradesTab";
import NitroInlineVideoPlayer from "@/components/Ads/NitroInlineVideoPlayer";
import dynamic from "next/dynamic";

import {
  CommonTradesDisplay,
  CommonTradesEditor,
  createEmptyCommonTrade,
  serializeCommonTrades,
  type CommonTradeDraft,
} from "@/components/Items/Suggestions/CommonTrades";
import { RejectionInfo } from "@/components/Items/Suggestions/RejectionInfo";
import { ReportSuggestionModal } from "@/components/Items/Suggestions/ReportSuggestionModal";
import { VotersModal } from "@/components/Items/Suggestions/VotersModal";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useScrolledPastHeader } from "@/hooks/useScrolledPastHeader";
import type {
  CommonTrade,
  SuggestionLimits,
} from "@/components/Items/Suggestions/types";
import { useSuggestionReporting } from "@/hooks/useSuggestionReporting";
import { hasMeaningfulCollapsedOverflow } from "@/utils/ui/collapsibleContent";

const ItemValueChart = dynamic(
  () => import("@/components/Items/ItemValueChart"),
  {
    loading: () => (
      <div className="bg-quaternary-bg/70 h-87.5 animate-pulse rounded" />
    ),
    ssr: false,
  },
);

interface UserSettings {
  custom_avatar?: boolean;
  hide_presence?: boolean;
  custom_banner?: boolean;
  dms_allowed?: boolean | number;
  allow_gifting?: boolean;
  show_recent_comments?: boolean | number;
  hide_following?: boolean | number;
  hide_followers?: boolean | number;
  hide_favorites?: boolean | number;
}

interface SuggesterStats {
  total_submitted: number;
  total_accepted: number;
  total_rejected: number;
  total_expired: number;
  acceptance_rate: number;
  active_suggestions: number;
  active_pending: number;
  active_accepted: number;
  active_rejected: number;
  last_updated: number;
}

interface SuggestionUser {
  id: string;
  username?: string;
  global_name?: string;
  avatar_url?: string | null;
  banner_url?: string | null;
  custom_avatar?: string | null;
  premiumtype?: number;
  usernumber?: number;
  settings?: UserSettings;
  roblox_id?: string;
  roblox_username?: string;
  roblox_display_name?: string;
  roblox_avatar?: string;
}

interface Suggestion {
  id: number;
  item_id: number;
  field: string;
  current_value: string | string[] | null;
  suggested_value: string | string[] | null;
  reason: string;
  common_trades?: CommonTrade[] | null;
  status: string;
  rejection_reason?: string | null;
  rejection_proof?: string[] | null;
  upvotes: number;
  downvotes: number;
  is_vt: number;
  created_at: number;
  updated_at: number;
  user: SuggestionUser;
  item?: Item;
  votes: {
    upvotes: { created_at: number; user: SuggestionUser }[];
    downvotes: { created_at: number; user: SuggestionUser }[];
  };
}

const MIN_COMMON_TRADES = 2;

const toCommonTradeDrafts = (
  trades: CommonTrade[] | CommonTradeDraft[] | null | undefined,
  items: Item[] = [],
): CommonTradeDraft[] => {
  if (!trades?.length) {
    return Array.from({ length: MIN_COMMON_TRADES }, createEmptyCommonTrade);
  }

  const itemsById = new Map(items.map((entry) => [String(entry.id), entry]));
  const hydrateSide = (
    side: CommonTrade["requesting"] | CommonTradeDraft["requesting"],
  ) =>
    side.map((entry) => {
      const id = String(entry.id);
      const catalogItem = itemsById.get(id);
      return {
        id,
        name: entry.name ?? catalogItem?.name ?? `Item #${id}`,
        type: entry.type ?? catalogItem?.type ?? "Unknown",
        amount: Math.max(1, Number(entry.amount) || 1),
        og: entry.og ?? ("isOG" in entry ? entry.isOG : false) ?? false,
        duped:
          entry.duped ?? ("isDuped" in entry ? entry.isDuped : false) ?? false,
      };
    });

  return trades.map((trade) => ({
    requesting: hydrateSide(trade.requesting),
    offering: hydrateSide(trade.offering),
  }));
};

type Voter = { created_at: number; user: SuggestionUser };

function VotesPanel({
  upvoters,
  downvoters,
  voteCounts,
  onShowVoters,
}: {
  upvoters: Voter[];
  downvoters: Voter[];
  voteCounts: { up: number; down: number };
  onShowVoters: (tab: "up" | "down") => void;
}) {
  const total = voteCounts.up + voteCounts.down;
  const upShare = total ? Math.round((voteCounts.up / total) * 100) : 0;
  const recent = [...upvoters, ...downvoters]
    .sort((a, b) => b.created_at - a.created_at)
    .slice(0, 6);

  return (
    <section className="border-border-card bg-secondary-bg rounded-xl border p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-primary-text text-sm font-semibold">Votes</h2>
        {total > 0 && (
          <span className="text-secondary-text text-xs tabular-nums">
            {upShare}% upvoted
          </span>
        )}
      </div>
      {total > 0 ? (
        <>
          <div
            className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full"
            role="img"
            aria-label={`${voteCounts.up} upvotes, ${voteCounts.down} downvotes`}
          >
            {voteCounts.up > 0 && (
              <div
                className="bg-button-success"
                style={{ flexGrow: voteCounts.up }}
              />
            )}
            {voteCounts.down > 0 && (
              <div
                className="bg-button-danger"
                style={{ flexGrow: voteCounts.down }}
              />
            )}
          </div>
          <div className="mt-2 flex justify-between text-xs font-medium tabular-nums">
            <button
              type="button"
              onClick={() => onShowVoters("up")}
              className="text-button-success cursor-pointer hover:underline"
            >
              {voteCounts.up} {voteCounts.up === 1 ? "upvote" : "upvotes"}
            </button>
            <button
              type="button"
              onClick={() => onShowVoters("down")}
              className="text-button-danger cursor-pointer hover:underline"
            >
              {voteCounts.down}{" "}
              {voteCounts.down === 1 ? "downvote" : "downvotes"}
            </button>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex -space-x-2" aria-hidden="true">
              {recent.map((v) => (
                <span
                  key={v.user.id + v.created_at}
                  className="ring-secondary-bg rounded-full ring-2"
                >
                  <UserAvatar
                    userId={v.user.id}
                    avatarUrl={null}
                    username={v.user.roblox_username ?? v.user.username ?? ""}
                    forceAvatarUrl={v.user.roblox_avatar ?? undefined}
                    premiumType={v.user.premiumtype ?? 0}
                    size={7}
                    showBadge={false}
                    bgClassName="bg-tertiary-bg"
                  />
                </span>
              ))}
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onShowVoters("up")}
            >
              See who voted
            </Button>
          </div>
        </>
      ) : (
        <p className="text-secondary-text mt-2 text-sm">No votes yet.</p>
      )}
      <p className="text-secondary-text mt-4 text-xs">
        A high upvote count doesn&apos;t guarantee a suggestion will be
        accepted.
      </p>
    </section>
  );
}

function SuggesterPanel({ stats }: { stats: SuggesterStats }) {
  const rate = Math.round(stats.acceptance_rate);
  const good = stats.acceptance_rate >= 50;
  return (
    <section className="border-border-card bg-secondary-bg rounded-xl border p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-primary-text text-sm font-semibold">
          Suggester&apos;s track record
        </h2>
        <span
          className={`text-sm font-semibold tabular-nums ${good ? "text-button-success" : "text-button-danger"}`}
        >
          {rate}% accepted
        </span>
      </div>
      <div className="bg-quaternary-bg mt-3 h-2 overflow-hidden rounded-full">
        <div
          className={`h-full rounded-full ${good ? "bg-button-success" : "bg-button-danger"}`}
          style={{ width: `${Math.min(100, Math.max(0, rate))}%` }}
        />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
        {(
          [
            ["Submitted", stats.total_submitted, "text-primary-text"],
            ["Accepted", stats.total_accepted, "text-button-success"],
            ["Rejected", stats.total_rejected, "text-button-danger"],
          ] as const
        ).map(([label, value, color]) => (
          <div
            key={label}
            className="bg-tertiary-bg flex flex-col-reverse rounded-lg py-2.5"
          >
            <dt className="text-secondary-text text-xs">{label}</dt>
            <dd className={`text-lg font-semibold tabular-nums ${color}`}>
              {value.toLocaleString()}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function VoteButtons({
  userVote,
  voteCounts,
  votingType,
  disabled,
  onVote,
}: {
  userVote: "upvote" | "downvote" | null;
  voteCounts: { up: number; down: number };
  votingType: "upvote" | "downvote" | null;
  disabled: boolean;
  onVote: (type: "upvote" | "downvote") => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => onVote("upvote")}
            disabled={disabled}
            className="bg-button-success/10 hover:bg-button-success/20 flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
          >
            {votingType === "upvote" ? (
              <Spinner className="text-button-success h-4 w-4" />
            ) : (
              <Icon
                icon={
                  userVote === "upvote"
                    ? "material-symbols:thumb-up-rounded"
                    : "material-symbols:thumb-up-outline-rounded"
                }
                className="text-button-success h-4 w-4"
                inline
              />
            )}
            <span className="text-button-success font-bold">
              {voteCounts.up}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {userVote === "upvote" ? "Remove upvote" : "Upvote"}
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => onVote("downvote")}
            disabled={disabled}
            className="bg-button-danger/10 hover:bg-button-danger/20 flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
          >
            {votingType === "downvote" ? (
              <Spinner className="text-button-danger h-4 w-4" />
            ) : (
              <Icon
                icon={
                  userVote === "downvote"
                    ? "material-symbols:thumb-down-rounded"
                    : "material-symbols:thumb-down-outline-rounded"
                }
                className="text-button-danger h-4 w-4"
                inline
              />
            )}
            <span className="text-button-danger font-bold">
              {voteCounts.down}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {userVote === "downvote" ? "Remove downvote" : "Downvote"}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

function SuggestionHistoryChart({
  itemId,
  historyData,
  loading,
  defaultMetric,
}: {
  itemId: number;
  defaultMetric: ComponentProps<typeof ItemValueChart>["defaultMetric"];
  historyData: ComponentProps<typeof ItemValueChart>["historyData"];
  loading: boolean;
}) {
  return loading ? (
    <div className="bg-quaternary-bg/70 h-87.5 animate-pulse rounded" />
  ) : (
    <ItemValueChart
      key={`${itemId}:${defaultMetric}`}
      defaultMetric={defaultMetric}
      historyData={historyData}
      hideTradingMetrics={itemId === 587}
    />
  );
}

export default function ValueSuggestionDetailPage() {
  const queryClient = useQueryClient();
  const { id } = useParams<{ id: string }>();
  const {
    isAuthenticated,
    isLoading: isAuthLoading,
    user,
    setLoginModal,
    bans,
    setBan,
  } = useAuthContext();
  const ban = bans["value_suggestions"] ?? null;
  const showInlineVideoAd =
    !isAuthLoading && !canHideAdsForPremiumType(user?.premiumtype ?? 0);
  const {
    reportModalOpen,
    reportReason,
    reportTarget,
    setReportReason,
    openReportModal,
    closeReportModal,
    handleReportSubmit,
  } = useSuggestionReporting({
    isAuthenticated,
    user,
    setLoginModal,
    setBan,
  });

  const suggestionKey = ["value-suggestion-detail", id, user?.id];
  const suggestionQuery = useQuery({
    queryKey: suggestionKey,
    queryFn: async ({ signal }): Promise<Suggestion> => {
      const { url, headers } = buildApiFetchRequest(
        PUBLIC_API_URL!,
        `/v2/value-suggestions/${id}`,
      );
      const response = await fetch(url, {
        credentials: "include",
        headers,
        signal,
      });
      if (!response.ok) {
        throw Object.assign(new Error("Failed to load suggestion."), {
          status: response.status,
        });
      }
      return response.json();
    },
    enabled: !!id,
    staleTime: 0,
    gcTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const suggestion = suggestionQuery.data ?? null;
  const item = suggestion?.item ?? null;
  const loading = suggestionQuery.isPending;
  const error = suggestionQuery.error?.message ?? null;
  const setSuggestion = useCallback(
    (update: (previous: Suggestion | null) => Suggestion | null) => {
      queryClient.setQueryData<Suggestion>(
        ["value-suggestion-detail", id, user?.id],
        (previous) => update(previous ?? null) ?? undefined,
      );
    },
    [queryClient, id, user?.id],
  );
  const userVote = suggestion?.votes.upvotes.some(
    (vote) => vote.user.id === user?.id,
  )
    ? "upvote"
    : suggestion?.votes.downvotes.some((vote) => vote.user.id === user?.id)
      ? "downvote"
      : null;
  const voteCounts = {
    up: suggestion?.upvotes ?? 0,
    down: suggestion?.downvotes ?? 0,
  };
  const [voteLoading, setVoteLoading] = useState(false);
  const [votingType, setVotingType] = useState<"upvote" | "downvote" | null>(
    null,
  );
  const [voteRateLimit, setVoteRateLimit] = useState<number | null>(null);
  const [voteRateLimitSeconds, setVoteRateLimitSeconds] = useState(0);

  useEffect(() => {
    if (!voteRateLimit) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((voteRateLimit - Date.now()) / 1000));
      setVoteRateLimitSeconds(left);
      if (left === 0) setVoteRateLimit(null);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [voteRateLimit]);
  const [isEditing, setIsEditing] = useState(false);
  const [isEditingCommonTrades, setIsEditingCommonTrades] = useState(false);
  const [editReason, setEditReason] = useState("");
  const limitsQuery = useQuery({
    queryKey: ["value-suggestion-limits", user?.id],
    enabled: isEditing && isAuthenticated,
    queryFn: async ({ signal }): Promise<SuggestionLimits> => {
      const { url, headers } = buildApiFetchRequest(
        PUBLIC_API_URL!,
        "/v2/value-suggestions/limits",
      );
      const response = await fetch(url, {
        credentials: "include",
        headers,
        signal,
      });
      if (!response.ok)
        throw new Error(`Limits request failed (${response.status})`);
      return response.json();
    },
    retry: false,
  });
  const minChars = limitsQuery.data?.min_characters ?? 200;
  const maxChars = limitsQuery.data?.max_characters ?? 750;
  const [editCommonTrades, setEditCommonTrades] = useState<CommonTradeDraft[]>(
    [],
  );
  const [editCommonTradesError, setEditCommonTradesError] = useState<
    string | null
  >(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editRateLimitUntil, setEditRateLimitUntil] = useState<number | null>(
    null,
  );

  useEffect(() => {
    if (!editRateLimitUntil) return;
    const ms = editRateLimitUntil - Date.now();
    if (ms <= 0) {
      setEditRateLimitUntil(null);
      return;
    }
    const t = setTimeout(() => setEditRateLimitUntil(null), ms);
    return () => clearTimeout(t);
  }, [editRateLimitUntil]);
  const [reasonExpanded, setReasonExpanded] = useState(false);
  const [reasonOverflows, setReasonOverflows] = useState<boolean | null>(null);
  const reasonRef = useRef<HTMLDivElement | null>(null);
  const [refreshType, setRefreshType] = useState<string | null>(null);
  const isValueSuggestion =
    suggestion?.field === "cash_value" || suggestion?.field === "duped_value";
  const defaultChartMetric = SUGGESTION_CHART_METRICS[suggestion?.field ?? ""];
  const hasHistoryChart = defaultChartMetric !== undefined;
  const tradeItemsQuery = useQuery({
    queryKey: ["tradable-items-page", 1],
    queryFn: () => fetchItemsClientPage(1),
    enabled: isEditingCommonTrades && isValueSuggestion,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const tradeItems = tradeItemsQuery.data?.items ?? [];
  const tradeItemsLoading = tradeItemsQuery.isLoading;
  const tradeItemsError = tradeItemsQuery.isError
    ? "Failed to load tradable items."
    : null;
  useEffect(() => {
    if (!isEditingCommonTrades || !tradeItemsQuery.data) return;
    setEditCommonTrades((current) =>
      toCommonTradeDrafts(current, tradeItemsQuery.data.items),
    );
  }, [isEditingCommonTrades, tradeItemsQuery.data]);

  const suggesterId = suggestion?.user.id;
  const statsQuery = useQuery({
    queryKey: ["profile-value-suggestion-stats", suggesterId],
    queryFn: async ({ signal }): Promise<SuggesterStats | null> => {
      const { url, headers } = buildApiFetchRequest(
        PUBLIC_API_URL!,
        `/v2/users/${suggesterId}/value-suggestion-stats`,
      );
      const response = await fetch(url, {
        credentials: "include",
        headers,
        signal,
      });
      if (!response.ok) throw new Error("Failed to load suggester stats.");
      const body = await response.json();
      return body.stats ?? null;
    },
    enabled: !!suggesterId,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const suggesterStats = statsQuery.data ?? null;

  useEffect(() => {
    setReasonExpanded(false);
    setReasonOverflows(null);
  }, [suggestion?.id]);

  useEffect(() => {
    if (!suggestion?.reason.trim() || loading) {
      setReasonOverflows(false);
      return;
    }
    const el = reasonRef.current;
    if (!el) return;

    const checkOverflow = () => {
      setReasonOverflows(hasMeaningfulCollapsedOverflow(el));
    };

    checkOverflow();
    const observer = new ResizeObserver(checkOverflow);
    observer.observe(el);
    return () => observer.disconnect();
  }, [suggestion?.reason, suggestion?.id, loading]);

  const { refetch: refetchVotes } = useQuery({
    queryKey: ["value-suggestion-votes", id],
    queryFn: async ({ signal }): Promise<Suggestion["votes"]> => {
      const { url, headers } = buildApiFetchRequest(
        PUBLIC_API_URL!,
        `/v2/value-suggestions/${id}/votes`,
      );
      const response = await fetch(url, {
        credentials: "include",
        headers,
        signal,
      });
      if (!response.ok) throw new Error("Failed to refresh votes");
      return response.json();
    },
    enabled: false,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const silentRefreshVotes = useCallback(async () => {
    if (!id) return;
    const { data: fresh, isError } = await refetchVotes();
    if (!fresh || isError) return;
    setSuggestion((previous) =>
      previous
        ? {
            ...previous,
            upvotes: fresh.upvotes.length,
            downvotes: fresh.downvotes.length,
            votes: fresh,
          }
        : previous,
    );
  }, [id, refetchVotes, setSuggestion]);

  const handleVote = async (type: "upvote" | "downvote") => {
    if (!isAuthenticated) {
      toast.info("You need to be logged in to vote on item suggestions.");
      setLoginModal({ open: true });
      return;
    }
    if (voteLoading || !suggestion || !user) return;

    const removing = userVote === type;
    const previousSuggestion = suggestion;
    setVoteLoading(true);
    await queryClient.cancelQueries({ queryKey: suggestionKey });
    await queryClient.cancelQueries({
      queryKey: ["value-suggestion-votes", id],
    });
    setSuggestion((previous) => {
      if (!previous) return previous;
      const upvotes = previous.votes.upvotes.filter(
        (vote) => vote.user.id !== user.id,
      );
      const downvotes = previous.votes.downvotes.filter(
        (vote) => vote.user.id !== user.id,
      );
      if (!removing) {
        const vote = {
          created_at: Math.floor(Date.now() / 1000),
          user: {
            id: user.id,
            roblox_username: user.roblox_username,
            roblox_display_name: user.roblox_display_name,
            roblox_avatar: user.roblox_avatar,
          },
        };
        (type === "upvote" ? upvotes : downvotes).push(vote);
      }
      return {
        ...previous,
        upvotes: Math.max(
          0,
          previous.upvotes -
            (userVote === "upvote" ? 1 : 0) +
            (!removing && type === "upvote" ? 1 : 0),
        ),
        downvotes: Math.max(
          0,
          previous.downvotes -
            (userVote === "downvote" ? 1 : 0) +
            (!removing && type === "downvote" ? 1 : 0),
        ),
        votes: { upvotes, downvotes },
      };
    });

    setVotingType(type);
    try {
      const { url, headers } = buildApiFetchRequest(
        PUBLIC_API_URL!,
        `/v2/value-suggestions/${id}/votes/me`,
      );
      const res = await fetch(url, {
        method: removing ? "DELETE" : "PUT",
        credentials: "include",
        ...(removing
          ? { headers }
          : {
              headers: { ...headers, "Content-Type": "application/json" },
              body: JSON.stringify({ vote_type: type }),
            }),
      });
      if (!res.ok) {
        setSuggestion((previous) =>
          previous
            ? {
                ...previous,
                upvotes: previousSuggestion.upvotes,
                downvotes: previousSuggestion.downvotes,
                votes: previousSuggestion.votes,
              }
            : previous,
        );
        const banInfo = parseBan(res);
        if (banInfo) {
          setBan(banInfo);
          showBanToast(banInfo);
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (res.status === 429) {
          toast.error("You're voting too fast. Please wait a moment.");
          const retryAfter = parseInt(
            res.headers.get("retry-after") ?? "60",
            10,
          );
          setVoteRateLimit(Date.now() + retryAfter * 1000);
        } else if (res.status === 403) {
          if (data?.detail === "Forbidden") {
            toast.info(
              "You need to connect your Roblox account to vote on item suggestions.",
            );
            setLoginModal({ open: true });
          } else {
            toast.error(
              data?.message ?? data?.error ?? "Failed to register vote.",
            );
          }
        } else {
          toast.error(
            data?.message ?? data?.error ?? "Failed to register vote.",
          );
        }
      }
    } catch {
      setSuggestion((previous) =>
        previous
          ? {
              ...previous,
              upvotes: previousSuggestion.upvotes,
              downvotes: previousSuggestion.downvotes,
              votes: previousSuggestion.votes,
            }
          : previous,
      );
      toast.error("Failed to register vote.");
    } finally {
      setVoteLoading(false);
      setVotingType(null);
    }
  };

  const patchSuggestion = async (body: Record<string, unknown>) => {
    setEditSaving(true);
    try {
      const { url, headers } = buildApiFetchRequest(
        PUBLIC_API_URL!,
        `/v2/value-suggestions/${id}`,
      );
      const res = await fetch(url, {
        method: "PATCH",
        credentials: "include",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        if (res.status === 429) {
          const retryAfter = parseInt(
            res.headers.get("Retry-After") ?? "60",
            10,
          );
          setEditRateLimitUntil(Date.now() + retryAfter * 1000);
          return false;
        }
        const data = await res.json().catch(() => ({}));
        toast.error(
          data?.message ?? data?.error ?? "Failed to update suggestion.",
        );
        return false;
      }
      void queryClient.invalidateQueries({
        queryKey: ["value-suggestion-detail", id],
      });
      void queryClient.invalidateQueries({
        queryKey: ["value-suggestions-feed"],
      });
      return true;
    } catch {
      toast.error("Failed to update suggestion.");
      return false;
    } finally {
      setEditSaving(false);
    }
  };

  const handleEditSave = async () => {
    if (!suggestion) return;
    const reason = editReason.trim();
    if (reason.length < minChars || reason.length > maxChars) {
      toast.error(
        `Reason must be between ${minChars} and ${maxChars} characters.`,
      );
      return;
    }

    const saved = await patchSuggestion({ suggestion: { reason } });
    if (!saved) return;
    setSuggestion((prev) => (prev ? { ...prev, reason } : prev));
    setIsEditing(false);
    toast.success("Reason updated.");
  };

  const handleCommonTradesSave = async () => {
    if (!suggestion || !item) return;
    const suggestedItemId = String(item.id);
    const commonTradesError =
      editCommonTrades.length < MIN_COMMON_TRADES
        ? "Add at least two common trades."
        : editCommonTrades.some(
              (trade) =>
                trade.requesting.length === 0 || trade.offering.length === 0,
            )
          ? "Each common trade needs at least one requesting and one offering item."
          : editCommonTrades.some(
                (trade) =>
                  [...trade.requesting, ...trade.offering].filter(
                    (tradeItem) => tradeItem.id === suggestedItemId,
                  ).length !== 1,
              )
            ? `Each common trade must include ${item.name} on exactly one side.`
            : null;
    if (commonTradesError) {
      setEditCommonTradesError(commonTradesError);
      toast.error(commonTradesError);
      return;
    }

    setEditCommonTradesError(null);
    const saved = await patchSuggestion({
      suggestion: { reason: suggestion.reason },
      common_trades: serializeCommonTrades(editCommonTrades),
    });
    if (!saved) return;
    setSuggestion((prev) =>
      prev ? { ...prev, common_trades: editCommonTrades } : prev,
    );
    setIsEditingCommonTrades(false);
    toast.success("Common trades updated.");
  };

  useEffect(() => {
    const handler = (event: Event) => {
      const e = event as CustomEvent<{ action?: string; type?: string }>;
      if (e.detail?.action !== "refresh_suggestion") return;
      const type = e.detail?.type ?? "new";
      if (type === "vote" || type === "unvote") {
        silentRefreshVotes();
        return;
      }
      setRefreshType(type);
    };
    window.addEventListener("realtimeSuggestion", handler);
    return () => window.removeEventListener("realtimeSuggestion", handler);
  }, [silentRefreshVotes]);

  const historyQuery = useQuery({
    queryKey: ["item", item?.id, "history"],
    queryFn: () => fetchItemHistoryClient(String(item!.id)),
    enabled: !!item?.id && hasHistoryChart,
    staleTime: itemHistoryStaleTime,
    gcTime: 60 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const itemHistory = historyQuery.data ?? null;
  const historyLoading = historyQuery.isLoading;

  const [suggestionTabParam, setActiveSuggestionTab] = useQueryState("tab", {
    defaultValue: "discussion",
    history: "push",
    shallow: true,
  });
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const hasCommonTrades = isValueSuggestion && !!item;
  const suggestionTabs = [
    "discussion",
    ...(hasCommonTrades ? ["common-trades"] : []),
    ...(item ? ["trades"] : []),
    ...(isDesktop ? [] : ["votes"]),
    ...(!isDesktop && hasHistoryChart ? ["history"] : []),
  ];
  const activeSuggestionTab = suggestionTabs.includes(suggestionTabParam)
    ? suggestionTabParam
    : "discussion";
  const [suggestionTabDirection, setSuggestionTabDirection] = useState(0);
  const [votersOpen, setVotersOpen] = useState(false);
  const [votersTab, setVotersTab] = useState<"up" | "down">("up");
  const handleSuggestionTabChange = (newValue: string) => {
    setSuggestionTabDirection(
      suggestionTabs.indexOf(newValue) >
        suggestionTabs.indexOf(activeSuggestionTab)
        ? 1
        : -1,
    );
    void setActiveSuggestionTab(newValue);
  };

  const showSuggestion =
    !loading && !(suggestion?.is_vt === 1 && isAuthLoading) && !!suggestion;
  const headerRef = useRef<HTMLElement | null>(null);
  const headerScrolledPast = useScrolledPastHeader(
    headerRef,
    showSuggestion ? suggestion.id : null,
  );
  const status = (suggestionQuery.error as (Error & { status?: number }) | null)
    ?.status;
  const canSeeValueTeam =
    user?.flags?.some(
      (flag) =>
        (flag.flag === "is_owner" || flag.flag === "is_vt") &&
        flag.enabled !== false,
    ) ?? false;
  if (
    status === 404 ||
    (suggestion?.is_vt === 1 && !isAuthLoading && !canSeeValueTeam)
  ) {
    notFound();
  }
  if (status !== undefined && status >= 500) {
    throw new Error("Failed to load suggestion details.");
  }

  const categoryIcon = item ? getCategoryIcon(item.type) : null;
  const voteCooldown =
    voteRateLimitSeconds >= 60
      ? `${Math.floor(voteRateLimitSeconds / 60)}m ${voteRateLimitSeconds % 60}s`
      : `${voteRateLimitSeconds}s`;
  const voteButtons = suggestion ? (
    <VoteButtons
      userVote={userVote}
      voteCounts={voteCounts}
      votingType={votingType}
      disabled={voteLoading || !!voteRateLimit || !!ban}
      onVote={handleVote}
    />
  ) : null;

  const comments = suggestion ? (
    <ChangelogComments
      changelogId={suggestion.id}
      changelogTitle={`Item Suggestion #${suggestion.id}`}
      type="vsuggestion"
      suggestion={{
        suggester: suggestion.user.id,
        upvoterIds: suggestion.votes.upvotes.map((v) => v.user.id),
        downvoterIds: suggestion.votes.downvotes.map((v) => v.user.id),
      }}
    />
  ) : null;

  const votesPanel = suggestion ? (
    <VotesPanel
      upvoters={suggestion.votes.upvotes}
      downvoters={suggestion.votes.downvotes}
      voteCounts={voteCounts}
      onShowVoters={(tab) => {
        setVotersTab(tab);
        setVotersOpen(true);
      }}
    />
  ) : null;

  const suggesterPanel = suggesterStats ? (
    <SuggesterPanel stats={suggesterStats} />
  ) : null;

  const historyPanel =
    suggestion && hasHistoryChart ? (
      <section className="border-border-card bg-secondary-bg rounded-xl border p-4">
        <SuggestionHistoryChart
          itemId={suggestion.item_id}
          defaultMetric={defaultChartMetric}
          historyData={itemHistory}
          loading={historyLoading}
        />
      </section>
    ) : null;

  return (
    <>
      <NitroRailAd
        adIdSmall="np-values-suggestion-detail-rail"
        adIdWide="np-values-suggestion-detail-rail-wide"
      />
      <NitroRailAd
        adIdSmall="np-values-suggestion-detail-rail-right"
        adIdWide="np-values-suggestion-detail-rail-right-wide"
        side="right"
      />
      <main className="min-h-screen">
        <div className="container mx-auto px-4 pb-10 sm:px-6">
          <Breadcrumb />

          {ban && <BanBanner ban={ban} className="mb-5" />}

          {(loading || (suggestion?.is_vt === 1 && isAuthLoading)) && (
            <div className="animate-pulse space-y-5">
              <div className="border-border-card bg-secondary-bg flex flex-col gap-5 rounded-xl border p-5 sm:flex-row lg:p-6">
                <div className="bg-quaternary-bg/70 aspect-video w-full shrink-0 rounded-lg sm:w-48 lg:w-64" />
                <div className="flex flex-1 flex-col gap-3">
                  <div className="bg-quaternary-bg/70 h-3 w-28 rounded" />
                  <div className="bg-quaternary-bg/70 h-7 w-48 rounded" />
                  <div className="flex gap-1.5">
                    <div className="bg-quaternary-bg/70 h-6 w-16 rounded-md" />
                    <div className="bg-quaternary-bg/70 h-6 w-16 rounded-md" />
                  </div>
                  <div className="bg-quaternary-bg/70 mt-2 h-12 w-full max-w-md rounded-lg" />
                </div>
              </div>
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
                <div className="border-border-card bg-secondary-bg space-y-2 rounded-xl border p-5">
                  <div className="bg-quaternary-bg/70 mb-4 h-4 w-40 rounded" />
                  <div className="bg-quaternary-bg/70 h-3 w-full rounded" />
                  <div className="bg-quaternary-bg/70 h-3 w-full rounded" />
                  <div className="bg-quaternary-bg/70 h-3 w-2/3 rounded" />
                </div>
                <div className="border-border-card bg-secondary-bg hidden h-48 rounded-xl border lg:block" />
              </div>
            </div>
          )}

          {error && !loading && (
            <div className="border-border-card bg-secondary-bg rounded-xl border p-10 text-center">
              <Icon
                icon="material-symbols:error-outline-rounded"
                className="text-button-danger mx-auto mb-3 h-12 w-12"
                inline
              />
              <p className="text-primary-text font-semibold">{error}</p>
              <Link
                href="/items/suggestions"
                prefetch={false}
                className="text-link hover:text-link-hover mt-3 inline-block text-sm transition-colors"
              >
                Back to suggestions
              </Link>
            </div>
          )}

          {refreshType !== null && !loading && (
            <div
              className="fixed left-1/2 z-[1500] -translate-x-1/2"
              style={{ top: "calc(var(--header-height, 64px) + 12px)" }}
            >
              <button
                type="button"
                onClick={() => {
                  window.location.reload();
                }}
                className="bg-button-info hover:bg-button-info-hover text-form-button-text flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap shadow-lg transition-colors"
              >
                <Icon
                  icon="material-symbols:refresh-rounded"
                  className="h-4 w-4"
                  inline
                />
                {refreshType === "edit"
                  ? "This suggestion was edited — click to refresh"
                  : refreshType === "status"
                    ? "Suggestion status changed — click to refresh"
                    : "This suggestion was updated — click to refresh"}
              </button>
            </div>
          )}

          {showSuggestion && (
            <div className="sticky top-(--header-height) z-40 h-0">
              {headerScrolledPast && (
                <div className="border-border-card bg-secondary-bg/95 flex h-16 items-center gap-3 rounded-b-xl border px-4 shadow-lg backdrop-blur-md sm:px-5">
                  <div className="bg-tertiary-bg relative hidden aspect-video h-10 shrink-0 overflow-hidden rounded-md sm:block">
                    <Image
                      placeholder={IMAGE_PLACEHOLDER}
                      src={
                        item
                          ? getItemImagePath(item.type, item.name, true)
                          : "/placeholder.png"
                      }
                      alt=""
                      fill
                      className="object-contain"
                      onError={handleImageError}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-primary-text truncate text-sm font-semibold">
                      {item?.name ?? `Item #${suggestion.item_id}`}
                    </p>
                    <p className="text-secondary-text truncate text-xs">
                      {fieldLabel(suggestion.field)}:{" "}
                      <span className="tabular-nums line-through">
                        <SuggestionValue value={suggestion.current_value} />
                      </span>
                      {" → "}
                      <span className="text-primary-text font-medium tabular-nums">
                        <SuggestionValue value={suggestion.suggested_value} />
                      </span>
                    </p>
                  </div>
                  {voteRateLimit && voteRateLimitSeconds > 0 && (
                    <span className="text-xs text-yellow-400 tabular-nums">
                      {voteCooldown}
                    </span>
                  )}
                  {voteButtons}
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Back to suggestion header"
                    onClick={() =>
                      window.scrollTo({ top: 0, behavior: "smooth" })
                    }
                  >
                    <Icon icon="heroicons:arrow-up" />
                  </Button>
                </div>
              )}
            </div>
          )}

          {showSuggestion && (
            <div className="space-y-5">
              <section
                ref={headerRef}
                className="border-border-card bg-secondary-bg overflow-hidden rounded-xl border"
              >
                <div className="flex flex-col gap-5 p-5 sm:flex-row lg:gap-6 lg:p-6">
                  <div className="bg-tertiary-bg relative aspect-video w-full shrink-0 self-start overflow-hidden rounded-lg sm:w-48 lg:w-64">
                    {item && isVideoItem(item.name) ? (
                      <video
                        src={getVideoPath(item.type, item.name)}
                        className="h-full w-full object-contain"
                        muted
                        loop
                        autoPlay
                      />
                    ) : item && isDriftItem(item.type) ? (
                      <DriftPreview key={item.name} name={item.name} />
                    ) : (
                      <Image
                        placeholder={IMAGE_PLACEHOLDER}
                        src={
                          item
                            ? getItemImagePath(item.type, item.name, true)
                            : "/placeholder.png"
                        }
                        alt={item?.name ?? `Item #${suggestion.item_id}`}
                        fill
                        className="object-contain"
                        onError={handleImageError}
                      />
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-4">
                    <div className="min-w-0">
                      <p className="text-secondary-text text-xs font-medium">
                        {fieldLabel(suggestion.field)} suggestion #
                        {suggestion.id}
                      </p>
                      <h1 className="mt-0.5 text-2xl font-bold">
                        {item ? (
                          <Link
                            href={`/item/${encodeURIComponent(item.type)}/${encodeURIComponent(item.name)}?tab=suggestions`}
                            prefetch={false}
                            className="text-primary-text hover:text-link transition-colors"
                          >
                            {item.name}
                          </Link>
                        ) : (
                          <span className="text-primary-text">
                            Item #{suggestion.item_id}
                          </span>
                        )}
                      </h1>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {item && (
                          <span
                            className={`${badgeBase} text-primary-text`}
                            style={{
                              borderColor: getCategoryColor(item.type),
                              backgroundColor: `${getCategoryColor(item.type)}22`,
                            }}
                          >
                            {categoryIcon && (
                              <categoryIcon.Icon
                                className="mr-1.5 h-3 w-3"
                                style={{ color: getCategoryColor(item.type) }}
                              />
                            )}
                            {item.type}
                          </span>
                        )}
                        <span
                          className={`${badgeBase} capitalize ${statusColors[suggestion.status] ?? "border-border-card bg-tertiary-bg/40 text-secondary-text"}`}
                        >
                          {suggestion.status}
                        </span>
                        {suggestion.is_vt === 1 && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Image
                                src="https://assets.jailbreakchangelogs.com/assets/website_icons/jbcl_vt.svg"
                                alt="Value Team"
                                width={20}
                                height={20}
                                className="shrink-0"
                              />
                            </TooltipTrigger>
                            <TooltipContent>
                              Value Team Suggestion
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
                      <SuggestionValueChange
                        size="lg"
                        current={suggestion.current_value}
                        suggested={suggestion.suggested_value}
                      />
                      <div className="sm:ml-auto" inert={headerScrolledPast}>
                        {voteButtons}
                      </div>
                    </div>
                    {voteRateLimit && voteRateLimitSeconds > 0 && (
                      <p className="flex items-center gap-1.5 text-xs text-yellow-400">
                        <Icon
                          icon="material-symbols:hourglass-empty-rounded"
                          className="h-3.5 w-3.5 shrink-0"
                          inline
                        />
                        Voting paused, try again in {voteCooldown}
                      </p>
                    )}
                  </div>
                </div>
                <div className="border-border-card flex flex-col gap-4 border-t px-5 py-4 md:flex-row md:items-center md:justify-between lg:px-6">
                  <div className="min-w-0">
                    <p className="text-secondary-text mb-1.5 text-xs font-semibold tracking-wide uppercase">
                      Suggested by
                    </p>
                    <div className="mt-1 flex items-start gap-2.5">
                      <UserAvatar
                        userId={suggestion.user.id}
                        avatarUrl={null}
                        username={
                          suggestion.user.roblox_username ??
                          suggestion.user.username ??
                          ""
                        }
                        forceAvatarUrl={
                          suggestion.user.roblox_avatar ?? undefined
                        }
                        premiumType={suggestion.user.premiumtype ?? 0}
                        size={9}
                        showBadge={false}
                        bgClassName="bg-tertiary-bg"
                      />
                      <div className="min-w-0">
                        <UserProfilePopover user={suggestion.user}>
                          <Link
                            href={`/users/${suggestion.user.id}`}
                            prefetch={false}
                            className="text-link hover:text-link-hover block text-sm font-medium transition-colors"
                          >
                            {suggestion.user.roblox_display_name ||
                              suggestion.user.roblox_username ||
                              `User #${suggestion.user.id}`}
                          </Link>
                        </UserProfilePopover>
                        <p className="text-secondary-text mt-1 text-xs">
                          Posted on {formatMessageDate(suggestion.created_at)}
                          {suggestion.updated_at !== suggestion.created_at
                            ? " (Updated)"
                            : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {suggestion.user.roblox_id && (
                      <Button
                        variant="secondary"
                        size="sm"
                        asChild
                        className="w-fit"
                      >
                        <Link
                          href={`/inventories/${suggestion.user.roblox_id}`}
                          prefetch={false}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Icon
                            icon="material-symbols:inventory-2-outline-rounded"
                            className="h-4 w-4"
                            inline
                          />
                          Suggester&apos;s inventory
                        </Link>
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      asChild
                      className="text-secondary-text! hover:text-primary-text! w-fit"
                    >
                      <Link
                        href="/items/suggestions?submit=true"
                        prefetch={false}
                      >
                        <Icon
                          icon="material-symbols:add-rounded"
                          className="h-4 w-4"
                          inline
                        />
                        New suggestion
                      </Link>
                    </Button>
                    {user?.id !== suggestion.user.id && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openReportModal(suggestion)}
                      >
                        <Icon
                          icon="heroicons:flag"
                          className="h-4 w-4"
                          inline
                        />
                        Report
                      </Button>
                    )}
                  </div>
                </div>
              </section>

              {suggestion.status === "rejected" && (
                <RejectionInfo
                  reason={suggestion.rejection_reason}
                  proof={suggestion.rejection_proof}
                />
              )}

              <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
                <div className="min-w-0 space-y-5">
                  <div className="space-y-5">
                    <div className="border-border-card bg-secondary-bg overflow-hidden rounded-xl border">
                      <div className="border-border-card bg-tertiary-bg/30 flex items-center justify-between gap-4 border-b px-5 py-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="bg-icon-tile-bg text-icon-tile flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                            <Icon
                              icon="material-symbols:format-quote-rounded"
                              className="h-5 w-5"
                              inline
                            />
                          </span>
                          <h2 className="text-primary-text text-sm font-semibold">
                            Reason for this suggestion
                          </h2>
                        </div>
                        {isAuthenticated &&
                          user?.id === suggestion.user.id &&
                          suggestion.status === "pending" && (
                            <Button
                              size="sm"
                              variant={isEditing ? "secondary" : "default"}
                              onClick={() => {
                                if (isEditing) {
                                  setIsEditing(false);
                                } else {
                                  setEditReason(suggestion.reason);
                                  setIsEditingCommonTrades(false);
                                  setIsEditing(true);
                                }
                              }}
                            >
                              <Icon
                                icon={
                                  isEditing
                                    ? "material-symbols:close-rounded"
                                    : "material-symbols:edit-outline-rounded"
                                }
                                className="h-3.5 w-3.5"
                                inline
                              />
                              {isEditing ? "Cancel" : "Edit"}
                            </Button>
                          )}
                      </div>
                      <div className="px-5 py-5 sm:px-6 sm:py-6">
                        {isEditing ? (
                          <div className="space-y-3">
                            <div className="flex justify-end">
                              <span
                                className={`text-xs ${editReason.length > maxChars ? "text-red-400" : "text-secondary-text"}`}
                              >
                                {editReason.length} / {minChars}–{maxChars}
                              </span>
                            </div>
                            <textarea
                              value={editReason}
                              onChange={(e) => setEditReason(e.target.value)}
                              rows={8}
                              className="border-border-card bg-tertiary-bg text-primary-text placeholder:text-tertiary-text focus:border-button-info w-full resize-none rounded-lg border px-3 py-2.5 text-sm transition-colors outline-none"
                            />
                            <RateLimitBanner
                              until={editRateLimitUntil}
                              label="You're updating too fast."
                            />
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                type="button"
                                onClick={handleEditSave}
                                disabled={
                                  editSaving ||
                                  !!editRateLimitUntil ||
                                  editReason.trim().length < minChars ||
                                  editReason.trim().length > maxChars
                                }
                              >
                                {editSaving ? (
                                  <>
                                    <Spinner className="h-3.5 w-3.5" />
                                    <span>Saving...</span>
                                  </>
                                ) : (
                                  <span>Save</span>
                                )}
                              </Button>
                            </div>
                          </div>
                        ) : suggestion.reason.trim() ? (
                          (() => {
                            const mdContent = (() => {
                              const withBold = suggestion.reason.replace(
                                /(Common Trades?:?)/gi,
                                "**$1**",
                              );
                              return withBold
                                .split(/\n\n+/)
                                .map((part) => part.replace(/\n/g, "\n\n"))
                                .join("\n\n");
                            })();
                            return (
                              <div className="border-button-info/50 max-w-5xl border-l-2 pl-4 sm:pl-5">
                                <div
                                  ref={reasonRef}
                                  className={`text-primary-text/90 overflow-hidden text-[0.9375rem] leading-7 break-words transition-all duration-200 ${
                                    reasonOverflows !== false && !reasonExpanded
                                      ? "max-h-40"
                                      : ""
                                  }`}
                                >
                                  <ReactMarkdown
                                    remarkPlugins={[remarkGfm]}
                                    components={{
                                      h1: ({ children }) => (
                                        <h1 className="text-primary-text mt-3 mb-1.5 text-lg font-bold first:mt-0">
                                          {children}
                                        </h1>
                                      ),
                                      h2: ({ children }) => (
                                        <h2 className="text-primary-text mt-3 mb-1 text-base font-semibold first:mt-0">
                                          {children}
                                        </h2>
                                      ),
                                      h3: ({ children }) => (
                                        <h3 className="text-primary-text mt-2 mb-1 text-sm font-semibold first:mt-0">
                                          {children}
                                        </h3>
                                      ),
                                      p: ({ children }) => (
                                        <p className="mb-2 last:mb-0">
                                          {children}
                                        </p>
                                      ),
                                      ul: ({ children }) => (
                                        <ul className="mb-2 list-inside list-disc space-y-0.5 last:mb-0">
                                          {children}
                                        </ul>
                                      ),
                                      ol: ({ children }) => (
                                        <ol className="mb-2 list-inside list-decimal space-y-0.5 last:mb-0">
                                          {children}
                                        </ol>
                                      ),
                                      em: (props) => (
                                        <em className="italic" {...props} />
                                      ),
                                      strong: (props) => (
                                        <b
                                          className="text-primary-text font-semibold"
                                          {...props}
                                        />
                                      ),
                                    }}
                                  >
                                    {mdContent}
                                  </ReactMarkdown>
                                </div>
                                {reasonOverflows === true && (
                                  <button
                                    type="button"
                                    onClick={() => setReasonExpanded((v) => !v)}
                                    className="text-link hover:text-link-hover mt-3 flex cursor-pointer items-center gap-1 text-sm font-medium transition-colors hover:underline"
                                  >
                                    <Icon
                                      icon={
                                        reasonExpanded
                                          ? "heroicons-outline:chevron-up"
                                          : "heroicons-outline:chevron-down"
                                      }
                                      className="h-4 w-4"
                                      inline
                                    />
                                    {reasonExpanded ? "Show Less" : "Read More"}
                                  </button>
                                )}
                              </div>
                            );
                          })()
                        ) : (
                          <div className="border-border-card bg-tertiary-bg/30 flex max-w-5xl items-center gap-3 rounded-lg border border-dashed px-4 py-4">
                            <Icon
                              icon="material-symbols:notes-rounded"
                              className="text-tertiary-text h-5 w-5 shrink-0"
                              inline
                            />
                            <p className="text-secondary-text text-sm">
                              No reason was provided for this suggestion.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {showInlineVideoAd && !isDesktop && (
                      <NitroInlineVideoPlayer slotId="np-values-suggestion-detail-video" />
                    )}
                  </div>

                  <Tabs
                    value={activeSuggestionTab}
                    onValueChange={handleSuggestionTabChange}
                  >
                    <TabsList fullWidth>
                      <TabsTrigger value="discussion" fullWidth>
                        Comments
                      </TabsTrigger>
                      {hasCommonTrades && (
                        <TabsTrigger value="common-trades" fullWidth>
                          Common Trades
                        </TabsTrigger>
                      )}
                      {item && (
                        <TabsTrigger value="trades" fullWidth>
                          Trade History
                        </TabsTrigger>
                      )}
                      {!isDesktop && (
                        <TabsTrigger value="votes" fullWidth>
                          Votes
                        </TabsTrigger>
                      )}
                      {!isDesktop && hasHistoryChart && (
                        <TabsTrigger value="history" fullWidth>
                          Charts
                        </TabsTrigger>
                      )}
                    </TabsList>
                    <TabsContent
                      value="discussion"
                      forceMount
                      className="mt-4 data-[state=inactive]:hidden"
                    >
                      {comments}
                    </TabsContent>
                    <div className="relative overflow-x-clip">
                      <AnimatePresence
                        mode="popLayout"
                        initial={false}
                        custom={suggestionTabDirection}
                      >
                        <motion.div
                          key={activeSuggestionTab}
                          custom={suggestionTabDirection}
                          variants={tabSlideVariants}
                          initial="enter"
                          animate="center"
                          exit="exit"
                          transition={tabSlideTransition}
                        >
                          {hasCommonTrades && (
                            <TabsContent value="common-trades" className="mt-4">
                              <div className="border-border-card bg-secondary-bg overflow-hidden rounded-xl border">
                                <div className="border-border-card bg-tertiary-bg/20 flex items-center justify-between gap-4 border-b px-5 py-4">
                                  <div className="flex min-w-0 items-center gap-3">
                                    <span className="bg-tertiary-bg text-secondary-text flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                                      <Icon
                                        icon="material-symbols:swap-horiz-rounded"
                                        className="h-5 w-5"
                                        inline
                                      />
                                    </span>
                                    <h2 className="text-primary-text flex items-center gap-2 text-sm font-semibold">
                                      Common Trades
                                      {!!suggestion.common_trades?.length && (
                                        <span>{` (${suggestion.common_trades.length})`}</span>
                                      )}
                                    </h2>
                                  </div>
                                  {isAuthenticated &&
                                    user?.id === suggestion.user.id &&
                                    suggestion.status === "pending" && (
                                      <Button
                                        size="sm"
                                        variant={
                                          isEditingCommonTrades
                                            ? "secondary"
                                            : "default"
                                        }
                                        onClick={() => {
                                          if (isEditingCommonTrades) {
                                            setIsEditingCommonTrades(false);
                                            setEditCommonTradesError(null);
                                          } else {
                                            setEditCommonTrades(
                                              toCommonTradeDrafts(
                                                suggestion.common_trades,
                                                tradeItems,
                                              ),
                                            );
                                            setEditCommonTradesError(null);
                                            setIsEditing(false);
                                            setIsEditingCommonTrades(true);
                                          }
                                        }}
                                      >
                                        <Icon
                                          icon={
                                            isEditingCommonTrades
                                              ? "material-symbols:close-rounded"
                                              : "material-symbols:edit-outline-rounded"
                                          }
                                          className="h-3.5 w-3.5"
                                          inline
                                        />
                                        {isEditingCommonTrades
                                          ? "Cancel"
                                          : "Edit"}
                                      </Button>
                                    )}
                                </div>
                                <div className="p-5">
                                  {isEditingCommonTrades ? (
                                    <div className="space-y-3">
                                      {tradeItemsLoading &&
                                      tradeItems.length === 0 ? (
                                        <div className="text-secondary-text flex items-center gap-2 py-3 text-sm">
                                          <Spinner className="h-4 w-4" />
                                          <span>Loading tradable items...</span>
                                        </div>
                                      ) : (
                                        <CommonTradesEditor
                                          trades={editCommonTrades}
                                          suggestedItem={item}
                                          onChange={(trades) => {
                                            setEditCommonTrades(trades);
                                            setEditCommonTradesError(null);
                                          }}
                                          error={editCommonTradesError}
                                        />
                                      )}
                                      {tradeItemsError && (
                                        <p className="text-form-error text-xs">
                                          {tradeItemsError} Existing trade items
                                          can still be adjusted, but search is
                                          unavailable.
                                        </p>
                                      )}
                                      <RateLimitBanner
                                        until={editRateLimitUntil}
                                        label="You're updating too fast."
                                      />
                                      <div className="flex justify-end">
                                        <Button
                                          size="sm"
                                          type="button"
                                          onClick={handleCommonTradesSave}
                                          disabled={
                                            editSaving ||
                                            !!editRateLimitUntil ||
                                            tradeItemsLoading
                                          }
                                        >
                                          {editSaving ? (
                                            <>
                                              <Spinner className="h-3.5 w-3.5" />
                                              <span>Saving...</span>
                                            </>
                                          ) : (
                                            <span>Save common trades</span>
                                          )}
                                        </Button>
                                      </div>
                                    </div>
                                  ) : suggestion.common_trades?.length ? (
                                    <CommonTradesDisplay
                                      trades={suggestion.common_trades}
                                      headingClassName="sr-only"
                                      showTradeLabels
                                      showItemTypes
                                      appearance="detail"
                                    />
                                  ) : (
                                    <p className="text-secondary-text text-sm">
                                      No common trades provided.
                                    </p>
                                  )}
                                </div>
                              </div>
                            </TabsContent>
                          )}
                          {item && (
                            <TabsContent value="trades" className="mt-4">
                              <ItemTradesTab
                                itemId={item.id}
                                itemName={item.name}
                                itemCategory={item.type}
                              />
                            </TabsContent>
                          )}
                          {!isDesktop && (
                            <TabsContent
                              value="votes"
                              className="mt-4 space-y-5"
                            >
                              {votesPanel}
                              {suggesterPanel}
                            </TabsContent>
                          )}
                          {!isDesktop && hasHistoryChart && (
                            <TabsContent value="history" className="mt-4">
                              {historyPanel}
                            </TabsContent>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </Tabs>
                </div>

                {isDesktop && (
                  <aside className="space-y-5">
                    {votesPanel}
                    {showInlineVideoAd && (
                      <NitroInlineVideoPlayer
                        slotId="np-values-suggestion-detail-video"
                        className="mx-0 max-w-none"
                      />
                    )}
                    {historyPanel}
                    {suggesterPanel}
                  </aside>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
      <ReportSuggestionModal
        open={reportModalOpen}
        onClose={closeReportModal}
        onSubmit={handleReportSubmit}
        reportReason={reportReason}
        setReportReason={setReportReason}
        suggestion={reportTarget}
      />
      {suggestion && (
        <VotersModal
          open={votersOpen}
          onOpenChange={setVotersOpen}
          tab={votersTab}
          onTabChange={setVotersTab}
          voters={{
            up: suggestion.votes.upvotes,
            down: suggestion.votes.downvotes,
            upCount: voteCounts.up,
            downCount: voteCounts.down,
          }}
        />
      )}
    </>
  );
}
