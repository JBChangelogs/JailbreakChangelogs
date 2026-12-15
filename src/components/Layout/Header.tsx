"use client";

import { createLogger } from "@/services/logger";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

const log = createLogger("UI");
import SiteLogo from "@/components/ui/SiteLogo";
import { useIsCollabPage } from "@/hooks/useIsCollabPage";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { DialogScrollBody } from "@/components/ui/dialog";
import dynamic from "next/dynamic";
import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useSyncExternalStore,
  memo,
} from "react";
import { logout, trackLogoutSource } from "@/utils/auth/auth";
import LoginModal from "../Auth/LoginModal";
import EscapeLoginModal from "../Auth/EscapeLoginModal";
import { useEscapeLogin } from "@/utils/auth/escapeLogin";
import { UserAvatar } from "@/utils/ui/avatar";
import { RobloxIcon } from "@/components/Icons/RobloxIcon";
import { useAuthContext } from "@/contexts/AuthContext";
import { ExperimentOverridesBadge } from "@/components/Experiments/ExperimentOverridesIndicator";
import type { UserData } from "@/types/auth";
import {
  getDesktopSidebarBehavior,
  setDesktopSidebarBehavior,
  subscribeDesktopNavigation,
  syncDesktopNavigationPreferences,
} from "@/utils/ui/desktopNavigation";
import { trackDesktopNavigationUsage } from "@/utils/analytics/rybbit";
import { syncTabStylePreferences } from "@/utils/ui/tabStyle";
import { syncThemeCursorPreferences } from "@/utils/ui/themeCursor";
import { syncThemeShortcutPreferences } from "@/utils/ui/themeOptions";
import DesktopSidebar from "./DesktopSidebar";
import { navigationSections } from "@/utils/ui/navigation-menu";
import { getNavigationHref, getNavigationSection } from "@/utils/ui/navigation";
import { cn } from "@/lib/utils";
import { isGlobalSearchShortcut } from "@/utils/ui/searchShortcut";
import { useExperimentAccess } from "@/hooks/useExperimentAccess";

const GlobalSearch = dynamic(() => import("./GlobalSearch"), { ssr: false });

import { NavbarModern } from "@/components/ui/navbar";
import ServiceAvailabilityTicker from "./ServiceAvailabilityTicker";
import NewsTicker from "./NewsTicker";
import UpdateAvailableNotice, {
  useUpdateAvailable,
} from "./UpdateAvailableNotice";
import type {
  NewsTickerAnnouncement,
  ServiceAlert,
} from "@/utils/api/runtimeFlags";
import OfflineDetector from "../OfflineDetector";

import { Icon } from "../ui/IconWrapper";
import { Button } from "../ui/button";
import {
  fetchUnreadMessageCount,
  fetchUnreadNotificationCount,
} from "@/utils/api/api";
import { canOverrideExperiments } from "@/utils/api/experiments";
import { openReportIssue } from "@/utils/ui/reportIssue";
import {
  NotificationPopover,
  UnreadBadge,
} from "@/components/notifications/NotificationPopover";

const MobileNavSection = ({
  title,
  sectionIcon,
  current,
  children,
  open,
  onToggle,
}: {
  title: string;
  sectionIcon: string;
  current: boolean;
  children: React.ReactNode;
  open: boolean;
  onToggle: () => void;
}) => {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-current={current ? "true" : undefined}
        className="group hover:bg-quaternary-bg focus-visible:bg-quaternary-bg focus-visible:ring-link aria-[current=true]:bg-tertiary-bg flex min-h-11 w-full items-center justify-between rounded-lg px-3 py-2.5 transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
      >
        <div className="flex items-center gap-3">
          <Icon
            icon={sectionIcon}
            className={cn(
              "h-5 w-5 shrink-0",
              current ? "text-primary-text" : "text-secondary-text",
            )}
            inline={true}
          />
          <span className="text-primary-text text-sm font-semibold">
            {title}
          </span>
        </div>
        <Icon
          icon="mdi:chevron-down"
          className="text-secondary-text h-4 w-4 shrink-0 transition-transform duration-300 ease-in-out group-aria-expanded:rotate-180 motion-reduce:transition-none"
          inline={true}
        />
      </button>
      <div
        className="navigation-section-content"
        data-open={open}
        aria-hidden={!open}
        inert={!open}
      >
        <div>
          <div className="space-y-0.5 pb-1">{children}</div>
        </div>
      </div>
    </div>
  );
};

