import { navigationSections } from "@/utils/ui/navigation-menu";

const sectionPaths = {
  trackers: [
    "/robberies",
    "/bounties",
    "/inventories",
    "/og",
    "/dupes",
    "/hyperchrome-pity",
    "/app",
    "/bot",
  ],
  updates: ["/changelogs", "/dev/changelogs"],
  seasons: ["/seasons"],
  trading: ["/values", "/item", "/items", "/trading"],
  community: [
    "/users",
    "/leaderboard/money",
    "/servers",
    "/contributors",
    "/testimonials",
    "/themes",
    "/supporting",
  ],
};

export function getNavigationSection(pathname: string) {
  return (
    Object.entries(sectionPaths).find(([, paths]) =>
      paths.some(
        (path) => pathname === path || pathname.startsWith(`${path}/`),
      ),
    )?.[0] ?? null
  );
}

export function getNavigationHref(pathname: string) {
  const section = navigationSections.find(
    ({ id }) => id === getNavigationSection(pathname),
  );
  return (
    section?.items
      .filter(
        ({ href }) => pathname === href || pathname.startsWith(`${href}/`),
      )
      .sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null
  );
}

export function getNavigationViewportCenter(
  triggerCenter: number,
  menuWidth: number,
  viewportWidth: number,
) {
  const halfWidth = menuWidth / 2;
  return Math.max(
    16 + halfWidth,
    Math.min(triggerCenter, viewportWidth - 16 - halfWidth),
  );
}
