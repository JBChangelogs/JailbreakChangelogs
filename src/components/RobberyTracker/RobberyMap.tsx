"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import Image from "next/image";
import { Icon } from "@/components/ui/IconWrapper";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";
import type { AirdropData } from "@/hooks/useRobberyTrackerAirdropsWebSocket";
import {
  getRobberyKey,
  type RobberyData,
} from "@/hooks/useRobberyTrackerWebSocket";
import {
  RobberyMapServers,
  RobberyMapServersSheet,
  type MapServers,
} from "./RobberyMapServers";
import RobberyMarkerDisc, {
  AirdropDisc,
  AirdropIcon,
} from "./RobberyMarkerDisc";
import RobberyMarkerIcon from "./RobberyMarkerIcon";
import {
  buildMovers,
  classifyWheel,
  clusterMarkers,
  FIXED_ROBBERIES,
  getMoverPosition,
  getRoutePoints,
  getSelectedMovers,
  getTruckPosition,
  ROUTE_COLORS,
  type RouteKey,
  toMapFraction,
  type Mover,
  type Point,
} from "./mapMarkers";
import { robberyMarkerToDisplayName, WORKSPACE_CLASS } from "./utils";

const MIN_ZOOM = 1;
const MAX_ZOOM = 10;
const LABEL_ZOOM = 1.5;
const LABEL_SPACE = 24;
const CLUSTER_DISTANCE = 46;
const REGROUP_INTERVAL = 250;
const PAN_STEP = 60;
const MAP_BRIGHTNESS = 0.8;
const GLIDE_TIME = 70;

const ROUTE_LINES = (Object.keys(ROUTE_COLORS) as RouteKey[]).map((kind) => ({
  kind,
  points: getRoutePoints(kind)
    .map(([x, z]) =>
      toMapFraction([x, z])
        .map((value) => (value * 1000).toFixed(1))
        .join(","),
    )
    .join(" "),
}));

const MARKER_CLASS =
  "focus-visible:ring-border-focus absolute top-0 left-0 flex cursor-pointer items-center justify-center gap-1 rounded-full border-2 text-sm font-bold tabular-nums shadow-md hover:z-20 hover:ring-4 hover:ring-white/60 focus-visible:z-20 focus-visible:ring-4 focus-visible:outline-none";
const SELECTED_CLASS = "z-20 ring-4 ring-white";
const NOTE_CLASS =
  "bg-primary-bg/90 text-primary-text pointer-events-none absolute left-1/2 z-30 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-lg px-4 py-2 text-center text-sm";

const fixedKey = (marker: string) => `fixed-${marker}`;

interface Selection {
  key: string;
  title: string;
  icon: ReactNode;
  ids: readonly string[] | null;
  names?: readonly string[];
}

function MoverIcon({ mover }: { mover: Mover }) {
  if ("airdrop" in mover) return <AirdropIcon className="size-4.5" />;
  return (
    <RobberyMarkerIcon
      markerName={mover.robbery.marker_name}
      name={mover.name}
      className="size-4.5 bg-black!"
    />
  );
}

function readSeaColor(image: HTMLImageElement): string | null {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return null;
  context.drawImage(image, 0, 0, 1, 1, 0, 0, 1, 1);
  const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
  if (alpha < 255) return null;
  return `rgb(${[red, green, blue].map((value) => Math.round(value * MAP_BRIGHTNESS)).join(",")})`;
}

