"use client";

import {
  throwIfVerificationRequired,
  VERIFICATION_REQUIRED_MESSAGE,
} from "@/utils/api/verificationRequired";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  infiniteQueryOptions,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { parseAsString, useQueryStates } from "nuqs";
import { parseSortGroups, type SortGroup } from "@/utils/api/sortGroups";
import {
  CommentData,
  CommentReaction,
  ReactionUser,
  PUBLIC_API_URL,
  getResponseErrorMessage,
  flattenComments,
} from "@/utils/api/api";
import { buildApiFetchRequest } from "@/utils/api/apiDevToken";
import { sanitizeText } from "@/utils/ui/sanitizeText";
import { useAuthContext } from "@/contexts/AuthContext";
import { UserData } from "@/types/auth";
import { useSupporterModal } from "@/hooks/useSupporterModal";
import { toast } from "sonner";
import { parseBan, showBanToast } from "@/utils/api/ban";
import { createLogger } from "@/services/logger";
import {
  cleanCommentText,
  normalizeEditedCommentPayload,
  formatErrorTitle,
  handleCommentApiError,
} from "./commentUtils";
import { getCachedPreference } from "@/utils/preferences/realtimePreferencesCache";
import {
  prepareEmojiShortcodeContentForApi,
  prepareEmojiShortcodeDisplayContent,
} from "@/utils/comments/emojiShortcodes";
import { useEmojiStringMap } from "@/hooks/useEmojiStringMap";
import type {
  ChangelogCommentsProps,
  ThreadedComment,
  MoreItem,
  CommentApiErrorData,
  CommentUpdate,
} from "./commentTypes";

const log = createLogger("UI");
const EMPTY_SORT_GROUPS: SortGroup[] = [];
type CommentsPage = {
  comments: CommentData[];
  userMap: Record<string, UserData>;
  totalPages: number;
  totalComments: number;
  page: number;
};

async function fetchCommentsPage(
  commentType: string,
  changelogId: string | number,
  targetPage: number,
  effectiveSort: string | null,
  currentUserId: string | null,
  signal: AbortSignal,
): Promise<CommentsPage> {
  const { url, headers } = buildApiFetchRequest(
    PUBLIC_API_URL!,
    "/v2/comments",
  );
  const requestUrl = new URL(url);
  requestUrl.searchParams.set("item_type", commentType);
  requestUrl.searchParams.set("item_id", String(changelogId));
  requestUrl.searchParams.set("page", String(targetPage));
  if (effectiveSort !== null)
    requestUrl.searchParams.set("sort", effectiveSort);
  const response = await fetch(requestUrl.toString(), {
    credentials: "include",
    headers,
    signal,
  });
  await throwIfVerificationRequired(response);
  if (!response.ok) throw new Error("Failed to fetch comments");
  const data = await response.json();
  return {
    ...flattenComments(data, currentUserId),
    totalPages: data.total_pages ?? 1,
    totalComments: data.total ?? 0,
    page: data.page ?? targetPage,
  };
}

