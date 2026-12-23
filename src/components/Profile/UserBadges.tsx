"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import type { UserFlag } from "@/types/auth";
import Image from "next/image";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface UserBadgesProps {
  /** /v2/users/me has none, so the session user can lack it. */
  usernumber?: number;
  premiumType?: number;
  flags?: UserFlag[];
  size?: "sm" | "md" | "lg";
  className?: string;
  primary_guild?: {
    tag: string | null;
    badge: string | null;
    identity_enabled: boolean;
    identity_guild_id: string | null;
  } | null;
  disableTooltips?: boolean;
  disableClick?: boolean;
  customBgClass?: string;
  noContainer?: boolean;
  limit?: number;
}

const BADGE_BASE_URL =
  "https://assets.jailbreakchangelogs.com/assets/website_icons";

export const UserBadges = ({
  usernumber,
  premiumType,
  flags = [],
  size = "md",
  className = "",
  primary_guild,
  disableTooltips = false,
  disableClick = false,
  customBgClass,
  noContainer = false,
  limit,
}: UserBadgesProps) => {
  const [failedFlags, setFailedFlags] = useState<string[]>([]);
  const badgeSize = { sm: 16, md: 20, lg: 24 }[size];
  const containerHeight = { sm: "h-7", md: "h-9", lg: "h-11" }[size];

  const sortedFlags = flags
    .filter(
      (f) =>
        f.enabled !== false && f.flag !== null && !failedFlags.includes(f.flag),
    )
    .sort(
      (a, b) =>
        (a.index ?? Number.MAX_SAFE_INTEGER) -
        (b.index ?? Number.MAX_SAFE_INTEGER),
    ) as (UserFlag & {
    flag: string;
  })[];

  const renderTooltipWrapper = (
    key: string,
    content: React.ReactNode,
    tooltipText: string,
  ) => {
    if (disableTooltips)
      return <React.Fragment key={key}>{content}</React.Fragment>;
    return (
      <Tooltip key={key}>
        <TooltipTrigger asChild>{content}</TooltipTrigger>
        <TooltipContent>{tooltipText}</TooltipContent>
      </Tooltip>
    );
  };

  const handleFlagClick = (
    e: React.MouseEvent,
    flag: UserFlag & { flag: string },
  ) => {
    e.stopPropagation();
    toast.success(flag.description || flag.flag, {
      duration: 4000,
      icon: (
        <Image
          src={getFlagIconUrl(flag.flag)}
          alt={flag.flag}
          width={flag.flag === "is_badimo" ? Math.round((20 * 1000) / 563) : 20}
          height={20}
          className="object-contain"
        />
      ),
    });
  };

  const getFlagIconUrl = (f: string) => {
    if (f === "is_badimo")
      return "https://assets.jailbreakchangelogs.com/assets/testimonials/Badimo.webp";
    const name = f.startsWith("is_") ? f.slice(3) : f;
    return `${BADGE_BASE_URL}/jbcl_${name}.svg`;
  };

  const badges: React.ReactNode[] = sortedFlags.map((flag) =>
    renderTooltipWrapper(
      flag.flag,
      <Image
        src={getFlagIconUrl(flag.flag)}
        alt={flag.flag}
        width={
          flag.flag === "is_badimo"
            ? Math.round((badgeSize * 1000) / 563)
            : badgeSize
        }
        height={badgeSize}
        className={`shrink-0 object-contain ${disableClick ? "" : "cursor-pointer"}`}
        onClick={disableClick ? undefined : (e) => handleFlagClick(e, flag)}
        onError={() => setFailedFlags((failed) => [...failed, flag.flag])}
      />,
      flag.description || flag.flag,
    ),
  );

  if (premiumType && premiumType >= 1 && premiumType <= 3) {
    const handlePremiumClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      toast.success(`This user has Supporter Type ${premiumType}!`, {
        duration: 4000,
        icon: (
          <Image
            src={`${BADGE_BASE_URL}/jbcl_supporter_${premiumType}.svg`}
            alt={`Supporter Type ${premiumType}`}
            width={20}
            height={20}
            className="object-contain"
          />
        ),
      });
    };
    badges.push(
      renderTooltipWrapper(
        "premium",
        <Image
          src={`${BADGE_BASE_URL}/jbcl_supporter_${premiumType}.svg`}
          alt={`Supporter Type ${premiumType}`}
          width={badgeSize}
          height={badgeSize}
          className={disableClick ? undefined : "cursor-pointer"}
          onClick={disableClick ? undefined : handlePremiumClick}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />,
        `Supporter Type ${premiumType}`,
      ),
    );
  }

  if (
    usernumber != null &&
    usernumber <= 250 &&
    !sortedFlags.some((f) => f.flag === "is_early_adopter")
  ) {
    const handleEarlyAdopterClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      toast.success(
        "This badge is awarded to the first 250 people to sign up to Jailbreak Changelogs!",
        {
          duration: 4000,
          icon: (
            <Image
              src={`${BADGE_BASE_URL}/jbcl_early_adopter.svg`}
              alt="Early Adopter"
              width={20}
              height={20}
            />
          ),
        },
      );
    };
    badges.push(
      renderTooltipWrapper(
        "early",
        <Image
          src={`${BADGE_BASE_URL}/jbcl_early_adopter.svg`}
          alt="Early Adopter"
          width={badgeSize}
          height={badgeSize}
          className={disableClick ? undefined : "cursor-pointer"}
          onClick={disableClick ? undefined : handleEarlyAdopterClick}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = "none";
          }}
        />,
        "Early Adopter",
      ),
    );
  }

  let guildBadge = null;

  if (
    primary_guild &&
    primary_guild.tag &&
    primary_guild.badge &&
    primary_guild.identity_guild_id
  ) {
    const badgeUrl = `https://cdn.discordapp.com/guild-tag-badges/${primary_guild.identity_guild_id}/${primary_guild.badge}`;
    const guildBadgeContent = (
      <button
        type="button"
        onClick={(e) => e.stopPropagation()}
        className={`${customBgClass || "bg-tertiary-bg"} border-border-card text-primary-text hover:bg-quaternary-bg/30 flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 transition-colors ${containerHeight}`}
      >
        <Image
          src={badgeUrl}
          alt={primary_guild.tag}
          width={badgeSize}
          height={badgeSize}
          className="shrink-0"
        />
        <span className="text-sm leading-none font-semibold">
          {primary_guild.tag}
        </span>
      </button>
    );
    guildBadge = renderTooltipWrapper(
      "guild",
      guildBadgeContent,
      `Guild: ${primary_guild.tag}`,
    );
  }

  const visibleBadges =
    typeof limit === "number" ? badges.slice(0, limit) : badges;

  if (visibleBadges.length === 0 && !guildBadge) return null;

  return (
    <div className={`inline-flex items-stretch gap-2 ${className}`}>
      {visibleBadges.length > 0 &&
        (noContainer ? (
          <div className="flex items-center gap-1">{visibleBadges}</div>
        ) : (
          <div
            className={`${customBgClass || "bg-tertiary-bg"} border-border-card inline-flex items-center gap-2 rounded-lg border px-2.5 ${containerHeight}`}
          >
            {visibleBadges}
          </div>
        ))}
      {guildBadge}
    </div>
  );
};
