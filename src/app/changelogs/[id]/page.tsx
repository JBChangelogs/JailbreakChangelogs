import ChangelogDetailsPageClient from "@/components/Changelogs/ChangelogDetailsPageClient";

interface Props {
  params: Promise<{
    id: string;
  }>;
}

export const revalidate = 300;

export function generateStaticParams() {
  return [];
}

export default async function ChangelogDetailsPage({ params }: Props) {
  const { id } = await params;

  return <ChangelogDetailsPageClient changelogId={id} />;
}
