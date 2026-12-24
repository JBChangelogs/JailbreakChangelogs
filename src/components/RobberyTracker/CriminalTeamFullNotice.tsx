import { Icon } from "@/components/ui/IconWrapper";

const CRIMINAL_SIDE_SHARE = 0.8;

export default function CriminalTeamFullNotice({
  players,
}: {
  players: { team: string }[];
}) {
  const criminalSideCount = players.filter((p) => p.team !== "Police").length;
  // +1: the game counts the joining player in the total
  const limit = Math.ceil((players.length + 1) * CRIMINAL_SIDE_SHARE);
  if (criminalSideCount < limit) return null;

  return (
    <div className="border-status-warning/30 bg-status-warning/10 text-primary-text mr-2 mb-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 align-top text-xs font-semibold">
      <Icon
        icon="heroicons:exclamation-triangle"
        className="text-status-warning h-4 w-4 shrink-0"
      />
      <span>Criminal team full</span>
    </div>
  );
}
