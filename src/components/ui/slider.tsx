"use client";

import * as React from "react";
import { Slider as SliderPrimitive } from "radix-ui";

import { cn } from "@/lib/utils";

const Slider = ({
  ref,
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> & {
  ref?: React.Ref<React.ComponentRef<typeof SliderPrimitive.Root>>;
}) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn(
      "relative flex w-full touch-none items-center select-none",
      className,
    )}
    {...props}
  >
    <SliderPrimitive.Track className="bg-quaternary-bg relative h-1.5 w-full grow cursor-pointer overflow-hidden rounded-full">
      <SliderPrimitive.Range className="bg-button-info absolute h-full" />
    </SliderPrimitive.Track>
    {Array.from({
      length: props.value?.length || props.defaultValue?.length || 1,
    }).map((_, i) => (
      <SliderPrimitive.Thumb
        key={i}
        className="border-button-info bg-primary-bg focus-visible:ring-border-focus block h-5 w-5 cursor-grab rounded-full border-2 shadow-md transition-all hover:scale-110 focus-visible:ring-2 focus-visible:outline-none active:cursor-grabbing disabled:pointer-events-none disabled:opacity-50"
      />
    ))}
  </SliderPrimitive.Root>
);
Slider.displayName = SliderPrimitive.Root.displayName;

export { Slider };
