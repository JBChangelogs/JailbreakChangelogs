import { withDiscordEmbed } from "@/lib/discord-embed";
import Breadcrumb from "@/components/Layout/Breadcrumb";
import MoneyLeaderboardClient from "@/components/Leaderboard/MoneyLeaderboardClient";
import type { Metadata } from "next";

const pageMetadata: Metadata = {
  title: "Money Leaderboard",
  description:
    "The richest Roblox Jailbreak players by cash, with how much each one gained or lost since their last scan.",
  alternates: {
    canonical: "/leaderboard/money",
  },
};

export const metadata = withDiscordEmbed(pageMetadata, "/leaderboard/money");

export default function MoneyLeaderboardPage() {
  return (
    <main className="mb-8 min-h-screen">
      <div className="container mx-auto px-4">
        <Breadcrumb />
        <h1 className="text-primary-text text-3xl font-bold">
          Money Leaderboard
        </h1>
        <p className="text-secondary-text mt-2">
          Players scanned in the last 30 days, ranked by cash. Changes compare
          each player with their previous scan.
        </p>
        <MoneyLeaderboardClient />
      </div>
    </main>
  );
}
