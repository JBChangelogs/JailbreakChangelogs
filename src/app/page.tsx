import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { getRandomBackgroundImage } from "@/utils/helpers/backgroundImages";
import { fetchHomepageStats } from "@/utils/api/api";
import { Icon } from "../components/ui/IconWrapper";
import { DiscordIcon } from "@/components/Icons/DiscordIcon";
import HeroBackgroundCarousel from "@/components/Home/HeroBackgroundCarousel";
import PlayJailbreakButton from "@/components/Home/PlayJailbreakButton";
import CountUpNumber from "@/components/Home/CountUpNumber";
import InventoryHeroStat, {
  type InventoryHeroStatKey,
} from "@/components/Home/InventoryHeroStat";
import { Button } from "@/components/ui/button";
import { getHomepageTestimonials } from "@/components/Testimonials/homepageTestimonials";
import { badimoTestimonial } from "@/components/Testimonials/badimoTestimonial";
import { highlightBrandName } from "@/components/Testimonials/testimonialText";
import { UserAvatar } from "@/utils/ui/avatar";

export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: "Home | Jailbreak Changelogs" },
};

const quickLinks = [
  {
    href: "/values",
    icon: "mdi:chart-line",
    title: "Item Values",
    description: "Check current trading values",
  },
  {
    href: "/trading",
    icon: "mdi:swap-horizontal",
    title: "Trade Ads",
    description: "Post and browse trade offers",
  },
  {
    href: "/inventories",
    icon: "mdi:package-variant",
    title: "Inventory Checker",
    description: "View networth breakdowns",
  },
  {
    href: "/dupes",
    icon: "mdi:shield-alert",
    title: "Dupe Finder",
    description: "Check for duplicated items",
  },
  {
    href: "/robberies",
    icon: "material-symbols:money-bag-rounded",
    title: "Robbery Tracker",
    description: "See which robberies are open",
  },
  {
    href: "/bounties",
    icon: "mdi:currency-usd",
    title: "Bounty Tracker",
    description: "Find high bounties across servers",
  },
] as const;

const platformGroups = [
  {
    title: "Trading & Values",
    subtitle: "Everything you need for values and trading",
    items: [
      {
        href: "/values",
        icon: "mdi:chart-line",
        title: "Item Values",
        description: "Check current values, trends, and recent value changes.",
      },
      {
        href: "/trading",
        icon: "mdi:swap-horizontal",
        title: "Trade Ads",
        description: "Post your trades and browse active offers from others.",
      },
      {
        href: "/inventories",
        icon: "mdi:package-variant",
        title: "Inventory Checker",
        description:
          "View player inventories with full net worth totals and inventory breakdowns.",
      },
      {
        href: "/dupes",
        icon: "mdi:shield-alert",
        title: "Dupe Detection",
        description: "Check items for dupes before you trade.",
      },
    ],
  },
  {
    title: "Progression & History",
    subtitle: "Track updates, seasons, and progression",
    items: [
      {
        href: "/changelogs",
        icon: "mdi:book-open-page-variant",
        title: "Changelogs",
        description: "Browse update history and patch notes since 2017.",
      },
      {
        href: "/seasons",
        icon: "mdi:trophy",
        title: "Seasons & Rewards",
        description: "Browse past seasons and their rewards.",
      },
    ],
  },
  {
    title: "Community & Utility",
    subtitle: "Community tools and useful extras",
    items: [
      {
        href: "/servers",
        icon: "mdi:server-network",
        title: "Private Servers",
        description: "Find and share active private server links.",
      },
      {
        href: "/users",
        icon: "mdi:account-group",
        title: "User Profiles",
        description:
          "Look up user profiles and customize how your profile appears on the website.",
      },
      {
        href: "/og",
        icon: "material-symbols:fingerprint-rounded",
        title: "OG Finder",
        description:
          "Track your original items, see where they are now, and get notified when we find them.",
      },
      {
        href: "/bot",
        icon: "mdi:robot",
        title: "Discord Bot",
        description: "Get values and updates directly in Discord.",
      },
    ],
  },
] as const;

const liveTrackers = [
  {
    href: "/robberies",
    icon: "material-symbols:money-bag-rounded",
    title: "Robbery Tracker",
    description:
      "See which robberies and mansions are open across servers right now.",
  },
  {
    href: "/bounties",
    icon: "mdi:currency-usd",
    title: "Bounty Tracker",
    description:
      "Find the highest bounty players across servers and join the server they're in.",
  },
] as const;

const heroQuickCardClass =
  "group relative block overflow-hidden rounded-2xl border border-white/20 bg-[#17181d]/90 p-3 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-white/35 hover:bg-[#1c1e24]/95 sm:p-4";

