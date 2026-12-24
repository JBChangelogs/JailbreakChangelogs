import type { CSSProperties } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { getHyperchromeJarUrl, HYPERCHROMES } from "@/utils/items/hyperchrome";
import { IMAGE_PLACEHOLDER } from "@/utils/ui/imagePlaceholder";

export default function HyperchromePresets({
  selectedTypes,
  typeCounts,
  onChange,
}: {
  selectedTypes: string[];
  typeCounts: ReadonlyMap<string, number>;
  onChange: (types: string[]) => void;
}) {
  return (
    <div role="group" aria-label="Filter by hyperchrome" className="shrink-0">
      <p className="text-secondary-text mb-2 text-sm font-medium">
        Hunting a Hyperchrome?
      </p>
      <div className="scrollbar-hide -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
        {HYPERCHROMES.map(({ name, robbery, markers, hsl }) => {
          // Any one of the robberies rewards this color.
          const isActive = markers.some((marker) =>
            selectedTypes.includes(marker),
          );
          const isOnlySelection =
            selectedTypes.length === markers.length &&
            markers.every((marker) => selectedTypes.includes(marker));
          const count = markers.reduce(
            (total, marker) => total + (typeCounts.get(marker) ?? 0),
            0,
          );
          return (
            <Tooltip key={name}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-pressed={isActive}
                  aria-label={`${name}, ${robbery}, ${count} available`}
                  onClick={() => onChange(isOnlySelection ? [] : markers)}
                  style={{ "--hyper": hsl } as CSSProperties}
                  className={cn(
                    "group hover:bg-tertiary-bg focus-visible:ring-border-focus flex w-18 shrink-0 cursor-pointer flex-col items-center rounded-lg px-1 py-1.5 text-center transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset lg:w-auto lg:min-w-0",
                    isActive && "bg-tertiary-bg",
                  )}
                >
                  <span
                    className={cn(
                      "relative mb-1.5 flex size-11 items-center justify-center rounded-full border-2 transition-colors",
                      isActive
                        ? "border-[hsl(var(--hyper))] bg-[hsla(var(--hyper),0.3)]"
                        : "border-transparent bg-[hsla(var(--hyper),0.12)] group-hover:border-[hsla(var(--hyper),0.6)] group-hover:bg-[hsla(var(--hyper),0.25)]",
                    )}
                  >
                    <Image
                      placeholder={IMAGE_PLACEHOLDER}
                      src={getHyperchromeJarUrl(name)}
                      alt=""
                      width={44}
                      height={44}
                      draggable={false}
                      className="size-8 object-contain"
                    />
                    <span className="border-border-card bg-secondary-bg text-primary-text absolute -right-1 -bottom-1 min-w-6 rounded-full border px-1.5 text-xs font-semibold tabular-nums">
                      {count}
                    </span>
                  </span>
                  <span className="text-primary-text text-xs font-medium">
                    {name.replace("Hyper", "")}
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent>{robbery}</TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </div>
  );
}
