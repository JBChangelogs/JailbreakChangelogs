"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Icon } from "@/components/ui/IconWrapper";
import { cn } from "@/lib/utils";
import { INVENTORY_API_URL } from "@/utils/api/api";

const VISIBLE_ITEMS = 4;

const itemLabel = (name: string) => name.replace(/([a-z])([A-Z])/g, "$1 $2");

function ItemIcon({
  name,
  icon,
  labelled = false,
  focusable = false,
}: {
  name: string;
  icon?: string;
  labelled?: boolean;
  focusable?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const label = itemLabel(name);
  const image = icon && !failed && (
    <Image
      src={icon}
      alt={labelled ? "" : label}
      width={44}
      height={44}
      unoptimized
      draggable={false}
      tabIndex={focusable ? 0 : undefined}
      onError={() => setFailed(true)}
      className={cn(
        "object-contain",
        labelled ? "size-11" : "size-12 p-0.5",
        focusable &&
          "focus-visible:ring-border-focus rounded-lg outline-none focus-visible:ring-2",
      )}
    />
  );

  if (labelled)
    return (
      <>
        <span className="flex size-11 shrink-0 items-center justify-center">
          {image || (
            <Icon
              icon="heroicons:cube"
              className="text-secondary-text size-6"
            />
          )}
        </span>
        <span className="text-primary-text text-sm font-medium">{label}</span>
      </>
    );
  if (!image)
    return <span className="text-secondary-text px-1 text-xs">{label}</span>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{image}</TooltipTrigger>
      <TooltipContent
        side="bottom"
        className="pointer-events-none animate-none px-4 py-2.5 text-base data-[state=closed]:hidden data-[state=closed]:animate-none"
      >
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function AllItems({
  items,
  hidden,
  icons,
}: {
  items: string[];
  hidden: number;
  icons?: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const hoverTimer = useRef<number | undefined>(undefined);
  const openedByHover = useRef(false);

  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  const clearHoverTimer = () => window.clearTimeout(hoverTimer.current);
  const closeSoon = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    clearHoverTimer();
    if (open && !openedByHover.current) return;
    hoverTimer.current = window.setTimeout(() => setOpen(false), 150);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Show all ${items.length} items`}
          onPointerEnter={(event) => {
            if (event.pointerType !== "mouse") return;
            clearHoverTimer();
            if (open) return;
            hoverTimer.current = window.setTimeout(() => {
              openedByHover.current = true;
              setOpen(true);
            }, 100);
          }}
          onPointerLeave={closeSoon}
          onClick={(event) => {
            event.preventDefault();
            clearHoverTimer();
            setOpen(openedByHover.current || !open);
            openedByHover.current = false;
          }}
          className="bg-tertiary-bg text-primary-text hover:bg-quaternary-bg focus-visible:ring-border-focus h-9 min-w-9 cursor-pointer rounded-lg px-2 text-sm font-semibold tabular-nums transition-colors outline-none focus-visible:ring-2"
        >
          {`+${hidden}`}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="All items"
        onPointerEnter={clearHoverTimer}
        onPointerLeave={closeSoon}
        onOpenAutoFocus={(event) => {
          if (openedByHover.current) event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          if (openedByHover.current) event.preventDefault();
        }}
        className="max-h-80 w-88 max-w-[calc(100vw-2rem)] overflow-y-auto p-3"
      >
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
          {items.map((name, index) => (
            <li
              key={`${name}-${index}`}
              className="flex min-w-0 items-center gap-2"
            >
              <ItemIcon name={name} icon={icons?.[name]} labelled />
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

export default function BountyInventory({ items }: { items: string[] }) {
  const { data: icons } = useQuery({
    queryKey: ["bounty-item-icons"],
    queryFn: async ({ signal }): Promise<Record<string, string>> => {
      const response = await fetch(`${INVENTORY_API_URL}/v2/items/icons`, {
        signal,
      });
      if (!response.ok)
        throw new Error(`Item icons request failed (${response.status})`);
      return response.json();
    },
    staleTime: Infinity,
    retry: 1,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (items.length === 0) return null;
  const visible =
    items.length > VISIBLE_ITEMS + 1 ? items.slice(0, VISIBLE_ITEMS) : items;
  const hidden = items.length - visible.length;

  return (
    <ul
      aria-label="Inventory"
      className="mt-1 -ml-0.5 flex flex-wrap items-center"
    >
      {visible.map((name, index) => (
        <li key={`${name}-${index}`} className="flex">
          <ItemIcon name={name} icon={icons?.[name]} focusable={hidden === 0} />
        </li>
      ))}
      {hidden > 0 && (
        <li className="ml-1 flex">
          <AllItems items={items} hidden={hidden} icons={icons} />
        </li>
      )}
    </ul>
  );
}