const platformGroupClass =
  "rounded-2xl border border-border-card bg-secondary-bg p-5";

const platformRowClass =
  "group -mx-2 flex items-start gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-tertiary-bg";

type HeroStatCard = {
  label: string;
  icon: string;
  value?: number;
  inventoryStat?: InventoryHeroStatKey;
  badge?: string;
};

export default async function Home() {
  const initialImage = getRandomBackgroundImage();
  const [homepageStats, testimonials] = await Promise.all([
    fetchHomepageStats(),
    getHomepageTestimonials(),
  ]);

  const heroStats: HeroStatCard[] = [
    {
      label: "Registered Users",
      icon: "mdi:account-group",
      value: homepageStats?.total_users ?? 0,
    },
    {
      label: "Items Tracked",
      icon: "mdi:shape",
      inventoryStat: "items_tracked",
      badge: "All time",
    },
    {
      label: "Inventories Scanned",
      icon: "mdi:account-search",
      inventoryStat: "users_scanned",
      badge: "All time",
    },
    {
      label: "Total Networth",
      icon: "mdi:cash-multiple",
      inventoryStat: "total_networth",
      badge: "Last 24 hours",
    },
  ];

  return (
    <main className="bg-primary-bg min-h-screen">
      <section className="relative overflow-hidden pt-8 pb-8 md:py-20">
        <div className="absolute inset-0 z-0">
          <HeroBackgroundCarousel initialImage={initialImage} />
          <div className="bg-hero-overlay absolute inset-0 z-10" />
          <div className="absolute inset-0 z-10 bg-[radial-gradient(circle_at_15%_20%,var(--color-highlight),transparent_40%)] opacity-20" />
          <div className="absolute inset-y-0 left-0 z-10 w-full bg-gradient-to-r from-black/50 via-black/20 to-transparent md:w-2/3 md:from-black/70 md:via-black/35" />
          <div
            aria-hidden="true"
            className="from-primary-bg via-primary-bg/60 pointer-events-none absolute inset-x-0 bottom-0 z-10 h-24 bg-gradient-to-t to-transparent md:h-32"
          />
        </div>

        <div className="relative z-10 container mx-auto px-4">
          <div className="grid items-stretch gap-6 md:grid-cols-2 md:gap-y-3 lg:gap-x-8">
            <div className="order-1 md:pt-2">
              <a
                href={badimoTestimonial.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mb-5 inline-flex max-w-full flex-col items-start gap-1 rounded-2xl border border-white/15 bg-black/40 px-4 py-2 text-sm text-white backdrop-blur-sm transition-colors hover:bg-black/55 sm:flex-row sm:items-center sm:gap-3 sm:rounded-full sm:py-1"
              >
                <span className="inline-flex shrink-0 items-center gap-2">
                  <span className="font-semibold whitespace-nowrap">
                    Trusted by
                  </span>
                  {/* Wordmark has ~30% transparent padding; cover-crop it to the lettering and pull in the side padding */}
                  <Image
                    src={badimoTestimonial.avatarUrl}
                    alt="Badimo"
                    width={1000}
                    height={563}
                    className="-mx-2 h-8 w-24 object-cover"
                  />
                  <Icon
                    icon="mdi:open-in-new"
                    className="h-4 w-4 shrink-0 text-white/70"
                    inline={true}
                  />
                </span>
                <span className="text-xs text-white/75 sm:border-l sm:border-white/25 sm:pl-3 sm:text-sm">
                  the creators of Roblox Jailbreak
                </span>
              </a>
              <h1 className="hero-title mb-5 max-w-3xl text-3xl font-bold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] md:text-5xl lg:text-6xl">
                Jailbreak Changelogs
              </h1>
              <p className="mb-6 max-w-2xl text-lg text-white/95 drop-shadow-[0_1px_8px_rgba(0,0,0,0.55)] md:text-xl">
                Your all-in-one Roblox Jailbreak website.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button asChild size="lg">
                  <Link href="/values" prefetch={false}>
                    Browse Item Values
                  </Link>
                </Button>
                <Button asChild variant="secondary" size="lg">
                  <Link href="/inventories" prefetch={false}>
                    Check Inventory
                  </Link>
                </Button>
              </div>
            </div>

            <div className="order-2">
              <div className="grid grid-cols-2 gap-3 md:mb-4">
                {quickLinks.map((link, i) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    prefetch={false}
                    className={heroQuickCardClass}
                    style={
                      {
                        viewTransitionName: `hero-card-${i + 1}`,
                      } as React.CSSProperties
                    }
                  >
                    <div className="flex items-center gap-2 sm:items-start sm:gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white sm:h-9 sm:w-9">
                        <Icon
                          icon={link.icon}
                          className="h-5 w-5"
                          inline={true}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-bold text-white">
                          {link.title}
                        </h3>
                        <p className="mt-1 hidden text-xs text-white/80 sm:block">
                          {link.description}
                        </p>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            <div className="order-3 flex flex-wrap items-center gap-x-6 gap-y-3 md:col-span-2">
              <PlayJailbreakButton />
              <a
                href="https://discord.jailbreakchangelogs.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-2 text-sm font-semibold text-white hover:underline"
              >
                <DiscordIcon className="h-5 w-5" />
                Join the Discord
              </a>
            </div>

            <div className="order-4 md:col-span-2">
              <div className="border-border-card bg-secondary-bg/95 rounded-2xl border p-5 md:p-6">
                <div className="lg:divide-border-card grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4 lg:gap-x-8 lg:divide-x">
                  {heroStats.map((stat, i) => (
                    <div
                      key={stat.label}
                      className="lg:px-6 lg:first:pl-0"
                      style={
                        {
                          viewTransitionName: `hero-card-${i + 8}`,
                        } as React.CSSProperties
                      }
                    >
                      <div className="mb-2 flex items-center gap-2">
                        <Icon
                          icon={stat.icon}
                          className="text-secondary-text h-4 w-4"
                          inline={true}
                        />
                        <span className="text-secondary-text text-xs font-semibold tracking-wide uppercase">
                          {stat.label}
                        </span>
                      </div>
                      <p
                        className="text-primary-text text-2xl leading-none font-bold md:text-3xl"
                        title={stat.value?.toLocaleString("en-US")}
                      >
                        {stat.inventoryStat ? (
                          <InventoryHeroStat stat={stat.inventoryStat} />
                        ) : (
                          <CountUpNumber value={stat.value ?? 0} compact />
                        )}
                      </p>
                      {stat.badge ? (
                        <p className="text-secondary-text mt-1.5 text-[10px] font-medium tracking-wide uppercase">
                          {stat.badge}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-4">
        <div className="container mx-auto px-4">
          <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-link mb-2 text-xs font-semibold tracking-[0.2em] uppercase">
                Explore Our Platform
              </p>
              <h2 className="text-primary-text text-3xl font-bold md:text-4xl">
                Something for Every Jailbreak Player
              </h2>
            </div>
          </div>

          <div className={`${platformGroupClass} mb-4`}>
            <div className="mb-4 flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="bg-status-success absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" />
                <span className="bg-status-success relative inline-flex h-2.5 w-2.5 rounded-full" />
              </span>
              <p className="text-link text-xs font-semibold tracking-[0.2em] uppercase">
                Live Trackers
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {liveTrackers.map((tracker) => (
                <Link
                  key={tracker.href}
                  href={tracker.href}
                  prefetch={false}
                  className="group border-border-card bg-tertiary-bg hover:border-border-focus flex items-start gap-4 rounded-xl border p-4 transition-colors"
                >
                  <div className="bg-icon-tile-bg flex h-11 w-11 shrink-0 items-center justify-center rounded-lg">
                    <Icon
                      icon={tracker.icon}
                      className="text-icon-tile h-6 w-6"
                      inline={true}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-card-headline group-hover:text-link font-semibold transition-colors">
                      {tracker.title}
                    </p>
                    <p className="text-card-paragraph mt-1 text-sm leading-relaxed">
                      {tracker.description}
                    </p>
                  </div>
                  <Icon
                    icon="mdi:arrow-right"
                    className="text-tertiary-text group-hover:text-link mt-1 h-5 w-5 shrink-0 transition-colors"
                    inline={true}
                  />
                </Link>
              ))}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {platformGroups.map((group) => (
              <div key={group.title} className={platformGroupClass}>
                <div className="border-border-card mb-4 border-b pb-3">
                  <h3 className="text-card-headline text-lg font-bold">
                    {group.title}
                  </h3>
                  <p className="text-card-paragraph mt-1 text-sm">
                    {group.subtitle}
                  </p>
                </div>
                <div className="space-y-1">
                  {group.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={false}
                      className={platformRowClass}
                    >
                      <div className="bg-icon-tile-bg mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md">
                        <Icon
                          icon={item.icon}
                          className="text-icon-tile h-4 w-4"
                          inline={true}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-card-headline group-hover:text-link truncate text-sm font-semibold transition-colors">
                          {item.title}
                        </p>
                        <p className="text-card-paragraph text-xs leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                      <Icon
                        icon="mdi:arrow-right"
                        className="text-tertiary-text group-hover:text-link mt-1 h-4 w-4 shrink-0 transition-colors"
                        inline={true}
                      />
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="border-border-card mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-t pt-4">
            <Button
              asChild
              variant="secondary"
              className="hidden lg:inline-flex"
            >
              <Link href="/app" prefetch={false}>
                <Icon
                  icon="material-symbols:desktop-windows-rounded"
                  className="h-4 w-4"
                />
                Get the Desktop App
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/bot" prefetch={false}>
                <Icon icon="mdi:robot" className="h-4 w-4" />
                Add the Discord Bot
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="py-8">
        <div className="container mx-auto px-4">
          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="text-primary-text text-xl font-bold md:text-2xl">
                Loved by the Jailbreak Community
              </h2>
              <p className="text-secondary-text mt-1">
                Join thousands of Jailbreak players
              </p>
            </div>
            <Button
              asChild
              variant="secondary"
              className="hidden md:inline-flex"
            >
              <Link href="/testimonials" prefetch={false}>
                View All Testimonials
              </Link>
            </Button>
          </div>
          <div className="group hidden overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)] md:block">
            <div
              className="animate-marquee flex w-max group-hover:[animation-play-state:paused] motion-reduce:animate-none"
              style={{ animationDuration: `${testimonials.length * 20}s` }}
            >
              {[false, true].flatMap((isCopy) =>
                testimonials.map((testimonial) => (
                  <blockquote
                    key={`${isCopy}-${testimonial.id}`}
                    aria-hidden={isCopy || undefined}
                    className="border-border-card bg-secondary-bg/95 mr-3 flex w-96 shrink-0 flex-col rounded-2xl border p-4 text-left"
                  >
                    <p className="text-secondary-text line-clamp-5 text-sm leading-relaxed">
                      &ldquo;{highlightBrandName(testimonial.quote)}&rdquo;
                    </p>
                    <footer className="mt-auto flex items-center gap-3 pt-4">
                      {testimonial.id === "badimo" ? (
                        <Image
                          src={testimonial.avatarUrl}
                          alt={testimonial.name}
                          width={40}
                          height={40}
                          className="h-10 w-10 object-contain"
                          loading="lazy"
                        />
                      ) : (
                        <UserAvatar
                          userId={testimonial.userId}
                          avatarUrl={testimonial.avatarUrl}
                          username={testimonial.name}
                          size={10}
                          showBadge={false}
                        />
                      )}
                      <div>
                        <p className="text-primary-text text-sm font-bold">
                          {testimonial.name}
                        </p>
                        <p className="text-secondary-text text-xs">
                          {testimonial.role}
                        </p>
                      </div>
                    </footer>
                  </blockquote>
                )),
              )}
            </div>
          </div>
          <Button asChild variant="secondary" className="md:hidden">
            <Link href="/testimonials" prefetch={false}>
              View Testimonials
            </Link>
          </Button>
        </div>
      </section>

      <section className="pb-12">
        <div className="container mx-auto px-4">
          <div className="border-border-card bg-secondary-bg rounded-2xl border p-6 md:p-8">
            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div className="max-w-3xl">
                <p className="text-link mb-2 text-xs font-semibold tracking-[0.2em] uppercase">
                  Support Us
                </p>
                <h3 className="text-card-headline text-2xl font-bold md:text-3xl">
                  Love what we&apos;re doing? Help keep it running.
                </h3>
                <p className="text-card-paragraph mt-2 text-sm md:text-base">
                  Running this platform isn&apos;t free. Your support would mean
                  a lot. Supporters get perks on both the website and our
                  Discord. If you can&apos;t support directly, whitelisting us
                  in your ad blocker also helps, and that ad revenue goes back
                  into improving our services. We accept Discord supporter
                  purchases, crypto donations, and Robux donations.
                </p>
                <p className="text-card-paragraph mt-2 text-sm italic">
                  ~{" "}
                  <Link
                    href="/users/1019539798383398946"
                    prefetch={false}
                    className="text-link hover:text-link-hover active:text-link-active transition-colors duration-200 hover:underline"
                  >
                    Jalenzz16
                  </Link>{" "}
                  &amp;{" "}
                  <Link
                    href="/users/659865209741246514"
                    prefetch={false}
                    className="text-link hover:text-link-hover active:text-link-active transition-colors duration-200 hover:underline"
                  >
                    Jakobiis
                  </Link>
                </p>
              </div>
              <Button asChild size="lg">
                <Link href="/supporting" prefetch={false}>
                  Support the Platform
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
