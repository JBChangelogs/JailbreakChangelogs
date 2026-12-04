import { parseValueString } from "@/components/Values/Calculator/calculatorUtils";
import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from "react";
import { useAuthContext } from "@/contexts/AuthContext";
import { trackEvent } from "@/utils/analytics/rybbit";
import { trackWebEvent } from "@/utils/analytics/web";
import { warmEmbed } from "@/lib/warmEmbed";
import { TradeItem } from "@/types/trading";
import { UserData } from "@/types/auth";
import { ItemGrid } from "./ItemGrid";
import { TradeSideHeading } from "@/components/Values/Calculator/TradeSideHeading";
import { TradeSideActions } from "@/components/Values/Calculator/TradeSideActions";
import { TradeSummaryBar } from "@/components/Values/Calculator/TradeSummaryBar";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import Link from "next/link";
import { useSupporterModal } from "@/hooks/useSupporterModal";
import SupporterModal from "../Modals/SupporterModal";
import { Icon } from "../ui/IconWrapper";
import { Button as UiButton } from "@/components/ui/button";
import {
  safeLocalStorage,
  safeGetJSON,
  safeSetJSON,
} from "@/utils/storage/safeStorage";
import { DndContext, DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { DroppableZone } from "@/components/dnd/DroppableZone";
import { CustomDragOverlay } from "@/components/dnd/DragOverlay";
import {
  isCustomTradeItem,
  tradeItemIdsEqual,
} from "@/utils/trading/tradeItems";
import TradeItemPickerV2 from "./TradeItemPickerV2";
import { InventoryLoadErrorNotice } from "@/components/Inventory/InventoryLoadErrorNotice";
import { sanitizeText } from "@/utils/ui/sanitizeText";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getResponseErrorMessage } from "@/utils/api/api";
import { buildApiFetchRequest } from "@/utils/api/apiDevToken";
import { createLogger } from "@/services/logger";
import { RateLimitBanner } from "@/components/ui/RateLimitBanner";
import { getCachedPreference } from "@/utils/preferences/realtimePreferencesCache";
import { fetchTradeItemsByIds } from "@/utils/api/fetchTradeItemsByIds";

const log = createLogger("UI");

interface TradeAdFormProps {
  onSuccess?: (createdTrade?: unknown) => void;
  items?: TradeItem[];
  useCatalogApi?: boolean;
  suggestedTradeNote?: string | null;
  autoFillSuggestedTradeNote?: boolean;
  itemsInputMode?: "values" | "inventory";
  onItemsInputModeChange?: (mode: "values" | "inventory") => void;
  inventoryStatus?: "idle" | "loading" | "loaded" | "error";
  inventoryError?: string | null;
  inventoryNotFound?: boolean;
  inventoryCopies?: Record<number, number>;
  favoriteIds?: number[];
  onToggleFavorite?: (
    itemId: number,
    isFavorited: boolean,
    item?: Pick<TradeItem, "id" | "name" | "type">,
  ) => void;
}

interface UserPremiumTier {
  tier: number;
  name: string;
  durations: number[];
}

const PREMIUM_TIERS: UserPremiumTier[] = [
  { tier: 0, name: "Free", durations: [6] },
  { tier: 1, name: "Supporter 1", durations: [6, 12] },
  { tier: 2, name: "Supporter 2", durations: [6, 12, 24] },
  { tier: 3, name: "Supporter 3", durations: [6, 12, 24, 48] },
];
const EXPIRATION_OPTIONS = [6, 12, 24, 48];

const CUSTOM_TRADE_TYPES = [
  { id: "adds", label: "Adds" },
  { id: "overpays", label: "Overpays" },
  { id: "upgrades", label: "Upgrades" },
  { id: "downgrades", label: "Downgrades" },
  { id: "collectors", label: "Collectors" },
  { id: "rares", label: "Rares" },
  { id: "demands", label: "Demands" },
  { id: "og owners", label: "OG Owners" },
] as const;

interface TradeFormDraft {
  offering: TradeItem[];
  requesting: TradeItem[];
  note?: string;
  expiration?: number | null;
}

type V2CreateTradeItem =
  | {
      id: string;
    }
  | {
      id: string;
      amount: number;
      duped?: boolean;
      og?: boolean;
    };

