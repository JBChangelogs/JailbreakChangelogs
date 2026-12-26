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
  showTooltip = true,
}: {
  name: string;
  icon?: string;
  labelled?: boolean;
  showTooltip?: boolean;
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
      onError={() => setFailed(true)}
      className={cn("object-contain", labelled ? "size-11" : "size-12 p-0.5")}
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
      {showTooltip && (
        <TooltipContent
          side="bottom"
          className="pointer-events-none animate-none px-4 py-2.5 text-base data-[state=closed]:hidden data-[state=closed]:animate-none"
        >
          {label}
        </TooltipContent>
      )}
    </Tooltip>
  );
}

function ItemList({
  items,
  icons,
}: {
  items: string[];
  icons?: Record<string, string>;
}) {
  const visible =
    items.length > VISIBLE_ITEMS + 1 ? items.slice(0, VISIBLE_ITEMS) : items;
  const hidden = items.length - visible.length;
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
          aria-label={`Show items: ${items.map(itemLabel).join(", ")}`}
          onClick={(event) => {
            event.preventDefault();
            clearHoverTimer();
            setOpen(openedByHover.current || !open);
            openedByHover.current = false;
          }}
          className="focus-visible:ring-border-focus mt-1 -ml-0.5 flex max-w-full cursor-pointer flex-wrap items-center rounded-lg text-left outline-none focus-visible:ring-2"
        >
          {visible.map((name, index) => (
            <ItemIcon
              key={`${name}-${index}`}
              name={name}
              icon={icons?.[name]}
              showTooltip={!open}
            />
          ))}
          {hidden > 0 && (
            <span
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
              className="bg-tertiary-bg text-primary-text hover:bg-quaternary-bg ml-1 flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm font-semibold tabular-nums transition-colors"
            >
              {`+${hidden}`}
            </span>
          )}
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
  return <ItemList items={items} icons={icons} />;
}
