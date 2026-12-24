import type { CSSProperties } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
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
    <div role="group" aria-label="Filter by hyperchrome" className="mb-6">
      <p className="text-secondary-text mb-3 text-sm font-medium">
        Hunting a Hyperchrome?
      </p>
      <div className="grid grid-cols-4 gap-x-1 gap-y-3 lg:grid-cols-8">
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
            <button
              key={name}
              type="button"
              aria-pressed={isActive}
              aria-label={`${name}, ${robbery}, ${count} available`}
              onClick={() => onChange(isOnlySelection ? [] : markers)}
              style={{ "--hyper": hsl } as CSSProperties}
              className={cn(
                "group hover:bg-tertiary-bg focus-visible:ring-border-focus flex min-w-0 cursor-pointer flex-col items-center rounded-lg px-1 py-2 text-center transition-colors focus-visible:ring-2 focus-visible:outline-none",
                isActive && "bg-tertiary-bg",
              )}
            >
              <span
                className={cn(
                  "relative mb-2 flex h-14 w-14 items-center justify-center rounded-full border-2 transition-colors sm:h-16 sm:w-16",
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
                  className="h-10 w-10 object-contain sm:h-11 sm:w-11"
                />
                <span className="border-border-card bg-secondary-bg text-primary-text absolute -right-1 -bottom-1 min-w-6 rounded-full border px-1.5 text-xs font-semibold tabular-nums">
                  {count}
                </span>
              </span>
              <span className="text-primary-text text-xs font-semibold sm:text-sm">
                {name.replace("Hyper", "")}
              </span>
              <span className="text-secondary-text mt-0.5 text-xs leading-tight">
                {robbery}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