const MobileNavItem = ({
  href,
  icon,
  label,
  badge,
  prefetch,
  current,
  onClick,
}: {
  href: string;
  icon: string;
  label: string;
  badge?: string;
  prefetch?: boolean;
  current?: "page" | "location";
  onClick?: () => void;
}) => (
  <Link
    href={href}
    prefetch={prefetch}
    onClick={onClick}
    aria-current={current}
    className={cn(
      "hover:bg-quaternary-bg focus-visible:bg-quaternary-bg focus-visible:ring-link flex min-h-11 items-center gap-3 rounded-lg py-2 pr-3 pl-10 transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
      current && "bg-button-info/10",
    )}
  >
    <Icon
      icon={icon}
      className={cn(
        "h-5 w-5 shrink-0",
        current ? "text-primary-text" : "text-secondary-text",
      )}
      inline={true}
    />
    <span className="text-primary-text min-w-0 flex-1 truncate text-sm font-semibold">
      {label}
    </span>
    {badge && (
      <span className="bg-menu-badge-bg text-menu-badge-text ml-auto shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold tracking-wide uppercase">
        {badge}
      </span>
    )}
  </Link>
);

const MobileDrawer = memo(function MobileDrawer({
  userData,
  unreadMessageCount,
  openNavSection,
  currentSection,
  toggleNavSection,
  onClose,
  onLogout,
}: {
  userData: UserData | null;
  unreadMessageCount: number;
  openNavSection: string;
  currentSection: string | null;
  toggleNavSection: (title: string) => void;
  onClose: () => void;
  onLogout: () => void;
}) {
  const { setLoginModal } = useAuthContext();
  const pathname = usePathname();
  const activeHref = getNavigationHref(pathname);
  const settingsHash = useSyncExternalStore(
    useCallback((onChange: () => void) => {
      window.addEventListener("hashchange", onChange);
      window.addEventListener("popstate", onChange);
      return () => {
        window.removeEventListener("hashchange", onChange);
        window.removeEventListener("popstate", onChange);
      };
    }, []),
    () => window.location.hash,
    () => "",
  );
  const settingsHref =
    settingsHash === "#themes"
      ? "/settings?highlight=themes#themes"
      : "/settings";

  const utilityLinks = [
    {
      href: "/settings",
      icon: "heroicons:cog-6-tooth-solid",
      label: "Settings",
    },
    {
      href: "/settings?highlight=themes#themes",
      icon: "heroicons:paint-brush",
      label: "Themes",
    },
    ...(userData
      ? [
          {
            href: "/reports",
            icon: "heroicons:flag-solid",
            label: "My Reports",
          },
        ]
      : []),
    ...(canOverrideExperiments(userData)
      ? [
          {
            href: "/experiments",
            icon: "heroicons:beaker-solid",
            label: "Experiments",
          },
        ]
      : []),
  ];
  const utilityClassName =
    "text-primary-text hover:bg-quaternary-bg focus-visible:ring-link flex min-h-11 min-w-0 items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-1 p-3">
        {userData ? (
          <Link
            href={`/users/${userData.id}`}
            onClick={onClose}
            className="hover:bg-quaternary-bg focus-visible:bg-quaternary-bg focus-visible:ring-link flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl p-2 transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
          >
            <UserAvatar
              userId={userData.id}
              avatarUrl={userData.avatar_url}
              username={userData.username}
              size={9}
              showBadge={false}
              settings={userData.settings}
              premiumType={userData.premiumtype}
            />
            <div className="min-w-0 flex-1">
              <div className="text-primary-text truncate font-semibold">
                {userData.global_name || userData.username}
              </div>
              <div className="text-secondary-text truncate text-xs">
                @{userData.username}
              </div>
            </div>
          </Link>
        ) : (
          <div className="flex-1 px-3 text-sm font-semibold">Menu</div>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="text-secondary-text hover:bg-quaternary-bg focus-visible:ring-link flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:outline-none"
        >
          <Icon icon="heroicons:x-mark" className="size-5" aria-hidden="true" />
        </button>
      </div>
      <DialogScrollBody className="scroll-py-6 p-3 pt-0 [&>div]:flex [&>div]:min-h-full [&>div]:flex-col">
        <nav aria-label="Main" className="space-y-1 pb-4">
          {navigationSections.map((section) => (
            <MobileNavSection
              key={section.id}
              title={section.title}
              current={currentSection === section.id}
              sectionIcon={section.icon}
              open={openNavSection === section.id}
              onToggle={() => toggleNavSection(section.id)}
            >
              {section.items.map((item) => (
                <MobileNavItem
                  key={item.href}
                  href={item.href}
                  icon={item.icon}
                  label={item.title}
                  badge={item.badge === "live" ? "Live" : undefined}
                  prefetch={item.prefetch}
                  current={
                    activeHref === item.href
                      ? pathname === item.href
                        ? "page"
                        : "location"
                      : undefined
                  }
                  onClick={onClose}
                />
              ))}
            </MobileNavSection>
          ))}
          {userData && (
            <Link
              href="/messages"
              onClick={onClose}
              aria-current={
                pathname.startsWith("/messages") ? "page" : undefined
              }
              className="text-primary-text hover:bg-quaternary-bg focus-visible:ring-link flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none"
            >
              <Icon
                icon="ic:baseline-message"
                className="text-secondary-text size-5"
              />
              Messages
              {unreadMessageCount > 0 && (
                <span className="bg-button-info text-form-button-text ml-auto rounded-full px-2 py-0.5 text-xs">
                  {unreadMessageCount} unread
                </span>
              )}
            </Link>
          )}
        </nav>
        <div className="border-border-card mt-auto border-t pt-4 pb-[env(safe-area-inset-bottom)]">
          <p className="text-secondary-text px-3 pb-2 text-xs font-medium">
            Preferences
          </p>
          <div className="grid grid-cols-2 gap-1">
            {utilityLinks.map(({ href, icon, label }) => {
              const current = href.startsWith("/settings")
                ? pathname === "/settings" && href === settingsHref
                : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onClose}
                  aria-current={
                    current
                      ? href.includes("#") || pathname !== href
                        ? "location"
                        : "page"
                      : undefined
                  }
                  className={cn(
                    utilityClassName,
                    current && "bg-button-info/10",
                  )}
                >
                  <Icon
                    icon={icon}
                    className={cn(
                      "size-5 shrink-0",
                      current ? "text-primary-text" : "text-secondary-text",
                    )}
                    aria-hidden="true"
                  />
                  {label}
                </Link>
              );
            })}
            {userData && !userData.roblox_id && (
              <button
                type="button"
                className={cn(utilityClassName, "col-span-2")}
                onClick={() => {
                  onClose();
                  setLoginModal({ open: true });
                }}
              >
                <RobloxIcon className="text-secondary-text size-5 shrink-0" />
                Connect Roblox
              </button>
            )}
            {userData && (
              <button
                type="button"
                className={cn(utilityClassName, "col-span-2")}
                onClick={() => {
                  onClose();
                  openReportIssue();
                }}
              >
                <Icon
                  icon="heroicons:bug-ant-solid"
                  className="text-secondary-text size-5 shrink-0"
                  aria-hidden="true"
                />
                Report an Issue
              </button>
            )}
          </div>
          {userData ? (
            <button
              type="button"
              onClick={onLogout}
              data-rybbit-event="Logout"
              className="text-button-danger hover:bg-button-danger/10 focus-visible:bg-button-danger/10 focus-visible:ring-button-danger mt-2 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-xs focus-visible:ring-2 focus-visible:outline-none"
            >
              <Icon
                icon="heroicons:arrow-right-on-rectangle-solid"
                className="size-4"
                aria-hidden="true"
              />
              Logout
            </button>
          ) : (
            <Button
              className="mt-3 min-h-11 w-full"
              onClick={() => {
                setLoginModal({ open: true });
                onClose();
              }}
            >
              Login
            </Button>
          )}
          <ExperimentOverridesBadge placement="header" />
        </div>
      </DialogScrollBody>
    </div>
  );
});