export default function RobberyMap({
  robberies,
  airdrops,
  selectedTypes,
  filters,
  renderRobbery,
  renderAirdrop,
}: {
  robberies: readonly RobberyData[];
  airdrops: readonly AirdropData[];
  selectedTypes: readonly string[];
  filters: ReactNode;
  renderRobbery: (robbery: RobberyData) => ReactNode;
  renderAirdrop: (airdrop: AirdropData) => ReactNode;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const elementsRef = useRef(new Map<string, HTMLElement>());
  const closeRef = useRef<(exitFullScreen?: boolean) => void>(() => {});
  const viewRef = useRef({ x: 0, y: 0, zoom: 1, size: 0 });
  const glideRef = useRef<{ zoom: number; left: number; top: number } | null>(
    null,
  );
  const [groups, setGroups] = useState<string[][]>([]);
  const [selection, setSelection] = useState<Selection | null>(null);
  const isDocked = useMediaQuery("(min-width: 1024px)");
  const [isFullScreen, setIsFullScreen] = useState(false);

  const moversById = useMemo(
    () =>
      new Map(
        buildMovers(robberies, airdrops).map((mover) => [mover.id, mover]),
      ),
    [robberies, airdrops],
  );
  const fixedServers = useMemo(() => {
    const byMarker = new Map<string, RobberyData[]>();
    for (const robbery of robberies) {
      if (
        !(robbery.marker_name in FIXED_ROBBERIES) ||
        getTruckPosition(robbery)
      ) {
        continue;
      }
      const servers = byMarker.get(robbery.marker_name);
      if (servers) servers.push(robbery);
      else byMarker.set(robbery.marker_name, [robbery]);
    }
    return byMarker;
  }, [robberies]);
  const selected = selection?.ids
    ? getSelectedMovers(
        moversById.values(),
        new Set(groups.flat()),
        selection.ids,
        selection.names ?? [],
      )
    : null;
  const selectedIds = new Set(selected?.movers.map(({ id }) => id));
  const visibleRoutes = new Set<RouteKey>();
  for (const mover of moversById.values()) {
    if (
      "route" in mover &&
      (selectedIds.has(mover.id) ||
        selectedTypes.includes(mover.robbery.marker_name))
    ) {
      visibleRoutes.add(mover.route.kind);
    }
  }

  const latestRef = useRef({ moversById, groups });

  const place = useCallback(() => {
    const stage = stageRef.current;
    const world = worldRef.current;
    if (!stage || !world) return;
    const { x, y, zoom, size } = viewRef.current;
    const { moversById, groups } = latestRef.current;
    const now = Date.now() / 1000;
    const setPosition = (key: string, point: Point, lift = 0) => {
      const element = elementsRef.current.get(key);
      if (!element) return;
      const [fx, fy] = toMapFraction(point);
      element.style.transform = `translate(${x + fx * size * zoom}px, ${y + fy * size * zoom - lift}px) translate(-50%, -50%)`;
    };

    world.style.width = world.style.height = `${size}px`;
    world.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
    world.style.setProperty("--line-scale", String(1 / zoom));
    stage.toggleAttribute("data-labels", zoom >= LABEL_ZOOM);

    for (const [marker, { at, lift }] of Object.entries(FIXED_ROBBERIES)) {
      const labelSpace = lift && zoom >= LABEL_ZOOM ? LABEL_SPACE : 0;
      setPosition(fixedKey(marker), at, (lift ?? 0) + labelSpace);
    }
    for (const [id] of groups) {
      const mover = moversById.get(id);
      const position = mover && getMoverPosition(mover, now);
      if (position) setPosition(id, position);
    }
  }, []);

  const regroup = useCallback(() => {
    const { zoom, size } = viewRef.current;
    if (size === 0) return;
    const now = Date.now() / 1000;
    const markers: { id: string; type: string; x: number; y: number }[] = [];
    for (const mover of latestRef.current.moversById.values()) {
      const position = getMoverPosition(mover, now);
      if (!position) continue;
      const [fx, fy] = toMapFraction(position);
      markers.push({
        id: mover.id,
        type: mover.type,
        x: fx * size * zoom,
        y: fy * size * zoom,
      });
    }
    const next = clusterMarkers(markers, CLUSTER_DISTANCE);
    setGroups((current) =>
      JSON.stringify(current) === JSON.stringify(next) ? current : next,
    );
  }, []);

  useLayoutEffect(() => {
    latestRef.current = { moversById, groups };
    regroup();
    place();
  }, [moversById, groups, regroup, place]);

  const moveView = useCallback((x: number, y: number, zoom: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const { size } = viewRef.current;
    const keepCentered = (value: number, length: number) =>
      Math.min(length / 2, Math.max(length / 2 - size * zoom, value));
    viewRef.current = {
      x: keepCentered(x, stage.clientWidth),
      y: keepCentered(y, stage.clientHeight),
      zoom,
      size,
    };
  }, []);

  const zoomAt = useCallback(
    (factor: number, left: number, top: number) => {
      const { x, y, zoom } = viewRef.current;
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * factor));
      const ratio = nextZoom / zoom;
      moveView(left - (left - x) * ratio, top - (top - y) * ratio, nextZoom);
      regroup();
    },
    [moveView, regroup],
  );

  const glide = useCallback(
    (factor: number, left: number, top: number) => {
      const from = glideRef.current?.zoom ?? viewRef.current.zoom;
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, from * factor));
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        zoomAt(zoom / viewRef.current.zoom, left, top);
      } else {
        glideRef.current = { zoom, left, top };
      }
    },
    [zoomAt],
  );

  const zoomFromCenter = (factor: number) => {
    const stage = stageRef.current;
    if (stage) glide(factor, stage.clientWidth / 2, stage.clientHeight / 2);
  };

  const fit = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const { clientWidth, clientHeight } = stage;
    const size = Math.min(
      clientWidth / (clientWidth < 640 ? 0.52 : 0.7),
      clientHeight / 0.86,
    );
    viewRef.current = {
      x: clientWidth / 2 - 0.52 * size,
      y: clientHeight / 2 - 0.56 * size,
      zoom: 1,
      size,
    };
    glideRef.current = null;
    regroup();
    place();
  }, [regroup, place]);

  useLayoutEffect(() => {
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stageRef.current!);
    return () => observer.disconnect();
  }, [fit]);

  useEffect(() => {
    let frame = 0;
    let lastRegroup = 0;
    let lastTime = 0;
    const tick = (time: number) => {
      const elapsed = Math.min(50, time - lastTime);
      lastTime = time;
      const target = glideRef.current;
      if (target) {
        const remaining = target.zoom / viewRef.current.zoom;
        if (Math.abs(remaining - 1) < 0.002) {
          glideRef.current = null;
          zoomAt(remaining, target.left, target.top);
        } else {
          zoomAt(
            remaining ** (1 - Math.exp(-elapsed / GLIDE_TIME)),
            target.left,
            target.top,
          );
        }
      }
      if (time - lastRegroup > REGROUP_INTERVAL) {
        lastRegroup = time;
        regroup();
      }
      place();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [regroup, place, zoomAt]);

  useEffect(() => {
    const stage = stageRef.current!;
    const controller = new AbortController();
    const { signal } = controller;
    let drag: { left: number; top: number; moved: boolean } | null = null;
    let pinch: { left: number; top: number; distance: number } | null = null;

    let wheel = { delta: 0, time: -1000, scrollsPage: false };
    let pageScrolledAt = -1000;
    window.addEventListener(
      "scroll",
      () => {
        pageScrolledAt = performance.now();
      },
      { passive: true, signal },
    );

    const panBy = (dx: number, dy: number) => {
      const { x, y, zoom } = viewRef.current;
      moveView(x + dx, y + dy, zoom);
    };
    const readPinch = (touches: TouchList) => {
      const rect = stage.getBoundingClientRect();
      const [first, second] = [touches[0], touches[1] ?? touches[0]];
      return {
        left: (first.clientX + second.clientX) / 2 - rect.left,
        top: (first.clientY + second.clientY) / 2 - rect.top,
        distance: Math.hypot(
          first.clientX - second.clientX,
          first.clientY - second.clientY,
        ),
      };
    };

    stage.addEventListener(
      "wheel",
      (event) => {
        const unit =
          event.deltaMode === 1
            ? 33
            : event.deltaMode === 2
              ? stage.clientHeight
              : 1;
        const delta = event.deltaY * unit;
        if (delta === 0) return;
        const time = performance.now();
        const scrollsPage =
          !event.ctrlKey &&
          classifyWheel({ delta, time }, wheel, {
            fullyOut:
              (glideRef.current?.zoom ?? viewRef.current.zoom) <= MIN_ZOOM,
            pageScrolledAt,
          });
        wheel = { delta, time, scrollsPage };
        if (scrollsPage) return;
        event.preventDefault();
        const rect = stage.getBoundingClientRect();
        const step = delta * (event.ctrlKey ? 0.01 : 0.0025);
        glide(
          Math.exp(-Math.min(0.5, Math.max(-0.5, step))),
          event.clientX - rect.left,
          event.clientY - rect.top,
        );
      },
      { passive: false, signal },
    );
    stage.addEventListener(
      "pointerdown",
      (event) => {
        if (event.pointerType === "touch" || event.button !== 0) return;
        if ((event.target as Element).closest("button")) return;
        drag = { left: event.clientX, top: event.clientY, moved: false };
        glideRef.current = null;
        stage.setPointerCapture(event.pointerId);
      },
      { signal },
    );
    stage.addEventListener(
      "pointermove",
      (event) => {
        if (!drag) return;
        const dx = event.clientX - drag.left;
        const dy = event.clientY - drag.top;
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) <= 3) return;
        drag = { left: event.clientX, top: event.clientY, moved: true };
        stage.setAttribute("data-dragging", "");
        panBy(dx, dy);
      },
      { signal },
    );
    const endDrag = () => {
      if (drag && !drag.moved) setSelection(null);
      drag = null;
      stage.removeAttribute("data-dragging");
    };
    stage.addEventListener("pointerup", endDrag, { signal });
    stage.addEventListener("pointercancel", endDrag, { signal });
    stage.addEventListener(
      "dblclick",
      (event) => {
        if ((event.target as Element).closest("button")) return;
        const rect = stage.getBoundingClientRect();
        glide(2, event.clientX - rect.left, event.clientY - rect.top);
      },
      { signal },
    );

    const updatePinch = (event: TouchEvent) => {
      const { length } = event.touches;
      const canPan = stage.hasAttribute("data-full-screen");
      pinch =
        length === 2 || (length === 1 && canPan)
          ? readPinch(event.touches)
          : null;
      if (pinch) glideRef.current = null;
    };
    stage.addEventListener(
      "touchstart",
      (event) => {
        updatePinch(event);
        if (event.touches.length === 2 && event.cancelable) {
          event.preventDefault();
        }
      },
      { passive: false, signal },
    );
    stage.addEventListener(
      "touchmove",
      (event) => {
        if (!pinch || event.touches.length > 2) return;
        if (event.cancelable) event.preventDefault();
        const next = readPinch(event.touches);
        panBy(next.left - pinch.left, next.top - pinch.top);
        const factor = next.distance / Math.max(1, pinch.distance);
        if (event.touches.length === 2 && Math.abs(factor - 1) > 0.002)
          zoomAt(factor, next.left, next.top);
        pinch = next;
      },
      { passive: false, signal },
    );
    stage.addEventListener("touchend", updatePinch, { signal });
    stage.addEventListener("touchcancel", updatePinch, { signal });
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          closeRef.current(true);
        }
      },
      { signal },
    );
    return () => controller.abort();
  }, [moveView, zoomAt, glide]);

  const handleStageKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const { x, y, zoom } = viewRef.current;
    if (event.key === "ArrowLeft") moveView(x + PAN_STEP, y, zoom);
    else if (event.key === "ArrowRight") moveView(x - PAN_STEP, y, zoom);
    else if (event.key === "ArrowUp") moveView(x, y + PAN_STEP, zoom);
    else if (event.key === "ArrowDown") moveView(x, y - PAN_STEP, zoom);
    else if (event.key === "+" || event.key === "=") zoomFromCenter(1.4);
    else if (event.key === "-") zoomFromCenter(1 / 1.4);
    else return;
    event.preventDefault();
  };

  const register = (key: string) => (element: HTMLElement | null) => {
    if (element) elementsRef.current.set(key, element);
    else elementsRef.current.delete(key);
  };

  const openerRef = useRef<HTMLElement | null>(null);
  const select = (next: Selection) => {
    openerRef.current =
      elementsRef.current.get(next.ids ? next.key : fixedKey(next.key)) ?? null;
    setSelection(next);
    if (isDocked) {
      stageRef.current?.scrollIntoView({
        block: "nearest",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
    }
  };
  const restoreFocus = () => {
    const opener = openerRef.current;
    (opener?.isConnected ? opener : stageRef.current)?.focus({
      preventScroll: true,
    });
  };
  const close = (exitFullScreen = false) => {
    if (!selection) {
      if (exitFullScreen) setIsFullScreen(false);
      return;
    }
    setSelection(null);
    if (isDocked) requestAnimationFrame(restoreFocus);
  };
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!isFullScreen) return;
    const { style } = document.documentElement;
    const { overflow } = style;
    style.overflow = "hidden";
    return () => {
      style.overflow = overflow;
    };
  }, [isFullScreen]);

  let servers: MapServers | null = null;
  if (selection) {
    const { key, title, icon } = selection;
    const items: MapServers["items"] = [];
    if (selected) {
      for (const mover of selected.movers) {
        items.push({
          key: mover.id,
          mover,
          render: () =>
            "airdrop" in mover
              ? renderAirdrop(mover.airdrop)
              : renderRobbery(mover.robbery),
        });
      }
    } else {
      for (const robbery of fixedServers.get(key) ?? []) {
        items.push({
          key: getRobberyKey(robbery),
          render: () => renderRobbery(robbery),
        });
      }
    }
    servers = {
      key,
      title,
      icon,
      items,
      note: !selected
        ? FIXED_ROBBERIES[key].note
        : selected.isFallback && items.length > 0
          ? "The one you picked has ended or left the map. Here are the others."
          : undefined,
    };
  }
  const isEmpty = fixedServers.size === 0 && groups.length === 0;

  return (
    <div className={WORKSPACE_CLASS}>
      <div
        className={cn(
          "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:h-full lg:grid-cols-[20rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]",
          isFullScreen &&
            "lg:bg-primary-bg lg:fixed lg:inset-0 lg:z-1500 lg:p-4",
        )}
      >
        <aside className="border-border-card lg:bg-secondary-bg min-w-0 lg:flex lg:flex-col lg:overflow-hidden lg:rounded-xl lg:border">
          <div
            className={cn(
              "min-h-0 flex-1 scrollbar-thin lg:overflow-y-auto lg:p-3",
              isDocked && servers && "hidden",
            )}
          >
            {filters}
          </div>
          {isDocked && servers && (
            <RobberyMapServers servers={servers} onClose={() => close()} />
          )}
        </aside>
        <div className="-mx-4 h-[78svh] min-h-96 sm:mx-0 lg:h-full lg:min-h-0">
          <div
            ref={stageRef}
            role="group"
            aria-label="Robbery map. Use the arrow keys to pan and plus or minus to zoom."
            tabIndex={0}
            data-full-screen={isFullScreen || undefined}
            onKeyDown={handleStageKeyDown}
            className={cn(
              "group/map border-border-card focus-visible:ring-border-focus isolate scroll-mt-[calc(var(--header-height)+1rem)] scroll-mb-4 cursor-grab overflow-clip border bg-[rgb(63,133,176)] select-none focus-visible:ring-2 focus-visible:outline-none data-dragging:cursor-grabbing",
              isFullScreen
                ? "fixed inset-0 z-1500 touch-none lg:relative lg:h-full lg:rounded-xl"
                : "relative h-full touch-pan-x touch-pan-y border-x-0 sm:rounded-xl sm:border-x",
            )}
          >
            <div
              ref={worldRef}
              className="pointer-events-none absolute top-0 left-0 origin-top-left"
            >
              <Image
                src="/api/robbery-map"
                alt=""
                fill
                draggable={false}
                loading="eager"
                onLoad={(event) => {
                  const color = readSeaColor(event.currentTarget);
                  if (color && stageRef.current)
                    stageRef.current.style.backgroundColor = color;
                }}
                style={{ filter: `brightness(${MAP_BRIGHTNESS})` }}
              />
              <svg
                viewBox="0 0 1000 1000"
                aria-hidden="true"
                className="absolute inset-0 size-full overflow-visible fill-none"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {ROUTE_LINES.filter(({ kind }) => visibleRoutes.has(kind)).map(
                  ({ kind, points }) => (
                    <g key={kind} data-route={kind}>
                      <polyline
                        points={points}
                        stroke="black"
                        strokeOpacity={0.4}
                        style={{
                          strokeWidth: "calc(7px * var(--line-scale, 1))",
                        }}
                        vectorEffect="non-scaling-stroke"
                      />
                      <polyline
                        points={points}
                        stroke={ROUTE_COLORS[kind]}
                        style={{
                          strokeWidth: "calc(3.5px * var(--line-scale, 1))",
                        }}
                        vectorEffect="non-scaling-stroke"
                      />
                    </g>
                  ),
                )}
              </svg>
            </div>

            {Array.from(fixedServers, ([marker, robberies]) => {
              const name = robberyMarkerToDisplayName(
                marker,
                robberies[0].name,
              );
              return (
                <button
                  key={marker}
                  ref={register(fixedKey(marker))}
                  type="button"
                  data-map-marker="fixed"
                  aria-label={`${name}, ${robberies.length} ${robberies.length === 1 ? "server" : "servers"}`}
                  onClick={() =>
                    select({
                      key: marker,
                      title: name,
                      icon: (
                        <RobberyMarkerDisc markerName={marker} name={name} />
                      ),
                      ids: null,
                    })
                  }
                  className={cn(
                    MARKER_CLASS,
                    "group/marker bg-secondary-bg text-primary-text z-10 h-7 pr-2 pl-1 text-xs sm:h-8 sm:pr-2.5 sm:pl-1.5 sm:text-sm",
                    selection?.key === marker && SELECTED_CLASS,
                  )}
                  style={{ borderColor: FIXED_ROBBERIES[marker].color }}
                >
                  <RobberyMarkerIcon
                    markerName={marker}
                    name={name}
                    className="bg-primary-text! size-5"
                  />
                  {robberies.length}
                  <span className="bg-primary-bg/90 text-primary-text pointer-events-none absolute top-full left-1/2 mt-1 hidden -translate-x-1/2 rounded px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap group-hover/marker:block group-focus-visible/marker:block group-data-labels/map:block">
                    {name}
                  </span>
                </button>
              );
            })}

            {groups.map((ids) => {
              const movers = ids.flatMap((id) => moversById.get(id) ?? []);
              const mover = movers[0];
              if (!mover) return null;
              const title = movers.every(({ name }) => name === mover.name)
                ? mover.name
                : "Trains";
              const other = movers.find(({ color }) => color !== mover.color);
              return (
                <button
                  key={ids[0]}
                  ref={register(ids[0])}
                  type="button"
                  data-map-marker="mover"
                  aria-label={`${title}, ${movers.length} ${movers.length === 1 ? "server" : "servers"}`}
                  onClick={() =>
                    select({
                      key: ids[0],
                      title,
                      icon:
                        "airdrop" in mover ? (
                          <AirdropDisc color={mover.color} />
                        ) : (
                          <RobberyMarkerDisc
                            markerName={mover.robbery.marker_name}
                            name={mover.name}
                          />
                        ),
                      ids,
                      names: movers.map(({ name }) => name),
                    })
                  }
                  className={cn(
                    MARKER_CLASS,
                    "z-5 h-6 min-w-6 border-black/50 text-xs text-black sm:h-7 sm:min-w-7 sm:text-sm",
                    movers.length > 1 && "pr-2 pl-1",
                    ids.some((id) => selectedIds.has(id)) && SELECTED_CLASS,
                  )}
                  style={{
                    background: other
                      ? `linear-gradient(110deg, ${mover.color} 50%, ${other.color} 50%)`
                      : mover.color,
                  }}
                >
                  <MoverIcon mover={mover} />
                  {movers.length > 1 && movers.length}
                </button>
              );
            })}

            {isEmpty && (
              <p className={cn(NOTE_CLASS, "top-16 lg:top-4")}>
                No servers match these filters right now.
              </p>
            )}

            <Button
              variant="secondary"
              aria-pressed={isFullScreen}
              onClick={() => setIsFullScreen(!isFullScreen)}
              className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-3 z-30"
            >
              <Icon
                icon={isFullScreen ? "lucide:x" : "lucide:maximize"}
                aria-hidden="true"
              />
              {isFullScreen ? "Exit full screen" : "Full screen"}
            </Button>
            <div className="absolute right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex flex-col gap-1.5">
              <Button
                variant="secondary"
                size="icon"
                aria-label="Zoom in"
                onClick={() => zoomFromCenter(1.6)}
              >
                <Icon icon="lucide:plus" aria-hidden="true" />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Zoom out"
                onClick={() => zoomFromCenter(1 / 1.6)}
              >
                <Icon icon="lucide:minus" aria-hidden="true" />
              </Button>
              <Button
                variant="secondary"
                size="icon"
                aria-label="Reset map"
                onClick={fit}
              >
                <Icon icon="lucide:rotate-ccw" aria-hidden="true" />
              </Button>
            </div>
            <p className="bg-primary-bg/80 text-secondary-text pointer-events-none absolute bottom-3 left-3 z-30 hidden rounded-lg px-3 py-1.5 text-xs pointer-coarse:block">
              {isFullScreen
                ? "Drag to move, pinch to zoom"
                : "Use two fingers to move the map"}
            </p>
          </div>
        </div>
        {!isDocked && (
          <RobberyMapServersSheet
            servers={servers}
            onClose={() => close()}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              restoreFocus();
            }}
          />
        )}
      </div>
    </div>
  );
}