export const TradeAdForm: React.FC<TradeAdFormProps> = ({
  onSuccess,
  items = [],
  useCatalogApi = false,
  suggestedTradeNote = null,
  autoFillSuggestedTradeNote = false,
  itemsInputMode,
  onItemsInputModeChange,
  inventoryStatus = "idle",
  inventoryError = null,
  inventoryNotFound = false,
  inventoryCopies,
  favoriteIds,
  onToggleFavorite,
}) => {
  const [loading, setLoading] = useState(true);
  const [offeringItems, setOfferingItems] = useState<TradeItem[]>([]);
  const [requestingItems, setRequestingItems] = useState<TradeItem[]>([]);
  const [pickerActiveSide, setPickerActiveSide] = useState<
    "offering" | "requesting"
  >("offering");
  const [submitting, setSubmitting] = useState(false);
  const [rateLimitUntil, setRateLimitUntil] = useState<number | null>(null);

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
  const [userPremiumTier, setUserPremiumTier] = useState<UserPremiumTier>(
    PREMIUM_TIERS[0],
  );
  const [expirationHours, setExpirationHours] = useState<number | null>(null);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [showClearConfirmModal, setShowClearConfirmModal] = useState(false);
  const [tradeNote, setTradeNote] = useState("");
  const [userData, setUserData] = useState<UserData | null>(null);
  const didAutoFillSuggestedNoteRef = React.useRef(false);
  const restoreDecisionRef = useRef<"pending" | "restore" | "new">("pending");
  const tradeAdSyncDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const { modalState, closeModal, checkTradeAdDuration } = useSupporterModal();
  const {
    isAuthenticated,
    isLoading: isAuthLoading,
    user,
    setLoginModal,
  } = useAuthContext();

  const robloxId = (user?.roblox_id ?? "").trim();
  const hasValidRobloxId = /^\d+$/.test(robloxId);
  const isInventoryMode = itemsInputMode === "inventory";
  const showItemSourceTabs = Boolean(itemsInputMode && onItemsInputModeChange);
  const inventoryModeGate =
    showItemSourceTabs &&
    isInventoryMode &&
    (isAuthLoading || !isAuthenticated || !hasValidRobloxId);
  const quickAddAvailable =
    !inventoryModeGate &&
    (isInventoryMode
      ? inventoryStatus === "loaded" && items.length > 0
      : items.length > 0 || useCatalogApi);
  const tradeDraftStorageKey = user?.id ? `tradeAdFormItems:${user.id}` : null;

  useEffect(() => {
    if (!tradeDraftStorageKey) return;
    if (safeLocalStorage.getItem(tradeDraftStorageKey) !== null) return;
    const legacy = safeLocalStorage.getItem("tradeAdFormItems");
    if (legacy === null) return;
    safeLocalStorage.setItem(tradeDraftStorageKey, legacy);
    safeLocalStorage.removeItem("tradeAdFormItems");
  }, [tradeDraftStorageKey]);

  // Drag and drop state
  const [activeItem, setActiveItem] = useState<TradeItem | null>(null);
  const customTradeTypeSet = useMemo<Set<string>>(
    () => new Set(CUSTOM_TRADE_TYPES.map((type) => type.id)),
    [],
  );

  const getTradeItemIdentifier = (item: TradeItem): string =>
    item.instanceId ? String(item.instanceId) : String(item.id);

  const hasCustomOnSide = (sideItems: TradeItem[], customId: string): boolean =>
    sideItems.some(
      (item) =>
        isCustomTradeItem(item) && getTradeItemIdentifier(item) === customId,
    );

  const createCustomTradeItem = (
    customId: string,
    side: "offering" | "requesting",
  ): TradeItem => {
    const customIndex = CUSTOM_TRADE_TYPES.findIndex(
      (type) => type.id === customId,
    );
    return {
      id: -10000 - Math.max(customIndex, 0),
      instanceId: customId,
      name:
        CUSTOM_TRADE_TYPES.find((type) => type.id === customId)?.label ??
        customId,
      type: "Custom",
      cash_value: "N/A",
      duped_value: "N/A",
      is_limited: null,
      is_seasonal: null,
      tradable: 1,
      trend: "N/A",
      demand: "N/A",
      isDuped: false,
      isOG: false,
      side,
    };
  };

  const buildV2CreateItems = (
    selectedItems: TradeItem[],
  ): V2CreateTradeItem[] => {
    const grouped = new Map<string, V2CreateTradeItem>();

    selectedItems.forEach((item) => {
      const identifier = getTradeItemIdentifier(item);
      const isCustom =
        customTradeTypeSet.has(identifier) || isCustomTradeItem(item);
      const key = isCustom
        ? `custom:${identifier}`
        : `${identifier}:${item.isDuped ? 1 : 0}:${item.isOG ? 1 : 0}`;

      const existing = grouped.get(key);
      if (existing) {
        if ("amount" in existing) {
          existing.amount += 1;
        }
        return;
      }

      grouped.set(
        key,
        isCustom
          ? {
              id: identifier,
            }
          : {
              id: identifier,
              amount: 1,
              duped: !!item.isDuped,
              og: !!item.isOG,
            },
      );
    });

    return Array.from(grouped.values());
  };

  const calculateTotalValue = (items: TradeItem[]): number => {
    return items.reduce((sum, item) => {
      const value = item.isDuped ? item.duped_value : item.cash_value;
      return sum + parseValueString(value);
    }, 0);
  };

  const saveItemsToLocalStorage = useCallback(
    (
      offering: TradeItem[],
      requesting: TradeItem[],
      note: string = tradeNote,
    ) => {
      if (isAuthenticated && tradeDraftStorageKey) {
        safeSetJSON(tradeDraftStorageKey, {
          offering,
          requesting,
          note,
          expiration: expirationHours,
        });
      }
    },
    [isAuthenticated, tradeDraftStorageKey, tradeNote, expirationHours],
  );

  useEffect(() => {
    let cancelled = false;
    const handlePreference = async (e: Event) => {
      const { key, value } = (e as CustomEvent<{ key: string; value: unknown }>)
        .detail;
      if (key !== "trade_ad_items" || typeof value !== "string" || !value)
        return;

      try {
        const remote = JSON.parse(value) as {
          offering?: {
            id?: number;
            instanceId?: string;
            isDuped: boolean;
            isOG: boolean;
          }[];
          requesting?: {
            id?: number;
            instanceId?: string;
            isDuped: boolean;
            isOG: boolean;
          }[];
          note?: string;
          expiration?: number | null;
        };
        const resolved = await fetchTradeItemsByIds(
          [...(remote.offering ?? []), ...(remote.requesting ?? [])]
            .map((it) => it.id)
            .filter((id): id is number => id !== undefined),
          items,
        );
        if (cancelled) return;
        const byId = new Map(resolved.map((it) => [it.id, it]));
        const rehydrate = (
          compactItems: {
            id?: number;
            instanceId?: string;
            isDuped: boolean;
            isOG: boolean;
          }[],
          side: "offering" | "requesting",
        ): TradeItem[] =>
          (compactItems ?? [])
            .map(({ id, instanceId, isDuped, isOG }) => {
              if (instanceId && customTradeTypeSet.has(instanceId)) {
                return createCustomTradeItem(instanceId, side);
              }
              if (id === undefined) return null;
              const base = byId.get(id);
              if (!base) return null;
              return { ...base, isDuped, isOG } as TradeItem;
            })
            .filter((it) => it !== null) as TradeItem[];

        const hydOff = rehydrate(remote.offering ?? [], "offering");
        const hydReq = rehydrate(remote.requesting ?? [], "requesting");
        const remoteNote = remote.note ?? "";
        const remoteExpiration = remote.expiration ?? null;

        if (restoreDecisionRef.current === "new") return;

        if (tradeDraftStorageKey)
          safeSetJSON(tradeDraftStorageKey, {
            offering: hydOff,
            requesting: hydReq,
            note: remoteNote,
            expiration: remoteExpiration,
          });

        if (restoreDecisionRef.current === "restore") {
          setOfferingItems(hydOff);
          setRequestingItems(hydReq);
          setTradeNote(remoteNote);
          setExpirationHours(remoteExpiration);
        } else if (
          hydOff.length > 0 ||
          hydReq.length > 0 ||
          remoteNote.length > 0
        ) {
          setShowRestoreModal(true);
        }
      } catch {
        // ignore malformed
      }
    };

    const handlePreferenceDeleted = (e: Event) => {
      const { key } = (e as CustomEvent<{ key: string }>).detail;
      if (key !== "trade_ad_items") return;
      setOfferingItems([]);
      setRequestingItems([]);
      setTradeNote("");
      setExpirationHours(null);
      restoreDecisionRef.current = "new";
      if (tradeDraftStorageKey)
        safeLocalStorage.removeItem(tradeDraftStorageKey);
    };

    const handlePreferences = (e: Event) => {
      const preferences = (e as CustomEvent<Record<string, unknown>>).detail;
      const value = preferences?.trade_ad_items;
      if (typeof value === "string" && value) {
        handlePreference(
          new CustomEvent("realtimePreference", {
            detail: { key: "trade_ad_items", value },
          }),
        );
      } else {
        handlePreferenceDeleted(
          new CustomEvent("realtimePreferenceDeleted", {
            detail: { key: "trade_ad_items" },
          }),
        );
      }
    };

    const cached = getCachedPreference("trade_ad_items");
    if (typeof cached === "string" && cached) {
      handlePreference(
        new CustomEvent("realtimePreference", {
          detail: { key: "trade_ad_items", value: cached },
        }),
      );
    }

    window.addEventListener("realtimePreference", handlePreference);
    window.addEventListener("realtimePreferences", handlePreferences);
    window.addEventListener(
      "realtimePreferenceDeleted",
      handlePreferenceDeleted,
    );
    return () => {
      cancelled = true;
      window.removeEventListener("realtimePreference", handlePreference);
      window.removeEventListener("realtimePreferences", handlePreferences);
      window.removeEventListener(
        "realtimePreferenceDeleted",
        handlePreferenceDeleted,
      );
    };
  }, [items, customTradeTypeSet, tradeDraftStorageKey]);

  const syncItemsToPreference = (
    offering: TradeItem[],
    requesting: TradeItem[],
    noteOverride?: string,
    expirationOverride?: number | null,
  ) => {
    if (tradeAdSyncDebounceRef.current)
      clearTimeout(tradeAdSyncDebounceRef.current);
    tradeAdSyncDebounceRef.current = setTimeout(() => {
      const serializeItem = (it: TradeItem) =>
        it.instanceId && customTradeTypeSet.has(String(it.instanceId))
          ? { instanceId: it.instanceId, isDuped: false, isOG: false }
          : { id: it.id, isDuped: it.isDuped || false, isOG: it.isOG || false };
      const compact = {
        offering: offering.map(serializeItem),
        requesting: requesting.map(serializeItem),
        note: noteOverride !== undefined ? noteOverride : tradeNote,
        expiration:
          expirationOverride !== undefined
            ? expirationOverride
            : expirationHours,
      };
      window.dispatchEvent(
        new CustomEvent("sendRealtimePreference", {
          detail: { key: "trade_ad_items", value: JSON.stringify(compact) },
        }),
      );
    }, 1000);
  };

  useEffect(() => {
    if (user) {
      setUserData(user);
      const tier =
        PREMIUM_TIERS.find((t) => t.tier === user.premiumtype) ||
        PREMIUM_TIERS[0];
      setUserPremiumTier(tier);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    restoreDecisionRef.current = "pending";
    setOfferingItems([]);
    setRequestingItems([]);
    setTradeNote("");
    setExpirationHours(null);
    didAutoFillSuggestedNoteRef.current = false;

    if (!isAuthenticated || !tradeDraftStorageKey) return;

    try {
      const storedItems = safeGetJSON<TradeFormDraft>(tradeDraftStorageKey, {
        offering: [],
        requesting: [],
        note: "",
      });
      if (storedItems) {
        const { offering = [], requesting = [], note = "" } = storedItems;
        if (offering.length > 0 || requesting.length > 0 || note.length > 0) {
          setShowRestoreModal(true);
          return;
        }
      }
      restoreDecisionRef.current = "new";
    } catch (error) {
      log.error("Failed to parse stored items from localStorage:", error);
      safeLocalStorage.removeItem(tradeDraftStorageKey);
    }
  }, [isAuthenticated, tradeDraftStorageKey, user?.id]);

  useEffect(() => {
    if (!autoFillSuggestedTradeNote) return;
    if (!suggestedTradeNote || !suggestedTradeNote.trim()) return;
    if (didAutoFillSuggestedNoteRef.current) return;
    if (tradeNote.trim()) return;

    didAutoFillSuggestedNoteRef.current = true;
    setTradeNote(suggestedTradeNote);
    saveItemsToLocalStorage(offeringItems, requestingItems, suggestedTradeNote);
  }, [
    autoFillSuggestedTradeNote,
    suggestedTradeNote,
    tradeNote,
    offeringItems,
    requestingItems,
    saveItemsToLocalStorage,
  ]);

  const handleRestoreItems = () => {
    try {
      restoreDecisionRef.current = "restore";
      if (!tradeDraftStorageKey) return;
      const storedItems = safeGetJSON<TradeFormDraft>(tradeDraftStorageKey, {
        offering: [],
        requesting: [],
        note: "",
      });
      if (storedItems) {
        const {
          offering = [],
          requesting = [],
          note = "",
          expiration,
        } = storedItems;
        setOfferingItems(offering || []);
        setRequestingItems(requesting || []);
        setTradeNote(note || "");
        if (expiration != null) setExpirationHours(expiration);
      }
    } catch (error) {
      log.error("Failed to restore items from localStorage:", error);
    } finally {
      setShowRestoreModal(false);
    }
  };

  const handleStartNewTradeAd = () => {
    restoreDecisionRef.current = "new";
    if (tradeDraftStorageKey) safeLocalStorage.removeItem(tradeDraftStorageKey);
    setOfferingItems([]);
    setRequestingItems([]);
    setTradeNote("");
    setExpirationHours(null);
    setShowRestoreModal(false);
    setShowClearConfirmModal(false);
    if (tradeAdSyncDebounceRef.current)
      clearTimeout(tradeAdSyncDebounceRef.current);
    window.dispatchEvent(
      new CustomEvent("sendRealtimePreference", {
        detail: { key: "trade_ad_items", delete: true },
      }),
    );
  };

  const handleAddItem = (
    item: TradeItem,
    side: "offering" | "requesting",
    method: "click" | "drag" = "click",
  ): boolean => {
    const currentItems = side === "offering" ? offeringItems : requestingItems;
    const itemIdentifier = getTradeItemIdentifier(item);
    if (
      isCustomTradeItem(item) &&
      customTradeTypeSet.has(itemIdentifier) &&
      hasCustomOnSide(currentItems, itemIdentifier)
    ) {
      toast.error(`"${item.name}" can only be added once on the ${side} side`);
      return false;
    }

    if (side === "offering") {
      const newOfferingItems = [...offeringItems, item];
      setOfferingItems(newOfferingItems);
      saveItemsToLocalStorage(newOfferingItems, requestingItems, tradeNote);
      syncItemsToPreference(newOfferingItems, requestingItems);
    } else {
      const newRequestingItems = [...requestingItems, item];
      setRequestingItems(newRequestingItems);
      saveItemsToLocalStorage(offeringItems, newRequestingItems, tradeNote);
      syncItemsToPreference(offeringItems, newRequestingItems);
    }
    trackWebEvent("trade_item_add", {
      side,
      method,
      source: isCustomTradeItem(item)
        ? "custom"
        : isInventoryMode
          ? "inventory"
          : "catalog",
    });
    return true;
  };

  const handleAddCustomType = (
    customId: string,
    side: "offering" | "requesting",
  ) => {
    const customItem = createCustomTradeItem(customId, side);
    handleAddItem(customItem, side);
  };

  // Drag and drop handlers
  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    if (active.data.current?.type === "item-card") {
      setActiveItem(active.data.current.item as TradeItem);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveItem(null);

    if (!over) return;

    const item = active.data.current?.item as TradeItem;
    if (!item) return;

    // Determine which side to add to based on drop zone
    let side: "offering" | "requesting" | null = null;
    if (over.id === "offering-drop-zone") {
      side = "offering";
    } else if (over.id === "requesting-drop-zone") {
      side = "requesting";
    }

    if (side) {
      handleAddItem(item, side, "drag");
    }
  };

  const handleRemoveItem = (
    itemToRemove: TradeItem,
    side: "offering" | "requesting",
    removeAll = false,
  ) => {
    const removePredicate = (item: TradeItem) =>
      tradeItemIdsEqual(item.id, itemToRemove.id) &&
      !!item.isDuped === !!itemToRemove.isDuped &&
      !!item.isOG === !!itemToRemove.isOG &&
      getTradeItemIdentifier(item) === getTradeItemIdentifier(itemToRemove);

    if (side === "offering") {
      // Remove the most recently added matching instance (not the first),
      // so the item's original position in the grid doesn't shift when its
      // count is decremented.
      const index = offeringItems.findLastIndex(removePredicate);
      if (index !== -1) {
        const newOfferingItems = removeAll
          ? offeringItems.filter((item) => !removePredicate(item))
          : [
              ...offeringItems.slice(0, index),
              ...offeringItems.slice(index + 1),
            ];
        setOfferingItems(newOfferingItems);
        saveItemsToLocalStorage(newOfferingItems, requestingItems, tradeNote);
        syncItemsToPreference(newOfferingItems, requestingItems);
      }
    } else {
      const index = requestingItems.findLastIndex(removePredicate);
      if (index !== -1) {
        const newRequestingItems = removeAll
          ? requestingItems.filter((item) => !removePredicate(item))
          : [
              ...requestingItems.slice(0, index),
              ...requestingItems.slice(index + 1),
            ];
        setRequestingItems(newRequestingItems);
        saveItemsToLocalStorage(offeringItems, newRequestingItems, tradeNote);
        syncItemsToPreference(offeringItems, newRequestingItems);
      }
    }
  };

  const handleSwapSides = () => {
    setOfferingItems(requestingItems);
    setRequestingItems(offeringItems);
    saveItemsToLocalStorage(requestingItems, offeringItems, tradeNote);
    syncItemsToPreference(requestingItems, offeringItems);
  };

  const handleClearSides = (event?: React.MouseEvent) => {
    // If Shift key is held down, clear both sides immediately without showing modal
    if (event?.shiftKey) {
      handleStartNewTradeAd();
      return;
    }

    setShowClearConfirmModal(true);
  };

  const handleMirrorItems = (fromSide: "offering" | "requesting") => {
    const sourceItems =
      fromSide === "offering" ? offeringItems : requestingItems;
    const targetSide = fromSide === "offering" ? "requesting" : "offering";

    if (targetSide === "offering") {
      setOfferingItems(sourceItems);
      saveItemsToLocalStorage(sourceItems, requestingItems, tradeNote);
      syncItemsToPreference(sourceItems, requestingItems);
    } else {
      setRequestingItems(sourceItems);
      saveItemsToLocalStorage(offeringItems, sourceItems, tradeNote);
      syncItemsToPreference(offeringItems, sourceItems);
    }
  };

  const handleSubmit = async () => {
    const errors: string[] = [];
    const trimmedNote = tradeNote.trim();

    if (offeringItems.length === 0) {
      errors.push("You must add at least one item to offer");
    }
    const offeringActualItems = offeringItems.filter(
      (item) => !isCustomTradeItem(item),
    );
    if (offeringActualItems.length === 0) {
      errors.push("Offering must include at least one actual item");
    }
    if (requestingItems.length === 0) {
      errors.push("You must add at least one item to request");
    }

    if (errors.length > 0) {
      trackWebEvent("trade_ad_failed", { code: "invalid_items" });
      errors.forEach((error) => toast.error(error));
      const availableItemsGrid = document.querySelector(
        '[data-component="available-items-grid"]',
      );
      if (availableItemsGrid) {
        const event = new CustomEvent("showTradeAdError", {
          detail: { errors },
        });
        availableItemsGrid.dispatchEvent(event);
      }
      return;
    }

    // Validate trade ad duration
    if (!checkTradeAdDuration(expirationHours!, userData?.premiumtype || 0)) {
      trackWebEvent("trade_ad_failed", { code: "invalid_duration" });
      return;
    }

    if (!isAuthenticated) {
      trackWebEvent("trade_ad_failed", { code: "login_required" });
      toast.info("You must be logged in to create a trade ad");
      return;
    }

    let creatingToastId: string | number | null = null;
    const startedAt = performance.now();
    let outcomeRecorded = false;
    let failureCode = "request_failed";

    try {
      setSubmitting(true);
      creatingToastId = toast.loading("Posting your trade ad...");

      const baseUrl = process.env.NEXT_PUBLIC_API_URL;
      if (!baseUrl) {
        failureCode = "not_configured";
        throw new Error("Trade API is not configured");
      }

      const { url: endpoint, headers: devTokenHeaders } = buildApiFetchRequest(
        baseUrl,
        "/v2/trades",
      );
      const method = "POST";
      const createPayload = {
        offering: buildV2CreateItems(offeringItems),
        requesting: buildV2CreateItems(requestingItems),
        note: trimmedNote.length > 0 ? sanitizeText(trimmedNote) : null,
        expiration: expirationHours!,
      };
      const headers: Record<string, string> = {
        ...devTokenHeaders,
        "Content-Type": "application/json",
      };

      const response = await fetch(endpoint, {
        method,
        headers,
        body: JSON.stringify(createPayload),
        cache: "no-store",
        credentials: "include",
      });
      outcomeRecorded = true;
      trackWebEvent(response.ok ? "trade_ad_posted" : "trade_ad_failed", {
        offering: offeringItems.length,
        requesting: requestingItems.length,
        duration_ms: Math.round(performance.now() - startedAt),
        ...(response.ok ? {} : { code: `http_${response.status}` }),
      });
      let responseMessage: string | null = null;
      let responseErrorCode: string | null = null;
      let responseCount: number | null = null;
      let responseBody: unknown = null;
      try {
        const responseData = (await response.clone().json()) as {
          message?: string;
          error?: string;
          detail?: string;
          count?: number;
        };
        responseBody = responseData;
        responseErrorCode =
          typeof responseData.error === "string" ? responseData.error : null;
        responseCount =
          typeof responseData.count === "number" ? responseData.count : null;
        const isLimitCode =
          responseErrorCode === "requesting_limit" ||
          responseErrorCode === "offering_limit";
        responseMessage =
          responseData.message ||
          responseData.detail ||
          (isLimitCode ? null : responseData.error) ||
          null;
      } catch {
        responseMessage = null;
        responseErrorCode = null;
        responseCount = null;
        responseBody = null;
      }

      if (response.status === 401 && isAuthenticated) {
        toast.error(
          "You must link a Roblox account first to create trade ads.",
          {
            id: creatingToastId ?? undefined,
          },
        );
        setLoginModal({ open: true });
        return;
      }

      if (
        response.status === 400 &&
        (responseErrorCode === "requesting_limit" ||
          responseErrorCode === "offering_limit")
      ) {
        const limit = 8;
        const isRequesting = responseErrorCode === "requesting_limit";
        const sideLabel = isRequesting ? "Requesting" : "Offering";
        const selectedCount =
          typeof responseCount === "number"
            ? responseCount
            : isRequesting
              ? requestingItems.length
              : offeringItems.length;
        const overBy =
          typeof selectedCount === "number"
            ? Math.max(selectedCount - limit, 0)
            : null;
        const message =
          overBy && overBy > 0
            ? `${sideLabel}: max ${limit} items — selected ${selectedCount}, remove ${overBy}.`
            : `${sideLabel}: max ${limit} items.`;

        toast.error(message, {
          id: creatingToastId ?? undefined,
        });
        return;
      } else if (response.status === 409) {
        toast.error(
          "You already have a similar trade ad. Please modify your items or delete your existing trade ad first.",
          { id: creatingToastId ?? undefined },
        );
        const availableItemsGrid = document.querySelector(
          '[data-component="available-items-grid"]',
        );
        if (availableItemsGrid) {
          const event = new CustomEvent("showTradeAdError", {
            detail: {
              errors: [
                "You already have a similar trade ad. Please modify your items or delete your existing trade ad first.",
              ],
            },
          });
          availableItemsGrid.dispatchEvent(event);
        }
        return;
      } else if (response.status === 429) {
        const retryAfter = parseInt(
          response.headers.get("retry-after") ?? "60",
          10,
        );
        setRateLimitUntil(Date.now() + retryAfter * 1000);
        toast.error("You're creating trade ads too fast. Please wait.", {
          id: creatingToastId ?? undefined,
        });
        return;
      } else if (!response.ok) {
        throw new Error(
          await getResponseErrorMessage(
            response,
            responseMessage || "Failed to create trade ad",
          ),
        );
      } else {
        const createdId = (responseBody as { id?: unknown } | null)?.id;
        if (typeof createdId === "number" || typeof createdId === "string")
          warmEmbed(`/trading/ad/${createdId}`);
        toast.success("Trade ad created successfully!", {
          id: creatingToastId ?? undefined,
        });
        if (tradeDraftStorageKey)
          safeLocalStorage.removeItem(tradeDraftStorageKey);
        setOfferingItems([]);
        setRequestingItems([]);
        setTradeNote("");
        if (onSuccess) {
          onSuccess(responseBody);
        }

        trackEvent("Trade Offer Posted");
      }
    } catch (err) {
      if (!outcomeRecorded) {
        trackWebEvent("trade_ad_failed", { code: failureCode });
      }
      log.error("Error with trade ad:", err);
      const errorMessage =
        err instanceof Error && err.message
          ? err.message
          : "Failed to create trade ad. Please try again.";
      toast.error(errorMessage, { id: creatingToastId ?? undefined });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        {/* Expiration Time Selection Skeleton */}
        <div className="border-border-card rounded-lg border p-4">
          <Skeleton style={{ width: 200, height: 24 }} className="mb-4" />
          <div className="flex items-center gap-4">
            <Skeleton className="w-full rounded-none" style={{ height: 40 }} />
            <div className="space-y-2">
              <Skeleton style={{ width: 120, height: 20 }} />
              <Skeleton style={{ width: 180, height: 20 }} />
            </div>
          </div>
        </div>

        {/* Offering and Requesting Items Skeleton */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="border-border-card flex-1 rounded-lg border p-4">
            <Skeleton style={{ width: 100, height: 24 }} className="mb-4" />
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {[...Array(8)].map((_, i) => (
                <Skeleton
                  key={i}
                  className="w-full rounded-none"
                  style={{ height: 120 }}
                />
              ))}
            </div>
          </div>

          <div className="border-border-card flex-1 rounded-lg border p-4">
            <Skeleton style={{ width: 100, height: 24 }} className="mb-4" />
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {[...Array(8)].map((_, i) => (
                <Skeleton
                  key={i}
                  className="w-full rounded-none"
                  style={{ height: 120 }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Submit Button Skeleton */}
        <div className="flex justify-end gap-3">
          <Skeleton
            className="rounded-none"
            style={{ width: 120, height: 36 }}
          />
          <Skeleton
            className="rounded-none"
            style={{ width: 140, height: 36 }}
          />
        </div>

        {/* Available Items Grid Skeleton */}
        <div className="mb-8">
          <Skeleton style={{ width: 200, height: 24 }} className="mb-4" />
          <div className="grid grid-cols-4 gap-4">
            {[...Array(12)].map((_, i) => (
              <Skeleton
                key={i}
                className="w-full rounded-none"
                style={{ height: 120 }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="border-border-card bg-secondary-bg mb-8 rounded-lg border p-6 text-center transition-colors">
        <h3 className="text-secondary-text mb-4 text-lg font-medium">
          Create Trade Ads
        </h3>
        <p className="text-secondary-text mb-8">
          Please log in to create your own trade ads.
        </p>
      </div>
    );
  }

  const offeringTotal = calculateTotalValue(offeringItems);
  const requestingTotal = calculateTotalValue(requestingItems);

  return (
    <DndContext onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <>
        <div className="space-y-6">
          <ConfirmDialog
            isOpen={showRestoreModal}
            onClose={handleStartNewTradeAd}
            title="Restore Trade Ad?"
            message="Do you want to restore your previously added items or start a new trade ad?"
            confirmText="Restore"
            cancelText="Start New"
            onConfirm={handleRestoreItems}
            confirmVariant="default"
            closeOnConfirm={false}
          />

          {/* Clear Confirmation Modal */}
          <Dialog
            open={showClearConfirmModal}
            onOpenChange={(open) => !open && setShowClearConfirmModal(false)}
          >
            <DialogContent
              showClose
              className="bg-secondary-bg max-w-sm rounded-lg p-0 backdrop-blur-none"
            >
              <DialogHeader className="px-6 pt-6 pb-2">
                <DialogTitle className="text-primary-text text-left text-xl font-bold">
                  Clear Trade Ad?
                </DialogTitle>
                <DialogDescription className="text-secondary-text mt-1 text-left text-sm">
                  Choose what to clear. This action cannot be undone.
                </DialogDescription>
              </DialogHeader>

              <div className="px-6 pt-4 pb-6">
                <div className="mb-4 flex flex-col gap-3">
                  <UiButton
                    onClick={() => {
                      setOfferingItems([]);
                      if (
                        requestingItems.length === 0 &&
                        tradeDraftStorageKey
                      ) {
                        safeLocalStorage.removeItem(tradeDraftStorageKey);
                      } else {
                        saveItemsToLocalStorage([], requestingItems, tradeNote);
                      }
                      syncItemsToPreference([], requestingItems);
                      setShowClearConfirmModal(false);
                    }}
                    variant="secondary"
                    className="border-button-success! text-button-success! bg-button-success/10! hover:bg-button-success/20! active:bg-button-success/20!"
                  >
                    Clear You Give
                  </UiButton>
                  <UiButton
                    onClick={() => {
                      setRequestingItems([]);
                      if (offeringItems.length === 0 && tradeDraftStorageKey) {
                        safeLocalStorage.removeItem(tradeDraftStorageKey);
                      } else {
                        saveItemsToLocalStorage(offeringItems, [], tradeNote);
                      }
                      syncItemsToPreference(offeringItems, []);
                      setShowClearConfirmModal(false);
                    }}
                    variant="secondary"
                    className="border-button-danger! text-button-danger! bg-button-danger/10! hover:bg-button-danger/20! active:bg-button-danger/20!"
                  >
                    Clear You Receive
                  </UiButton>
                  <UiButton
                    onClick={() => handleStartNewTradeAd()}
                    variant="destructive"
                  >
                    Clear Both
                  </UiButton>
                </div>

                <DialogFooter className="mt-4 gap-2 px-0 pt-2 pb-0">
                  <DialogClose asChild>
                    <UiButton variant="ghost" size="sm">
                      Cancel
                    </UiButton>
                  </DialogClose>
                </DialogFooter>
              </div>
            </DialogContent>
          </Dialog>

          <SupporterModal
            isOpen={modalState.isOpen}
            onClose={closeModal}
            feature={modalState.feature}
            currentTier={modalState.currentTier}
            requiredTier={modalState.requiredTier}
            currentLimit={modalState.currentLimit}
            requiredLimit={modalState.requiredLimit}
          />

          {/* Expiration Time Selection */}
          <div className="bg-secondary-bg border-border-card mb-2 flex items-start gap-4 rounded-lg border p-4 shadow-sm">
            <div className="relative z-10">
              <span className="text-primary-text text-base font-bold">
                Trade Ad Expiration <span className="text-status-error">*</span>
              </span>
              <div className="text-secondary-text mt-1">
                How long should your trade ad be visible? Supporters can choose
                longer durations!
                <br />
                <Link
                  href="/supporting"
                  className="text-link hover:text-link underline transition-colors"
                >
                  Become a Supporter
                </Link>
              </div>
              <div className="mt-3">
                <div className="grid grid-cols-2 gap-2">
                  {EXPIRATION_OPTIONS.map((hours) => {
                    const optionId = `expiration-${hours}`;
                    const isSelected = expirationHours === hours;
                    const isAllowed = userPremiumTier.durations.includes(hours);

                    return (
                      <label
                        key={hours}
                        htmlFor={optionId}
                        className={`rounded-lg border px-3 py-2 transition-colors ${
                          isSelected
                            ? "border-button-info bg-tertiary-bg ring-button-info/20 ring-1"
                            : "border-border-card bg-tertiary-bg hover:border-border-focus"
                        } ${!isAllowed ? "opacity-70" : ""} cursor-pointer`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <input
                              id={optionId}
                              type="radio"
                              name="trade-expiration"
                              checked={isSelected}
                              onChange={() => {
                                if (
                                  checkTradeAdDuration(
                                    hours,
                                    userData?.premiumtype || 0,
                                  )
                                ) {
                                  setExpirationHours(hours);
                                  saveItemsToLocalStorage(
                                    offeringItems,
                                    requestingItems,
                                  );
                                  syncItemsToPreference(
                                    offeringItems,
                                    requestingItems,
                                    undefined,
                                    hours,
                                  );
                                }
                              }}
                              className="accent-button-info h-4 w-4"
                            />
                            <span className="text-primary-text text-sm font-medium">
                              {hours} hours
                            </span>
                          </div>
                          {!isAllowed && (
                            <span className="text-secondary-text text-xs">
                              Locked
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Trade Note */}
          <div className="border-border-card bg-secondary-bg rounded-lg border p-4">
            <div className="mb-1">
              <div>
                <div>
                  <h3 className="text-primary-text font-medium">
                    Trade Note{" "}
                    <span className="text-secondary-text">(optional)</span>
                  </h3>
                  <p className="text-secondary-text mt-1 text-xs">
                    Trade notes help others better understand your ad. Adding a
                    short note is encouraged.
                  </p>
                </div>
              </div>
            </div>
            {autoFillSuggestedTradeNote &&
              suggestedTradeNote &&
              suggestedTradeNote.trim() &&
              tradeNote.trim() === suggestedTradeNote.trim() && (
                <p className="text-secondary-text mb-2 text-xs">
                  Using your saved trade note from inventory.
                </p>
              )}
            <textarea
              value={tradeNote}
              onChange={(event) => {
                const nextNote = event.target.value;
                setTradeNote(nextNote);
                saveItemsToLocalStorage(
                  offeringItems,
                  requestingItems,
                  nextNote,
                );
              }}
              onBlur={() =>
                syncItemsToPreference(offeringItems, requestingItems)
              }
              rows={3}
              placeholder="Optional: add key details so others can quickly understand your trade."
              className="bg-tertiary-bg border-border-card text-primary-text focus:ring-border-focus w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <TradeSideActions
              hasItems={offeringItems.length > 0 || requestingItems.length > 0}
              onSwapSides={handleSwapSides}
              onClearSides={handleClearSides}
            />
          </div>

          {/* Offering Items */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <DroppableZone
              id="offering-drop-zone"
              className="border-border-card bg-secondary-bg min-w-0 flex-1 rounded-lg border p-4 transition-colors"
              activeClassName="border-border-focus bg-button-info/5 ring-border-focus ring-2"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <TradeSideHeading
                  side="offering"
                  count={offeringItems.length}
                  total={offeringTotal}
                />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <UiButton
                      onClick={() => handleMirrorItems("offering")}
                      size="sm"
                    >
                      <Icon
                        icon="heroicons:arrows-right-left"
                        className="mr-1 h-4 w-4"
                      />
                      Mirror
                    </UiButton>
                  </TooltipTrigger>
                  <TooltipContent>Mirror to You receive</TooltipContent>
                </Tooltip>
              </div>
              <ItemGrid
                items={offeringItems}
                title="Offering"
                showTitle={false}
                onRemove={(item) => handleRemoveItem(item, "offering")}
                onRemoveAll={(item) => handleRemoveItem(item, "offering", true)}
                onAdd={(item) => handleAddItem(item, "offering")}
                clickToRemove
                quickAddItems={items}
                quickAddUseCatalogApi={useCatalogApi && !isInventoryMode}
                onQuickAdd={
                  quickAddAvailable
                    ? (item) => handleAddItem(item, "offering")
                    : undefined
                }
                disableInteraction={submitting}
                onEmptyActivate={() => setPickerActiveSide("offering")}
                emptyScrollTargetSelector='[data-component="trade-ad-item-picker"]'
                emptyScrollOffsetPx={140}
              />
            </DroppableZone>

            {/* Requesting Items */}
            <DroppableZone
              id="requesting-drop-zone"
              className="border-border-card bg-secondary-bg min-w-0 flex-1 rounded-lg border p-4 transition-colors"
              activeClassName="border-border-focus bg-button-info/5 ring-border-focus ring-2"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <TradeSideHeading
                  side="requesting"
                  count={requestingItems.length}
                  total={requestingTotal}
                />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <UiButton
                      onClick={() => handleMirrorItems("requesting")}
                      size="sm"
                    >
                      <Icon
                        icon="heroicons:arrows-right-left"
                        className="mr-1 h-4 w-4"
                      />
                      Mirror
                    </UiButton>
                  </TooltipTrigger>
                  <TooltipContent>Mirror to You give</TooltipContent>
                </Tooltip>
              </div>
              <ItemGrid
                items={requestingItems}
                title="Requesting"
                showTitle={false}
                onRemove={(item) => handleRemoveItem(item, "requesting")}
                onRemoveAll={(item) =>
                  handleRemoveItem(item, "requesting", true)
                }
                onAdd={(item) => handleAddItem(item, "requesting")}
                clickToRemove
                quickAddItems={items}
                quickAddUseCatalogApi={useCatalogApi && !isInventoryMode}
                onQuickAdd={
                  quickAddAvailable
                    ? (item) => handleAddItem(item, "requesting")
                    : undefined
                }
                disableInteraction={submitting}
                onEmptyActivate={() => setPickerActiveSide("requesting")}
                emptyScrollTargetSelector='[data-component="trade-ad-item-picker"]'
                emptyScrollOffsetPx={140}
              />
            </DroppableZone>
          </div>

          <TradeSummaryBar
            offeringLabel="You give"
            requestingLabel="You receive"
            offeringTotal={offeringTotal}
            requestingTotal={requestingTotal}
            offeringCount={offeringItems.length}
            requestingCount={requestingItems.length}
          />

          {/* Helpful tip about Shift+Clear */}
          <div className="text-center">
            <div className="text-secondary-text hidden items-center justify-center gap-1 text-xs lg:flex">
              <Icon
                icon="emojione:light-bulb"
                className="text-sm text-yellow-500"
              />
              <kbd className="border-border-card bg-secondary-bg text-secondary-text shrink-0 rounded border px-1.5 py-1 font-sans text-xs leading-none">
                Shift
              </kbd>{" "}
              while clicking Clear to clear both sides instantly without
              confirmation
            </div>
          </div>

          {/* Rate Limit Banner */}
          <RateLimitBanner
            until={rateLimitUntil}
            label="You're creating trade ads too fast."
          />

          {/* Submit Button */}
          <div className="flex flex-col justify-end gap-3 sm:flex-row">
            <UiButton
              onClick={() => {
                if (offeringItems.length > 0 || requestingItems.length > 0) {
                  setShowClearConfirmModal(true);
                }
              }}
              disabled={
                submitting ||
                (offeringItems.length === 0 && requestingItems.length === 0)
              }
              variant="secondary"
            >
              Clear Trade Ad
            </UiButton>
            <UiButton
              onClick={() => {
                if (expirationHours === null) {
                  toast.error(
                    "Please select a trade ad expiration before creating your ad.",
                  );
                  return;
                }
                handleSubmit();
              }}
              disabled={submitting || !!rateLimitUntil}
              className={submitting ? "cursor-progress" : undefined}
            >
              {submitting ? "Creating Trade Ad..." : "Create Trade Ad"}
            </UiButton>
          </div>

          {/* Trade Item Picker */}
          <details
            open
            className="border-border-card bg-secondary-bg mt-8 min-w-0 rounded-lg border"
          >
            <summary className="text-primary-text focus-visible:ring-border-focus cursor-pointer rounded-lg p-4 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none">
              Browse items
              <span className="text-secondary-text ml-2 font-normal">
                Values list & inventory
              </span>
            </summary>
            <div
              className="border-border-card border-t p-4"
              data-component="trade-ad-item-picker"
            >
              {showItemSourceTabs && (
                <Tabs
                  value={itemsInputMode}
                  onValueChange={(v) =>
                    onItemsInputModeChange?.(v as "values" | "inventory")
                  }
                >
                  <TabsList fullWidth>
                    <TabsTrigger value="inventory" fullWidth>
                      Inventory Items
                    </TabsTrigger>
                    <TabsTrigger value="values" fullWidth>
                      Values List
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              )}

              {showItemSourceTabs && isInventoryMode && inventoryModeGate && (
                <div className="border-border-card bg-secondary-bg mt-6 rounded-lg border p-6 text-center">
                  <p className="text-secondary-text text-sm">
                    {isAuthLoading
                      ? "Loading your account..."
                      : !isAuthenticated
                        ? "Log in to use your inventory items."
                        : "Connect your Roblox account to use your inventory items."}
                  </p>
                  {!isAuthLoading && (
                    <div className="mt-4 flex justify-center">
                      <UiButton onClick={() => setLoginModal({ open: true })}>
                        {isAuthenticated ? "Connect Roblox" : "Log In"}
                      </UiButton>
                    </div>
                  )}
                </div>
              )}

              {showItemSourceTabs &&
                isInventoryMode &&
                !inventoryModeGate &&
                inventoryStatus === "loading" && (
                  <div className="mt-6 animate-pulse">
                    <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                      {Array.from({ length: 14 }).map((_, i) => (
                        <div
                          key={i}
                          className="border-border-card bg-secondary-bg w-full rounded-lg border p-1.5 md:p-2"
                        >
                          <div className="mb-2">
                            <div className="bg-quaternary-bg/70 mb-1.5 h-3 w-3/4 rounded" />
                            <div className="flex gap-1">
                              <div className="bg-quaternary-bg/70 h-4 w-10 rounded" />
                              <div className="bg-quaternary-bg/70 h-4 w-10 rounded" />
                            </div>
                          </div>
                          <div className="bg-quaternary-bg/70 mb-1.5 aspect-video w-full rounded-lg" />
                          <div className="space-y-1">
                            {Array.from({ length: 4 }).map((_, j) => (
                              <div
                                key={j}
                                className="bg-tertiary-bg flex items-center justify-between rounded-lg p-1.5"
                              >
                                <div className="bg-quaternary-bg/70 h-3 w-10 rounded" />
                                <div className="bg-quaternary-bg/70 h-5 w-14 rounded-md" />
                              </div>
                            ))}
                          </div>
                          <div className="mt-2 grid grid-cols-2 gap-1.5">
                            <div className="bg-quaternary-bg/70 h-7 rounded-md" />
                            <div className="bg-quaternary-bg/70 h-7 rounded-md" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {showItemSourceTabs &&
                isInventoryMode &&
                !inventoryModeGate &&
                inventoryStatus === "error" && (
                  <InventoryLoadErrorNotice
                    notFound={inventoryNotFound}
                    message={inventoryError}
                    onUseValuesList={() => onItemsInputModeChange?.("values")}
                    className="mt-6"
                  />
                )}

              {showItemSourceTabs &&
                isInventoryMode &&
                !inventoryModeGate &&
                inventoryStatus === "loaded" &&
                items.length === 0 &&
                !useCatalogApi && (
                  <div className="border-border-card bg-secondary-bg mt-6 rounded-lg border p-6 text-center">
                    <p className="text-secondary-text text-sm">
                      No tradable inventory items found.
                    </p>
                  </div>
                )}

              {!showItemSourceTabs && items.length === 0 && !useCatalogApi && (
                <div className="border-border-card bg-secondary-bg mt-6 rounded-lg border p-6 text-center">
                  <p className="text-secondary-text text-sm">
                    Item list is unavailable right now. Try again later.
                  </p>
                </div>
              )}

              {showItemSourceTabs &&
                itemsInputMode === "values" &&
                items.length === 0 &&
                !useCatalogApi && (
                  <div className="border-border-card bg-secondary-bg mt-6 rounded-lg border p-6 text-center">
                    <p className="text-secondary-text text-sm">
                      Item list is unavailable right now. Try again later.
                    </p>
                  </div>
                )}

              {(items.length > 0 || useCatalogApi) &&
                (!showItemSourceTabs ||
                  itemsInputMode === "values" ||
                  (isInventoryMode &&
                    !inventoryModeGate &&
                    inventoryStatus === "loaded")) && (
                  <TradeItemPickerV2
                    items={items}
                    useCatalogApi={useCatalogApi}
                    onSelect={handleAddItem}
                    showAddToasts={false}
                    onAddCustomType={handleAddCustomType}
                    customTypes={CUSTOM_TRADE_TYPES.map((customType) => ({
                      id: customType.id,
                      label: customType.label,
                    }))}
                    selectedItems={[...offeringItems, ...requestingItems]}
                    activeSide={pickerActiveSide}
                    onActiveSideChange={setPickerActiveSide}
                    showOfferRequestButtons
                    inventoryCopies={inventoryCopies}
                    favoriteIds={favoriteIds}
                    onToggleFavorite={onToggleFavorite}
                  />
                )}
            </div>
          </details>
        </div>

        {/* Drag Overlay */}
        <CustomDragOverlay item={activeItem} />
      </>
    </DndContext>
  );
};
