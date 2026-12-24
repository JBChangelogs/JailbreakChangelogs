"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Icon } from "@/components/ui/IconWrapper";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useBottomPanel } from "@/components/ui/bottom-panel";
import { useSharedTimer } from "@/hooks/useSharedTimer";
import {
  AIRDROP_LIFETIME,
  formatClock,
  getRouteStatus,
  ROUTE_DURATIONS,
  type Mover,
} from "./mapMarkers";

export interface MapServers {
  key: string;
  title: string;
  icon: ReactNode;
  note?: string;
  items: { key: string; mover?: Mover; render: () => ReactNode }[];
}

function MoverStatus({ mover }: { mover: Mover }) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useSharedTimer(
    `map-status-${mover.id}`,
    useCallback(() => setNow(Date.now() / 1000), []),
  );

  if ("at" in mover) return mover.status;

  let label: string;
  let elapsed: number;
  if ("airdrop" in mover) {
    const remaining = mover.airdrop.gone_at - now;
    label = `Despawns in ${formatClock(remaining)}`;
    elapsed = 1 - remaining / AIRDROP_LIFETIME;
  } else {
    const { kind, born } = mover.route;
    label = getRouteStatus(kind, now - born);
    elapsed = (now - born) / ROUTE_DURATIONS[kind];
  }
  const progress = Math.min(100, Math.max(0, elapsed * 100));
  return (
    <>
      {label}
      <span
        role="progressbar"
        aria-label={
          "airdrop" in mover ? "Airdrop time elapsed" : "Route progress"
        }
        aria-valuenow={Math.round(progress)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="bg-quaternary-bg block h-1 flex-1 overflow-hidden rounded-full"
      >
        <span
          className="block h-full"
          style={{ width: `${progress}%`, backgroundColor: mover.color }}
        />
      </span>
    </>
  );
}

function ServerList({ items }: { items: MapServers["items"] }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => items[index].key,
    estimateSize: () => 190,
    initialRect: { width: 0, height: 600 },
    overscan: 3,
    gap: 12,
  });

  return (
    <div
      ref={scrollRef}
      className="min-h-0 flex-1 scrollbar-thin overflow-y-auto overscroll-contain p-3"
    >
      {items.length === 0 && (
        <p className="text-secondary-text px-4 py-10 text-center text-sm">
          These have ended or left the map. Pick another marker to see its
          servers.
        </p>
      )}
      <div
        className="relative w-full"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((row) => {
          const { mover, render } = items[row.index];
          return (
            <div
              key={row.key}
              data-index={row.index}
              ref={virtualizer.measureElement}
              className="absolute top-0 left-0 w-full"
              style={{ transform: `translateY(${row.start}px)` }}
            >
              {mover && (
                <p className="text-secondary-text mb-1.5 flex items-center gap-3 text-xs tabular-nums">
                  <MoverStatus mover={mover} />
                </p>
              )}
              {render()}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RobberyMapServers({
  servers,
  onClose,
}: {
  servers: MapServers;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const { key, title, icon, items, note } = servers;
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, [key]);

  return (
    <section
      aria-label={`${title} servers`}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="border-border-card flex shrink-0 items-center gap-3 border-b px-3 py-2">
        {icon}
        <div className="min-w-0 flex-1">
          <h2 className="text-primary-text truncate text-sm font-semibold">
            {title}
          </h2>
          <p className="text-secondary-text text-xs tabular-nums">
            {items.length} {items.length === 1 ? "server" : "servers"}
          </p>
        </div>
        <Button
          ref={closeRef}
          variant="ghost"
          size="icon"
          aria-label="Close servers"
          onClick={onClose}
        >
          <Icon icon="lucide:x" aria-hidden="true" />
        </Button>
      </div>
      {note && (
        <p className="border-border-card text-secondary-text shrink-0 border-b px-3 py-2 text-xs">
          {note}
        </p>
      )}
      <ServerList key={key} items={items} />
    </section>
  );
}

export function RobberyMapServersSheet({
  servers,
  onClose,
  onCloseAutoFocus,
}: {
  servers: MapServers | null;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const { handle, sheet } = useBottomPanel("servers", "(max-width: 1023px)");
  return (
    <Sheet
      open={servers !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {servers && (
        <SheetContent
          side={sheet.side}
          style={sheet.style}
          className={`${sheet.className} flex flex-col gap-0 p-0`}
          aria-labelledby={undefined}
          aria-label={servers.title}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          {handle}
          <RobberyMapServers servers={servers} onClose={onClose} />
        </SheetContent>
      )}
    </Sheet>
  );
}