export default function Header({
  releaseAnnouncement,
  banner,
}: {
  releaseAnnouncement?: React.ReactNode;
  banner?: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const isCollabPage = useIsCollabPage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const sidebarBehavior = useSyncExternalStore(
    subscribeDesktopNavigation,
    getDesktopSidebarBehavior,
    () => "expanded" as const,
  );
  useEffect(syncDesktopNavigationPreferences, []);
  useEffect(syncTabStylePreferences, []);
  useEffect(syncThemeCursorPreferences, []);
  useEffect(syncThemeShortcutPreferences, []);
  useEffect(trackDesktopNavigationUsage, []);
  const [openNavSection, setOpenNavSection] = useState<string>("updates");
  const toggleNavSection = useCallback(
    (title: string) =>
      setOpenNavSection((prev) => (prev === title ? "" : title)),
    [],
  );
  const hasWsUnreadSeedRef = useRef(false);
  const seenRealtimeMessageIdsRef = useRef(new Set<string>());
  const notificationCountRefreshTimeoutRef = useRef<number | null>(null);
  const messageCountRefreshTimeoutRef = useRef<number | null>(null);

  const {
    user: authUser,
    isAuthenticated,
    isLoading,
    wsConnected,
  } = useAuthContext();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const showAuth = mounted && !isLoading && isAuthenticated;
  const userData = showAuth ? authUser : null;
  const searchEnabled = useExperimentAccess(
    "global_search",
    userData?.id,
    // Guests too: the API can give them a logged_out_variant.
    mounted && !isLoading,
  );
  useEffect(() => {
    if (!searchEnabled) {
      setSearchOpen(false);
      return;
    }
    void import("./GlobalSearch").catch((error) =>
      log.warn("Unable to preload search", error),
    );
    const handleSearchShortcut = (event: KeyboardEvent) => {
      if (!isGlobalSearchShortcut(event)) return;
      event.preventDefault();
      setSearchOpen((open) => !open);
    };
    window.addEventListener("keydown", handleSearchShortcut);
    return () => window.removeEventListener("keydown", handleSearchShortcut);
  }, [searchEnabled]);
  useEscapeLogin();

  const pathname = usePathname();
  // Include the path so a SPA navigation checks for updated ticker flags.
  const tickerFlagsQuery = useQuery({
    queryKey: ["ticker-flags", pathname],
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/flags/tickers", { signal });
      if (!response.ok) throw new Error("Failed to fetch ticker flags");
      return response.json() as Promise<{
        newsAnnouncement: NewsTickerAnnouncement | null;
        serviceAlert: ServiceAlert | null;
      }>;
    },
    placeholderData: keepPreviousData,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const tickerFlags = tickerFlagsQuery.data ?? {
    newsAnnouncement: null,
    serviceAlert: null,
  };
  const updateAvailable = useUpdateAvailable();

  const notificationCountKey = ["notifications", "unread-count", authUser?.id];
  const messageCountKey = ["messages", "unread-count", authUser?.id];
  const { data: notificationCount, refetch: refreshUnreadNotificationCount } =
    useQuery({
      queryKey: notificationCountKey,
      queryFn: async () => {
        const count = await fetchUnreadNotificationCount();
        if (count === null)
          throw new Error("Failed to fetch unread notification count");
        return count;
      },
      enabled: isAuthenticated && !!authUser?.id,
      staleTime: 0,
      gcTime: 0,
      retry: false,
      refetchOnWindowFocus: false,
    });
  const { data: messageCount, refetch: refreshUnreadMessageCount } = useQuery({
    queryKey: messageCountKey,
    queryFn: async () => {
      const count = await fetchUnreadMessageCount();
      if (count === null)
        throw new Error("Failed to fetch unread message count");
      return count;
    },
    enabled: isAuthenticated && !!authUser?.id,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const unreadCount = isAuthenticated ? (notificationCount ?? 0) : 0;
  const unreadMessageCount = isAuthenticated ? (messageCount ?? 0) : 0;
  const setUnreadCount = useCallback<
    React.Dispatch<React.SetStateAction<number>>
  >(
    (update) => {
      const queryKey = ["notifications", "unread-count", authUser?.id];
      void queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<number>(queryKey, (previous = 0) =>
        typeof update === "function" ? update(previous) : update,
      );
    },
    [queryClient, authUser?.id],
  );

  useEffect(() => {
    if (!isAuthenticated) return;

    const scheduleRefresh = () => {
      if (notificationCountRefreshTimeoutRef.current !== null) {
        window.clearTimeout(notificationCountRefreshTimeoutRef.current);
      }
      notificationCountRefreshTimeoutRef.current = window.setTimeout(() => {
        notificationCountRefreshTimeoutRef.current = null;
        void refreshUnreadNotificationCount();
      }, 500);
    };

    window.addEventListener("focus", scheduleRefresh);
    return () => {
      window.removeEventListener("focus", scheduleRefresh);
      if (notificationCountRefreshTimeoutRef.current !== null) {
        window.clearTimeout(notificationCountRefreshTimeoutRef.current);
        notificationCountRefreshTimeoutRef.current = null;
      }
    };
  }, [isAuthenticated, refreshUnreadNotificationCount]);

  useEffect(() => {
    if (!isAuthenticated) return;

    const scheduleRefresh = () => {
      if (messageCountRefreshTimeoutRef.current !== null) {
        window.clearTimeout(messageCountRefreshTimeoutRef.current);
      }
      messageCountRefreshTimeoutRef.current = window.setTimeout(() => {
        messageCountRefreshTimeoutRef.current = null;
        void refreshUnreadMessageCount();
      }, 500);
    };

    const handleRealtimeMessage = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          action?: unknown;
          data?: { id?: unknown };
        }>
      ).detail;

      if (detail?.action === "message_received") {
        const messageId = detail.data?.id;
        if (
          typeof messageId === "string" &&
          seenRealtimeMessageIdsRef.current.has(messageId)
        ) {
          return;
        }
        if (typeof messageId === "string") {
          if (seenRealtimeMessageIdsRef.current.size >= 500) {
            seenRealtimeMessageIdsRef.current.clear();
          }
          seenRealtimeMessageIdsRef.current.add(messageId);
        }
        const queryKey = ["messages", "unread-count", authUser?.id];
        void queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<number>(queryKey, (count = 0) => count + 1);
        return;
      }

      if (detail?.action === "message_deleted") {
        scheduleRefresh();
      }
    };

    window.addEventListener("realtimeMessage", handleRealtimeMessage);
    window.addEventListener("messageThreadRead", scheduleRefresh);
    window.addEventListener("focus", scheduleRefresh);
    return () => {
      window.removeEventListener("realtimeMessage", handleRealtimeMessage);
      window.removeEventListener("messageThreadRead", scheduleRefresh);
      window.removeEventListener("focus", scheduleRefresh);
      if (messageCountRefreshTimeoutRef.current !== null) {
        window.clearTimeout(messageCountRefreshTimeoutRef.current);
        messageCountRefreshTimeoutRef.current = null;
      }
    };
  }, [isAuthenticated, refreshUnreadMessageCount, queryClient, authUser?.id]);

  useEffect(() => {
    seenRealtimeMessageIdsRef.current.clear();
    hasWsUnreadSeedRef.current = false;
    return () => {
      void queryClient.cancelQueries({
        queryKey: ["messages", "unread-count", authUser?.id],
      });
      void queryClient.cancelQueries({
        queryKey: ["notifications", "unread-count", authUser?.id],
      });
    };
  }, [isAuthenticated, authUser?.id, queryClient]);

  useEffect(() => {
    if (!isAuthenticated) return;

    const handleNotificationReceived = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          total_notifications?: unknown;
          type?: unknown;
          data?: { type?: unknown };
        }>
      ).detail;
      const totalNotifications =
        typeof detail?.total_notifications === "number"
          ? detail.total_notifications
          : null;
      const rawType = detail?.type ?? detail?.data?.type;
      const isBroadcast =
        typeof rawType === "string" &&
        rawType.trim().toLowerCase() === "broadcast";

      if (isBroadcast) return;
      setUnreadCount((prev) => {
        if (totalNotifications !== null && !hasWsUnreadSeedRef.current) {
          hasWsUnreadSeedRef.current = true;
          return Math.max(0, totalNotifications);
        }
        return Math.max(0, prev + 1);
      });
    };

    window.addEventListener("notificationReceived", handleNotificationReceived);
    return () => {
      window.removeEventListener(
        "notificationReceived",
        handleNotificationReceived,
      );
    };
  }, [isAuthenticated, setUnreadCount]);

  // Reset unread seed when WS drops so the next connection re-seeds the count.
  useEffect(() => {
    if (!wsConnected) {
      hasWsUnreadSeedRef.current = false;
    }
  }, [wsConnected]);

  const desktopHeaderRef = useRef<HTMLDivElement>(null);
  const desktopNavbarRef = useRef<HTMLDivElement>(null);
  const mobileHeaderRef = useRef<HTMLDivElement>(null);
  const [desktopUserMenuOpen, setDesktopUserMenuOpen] = useState(false);

  useEffect(() => {
    let frameId: number;
    let lastHeaderHeight = -1;

    const updateHeaderHeight = () => {
      if (frameId) return;

      frameId = requestAnimationFrame(() => {
        const desktopRect = desktopHeaderRef.current?.getBoundingClientRect();
        const mobileRect = mobileHeaderRef.current?.getBoundingClientRect();

        // Get the bottom-most point of whichever header is currently active
        const height = Math.max(
          0,
          desktopRect?.bottom ?? 0,
          mobileRect?.bottom ?? 0,
        );

        // Avoid forcing style recalculation when value did not change.
        if (height !== lastHeaderHeight) {
          document.documentElement.style.setProperty(
            "--header-height",
            `${height}px`,
          );
          lastHeaderHeight = height;
        }
        document.documentElement.style.setProperty(
          "--desktop-sidebar-top",
          `${desktopNavbarRef.current?.getBoundingClientRect().bottom ?? height}px`,
        );
        frameId = 0;
      });
    };

    // Initial measurement
    updateHeaderHeight();

    // Set up listeners for things that can change the header height.
    window.addEventListener("resize", updateHeaderHeight);

    const observer = new ResizeObserver(updateHeaderHeight);
    if (desktopHeaderRef.current) observer.observe(desktopHeaderRef.current);
    if (mobileHeaderRef.current) observer.observe(mobileHeaderRef.current);

    return () => {
      window.removeEventListener("resize", updateHeaderHeight);
      if (frameId) cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      trackLogoutSource("Header Component");
      await logout();
    } catch (err) {
      log.error("Logout error", err);
    }
  }, []);

  const handleDrawerToggle = useCallback(() => {
    if (!mobileOpen) {
      setOpenNavSection(getNavigationSection(pathname) ?? "updates");
    }
    setMobileOpen(!mobileOpen);
  }, [mobileOpen, pathname]);

  return (
    <>
      {/* Desktop navbar - hidden on mobile/tablet via CSS */}
      <div
        ref={desktopHeaderRef}
        data-site-header
        className={`sticky top-0 hidden xl:block ${desktopUserMenuOpen ? "z-[2147483647]" : "z-1300"}`}
        style={{ viewTransitionName: "navbar" } as React.CSSProperties}
      >
        <ServiceAvailabilityTicker alert={tickerFlags.serviceAlert} />
        <OfflineDetector />
        <NewsTicker announcement={tickerFlags.newsAnnouncement} />
        {updateAvailable ? <UpdateAvailableNotice /> : releaseAnnouncement}
        <div ref={desktopNavbarRef} className="relative z-10">
          <NavbarModern
            onOpenSearch={searchEnabled ? () => setSearchOpen(true) : undefined}
            unreadCount={unreadCount}
            unreadMessageCount={unreadMessageCount}
            setUnreadCount={setUnreadCount}
            onUserMenuOpenChange={setDesktopUserMenuOpen}
          />
          {new Date().getMonth() === 11 && (
            <div
              aria-hidden="true"
              className="holiday-lights pointer-events-none absolute inset-x-0 top-full"
            />
          )}
        </div>
      </div>

      <DesktopSidebar
        collapsed={sidebarBehavior !== "expanded"}
        expandOnHover={sidebarBehavior === "hover"}
        onToggle={() =>
          setDesktopSidebarBehavior(
            getDesktopSidebarBehavior() === "expanded" ? "compact" : "expanded",
          )
        }
      />

      {/* Mobile header - hidden on desktop via CSS */}
      <div
        ref={mobileHeaderRef}
        data-site-header
        className="sticky top-0 z-1400 block xl:hidden"
        style={{ viewTransitionName: "navbar-mobile" } as React.CSSProperties}
      >
        <>
          <ServiceAvailabilityTicker alert={tickerFlags.serviceAlert} />
          <OfflineDetector />
          <NewsTicker announcement={tickerFlags.newsAnnouncement} />
          {updateAvailable ? <UpdateAvailableNotice /> : releaseAnnouncement}
          <div className="relative z-10">
            {new Date().getMonth() === 11 && (
              <div
                aria-hidden="true"
                className="holiday-lights pointer-events-none absolute inset-x-0 top-full"
              />
            )}
            <div className="bg-secondary-bg border-border-card border-b">
              <div className="flex items-center justify-between px-4 py-2">
                <div className="flex min-w-0 flex-1 items-center pr-2">
                  <Link href="/" className="block min-w-0">
                    <SiteLogo
                      collaboration={isCollabPage}
                      alt="Jailbreak Changelogs Logo"
                      width={isCollabPage ? 148 : 256}
                      height={isCollabPage ? 48 : 58}
                      quality={90}
                      fetchPriority="high"
                      loading="eager"
                      className="h-9 w-auto max-w-full object-contain object-left sm:h-12"
                    />
                  </Link>
                </div>
                <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                  {searchEnabled && (
                    <button
                      type="button"
                      data-mobile-search
                      onClick={() => setSearchOpen(true)}
                      aria-label="Search the site"
                      aria-haspopup="dialog"
                      className="text-secondary-text hover:text-primary-text hover:bg-quaternary-bg focus-visible:ring-link flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <Icon
                        icon="heroicons:magnifying-glass"
                        className="size-5"
                        aria-hidden="true"
                      />
                    </button>
                  )}
                  {/* Notification icon */}
                  <NotificationPopover
                    unreadCount={unreadCount}
                    setUnreadCount={setUnreadCount}
                    isAuthenticated={isAuthenticated}
                    variant="mobile"
                  />
                  <button
                    type="button"
                    onClick={handleDrawerToggle}
                    className="hover:bg-quaternary-bg focus-visible:ring-link relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none"
                    aria-label={`Open navigation menu${showAuth && unreadMessageCount > 0 ? `, ${unreadMessageCount} unread messages` : ""}`}
                    aria-expanded={mobileOpen}
                  >
                    <svg
                      className={cn(
                        "h-5 w-5 fill-current",
                        mobileOpen
                          ? "text-primary-text"
                          : "text-secondary-text",
                      )}
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 512 512"
                    >
                      <path d="M64,384H448V341.33H64Zm0-106.67H448V234.67H64ZM64,128v42.67H448V128Z" />
                    </svg>
                    {showAuth && unreadMessageCount > 0 && (
                      <UnreadBadge
                        count={unreadMessageCount}
                        variant="mobile"
                      />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Drawer */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetContent
              side="right"
              overlayClassName="animation-duration-400 ease-in-out motion-reduce:animate-none"
              className="bg-secondary-bg animation-duration-800 fill-mode-both w-80 max-w-[calc(100dvw-1.5rem)] overflow-hidden p-0 backdrop-blur-none transition-none ease-in-out will-change-transform motion-reduce:animate-none"
            >
              <MobileDrawer
                userData={userData}
                unreadMessageCount={unreadMessageCount}
                openNavSection={openNavSection}
                currentSection={mounted ? getNavigationSection(pathname) : null}
                toggleNavSection={toggleNavSection}
                onClose={handleDrawerToggle}
                onLogout={handleLogout}
              />
            </SheetContent>
          </Sheet>
        </>
      </div>

      <div
        data-header-banner
        className={
          new Date().getMonth() === 11 ? "holiday-banner-gap" : undefined
        }
      >
        {banner}
      </div>

      <LoginModal />
      {searchOpen && searchEnabled && (
        <GlobalSearch onClose={() => setSearchOpen(false)} />
      )}

      {/* EscapeLoginModal - Desktop only (no Escape key on mobile) */}
      <div className="hidden xl:block">
        <EscapeLoginModal />
      </div>
    </>
  );
}
