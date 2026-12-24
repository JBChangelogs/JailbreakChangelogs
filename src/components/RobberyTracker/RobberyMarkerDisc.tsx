import { Icon } from "@/components/ui/IconWrapper";
import { cn } from "@/lib/utils";
import { FIXED_ROBBERIES, MOVING_ROBBERIES } from "./mapMarkers";
import RobberyMarkerIcon from "./RobberyMarkerIcon";

export function AirdropIcon({ className }: { className?: string }) {
  return <Icon icon="mdi:parachute" aria-hidden="true" className={className} />;
}

export function AirdropDisc({ color }: { color: string }) {
  return (
    <span
      className="flex size-7 shrink-0 items-center justify-center rounded-full text-black"
      style={{ backgroundColor: color }}
    >
      <AirdropIcon className="size-4.5" />
    </span>
  );
}

export default function RobberyMarkerDisc({
  markerName,
  name,
}: {
  markerName: string;
  name: string;
}) {
  const moving = MOVING_ROBBERIES[markerName];
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full border-2",
        !moving && "bg-secondary-bg",
      )}
      style={{
        borderColor: moving ?? FIXED_ROBBERIES[markerName]?.color,
        backgroundColor: moving,
      }}
    >
      <RobberyMarkerIcon
        markerName={markerName}
        name={name}
        className={cn("size-4.5", moving ? "bg-black!" : "bg-primary-text!")}
      />
    </span>
  );
}
