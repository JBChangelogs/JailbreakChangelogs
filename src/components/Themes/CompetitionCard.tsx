"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/IconWrapper";
import {
  competitionStatus,
  fetchCurrentCompetition,
} from "@/utils/api/userThemes";

export default function CompetitionCard() {
  const { data: competition } = useQuery({
    queryKey: ["theme-competition-current"],
    queryFn: fetchCurrentCompetition,
    staleTime: 5 * 60_000,
    refetchInterval: 60_000,
    retry: false,
  });
  const status = competition && competitionStatus(competition);
  if (!competition || status === "ended") return null;
  const href = `/themes/competitions/${competition.id}`;
  const date = new Date(
    (status === "upcoming" ? competition.starts_at : competition.ends_at) *
      1000,
  );

  return (
    <section
      aria-labelledby="marketplace-competition-title"
      className="bg-button-info/10 border-button-info mb-6 space-y-3 rounded-lg border p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-64 space-y-1">
          <p className="text-button-info flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
            <Icon
              icon="heroicons:trophy"
              className="size-4 shrink-0"
              aria-hidden="true"
            />
            {status === "upcoming"
              ? "Upcoming theme competition"
              : "Live theme competition"}
          </p>
          <h2
            id="marketplace-competition-title"
            className="text-xl font-semibold"
          >
            {competition.title}
          </h2>
          <p className="text-secondary-text text-sm">
            Optional competition. You can publish marketplace themes in any
            style; enter here only if your theme follows this competition&apos;s
            style.
          </p>
          {competition.description && (
            <p className="text-secondary-text line-clamp-2 text-sm">
              {competition.description}
            </p>
          )}
          <p className="text-secondary-text text-sm">
            {status === "upcoming" ? "Starts" : "Ends"}{" "}
            <time dateTime={date.toISOString()}>
              {date.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                timeZone: "UTC",
              })}
            </time>{" "}
            (UTC)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {status === "running" && (
            <Button asChild size="sm">
              <Link href={`${href}#submit`}>Enter competition</Link>
            </Button>
          )}
          <Button asChild size="sm" variant="secondary">
            <Link href={href}>
              Rules &amp; prizes
              <span className="sr-only"> for {competition.title}</span>
            </Link>
          </Button>
        </div>
      </div>
      {status === "running" && (
        <p className="text-secondary-text text-sm">
          Standings are revealed when the competition ends
        </p>
      )}
    </section>
  );
}
