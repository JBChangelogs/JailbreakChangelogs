"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/IconWrapper";
import JailbreakRunner from "@/components/ui/JailbreakRunner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export default function PolaireRunnerButton({ itemId }: { itemId: number }) {
  const [open, setOpen] = useState(false);

  if (itemId !== 812) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          size="xs"
          className="hidden sm:inline-flex"
        >
          <Icon icon="mdi:car" className="size-4" aria-hidden="true" />
          Play as Polaire
        </Button>
      </DialogTrigger>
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
