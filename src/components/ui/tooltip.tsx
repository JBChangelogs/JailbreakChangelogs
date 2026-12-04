"use client";

import * as React from "react";
import { useLayoutEffect, useRef, useState } from "react";
import twemoji from "@twemoji/api";
import { Tooltip as TooltipPrimitive } from "radix-ui";

import { cn } from "@/lib/utils";
import { tooltipSurfacePath } from "./tooltip-surface";

const TWEMOJI_OPTIONS = { className: "twemoji" } as const;

function TooltipSurface() {
  const ref = useRef<HTMLDivElement>(null);
  const [path, setPath] = useState("");

  useLayoutEffect(() => {
    const content = ref.current?.parentElement;
    const arrow = content?.querySelector(
      '[data-slot="tooltip-arrow"]',
    )?.parentElement;
    if (!content || !arrow) return;

    const update = () => {
      const side = content.dataset.side as "top" | "right" | "bottom" | "left";
      const vertical = side === "top" || side === "bottom";
      setPath(
        tooltipSurfacePath(
          content.offsetWidth,
          content.offsetHeight,
          parseFloat(getComputedStyle(content).borderTopLeftRadius),
          side,
          vertical ? arrow.offsetLeft + 7 : arrow.offsetTop + 7,
          arrow.style.visibility !== "hidden",
        ),
      );
    };
    const resize = new ResizeObserver(update);
    const placement = new MutationObserver(update);
    resize.observe(content);
    placement.observe(content, {
      attributes: true,
      attributeFilter: ["data-side", "style", "class"],
    });
    placement.observe(arrow, { attributes: true, attributeFilter: ["style"] });
    update();
    return () => {
      resize.disconnect();
      placement.disconnect();
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[8px] -z-10"
    >
      <div
        className="bg-secondary-bg/55 absolute inset-0 backdrop-blur-3xl"
        style={{ clipPath: `path("${path}")` }}
      />
      <svg className="absolute inset-0 size-full overflow-visible">
        <path
          d={path}
          className="stroke-border-card fill-none"
          strokeWidth={1}
        />
      </svg>
    </div>
  );
}

function TooltipTwemojiInner({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!ref.current) return;
    twemoji.parse(ref.current, TWEMOJI_OPTIONS);
  });

  return <div ref={ref}>{children}</div>;
}

function TooltipProvider({
  delayDuration = 0,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      {...props}
    />
  );
}

function Tooltip({
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  return (
    <TooltipProvider>
      <TooltipPrimitive.Root
        data-slot="tooltip"
        disableHoverableContent
        {...props}
      />
    </TooltipProvider>
  );
}

function TooltipTrigger({
  onFocus,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return (
    <TooltipPrimitive.Trigger
      data-slot="tooltip-trigger"
      onFocus={(event) => {
        onFocus?.(event);
        if (!event.currentTarget.matches(":focus-visible"))
          event.preventDefault();
      }}
      {...props}
    />
  );
}

function TooltipContent({
  className,
  sideOffset = 4,
  collisionPadding = 16,
  arrowPadding = 8,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        arrowPadding={arrowPadding}
        className={cn(
          "text-primary-text animate-tooltip-in data-[state=closed]:animate-tooltip-out data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 relative z-[10001] rounded-lg border border-transparent px-3 py-2 text-xs font-medium",
          className,
        )}
        {...props}
      >
        <TooltipSurface />
        <TooltipTwemojiInner>{children}</TooltipTwemojiInner>
        <TooltipPrimitive.Arrow asChild width={12} height={7}>
          <span
            data-slot="tooltip-arrow"
            aria-hidden="true"
            className="h-[7px] w-[12px]"
          />
        </TooltipPrimitive.Arrow>
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipContent, TooltipTrigger };
