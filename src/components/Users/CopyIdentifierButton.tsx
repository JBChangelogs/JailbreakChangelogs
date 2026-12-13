"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/IconWrapper";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export default function CopyIdentifierButton({
  value,
  label,
}: {
  value: string;
  label: string;
}) {
  const [copied, setCopied] = useState(false);

  const copyReference = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access may be unavailable in an insecure context.
    }
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={copyReference}
          className="text-secondary-text hover:bg-quaternary-bg hover:text-primary-text flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors"
          aria-label={copied ? `${label} copied` : `Copy ${label}`}
        >
          <Icon
            icon={copied ? "heroicons:check" : "heroicons:clipboard-document"}
            className={copied ? "text-button-success h-4 w-4" : "h-4 w-4"}
          />
        </button>
      </TooltipTrigger>
      <TooltipContent>{copied ? "Copied" : `Copy ${label}`}</TooltipContent>
    </Tooltip>
  );
}
