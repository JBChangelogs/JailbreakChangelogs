"use client";

import * as React from "react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { Icon } from "@/components/ui/IconWrapper";

import { cn } from "@/lib/utils";

const Checkbox = ({
  ref,
  className,
  checked,
  ...props
}: React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> & {
  ref?: React.Ref<React.ComponentRef<typeof CheckboxPrimitive.Root>>;
}) => {
  return (
    <CheckboxPrimitive.Root
      ref={ref}
      className={cn(
        "bg-tertiary-bg hover:bg-quaternary-bg peer border-primary-text focus-visible:ring-ring grid h-4 w-4 shrink-0 cursor-pointer place-content-center rounded-sm border shadow focus-visible:ring-1 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-button-info data-[state=checked]:bg-button-info data-[state=checked]:hover:bg-button-info-hover data-[state=checked]:text-form-button-text",
        className,
      )}
      checked={checked}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="grid place-content-center">
        <Icon icon="lucide:check" className="h-3.5 w-3.5" inline={true} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
};
Checkbox.displayName = CheckboxPrimitive.Root.displayName;

export { Checkbox };