export const commentsListQueryOptions = (
  commentType: string,
  changelogId: string | number,
  sortOrder: string | null,
  currentUserId: string | null,
) =>
  infiniteQueryOptions({
    queryKey: [
      "comments",
      commentType,
      changelogId,
      "list",
      sortOrder,
      currentUserId,
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      fetchCommentsPage(
        commentType,
        changelogId,
        pageParam,
        sortOrder,
        currentUserId,
        signal,
      ),
    getNextPageParam: (last: CommentsPage) =>
      last.page < last.totalPages ? last.page + 1 : undefined,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });

export const readCommentSortPreference = (type: string): string | null => {
  const cached = getCachedPreference(`comments_sort_${type}`);
  return typeof cached === "string"
    ? cached
    : localStorage.getItem(`comments_sort_${type}`);
};

export function useCommentState(props: ChangelogCommentsProps) {
  const queryClient = useQueryClient();
  const {
    changelogId,
    changelogTitle,
    type,
    itemType,
    trade,
    inventory,
    suggestion,
    initialComments = [],
    initialUserMap = {},
  } = props;

  // --- Core State ---
  const [isClient, setIsClient] = useState(false);

  // --- Auth & User State ---
  const { isAuthenticated, user, setLoginModal, bans, setBan } =
    useAuthContext();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserPremiumType, setCurrentUserPremiumType] =
    useState<number>(0);

  // --- UI State (Comments) ---
  const [replyingToId, setReplyingToId] = useState<number | null>(null);
  const [replyingToReplyId, setReplyingToReplyId] = useState<number | null>(
    null,
  );
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [updatingCommentId, setUpdatingCommentId] = useState<number | null>(
    null,
  );
  const [expandedComments, setExpandedComments] = useState<Set<number>>(
    new Set(),
  );
  const [expandedReplies, setExpandedReplies] = useState<Set<number>>(
    new Set(),
  );
  const sortPrefKey = `comments_sort_${type}`;
  const [preferredSort, setSortOrder] = useState<string | null>(null);
  const [{ commentsSort }, setCommentParams] = useQueryStates({
    commentsSort: parseAsString,
  });
  const sortOrder = commentsSort ?? preferredSort;
  const [focusedThread, setFocusedThread] = useState<{
    page: number;
    commentId: number;
  } | null>(null);
  const sortGroupsQuery = useQuery({
    queryKey: ["comment-sorts"],
    queryFn: async ({ signal }): Promise<SortGroup[]> => {
      const response = await fetch(`${PUBLIC_API_URL}/v2/comments/sorts`, {
        credentials: "include",
        signal,
      });
      if (!response.ok)
        throw new Error(`Comment sorts request failed (${response.status})`);
      return parseSortGroups(await response.json());
    },
    enabled: Boolean(PUBLIC_API_URL),
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const sortGroups = sortGroupsQuery.data ?? EMPTY_SORT_GROUPS;
  const availableSorts = useMemo(
    () =>
      sortGroups.flatMap((group) =>
        group.options.map((option) => option.value),
      ),
    [sortGroups],
  );

  useEffect(() => {
    setSortOrder(readCommentSortPreference(type));
  }, [type]);

  // --- UI State (Modals & Loading) ---
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportingCommentId, setReportingCommentId] = useState<number | null>(
    null,
  );
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [rateLimitUntil, setRateLimitUntil] = useState<number | null>(null);
  const [rateLimitLabel, setRateLimitLabel] = useState(
    "You're posting too fast.",
  );
  const [reactionRateLimitUntil, setReactionRateLimitUntil] = useState<
    number | null
  >(null);
  const pendingDebounces = useRef<
    Map<
      string,
      {
        timer: ReturnType<typeof setTimeout>;
        initialUserReacted: boolean;
        clickCount: number;
      }
    >
  >(new Map());
  // Comments with a reaction still debouncing or in flight. Realtime syncs skip
  // their threads, or server state from before the request would undo the click.
  const reactingComments = useRef(new Map<number, number>());
  const holdReaction = (id: number, delta: 1 | -1) => {
    const count = (reactingComments.current.get(id) ?? 0) + delta;
    if (count > 0) reactingComments.current.set(id, count);
    else reactingComments.current.delete(id);
  };
  const commentBan = bans["communication"] ?? null;
  const reactionBan = bans["reactions"] ?? null;

  // --- Pagination ---
  const [commentsReady, setCommentsReady] = useState(false);
  const commentType = type === "item" ? itemType || type : type;
  const commentsKey = useMemo(
    () => ["comments", commentType, changelogId],
    [commentType, changelogId],
  );
  const fetchPage = useCallback(
    (targetPage: number, effectiveSort: string | null, signal: AbortSignal) =>
      fetchCommentsPage(
        commentType,
        changelogId,
        targetPage,
        effectiveSort,
        currentUserId,
        signal,
      ),
    [commentType, changelogId, currentUserId],
  );
  const queryEnabled = commentsReady && Boolean(changelogId && PUBLIC_API_URL);
  const listOptions = useMemo(
    () =>
      commentsListQueryOptions(
        commentType,
        changelogId,
        sortOrder,
        currentUserId,
      ),
    [commentType, changelogId, sortOrder, currentUserId],
  );
  const listKey = listOptions.queryKey;
  const commentsQuery = useInfiniteQuery({
    ...listOptions,
    enabled: queryEnabled && !focusedThread,
  });
  // Page numbers from the comment lookup are for the newest sort.
  const threadKey = useMemo(
    () => [...commentsKey, "thread", focusedThread?.page, currentUserId],
    [commentsKey, focusedThread?.page, currentUserId],
  );
  const threadQuery = useQuery({
    queryKey: threadKey,
    queryFn: ({ signal }) =>
      fetchPage(focusedThread?.page ?? 1, "newest", signal),
    enabled: queryEnabled && Boolean(focusedThread),
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const loadedPages = useMemo(
    () =>
      focusedThread
        ? threadQuery.data
          ? [threadQuery.data]
          : []
        : (commentsQuery.data?.pages ?? []),
    [focusedThread, threadQuery.data, commentsQuery.data],
  );
  // Keep pending and confirmed local deletions hidden from stale server snapshots.
  const deletedCommentIds = useRef(new Set<number>());
  const comments = useMemo(() => {
    const all =
      loadedPages.length === 0
        ? focusedThread
          ? []
          : initialComments
        : loadedPages.flatMap((result) => result.comments);
    // New comments shift later pages, so a comment can arrive twice.
    return Array.from(
      new Map(all.map((comment) => [comment.id, comment])).values(),
    )
      .filter(
        (comment) =>
          !deletedCommentIds.current.has(comment.id) &&
          (!focusedThread || comment.id === focusedThread.commentId),
      )
      .map((comment) => ({
        ...comment,
        replies: comment.replies?.filter(
          (reply) => !deletedCommentIds.current.has(reply.id),
        ),
      }));
  }, [loadedPages, focusedThread, initialComments]);
  // Linked comment is no longer on its page: fall back to the full list.
  useEffect(() => {
    if (
      focusedThread &&
      threadQuery.data &&
      !threadQuery.data.comments.some(
        (comment) => comment.id === focusedThread.commentId,
      )
    )
      setFocusedThread(null);
  }, [focusedThread, threadQuery.data]);
  const totalComments = loadedPages[0]?.totalComments ?? 0;
  const hasMore = !focusedThread && commentsQuery.hasNextPage;
  const isFetchingMore = commentsQuery.isFetchingNextPage;
  const loadMoreError = commentsQuery.isFetchNextPageError;
  const { fetchNextPage } = commentsQuery;
  const loadMore = useCallback(() => {
    if (!hasMore || isFetchingMore) return;
    void fetchNextPage({ cancelRefetch: false });
  }, [hasMore, isFetchingMore, fetchNextPage]);
  // Skip the loader for prefetched data, unless a comment link will swap it out.
  const hasPrefetchedList =
    Boolean(commentsQuery.data) &&
    typeof window !== "undefined" &&
    !window.location.hash.startsWith("#comment-");
  const isRefreshingComments =
    (!commentsReady && initialComments.length === 0 && !hasPrefetchedList) ||
    (focusedThread ? threadQuery.isLoading : commentsQuery.isLoading);
  const loadedUserMap = useMemo(
    () => Object.assign({}, ...loadedPages.map((result) => result.userMap)),
    [loadedPages],
  ) as Record<string, UserData>;
  const userData = useMemo(
    () => ({
      ...initialUserMap,
      ...loadedUserMap,
      ...(user
        ? {
            [user.id]: {
              ...initialUserMap[user.id],
              ...loadedUserMap[user.id],
              ...user,
            } as UserData,
          }
        : {}),
    }),
    [initialUserMap, loadedUserMap, user],
  );
  const updateLoadedPages = useCallback(
    (update: (pages: CommentsPage[]) => CommentsPage[]) => {
      if (focusedThread) {
        void queryClient.cancelQueries({ queryKey: threadKey, exact: true });
        queryClient.setQueryData<CommentsPage>(
          threadKey,
          (previous) => previous && update([previous])[0],
        );
        return;
      }
      void queryClient.cancelQueries({ queryKey: listKey, exact: true });
      queryClient.setQueryData<InfiniteData<CommentsPage, number>>(
        listKey,
        (previous) =>
          previous
            ? { ...previous, pages: update(previous.pages) }
            : {
                pages: update([
                  {
                    comments: initialComments,
                    userMap: initialUserMap,
                    totalPages: 1,
                    totalComments: 0,
                    page: 1,
                  },
                ]),
                pageParams: [1],
              },
      );
    },
    [
      queryClient,
      focusedThread,
      threadKey,
      listKey,
      initialComments,
      initialUserMap,
    ],
  );
  const setComments = useCallback(
    (update: React.SetStateAction<CommentData[]>) =>
      updateLoadedPages((pages) => {
        const all = pages.flatMap((p) => p.comments);
        const merged = typeof update === "function" ? update(all) : update;
        // Keep each comment on the page it came from; new ones join the first page.
        const pageOf = new Map<number, number>();
        pages.forEach((p, i) => p.comments.forEach((c) => pageOf.set(c.id, i)));
        return pages.map((p, i) => ({
          ...p,
          comments: merged.filter((c) => (pageOf.get(c.id) ?? 0) === i),
        }));
      }),
    [updateLoadedPages],
  );
  const adjustTotal = useCallback(
    (delta: number) => {
      const bump = (pages: CommentsPage[]) =>
        pages.map((p, i) =>
          i === 0 ? { ...p, totalComments: p.totalComments + delta } : p,
        );
      updateLoadedPages(bump);
      // Thread view edits its own cache; the item page reads the list's total.
      if (focusedThread)
        queryClient.setQueryData<InfiniteData<CommentsPage, number>>(
          listKey,
          (previous) =>
            previous && { ...previous, pages: bump(previous.pages) },
        );
    },
    [updateLoadedPages, focusedThread, queryClient, listKey],
  );
  const commentsRef = useRef(comments);
  commentsRef.current = comments;
  const threadIdOf = (commentId: number) =>
    commentsRef.current.find(
      (c) => c.id === commentId || c.replies?.some((r) => r.id === commentId),
    )?.id;
  const fetchThread = useCallback(
    async (id: number) => {
      const { url, headers } = buildApiFetchRequest(
        PUBLIC_API_URL!,
        `/v2/comments/${id}`,
      );
      const response = await fetch(url, { credentials: "include", headers });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("Failed to fetch comment");
      const { comments, userMap } = flattenComments(
        { items: [await response.json()] },
        currentUserId,
      );
      // Single-thread responses use oldest first; comment lists always use newest first.
      comments[0]?.replies?.sort((a, b) => Number(b.date) - Number(a.date));
      return { comment: comments[0], userMap };
    },
    [currentUserId],
  );
  const syncThread = useCallback(
    async (threadId: number) => {
      const isReacting = () => {
        const thread = commentsRef.current.find((c) => c.id === threadId);
        return (
          !thread ||
          [thread, ...(thread.replies ?? [])].some((c) =>
            reactingComments.current.has(c.id),
          )
        );
      };
      if (isReacting()) return;
      const result = await fetchThread(threadId).catch(() => undefined);
      if (result === undefined || isReacting()) return;
      // API total counts replies, so live reply adds/removals shift it.
      const before = commentsRef.current.find((c) => c.id === threadId);
      if (before && result)
        adjustTotal(
          (result.comment.replies?.length ?? 0) - (before.replies?.length ?? 0),
        );
      updateLoadedPages((pages) =>
        pages.map((p, i) => ({
          ...p,
          comments: result
            ? p.comments.map((c) => (c.id === threadId ? result.comment : c))
            : p.comments.filter((c) => c.id !== threadId),
          userMap:
            i === 0 && result ? { ...p.userMap, ...result.userMap } : p.userMap,
        })),
      );
    },
    [fetchThread, updateLoadedPages, adjustTotal],
  );
  const hasNextPage = commentsQuery.hasNextPage;
  /** A removed top-level comment pulls the next unloaded one onto the last loaded page. */
  const fillLastPage = useCallback(async () => {
    const data =
      queryClient.getQueryData<InfiniteData<CommentsPage, number>>(listKey);
    const lastPage = data?.pageParams.at(-1);
    if (focusedThread || !hasNextPage || lastPage === undefined) return;
    const fresh = await fetchPage(
      lastPage,
      sortOrder,
      new AbortController().signal,
    ).catch(() => null);
    if (!fresh) return;
    updateLoadedPages((pages) => {
      const loaded = new Set(pages.flatMap((p) => p.comments.map((c) => c.id)));
      return pages.map((p, i) =>
        i === pages.length - 1
          ? {
              ...p,
              comments: [
                ...p.comments,
                ...fresh.comments.filter((c) => !loaded.has(c.id)),
              ],
              userMap: { ...p.userMap, ...fresh.userMap },
              totalPages: fresh.totalPages,
            }
          : p,
      );
    });
  }, [
    queryClient,
    listKey,
    focusedThread,
    hasNextPage,
    fetchPage,
    sortOrder,
    updateLoadedPages,
  ]);
  const removeTopLevel = useCallback(
    (id: number) => {
      const thread = commentsRef.current.find((c) => c.id === id);
      if (!thread) return;
      setComments((prev) => prev.filter((c) => c.id !== id));
      // Replies cascade-delete with their parent.
      adjustTotal(-1 - (thread.replies?.length ?? 0));
      void fillLastPage();
    },
    [setComments, adjustTotal, fillLastPage],
  );
  const [newCommentCount, setNewCommentCount] = useState(0);
  const addNewComment = useCallback(
    async (id: number) => {
      if (focusedThread || commentsRef.current.some((c) => c.id === id)) return;
      if (
        sortOrder !== null &&
        sortOrder !== "newest" &&
        sortOrder !== "activity"
      ) {
        adjustTotal(1);
        return;
      }
      const result = await fetchThread(id).catch(() => null);
      if (!result || commentsRef.current.some((c) => c.id === id)) return;
      updateLoadedPages((pages) =>
        pages.map((p, i) =>
          i === 0
            ? {
                ...p,
                comments: [result.comment, ...p.comments],
                userMap: { ...p.userMap, ...result.userMap },
                totalComments: p.totalComments + 1,
              }
            : p,
        ),
      );
      const header = document.querySelector("#comments-top");
      if (header && header.getBoundingClientRect().bottom < 0)
        setNewCommentCount((count) => count + 1);
    },
    [focusedThread, sortOrder, adjustTotal, fetchThread, updateLoadedPages],
  );

  // Controls whether the new comment form is expanded
  const [isCommentFormExpanded, setIsCommentFormExpanded] = useState(false);

  // --- Reactions & :shortcode: emoji map ---
  const emojiStringMap = useEmojiStringMap();
  const availableEmojis = useMemo(
    () => Object.values(emojiStringMap),
    [emojiStringMap],
  );
  const [reactionPickerHoverOpenId, setReactionPickerHoverOpenId] = useState<
    number | null
  >(null);
  const [reactionBreakdownOpenId, setReactionBreakdownOpenId] = useState<
    number | null
  >(null);
  const [reactionPickerInlineOpenId, setReactionPickerInlineOpenId] = useState<
    number | null
  >(null);
  const [breakdownTab, setBreakdownTab] = useState<string>("all");
  const hoverPickerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverPickerCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const hoverInlinePickerTimer = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const hoverInlinePickerCloseTimer = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const reactionSortOrderRef = useRef<Map<number, string[]>>(new Map());

  // Supporter modal hook for handling tier-based restrictions
  const { modalState, closeModal, openModal, COMMENT_CHAR_LIMITS } =
    useSupporterModal();

  const handleCommentLengthError = useCallback(
    (
      data: CommentApiErrorData | null | undefined,
      status: number,
      contentLength: number,
      defaultMessage: string,
    ) => {
      const normalizedError =
        typeof data?.error === "string"
          ? data.error.replace(/_/g, " ").toLowerCase()
          : "";
      const isCharLimitError =
        status === 400 &&
        (normalizedError === "character limit exceeded" ||
          normalizedError === "character limit");

      if (!isCharLimitError) return false;

      toast.error(formatErrorTitle(data?.error), {
        description: data?.message || defaultMessage,
      });

      const effectiveTier =
        currentUserPremiumType > 3 ? 0 : currentUserPremiumType;
      const currentTier =
        typeof data?.current_tier === "number"
          ? data.current_tier
          : effectiveTier;
      const requiredTierFromResponse =
        typeof data?.required_tier === "number"
          ? data.required_tier
          : typeof data?.tier === "number"
            ? data.tier
            : undefined;

      if (currentTier >= 3) {
        return true;
      }

      const tiers = Object.keys(COMMENT_CHAR_LIMITS)
        .map(Number)
        .sort((a, b) => a - b) as Array<keyof typeof COMMENT_CHAR_LIMITS>;

      let requiredTier = requiredTierFromResponse;

      if (requiredTier === undefined) {
        // Find the first tier that satisfies the content length
        for (const tier of tiers) {
          if (contentLength <= COMMENT_CHAR_LIMITS[tier]) {
            requiredTier = tier;
            break;
          }
        }
        // If no tier satisfies it, default to the highest tier
        if (requiredTier === undefined) {
          requiredTier = tiers[tiers.length - 1];
        }
      }

      openModal({
        feature: "comment_length",
        currentTier,
        requiredTier,
        currentLimit:
          typeof data?.character_limit === "number"
            ? data.character_limit
            : COMMENT_CHAR_LIMITS[
                currentTier as keyof typeof COMMENT_CHAR_LIMITS
              ],
        requiredLimit:
          typeof data?.required_limit === "number"
            ? data.required_limit
            : COMMENT_CHAR_LIMITS[
                requiredTier as keyof typeof COMMENT_CHAR_LIMITS
              ],
      });

      return true;
    },
    [COMMENT_CHAR_LIMITS, currentUserPremiumType, openModal],
  );

  const triggerRateLimit = useCallback(
    (seconds: number, action: "posting" | "reacting" = "posting") => {
      if (action === "reacting") {
        setReactionRateLimitUntil(Date.now() + seconds * 1000);
      } else {
        setRateLimitUntil(Date.now() + seconds * 1000);
        setRateLimitLabel("You're posting too fast.");
      }
      toast.error("Too many requests. Please try again shortly.");
    },
    [],
  );

  const handleReact = useCallback(
    (commentId: number, emoji: string) => {
      if (!isLoggedIn) {
        setLoginModal({ open: true });
        return;
      }
      if (reactionBan) return;
      if (
        reactionRateLimitUntil !== null &&
        Date.now() < reactionRateLimitUntil
      )
        return;

      const key = `${commentId}:${emoji}`;
      const existing = pendingDebounces.current.get(key);
      if (!existing) holdReaction(commentId, 1);

      // Capture server truth on the first click of a spam sequence
      let initialUserReacted = existing?.initialUserReacted;
      if (initialUserReacted === undefined) {
        for (const c of comments) {
          if (c.id === commentId) {
            initialUserReacted =
              c.reactions?.find((r) => r.emoji === emoji)?.user_reacted ??
              false;
            break;
          }
          const reply = c.replies?.find((r) => r.id === commentId);
          if (reply) {
            initialUserReacted =
              reply.reactions?.find((r) => r.emoji === emoji)?.user_reacted ??
              false;
            break;
          }
        }
        initialUserReacted = initialUserReacted ?? false;
      }
      const clickCount = (existing?.clickCount ?? 0) + 1;

      // Toggle UI immediately on every click
      const userEntry: ReactionUser | null = user
        ? {
            id: user.id,
            username: user.username,
            avatar_url: user.avatar_url ?? null,
            roblox_avatar: (user as UserData).roblox_avatar ?? null,
            roblox_display_name: (user as UserData).roblox_display_name,
            roblox_username: (user as UserData).roblox_username,
            premiumtype: user.premiumtype,
            settings: user.settings as unknown as ReactionUser["settings"],
          }
        : null;

      const toggleReaction = (
        reactions: CommentReaction[] = [],
      ): CommentReaction[] => {
        const found = reactions.find((r) => r.emoji === emoji);
        if (found?.user_reacted) {
          return reactions
            .map((r) =>
              r.emoji === emoji
                ? {
                    ...r,
                    count: r.count - 1,
                    user_reacted: false,
                    users: (r.users ?? []).filter(
                      (u) => u.id !== currentUserId,
                    ),
                  }
                : r,
            )
            .filter((r) => r.count > 0);
        } else if (found) {
          return reactions.map((r) =>
            r.emoji === emoji
              ? {
                  ...r,
                  count: r.count + 1,
                  user_reacted: true,
                  users: userEntry
                    ? [...(r.users ?? []), userEntry]
                    : (r.users ?? []),
                }
              : r,
          );
        }
        return [
          ...reactions,
          {
            emoji,
            count: 1,
            user_reacted: true,
            users: userEntry ? [userEntry] : [],
          },
        ];
      };

      const applyToggle = (prev: CommentData[]) =>
        prev.map((c) => {
          if (c.id === commentId)
            return { ...c, reactions: toggleReaction(c.reactions) };
          if (c.replies?.some((r) => r.id === commentId)) {
            return {
              ...c,
              replies: c.replies?.map((r) =>
                r.id === commentId
                  ? { ...r, reactions: toggleReaction(r.reactions) }
                  : r,
              ),
            };
          }
          return c;
        });

      setComments(applyToggle);

      // Reset debounce timer
      if (existing) clearTimeout(existing.timer);

      const timer = setTimeout(async () => {
        pendingDebounces.current.delete(key);

        // Even number of clicks = net no-op, UI already back to server state
        if (clickCount % 2 === 0) {
          holdReaction(commentId, -1);
          return;
        }

        // Odd clicks = one net toggle, send the API call
        try {
          const { url: reactBaseUrl, headers: reactHeaders } =
            buildApiFetchRequest(
              PUBLIC_API_URL!,
              `/v2/comments/${commentId}/reactions`,
            );
          const reactUrl = new URL(reactBaseUrl);
          reactUrl.searchParams.set("emoji", emoji);

          const response = await fetch(reactUrl.toString(), {
            method: "POST",
            credentials: "include",
            headers: reactHeaders,
          });

          if (response.ok) {
            void queryClient.invalidateQueries({
              refetchType: "none",
              queryKey: [
                "comments",
                type === "item" ? itemType || type : type,
                changelogId,
              ],
            });
          } else {
            // Revert by toggling once more (odd toggles → one more = back to server state)
            setComments(applyToggle);

            const ban = parseBan(response);
            if (ban) {
              setBan(ban);
              showBanToast(ban);
              return;
            }

            let errorData: CommentApiErrorData | null = null;
            try {
              errorData = await response.json();
            } catch {
              // noop
            }

            if (response.status === 429 || errorData?.error === "rate_limit") {
              const retryHeader = response.headers.get("Retry-After");
              let seconds = 60;
              if (typeof errorData?.try_again === "number") {
                seconds = Math.max(
                  1,
                  errorData.try_again - Math.floor(Date.now() / 1000),
                );
              } else if (retryHeader) {
                seconds = Math.max(1, parseInt(retryHeader, 10));
              }
              triggerRateLimit(seconds, "reacting");
              return;
            }

            toast.error(errorData?.message || "Failed to react");
          }
        } catch {
          setComments(applyToggle);
          toast.error("Failed to react");
        } finally {
          holdReaction(commentId, -1);
        }
      }, 500);

      pendingDebounces.current.set(key, {
        timer,
        initialUserReacted,
        clickCount,
      });
    },
    [
      comments,
      setComments,
      isLoggedIn,
      reactionBan,
      reactionRateLimitUntil,
      setLoginModal,
      triggerRateLimit,
      user,
      currentUserId,
      queryClient,
      type,
      itemType,
      changelogId,
      setBan,
    ],
  );

  useEffect(() => {
    if (!rateLimitUntil) return;
    const ms = rateLimitUntil - Date.now();
    if (ms <= 0) {
      setRateLimitUntil(null);
      return;
    }
    const id = setTimeout(() => setRateLimitUntil(null), ms);
    return () => clearTimeout(id);
  }, [rateLimitUntil]);

  useEffect(() => {
    if (!reactionRateLimitUntil) return;
    const ms = reactionRateLimitUntil - Date.now();
    if (ms <= 0) {
      setReactionRateLimitUntil(null);
      return;
    }
    const id = setTimeout(() => setReactionRateLimitUntil(null), ms);
    return () => clearTimeout(id);
  }, [reactionRateLimitUntil]);

  // Set isClient to true on mount to avoid hydration mismatches for browser-only features
  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    const firstSort = sortGroups[0]?.options[0]?.value;
    if (firstSort) setSortOrder((prev) => prev ?? firstSort);
  }, [sortGroups]);

  useEffect(() => {
    const handlePreference = (e: Event) => {
      const { key, value } = (
        e as CustomEvent<{ key: string; value?: unknown }>
      ).detail;
      if (key === sortPrefKey && typeof value === "string") {
        localStorage.setItem(sortPrefKey, value);
        setSortOrder(value);
      }
    };
    const handlePreferences = (e: Event) => {
      const prefs = (e as CustomEvent<Record<string, unknown>>).detail;
      const incoming = prefs?.[sortPrefKey];
      if (typeof incoming === "string") {
        localStorage.setItem(sortPrefKey, incoming);
        setSortOrder(incoming);
      } else {
        localStorage.removeItem(sortPrefKey);
        setSortOrder(availableSorts[0] ?? null);
      }
    };
    const handlePreferenceDeleted = (e: Event) => {
      const { key } = (e as CustomEvent<{ key: string }>).detail;
      if (key !== sortPrefKey) return;
      localStorage.removeItem(sortPrefKey);
      setSortOrder(availableSorts[0] ?? null);
    };
    window.addEventListener("realtimePreference", handlePreference);
    window.addEventListener("realtimePreferences", handlePreferences);
    window.addEventListener(
      "realtimePreferenceDeleted",
      handlePreferenceDeleted,
    );
    return () => {
      window.removeEventListener("realtimePreference", handlePreference);
      window.removeEventListener("realtimePreferences", handlePreferences);
      window.removeEventListener(
        "realtimePreferenceDeleted",
        handlePreferenceDeleted,
      );
    };
  }, [availableSorts, sortPrefKey]);

  const prepareCommentContentForApi = useCallback(
    (text: string) =>
      cleanCommentText(prepareEmojiShortcodeContentForApi(text)),
    [],
  );

  /** Mirror backend emoji rendering in optimistic/local UI only. */
  const prepareCommentDisplayContent = useCallback(
    (text: string) =>
      cleanCommentText(
        prepareEmojiShortcodeDisplayContent(text, emojiStringMap),
      ),
    [emojiStringMap],
  );

  /**
   * Syncs the local state with the global AuthContext.
   * Listens for both internal context changes and external 'authStateChanged' events
   * to maintain real-time auth state across the UI.
   */
  useEffect(() => {
    // Check if user is logged in
    setIsLoggedIn(!!isAuthenticated);

    // Get current user ID and premium type from auth hook
    if (user) {
      setCurrentUserId(user.id);
      setCurrentUserPremiumType(user.premiumtype || 0);
    } else {
      setCurrentUserId(null);
      setCurrentUserPremiumType(0);
    }

    const handleAuthChange = (event: CustomEvent) => {
      const userData = event.detail;
      if (userData) {
        setIsLoggedIn(true);
        setCurrentUserId(userData.id);
        setCurrentUserPremiumType(userData.premiumtype || 0);
      } else {
        setIsLoggedIn(false);
        setCurrentUserId(null);
        setCurrentUserPremiumType(0);
      }
    };

    // Listen for auth changes
    window.addEventListener(
      "authStateChanged",
      handleAuthChange as EventListener,
    );

    return () => {
      window.removeEventListener(
        "authStateChanged",
        handleAuthChange as EventListener,
      );
    };
  }, [isAuthenticated, user]);

  const refreshCommentsFromServer = useCallback(
    async (force = false) => {
      setCommentsReady(true);
      if (force) await queryClient.invalidateQueries({ queryKey: commentsKey });
    },
    [queryClient, commentsKey],
  );

  const scrolledCommentHash = useRef("");

  // Comment links show just their thread; everything else shows the full list.
  useEffect(() => {
    if (!changelogId) return;
    let ignore = false;
    let timeoutId: ReturnType<typeof setTimeout>;
    const loadComments = () => {
      clearTimeout(timeoutId);
      scrolledCommentHash.current = "";
      setCommentsReady(false);
      timeoutId = setTimeout(async () => {
        const targetId = /^#comment-([1-9][0-9]*)$/.exec(
          window.location.hash,
        )?.[1];
        if (targetId) {
          try {
            const target = await queryClient.fetchQuery({
              queryKey: ["comment-page", targetId, currentUserId],
              queryFn: async ({ signal }) => {
                const { url, headers } = buildApiFetchRequest(
                  PUBLIC_API_URL!,
                  `/v2/comments/${targetId}/page`,
                );
                const response = await fetch(url, {
                  headers,
                  signal,
                  credentials: "include",
                });
                if (!response.ok) throw new Error("Comment not found");
                return response.json();
              },
              staleTime: 60_000,
              gcTime: 5 * 60_000,
              retry: false,
            });
            if (ignore || window.location.hash !== `#comment-${targetId}`)
              return;
            if (
              String(target.item_id) === String(changelogId) &&
              target.item_type?.toLowerCase() === commentType.toLowerCase() &&
              Number.isInteger(target.page) &&
              target.page > 0 &&
              Number.isInteger(target.comment_id)
            ) {
              setExpandedReplies((previous) =>
                new Set(previous).add(target.comment_id),
              );
              setFocusedThread({
                page: target.page,
                commentId: target.comment_id,
              });
              await refreshCommentsFromServer();
              return;
            }
          } catch (error) {
            if (ignore) return;
            log.error("Error locating linked comment", error);
          }
        }
        if (!ignore) {
          setFocusedThread(null);
          await refreshCommentsFromServer();
        }
      }, 300);
    };
    loadComments();
    window.addEventListener("hashchange", loadComments);
    return () => {
      ignore = true;
      clearTimeout(timeoutId);
      window.removeEventListener("hashchange", loadComments);
    };
  }, [
    changelogId,
    commentType,
    currentUserId,
    queryClient,
    refreshCommentsFromServer,
  ]);

  useEffect(() => {
    const hash = window.location.hash;
    if (
      !(
        /^#comment-[1-9][0-9]*$/.test(hash) ||
        (type === "user" && hash === "#comments")
      ) ||
      scrolledCommentHash.current === hash
    )
      return;
    const target = Array.from(
      document.querySelectorAll<HTMLElement>(hash),
    ).find((element) => element.getClientRects().length > 0);
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      scrolledCommentHash.current = hash;
      if (hash === "#comments") return;
      const surface = target.querySelector(".comment-link-surface") ?? target;
      surface.classList.add("comment-link-highlight");
      const path = window.location.pathname;
      const search = window.location.search;
      setTimeout(() => {
        surface.classList.remove("comment-link-highlight");
        if (
          window.location.pathname === path &&
          window.location.search === search &&
          window.location.hash === hash
        ) {
          window.history.replaceState(null, "", path + search);
        }
      }, 10_000);
    });
    return () => cancelAnimationFrame(frame);
  }, [comments, commentsReady, type]);

  // Server broadcasts name the changed comments, so only those threads update.
  // Older broadcasts without updates refresh the list before loading more,
  // skipped if the user is actively typing in any field.
  useEffect(() => {
    const handler = (event: Event) => {
      const updates = (event as CustomEvent<{ updates?: CommentUpdate[] }>)
        .detail?.updates;
      if (updates) {
        const threads = new Set<number>();
        for (const change of updates) {
          if (change.parent_id) threads.add(change.parent_id);
          else if (change.type === "created") void addNewComment(change.id);
          else if (change.type === "deleted") removeTopLevel(change.id);
          else threads.add(change.id);
        }
        threads.forEach((id) => void syncThread(id));
        return;
      }
      const isTyping =
        isCommentFormExpanded ||
        replyingToId !== null ||
        editingCommentId !== null;
      const sortAllowed = sortOrder === "newest" || sortOrder === "activity";
      if (!focusedThread && loadedPages.length <= 1 && !isTyping && sortAllowed)
        void refreshCommentsFromServer(true);
    };
    window.addEventListener("realtimeComments", handler);
    return () => window.removeEventListener("realtimeComments", handler);
  }, [
    addNewComment,
    removeTopLevel,
    syncThread,
    focusedThread,
    loadedPages.length,
    isCommentFormExpanded,
    replyingToId,
    editingCommentId,
    sortOrder,
    refreshCommentsFromServer,
  ]);

  /**
   * Submits a new top-level comment.
   * Optimistically updates the UI before confirming with a silent refresh.
   */
  const handleSubmitComment = async (
    content: string,
    images: string[] = [],
  ): Promise<boolean> => {
    if (
      !isLoggedIn ||
      (!content.trim() && !images.length) ||
      isSubmittingComment ||
      profileCommentsDisabled
    )
      return false;

    const apiContent = prepareCommentContentForApi(content);
    const displayContent = prepareCommentDisplayContent(content);
    setIsSubmittingComment(true);

    try {
      const { url: submitCommentUrl, headers: submitCommentHeaders } =
        buildApiFetchRequest(PUBLIC_API_URL!, "/v2/comments");
      const response = await fetch(submitCommentUrl, {
        method: "POST",
        headers: {
          ...submitCommentHeaders,
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          content: apiContent,
          ...(images.length ? { images } : {}),
          item_id: changelogId,
          item_type: type === "item" ? itemType : type,
        }),
      });

      if (!response.ok) {
        const ban = parseBan(response);
        if (ban) {
          setIsCommentFormExpanded(false);
          setBan(ban);
          showBanToast(ban);
          return false;
        }
        let errorData;
        try {
          errorData = await response.json();
        } catch {
          // Fallback if not JSON
          errorData = null;
        }

        if (response.status === 429 || errorData?.error === "rate_limit") {
          const retryHeader = response.headers.get("Retry-After");
          let seconds = 60;
          if (typeof errorData?.try_again === "number") {
            seconds = Math.max(
              1,
              errorData.try_again - Math.floor(Date.now() / 1000),
            );
          } else if (retryHeader) {
            seconds = Math.max(1, parseInt(retryHeader, 10));
          }
          triggerRateLimit(seconds);
          return false;
        }

        if (
          handleCommentLengthError(
            errorData,
            response.status,
            content.length,
            "Failed to post comment",
          )
        ) {
          return false;
        }

        if (handleCommentApiError(errorData, "Failed to post comment")) {
          return false;
        }

        // If error handler didn't handle it, show the message from API if available
        const errorMessage = errorData?.message || "Failed to post comment";
        toast.error("Error", {
          description: errorMessage,
        });
        return false;
      }

      const addedCommentData = await response.json();

      // Try to extract ID if the backend returned it
      const realId =
        addedCommentData?.id ||
        addedCommentData?.comment_id ||
        addedCommentData?.ID;

      setIsCommentFormExpanded(false);

      // Construct optimistic comment to ensure all fields are present
      const optimisticComment: CommentData = {
        id: realId || Date.now(),
        author: user?.username || "You",
        content: displayContent,
        images,
        date: Math.floor(Date.now() / 1000).toString(),
        item_id:
          type === "user" || type === "theme"
            ? String(changelogId)
            : Number(changelogId),
        item_type: type === "item" ? itemType || type : type,
        user_id: currentUserId || "",
        edited_at: null,
        owner: "",
        parent_id: null,
        ...addedCommentData,
      };

      // Visually add the optimistic comment
      setComments((prev) => [optimisticComment, ...prev]);
      adjustTotal(1);
      clearCommentHash();
      if (focusedThread) {
        setFocusedThread(null);
        void refreshCommentsFromServer(true);
      }

      // Track comment post
      window.rybbit?.event("Comment Posted", { type });
      return true;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to post comment",
      );
      return false;
    } finally {
      setIsSubmittingComment(false);
    }
  };

  /**
   * Submits an edit for an existing comment.
   */
  const handleEditComment = async (
    commentId: number,
    content: string,
  ): Promise<boolean> => {
    if (!content.trim() || updatingCommentId === commentId) return false;

    // Find the original comment to compare content
    const originalComment =
      comments.find((c) => c.id === commentId) ??
      comments.flatMap((c) => c.replies ?? []).find((r) => r.id === commentId);
    if (!originalComment) return false;

    const apiContent = prepareCommentContentForApi(content);
    const displayContent = prepareCommentDisplayContent(content);
    const normalizedOriginalContent = cleanCommentText(originalComment.content);

    // Check if content has actually changed
    if (displayContent === normalizedOriginalContent) {
      toast.error("No Changes Detected", {
        description: "Edit the comment before clicking update.",
      });
      return false;
    }

    try {
      setUpdatingCommentId(commentId);

      const { url: editCommentUrl, headers: editCommentHeaders } =
        buildApiFetchRequest(PUBLIC_API_URL!, `/v2/comments/${commentId}`);
      const response = await fetch(editCommentUrl, {
        method: "PATCH",
        headers: { ...editCommentHeaders, "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content: apiContent }),
      });

      if (!response.ok) {
        const ban = parseBan(response);
        if (ban) {
          setBan(ban);
          showBanToast(ban);
          return false;
        }
        let errorData;
        try {
          errorData = await response.json();
        } catch {
          // Fallback if not JSON
          errorData = null;
        }

        if (response.status === 429 || errorData?.error === "rate_limit") {
          const retryHeader = response.headers.get("Retry-After");
          let seconds = 60;
          if (typeof errorData?.try_again === "number") {
            seconds = Math.max(
              1,
              errorData.try_again - Math.floor(Date.now() / 1000),
            );
          } else if (retryHeader) {
            seconds = Math.max(1, parseInt(retryHeader, 10));
          }
          triggerRateLimit(seconds);
          return false;
        }

        if (
          handleCommentLengthError(
            errorData,
            response.status,
            content.length,
            "Failed to edit comment",
          )
        ) {
          return false;
        }

        if (handleCommentApiError(errorData, "Failed to edit comment")) {
          return false;
        }

        // If error handler didn't handle it, show the message from API if available
        const errorMessage = errorData?.message || "Failed to edit comment";
        toast.error("Error", {
          description: errorMessage,
        });
        return false;
      }

      const updatedCommentResponse = await response.json();
      const normalizedUpdate = normalizeEditedCommentPayload(
        updatedCommentResponse,
      );

      toast.success("Comment edited successfully.");
      setEditingCommentId(null);

      const applyEdit = (c: CommentData): CommentData => {
        if (c.id !== commentId) return c;
        return {
          ...c,
          ...(normalizedUpdate || {}),
          content: normalizedUpdate?.content ?? displayContent,
          edited_at:
            normalizedUpdate?.edited_at !== undefined
              ? normalizedUpdate.edited_at
              : Math.floor(Date.now() / 1000).toString(),
        };
      };

      setComments((prev) =>
        prev.map((c) => ({
          ...applyEdit(c),
          replies: c.replies?.map(applyEdit),
        })),
      );

      // Keep local state synced with canonical backend shape for replies/comments.
      void syncThread(threadIdOf(commentId) ?? commentId);

      // Track comment edit
      window.rybbit?.event("Comment Edited", { type });
      return true;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to edit comment",
      );
      return false;
    } finally {
      setUpdatingCommentId(null);
    }
  };

  /**
   * Deletes a comment. Optimistically removes it from the UI.
   */
  const handleDeleteComment = async (commentId: number) => {
    if (deletedCommentIds.current.has(commentId)) return;
    const previousComments = commentsRef.current;
    const parent = previousComments.find(
      (c) => c.id === commentId || c.replies?.some((r) => r.id === commentId),
    );
    const isTopLevel = parent?.id === commentId;
    const removed = isTopLevel
      ? parent
      : parent?.replies?.find((r) => r.id === commentId);
    if (!removed) return;
    const threadId = threadIdOf(commentId);
    deletedCommentIds.current.add(commentId);
    setComments((prev) =>
      isTopLevel
        ? prev.filter((c) => c.id !== commentId)
        : prev.map((c) => ({
            ...c,
            replies: c.replies?.filter((r) => r.id !== commentId),
          })),
    );

    try {
      const { url: deleteCommentUrl, headers: deleteCommentHeaders } =
        buildApiFetchRequest(PUBLIC_API_URL!, `/v2/comments/${commentId}`);
      const response = await fetch(deleteCommentUrl, {
        method: "DELETE",
        credentials: "include",
        headers: deleteCommentHeaders,
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        log.error("delete comment failed", { status: response.status, body });
        throw new Error("Failed to delete comment");
      }
      if (isTopLevel) {
        adjustTotal(-1 - (removed.replies?.length ?? 0));
        void fillLastPage();
      } else if (threadId) {
        adjustTotal(-1);
        void syncThread(threadId);
      }
      // Comment successfully deleted, track with analytics
      window.rybbit?.event("Comment Deleted", { type });
    } catch (err) {
      // Restore only this deletion; other in-flight changes must survive.
      deletedCommentIds.current.delete(commentId);
      setComments((prev) => {
        if (isTopLevel) {
          if (prev.some((c) => c.id === commentId)) return prev;
          const index = previousComments.findIndex((c) => c.id === commentId);
          return [...prev.slice(0, index), removed, ...prev.slice(index)];
        }
        return prev.map((c) =>
          c.id === threadId
            ? {
                ...c,
                replies: c.replies?.some((r) => r.id === commentId)
                  ? c.replies
                  : [...(c.replies ?? []), removed].sort(
                      (a, b) => Number(b.date) - Number(a.date),
                    ),
              }
            : c,
        );
      });
      toast.error(
        err instanceof Error ? err.message : "Failed to delete comment",
      );
    }
  };

  const filteredComments = comments;

  const currentComments: (ThreadedComment | MoreItem)[] = comments.map(
    (comment) => ({ ...comment, depth: 0 }),
  );

  // Focus the new comment textarea when the form expands
  useEffect(() => {
    if (!isCommentFormExpanded) return;
    const textarea = document.getElementById(
      "new-comment-textarea",
    ) as HTMLTextAreaElement | null;
    textarea?.focus({ preventScroll: true });
  }, [isCommentFormExpanded]);

  // Focus the reply textarea when a reply form opens
  useEffect(() => {
    if (replyingToId === null) return;
    const textarea = document.getElementById(
      `reply-textarea-${replyingToId}`,
    ) as HTMLTextAreaElement | null;
    textarea?.focus();
  }, [replyingToId]);

  function clearCommentHash() {
    if (/^#comment-[1-9][0-9]*$/.test(window.location.hash)) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    }
  }

  const handleSortChange = (order: string) => {
    clearCommentHash();
    localStorage.setItem(sortPrefKey, order);
    setSortOrder(order);
    setFocusedThread(null);
    void setCommentParams({ commentsSort: order }, { history: "push" });
    window.dispatchEvent(
      new CustomEvent("sendRealtimePreference", {
        detail: { key: sortPrefKey, value: order },
      }),
    );
  };

  const toggleReplies = (commentId: number) => {
    setExpandedReplies((prev) => {
      const next = new Set(prev);
      if (next.has(commentId)) next.delete(commentId);
      else next.add(commentId);
      return next;
    });
  };

  const toggleCommentExpand = (commentId: number) => {
    setExpandedComments((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(commentId)) {
        newSet.delete(commentId);
      } else {
        newSet.add(commentId);
      }
      return newSet;
    });
  };

  /**
   * Submits a reply to an existing comment.
   */
  const handleSubmitReply = async (
    parentId: number,
    content: string,
    images: string[] = [],
  ): Promise<boolean> => {
    if (
      !isLoggedIn ||
      (!content.trim() && !images.length) ||
      isSubmittingComment ||
      profileCommentsDisabled
    )
      return false;

    const apiContent = prepareCommentContentForApi(content);
    const displayContent = prepareCommentDisplayContent(content);
    setIsSubmittingComment(true);

    try {
      const { url: submitReplyUrl, headers: submitReplyHeaders } =
        buildApiFetchRequest(PUBLIC_API_URL!, "/v2/comments");
      const response = await fetch(submitReplyUrl, {
        method: "POST",
        headers: { ...submitReplyHeaders, "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          content: apiContent,
          ...(images.length ? { images } : {}),
          item_id: changelogId,
          item_type: type === "item" ? itemType : type,
          parent_id: replyingToReplyId ?? parentId,
        }),
      });

      if (!response.ok) {
        const ban = parseBan(response);
        if (ban) {
          setReplyingToId(null);
          setReplyingToReplyId(null);
          setBan(ban);
          showBanToast(ban);
          return false;
        }
        let errorData;
        try {
          errorData = await response.json();
        } catch {
          // Fallback if not JSON
          errorData = null;
        }

        if (response.status === 429 || errorData?.error === "rate_limit") {
          const retryHeader = response.headers.get("Retry-After");
          let seconds = 60;
          if (typeof errorData?.try_again === "number") {
            seconds = Math.max(
              1,
              errorData.try_again - Math.floor(Date.now() / 1000),
            );
          } else if (retryHeader) {
            seconds = Math.max(1, parseInt(retryHeader, 10));
          }
          triggerRateLimit(seconds);
          return false;
        }

        if (
          handleCommentLengthError(
            errorData,
            response.status,
            content.length,
            "Failed to post reply",
          )
        ) {
          return false;
        }

        if (handleCommentApiError(errorData, "Failed to post reply")) {
          return false;
        }

        // If error handler didn't handle it, show the message from API if available
        const errorMessage = errorData?.message || "Failed to post reply";
        toast.error("Error", {
          description: errorMessage,
        });
        return false;
      }

      const addedReplyData = await response.json();

      // Try to extract ID if the backend returned it
      const realId =
        addedReplyData?.id || addedReplyData?.comment_id || addedReplyData?.ID;

      setReplyingToId(null);
      setReplyingToReplyId(null);

      // Construct optimistic reply
      const optimisticReply: CommentData = {
        id: realId || Date.now(),
        author: user?.username || "You",
        content: displayContent,
        images,
        date: Math.floor(Date.now() / 1000).toString(),
        item_id:
          type === "user" || type === "theme"
            ? String(changelogId)
            : Number(changelogId),
        item_type: type === "item" ? itemType || type : type,
        user_id: currentUserId || "",
        edited_at: null,
        owner: "",
        parent_id: replyingToReplyId ?? parentId,
        ...addedReplyData,
      };

      // Prepend only — matches API reply order (newest at index 0); no client re-sort.
      setComments((prev) =>
        prev.map((c) =>
          c.id === parentId
            ? { ...c, replies: [optimisticReply, ...(c.replies ?? [])] }
            : c,
        ),
      );
      setExpandedReplies((prev) => new Set([...prev, parentId]));
      adjustTotal(1);

      void syncThread(parentId);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to post reply");
      return false;
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleEditClick = (commentId: number) => {
    const comment =
      filteredComments.find((c) => c.id === commentId) ??
      filteredComments
        .flatMap((c) => c.replies ?? [])
        .find((r) => r.id === commentId);
    if (comment) {
      setReplyingToId(null);
      setReplyingToReplyId(null);
      setEditingCommentId(commentId);
      // Delay focus until after the dropdown closes and returns focus to its trigger
      setTimeout(() => {
        const textarea = document.querySelector<HTMLTextAreaElement>(
          `#edit-textarea-${commentId}`,
        );
        if (textarea) {
          textarea.focus();
          const len = textarea.value.length;
          textarea.setSelectionRange(len, len);
        }
      }, 50);
    }
  };

  const handleReportClick = (commentId: number) => {
    if (!isAuthenticated) {
      toast.info("You must be logged in to report comments");
      setLoginModal({ open: true });
      return;
    }

    setReportingCommentId(commentId);
    setReportModalOpen(true);
  };

  const handleReportSubmit = async (reason: string) => {
    if (!reason.trim() || !reportingCommentId) return;

    const toastId = toast.loading("Submitting report...");
    try {
      const sanitizedReason = sanitizeText(reason.trim());
      const { url: reportUrl, headers: reportHeaders } = buildApiFetchRequest(
        PUBLIC_API_URL,
        `/v2/comments/${reportingCommentId}/reports`,
      );
      const response = await fetch(reportUrl, {
        method: "POST",
        credentials: "include",
        headers: { ...reportHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: sanitizedReason,
        }),
      });

      if (!response.ok) {
        const ban = parseBan(response);
        if (ban) {
          setBan(ban);
          toast.dismiss(toastId);
          showBanToast(ban);
          return;
        }
        throw new Error(
          await getResponseErrorMessage(response, "Failed to submit report"),
        );
      }

      toast.success("Report submitted", { id: toastId });
      setReportModalOpen(false);
      setReportReason("");
      setReportingCommentId(null);
    } catch (err) {
      log.error("Error reporting comment:", err);
      toast.error(
        err instanceof Error ? err.message : "Failed to submit report",
        { id: toastId },
      );
    }
  };

  const showAllComments = () => {
    clearCommentHash();
    setFocusedThread(null);
    document
      .querySelector("#comments-top")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  const getStableReactionOrder = (
    id: number,
    reactions: CommentReaction[],
  ): CommentReaction[] => {
    const currentEmojis = new Set(reactions.map((r) => r.emoji));
    const stored = reactionSortOrderRef.current.get(id);
    if (stored) {
      const validOrder = stored.filter((e) => currentEmojis.has(e));
      const newEmojis = reactions
        .filter((r) => !validOrder.includes(r.emoji))
        .sort((a, b) => b.count - a.count)
        .map((r) => r.emoji);
      const order = [...validOrder, ...newEmojis];
      reactionSortOrderRef.current.set(id, order);
      return order
        .map((e) => reactions.find((r) => r.emoji === e))
        .filter((r): r is CommentReaction => r !== undefined);
    }
    const sorted = [...reactions].sort((a, b) => b.count - a.count);
    reactionSortOrderRef.current.set(
      id,
      sorted.map((r) => r.emoji),
    );
    return sorted;
  };

  const isRateLimited =
    reactionRateLimitUntil !== null && Date.now() < reactionRateLimitUntil;
  const isPostRateLimited =
    rateLimitUntil !== null && Date.now() < rateLimitUntil;
  const isProfileOwner =
    type === "user" && currentUserId === String(changelogId);
  const profileCommentsDisabled =
    type === "user" && props.allowProfileComments === false && !isProfileOwner;
  const isBlocked =
    isPostRateLimited || !!commentBan || profileCommentsDisabled;

  const containerBgClass = "bg-secondary-bg";

  const canDeleteAnyComment =
    (user as UserData | null)?.flags?.some(
      (f) =>
        (f.flag === "is_owner" || f.flag === "website_moderator") &&
        f.enabled === true,
    ) ?? false;

  return {
    profileCommentsDisabled,
    isProfileOwner,
    changelogId,
    changelogTitle,
    type,
    itemType,
    trade,
    inventory,
    suggestion,
    comments,
    setComments,
    userData,
    isClient,
    isLoggedIn,
    currentUserId,
    replyingToId,
    setReplyingToId,
    replyingToReplyId,
    setReplyingToReplyId,
    editingCommentId,
    setEditingCommentId,
    updatingCommentId,
    expandedComments,
    expandedReplies,
    sortOrder,
    sortGroups,
    reportModalOpen,
    setReportModalOpen,
    reportReason,
    setReportReason,
    reportingCommentId,
    setReportingCommentId,
    isSubmittingComment,
    isRefreshingComments,
    verificationRequired:
      (focusedThread ? threadQuery.error : commentsQuery.error)?.message ===
      VERIFICATION_REQUIRED_MESSAGE,
    rateLimitUntil,
    rateLimitLabel,
    reactionRateLimitUntil,
    commentBan,
    reactionBan,
    totalComments,
    hasMore,
    loadedPageCount: loadedPages.length,
    isFetchingMore,
    loadMoreError,
    loadMore,
    focusedThread,
    showAllComments,
    newCommentCount,
    setNewCommentCount,
    isCommentFormExpanded,
    setIsCommentFormExpanded,
    availableEmojis,
    emojiStringMap,
    reactionPickerHoverOpenId,
    setReactionPickerHoverOpenId,
    reactionBreakdownOpenId,
    setReactionBreakdownOpenId,
    reactionPickerInlineOpenId,
    setReactionPickerInlineOpenId,
    breakdownTab,
    setBreakdownTab,
    hoverPickerTimer,
    hoverPickerCloseTimer,
    hoverInlinePickerTimer,
    hoverInlinePickerCloseTimer,
    modalState,
    openModal,
    closeModal,
    filteredComments,
    currentComments,
    isRateLimited,
    isPostRateLimited,
    isBlocked,
    containerBgClass,
    handleReact,
    handleSubmitComment,
    handleEditComment,
    handleDeleteComment,
    handleSubmitReply,
    handleEditClick,
    handleReportClick,
    handleReportSubmit,
    handleSortChange,
    toggleReplies,
    toggleCommentExpand,
    getStableReactionOrder,
    setLoginModal,
    canDeleteAnyComment,
  };
}
