import { cache, Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumb from "@/components/Layout/Breadcrumb";
import ChangelogComments from "@/components/PageComments/ChangelogComments";
import CustomThemePreview from "@/components/Settings/CustomThemePreview";
import ThemeDetailsActions, {
  ThemePackSection,
} from "@/components/Settings/ThemeDetailsActions";
import ThemePreviewImages from "@/components/Settings/ThemePreviewImages";
import { Icon } from "@/components/ui/IconWrapper";
import { withDiscordEmbed } from "@/lib/discord-embed";
import { BASE_API_URL, fetchUserById } from "@/utils/api/api";
import ThemeAnalytics from "@/components/Themes/ThemeAnalytics";
import {
  fetchMarketplaceThemeAnalytics,
  fetchSharedTheme,
  ThemeApiError,
} from "@/utils/api/userThemes";
import { normalizeShareCode, SHARE_CODE } from "@/utils/ui/customTheme";
import { UserAvatar } from "@/utils/ui/avatar";
import { UserProfilePopover } from "@/components/Users/UserProfilePopover";

type Props = { params: Promise<{ id: string }> };

const getTheme = cache(async (id: string) => {
  const code = normalizeShareCode(id);
  if (!SHARE_CODE.test(code)) notFound();
  try {
    return await fetchSharedTheme(code, BASE_API_URL);
  } catch (error) {
    if (error instanceof ThemeApiError && error.status === 404) notFound();
    throw error;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const theme = await getTheme((await params).id);
  const title = `${theme.label} Community Theme`;
  const descriptionText = Array.from(
    theme.description?.replace(/\s+/g, " ").trim() ||
      `Preview and use ${theme.label} on Jailbreak Changelogs.`,
  );
  const description =
    descriptionText.length > 160
      ? `${descriptionText.slice(0, 159).join("").trimEnd()}…`
      : descriptionText.join("");
  const path = `/themes/${theme.share_code}`;
  const image =
    theme.previews?.[0]?.url ??
    "https://assets.jailbreakchangelogs.com/assets/logos/embeds/JBCL_Embed_Graphic.png";
  return withDiscordEmbed(
    {
      title,
      description,
      alternates: { canonical: path },
      openGraph: {
        title,
        description,
        url: `https://jailbreakchangelogs.com${path}`,
        type: "website",
        images: [{ url: image, alt: theme.label }],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [image],
      },
    },
    path,
  );
}

export default async function ThemeDetailsPage({ params }: Props) {
  const theme = await getTheme((await params).id);
  // A removed or unavailable creator profile shouldn't hide their shared theme.
  // Started, not awaited: 404 (unpublished) or failure hides the section.
  const analytics = fetchMarketplaceThemeAnalytics(
    theme.share_code,
    BASE_API_URL,
  ).catch(() => null);
  const creator = await fetchUserById(theme.user_id).catch(() => null);
  const author =
    creator?.global_name && creator.global_name !== "None"
      ? creator.global_name
      : (creator?.username ?? "Unknown author");

  return (
    <main className="text-primary-text min-h-screen">
      <div className="container mx-auto mb-12 px-4">
        <Breadcrumb currentLabel={theme.label} containerClassName="py-4" />
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10">
          <div
            className={
              theme.previews?.length
                ? "min-w-0"
                : "border-border-card bg-secondary-bg min-w-0 overflow-hidden rounded-2xl border"
            }
          >
            {theme.previews?.length ? (
              <ThemePreviewImages
                previews={theme.previews}
                label={theme.label}
                eager
              />
            ) : (
              <CustomThemePreview
                vars={theme.vars}
                scheme={theme.scheme}
                logoFilter={theme.logo_filter}
              />
            )}
          </div>
          <div className="space-y-6 lg:py-4">
            <div>
              <p className="text-secondary-text mb-2 text-xs font-semibold tracking-widest uppercase">
                Community theme
              </p>
              <h1 className="flex items-start gap-2 text-3xl font-bold">
                <Icon
                  icon={theme.icon ?? "lucide:palette"}
                  // Level with the first line when a long name wraps.
                  className="mt-1 size-7 shrink-0"
                  aria-hidden="true"
                />
                <span className="min-w-0 wrap-break-word">{theme.label}</span>
              </h1>
              <div className="text-secondary-text mt-3 flex items-center gap-2 text-sm">
                {creator && (
                  <UserAvatar
                    userId={theme.user_id}
                    avatarUrl={creator.avatar_url ?? null}
                    username={creator.username}
                    premiumType={creator.premiumtype}
                    settings={creator.settings}
                    size={6}
                    showBadge={false}
                  />
                )}
                <p className="min-w-0 truncate">
                  Created by{" "}
                  {creator ? (
                    <UserProfilePopover user={creator}>
                      <Link
                        href={`/users/${theme.user_id}`}
                        prefetch={false}
                        className="text-link hover:text-link-hover"
                      >
                        {author}
                      </Link>
                    </UserProfilePopover>
                  ) : (
                    <Link
                      href={`/users/${theme.user_id}`}
                      className="text-link hover:text-link-hover"
                    >
                      {author}
                    </Link>
                  )}
                </p>
                <Link
                  href={`/themes?creator=${encodeURIComponent(theme.user_id)}`}
                  className="text-link hover:text-link-hover shrink-0"
                >
                  More by this creator
                </Link>
              </div>
            </div>
            <ThemeDetailsActions
              theme={theme}
              author={
                creator && {
                  id: theme.user_id,
                  username: creator.username,
                  global_name: creator.global_name,
                  avatar_url: creator.avatar_url,
                  custom_avatar: creator.custom_avatar,
                  premiumtype: creator.premiumtype,
                  settings: creator.settings,
                }
              }
            />
            <p className="text-secondary-text text-center text-xs">
              Anyone can use this theme. Change it anytime in Settings.
            </p>
            <dl className="border-border-card grid grid-cols-2 gap-5 border-t pt-6 text-sm lg:grid-cols-1">
              <div>
                <dt className="text-secondary-text mb-1">Appearance</dt>
                <dd className="capitalize">{theme.scheme}</dd>
              </div>
              <div>
                <dt className="text-secondary-text mb-1">Share code</dt>
                <dd className="font-mono">{theme.share_code}</dd>
              </div>
            </dl>
            {!!Object.keys(theme.pack ?? {}).length && (
              <p className="text-secondary-text flex items-start gap-1.5 text-sm">
                <Icon
                  icon="lucide:sparkles"
                  className="text-link mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Includes a customization pack.{" "}
                  <a
                    href="#customization-pack"
                    className="text-link hover:text-link-hover"
                  >
                    See what&apos;s in it
                  </a>
                </span>
              </p>
            )}
          </div>
          {(theme.description ||
            !!theme.previews?.length ||
            !!Object.keys(theme.pack ?? {}).length) && (
            <div className="min-w-0 space-y-4">
              {theme.description && (
                <section className="space-y-4">
                  <h2 className="text-lg font-semibold">About this theme</h2>
                  <p className="text-secondary-text leading-relaxed wrap-break-word whitespace-pre-wrap">
                    {theme.description}
                  </p>
                </section>
              )}
              <ThemePackSection theme={theme} variant="page" />
              {!!theme.previews?.length && (
                <details className="pt-4">
                  <summary className="text-link cursor-pointer font-medium">
                    Explore the colors
                  </summary>
                  <div className="mt-4">
                    <CustomThemePreview
                      vars={theme.vars}
                      scheme={theme.scheme}
                      logoFilter={theme.logo_filter}
                    />
                  </div>
                </details>
              )}
            </div>
          )}
        </div>
        <div className="mt-10">
          <Suspense>
            <ThemeAnalytics promise={analytics} />
          </Suspense>
        </div>
        <div className="mt-10">
          <ChangelogComments
            changelogId={theme.share_code}
            changelogTitle={theme.label}
            type="theme"
          />
        </div>
      </div>
    </main>
  );
}
