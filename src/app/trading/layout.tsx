import { withDiscordEmbed } from "@/lib/discord-embed";
import React from "react";
import { Metadata } from "next";

const pageMetadata: Metadata = {
  title: {
    template: "%s | Jailbreak Changelogs",
    default: "View Trade Ads",
  },
  description:
    "Browse and create trade offers. Find the best deals and connect with other traders.",
  alternates: {
    canonical: "/trading",
  },
  openGraph: {
    title: "View Trade Ads | Jailbreak Changelogs",
    description:
      "Browse and create trade offers. Find the best deals and connect with other traders.",
    type: "website",
    images: [
      {
        url: "https://assets.jailbreakchangelogs.com/assets/logos/embeds/JBCL_X_TC_Embed_Graphic.png",
        width: 2400,
        height: 1260,
        alt: "Trading Banner",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "View Trade Ads | Jailbreak Changelogs",
    description:
      "Browse and create trade offers. Find the best deals and connect with other traders.",
    images: [
      "https://assets.jailbreakchangelogs.com/assets/logos/embeds/JBCL_X_TC_Embed_Graphic.png",
    ],
  },
};

export const metadata = withDiscordEmbed(pageMetadata, "/trading");

export default function TradingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
