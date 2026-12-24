"use client";

import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/ui/IconWrapper";
import { Skeleton } from "@/components/ui/skeleton";
import CustomThemePreview from "@/components/Settings/CustomThemePreview";
import { DEFAULT_THEME_ICON } from "@/components/Settings/ThemeIconPicker";
import {
  competitionStatus,
  fetchCurrentCompetition,
  fetchMarketplaceThemes,
} from "@/utils/api/userThemes";

const itemClass = "w-56 shrink-0 lg:w-auto";

export default function TrendingThemes() {
  const competition = useQuery({
    queryKey: ["theme-competition-current"],
    queryFn: fetchCurrentCompetition,
    staleTime: 5 * 60_000,
    refetchInterval: 60_000,
    retry: false,
  });
  const competitionRunning =
    !!competition.data && competitionStatus(competition.data) === "running";
  const { data, isPending } = useQuery({
    queryKey: ["theme-marketplace", "trending-strip"],
    queryFn: ({ signal }) =>
      fetchMarketplaceThemes({ page: 1, sort: "trending", signal }),
    staleTime: 60_000,
    retry: false,
    enabled: !competition.isPending && !competitionRunning,
  });
  const themes = data?.items.slice(0, 5) ?? [];
  if (competition.isPending || competitionRunning) return null;
  if (!isPending && !themes.length) return null;

  return (
    <section aria-labelledby="trending-themes-title" className="mb-6">
      <h2
        id="trending-themes-title"
        className="mb-3 flex items-center gap-2 text-xl font-semibold"
      >
        <Icon
          icon="lucide:trending-up"
          className="text-link size-5 shrink-0"
          aria-hidden="true"
        />
        Trending this week
      </h2>
      <ol
        aria-busy={isPending}
        className="flex gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-5 lg:overflow-visible lg:pb-0"
      >
        {isPending
          ? Array.from({ length: 5 }, (_, index) => (
              <li
                key={index}
                aria-hidden="true"
                className={`border-border-card bg-secondary-bg space-y-3 rounded-xl border p-3 ${itemClass}`}
              >
                <Skeleton className="h-32 w-full rounded-lg" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </li>
            ))
          : themes.map((theme, index) => {
              const author =
                theme.user?.global_name && theme.user.global_name !== "None"
                  ? theme.user.global_name
                  : (theme.user?.username ?? "Unknown author");
              const preview = theme.previews?.find(
                (image) => image.kind === "desktop",
              );
              return (
                <li key={theme.share_code} className={itemClass}>
                  <Link
                    href={`/themes/${theme.share_code}`}
                    className="border-border-card bg-secondary-bg hover:bg-tertiary-bg focus-visible:ring-button-info flex h-full flex-col gap-3 rounded-xl border p-3 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <div className="relative h-32 overflow-hidden rounded-lg">
                      {preview ? (
                        <Image
                          src={preview.url}
                          alt=""
                          fill
                          unoptimized
                          sizes="256px"
                          className="border-border-card bg-primary-bg rounded-lg border object-cover"
                        />
                      ) : (
                        <CustomThemePreview
                          vars={theme.vars}
                          scheme={theme.scheme}
                          logoFilter={theme.logo_filter}
                          compact
                          className="h-full min-h-0 rounded-lg"
                        />
                      )}
                      <span className="bg-card-tag-bg text-card-tag-text absolute top-2 left-2 rounded-md px-1.5 py-0.5 text-xs font-semibold shadow-sm">
                        #{index + 1}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-primary-text flex items-center gap-2 font-semibold">
                        <Icon
                          icon={theme.icon ?? DEFAULT_THEME_ICON}
                          className="size-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">{theme.label}</span>
                      </p>
                      <p className="text-secondary-text mt-1 truncate text-sm">
                        by {author}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
      </ol>
    </section>
  );
}
