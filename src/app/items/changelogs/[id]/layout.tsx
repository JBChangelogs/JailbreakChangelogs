import { withDiscordEmbed } from "@/lib/discord-embed";
import { Metadata } from "next";
import { getMaintenanceMetadata } from "@/utils/api/maintenance";

export const revalidate = 300;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const maintenanceMetadata = await getMaintenanceMetadata();
  if (maintenanceMetadata) {
    return withDiscordEmbed(
      maintenanceMetadata,
      `/items/changelogs/${encodeURIComponent((await params).id)}`,
    );
  }

  const { id } = await params;

  const metadata: Metadata = {
    metadataBase: new URL("https://jailbreakchangelogs.com"),
    title: `Item Changelog #${id} | Jailbreak Changelogs`,
    description: `View value changes in this Jailbreak Changelogs Value update.`,
    alternates: {
      canonical: `/items/changelogs/${id}`,
    },
    openGraph: {
      title: `Item Changelog #${id}`,
      description: `View value changes in this Jailbreak Changelogs Value update.`,
      type: "website",
      url: `https://jailbreakchangelogs.com/items/changelogs/${id}`,
      siteName: "Jailbreak Changelogs",
      images: [
        {
          url: "https://assets.jailbreakchangelogs.com/assets/logos/embeds/JBCL_X_TC_Embed_Graphic.png",
          width: 2400,
          height: 1260,
          alt: "Item Changelog Banner",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `Item Changelog #${id}`,
      description: `View value changes in this Jailbreak Changelogs Value update.`,
      images: [
        "https://assets.jailbreakchangelogs.com/assets/logos/embeds/JBCL_X_TC_Embed_Graphic.png",
      ],
    },
  };
  return withDiscordEmbed(
    metadata,
    `/items/changelogs/${encodeURIComponent((await params).id)}`,
  );
}

export default function ValueChangelogLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
