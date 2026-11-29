"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import JailbreakRunner from "@/components/ui/JailbreakRunner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export default function PolaireRunnerButton({ itemId }: { itemId: number }) {
  const [open, setOpen] = useState(false);

  if (itemId !== 812) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Tooltip disableHoverableContent={false}>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="hidden sm:inline-flex"
              aria-label="Play Jailbreak Runner as Polaire"
              data-rybbit-event="Polaire Easter Egg Discovered"
            >
              <span
                aria-hidden="true"
                className="h-4 w-10 bg-current mask-contain mask-center mask-no-repeat forced-color-adjust-none"
                style={{ maskImage: "url(/assets/polaire-wingding.png)" }}
              />
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>Take Polaire for a run</TooltipContent>
      </Tooltip>
      <DialogContent
        showClose
        className="w-[calc(100%-2rem)] max-w-[960px]"
        onOpenAutoFocus={undefined}
      >
        <DialogTitle>Jailbreak Runner</DialogTitle>
        <DialogDescription className="mt-2">
          Click or tap the game first. Space / ↑ to jump, ↓ to duck.
        </DialogDescription>
        {open && (
          <div className="border-border-card mt-3 rounded-lg border [&_iframe]:mt-0 sm:[&_iframe]:h-[300px]">
            <JailbreakRunner />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
