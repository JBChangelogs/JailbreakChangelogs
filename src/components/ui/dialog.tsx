"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Icon } from "@/components/ui/IconWrapper";

import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = ({
  ref,
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay> & {
  ref?: React.Ref<React.ComponentRef<typeof DialogPrimitive.Overlay>>;
}) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-[9999] bg-black/40 backdrop-blur-sm",
      "data-[state=open]:animate-overlayShow",
      className,
    )}
    {...props}
  />
);
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

interface DialogContentProps extends React.ComponentPropsWithoutRef<
  typeof DialogPrimitive.Content
> {
  showClose?: boolean;
}

const DialogContent = ({
  ref,
  className,
  children,
  showClose = false,
  ...props
}: DialogContentProps & {
  ref?: React.Ref<React.ComponentRef<typeof DialogPrimitive.Content>>;
}) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      onOpenAutoFocus={(e) => e.preventDefault()}
      className={cn(
        "fixed left-[50%] top-[50%] z-[10000] w-full max-w-sm -translate-x-1/2 -translate-y-1/2 max-sm:w-[calc(100%-2rem)]",
        "border border-border-card bg-secondary-bg rounded-2xl p-6",
        "max-h-[90dvh] overflow-y-auto",
        "focus:outline-none data-[state=open]:animate-contentShow",
        className,
      )}
      {...props}
    >
      {children}
      {showClose && (
        <DialogPrimitive.Close className="text-primary-text ring-offset-background focus:ring-border-focus hover:bg-tertiary-bg absolute top-1 right-1 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg opacity-70 transition-[background-color,opacity] hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-none disabled:pointer-events-none">
          <Icon icon="heroicons:x-mark" className="size-4" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      )}
    </DialogPrimitive.Content>
  </DialogPortal>
);
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogScrollBody = ({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    {...props}
    data-slot="dialog-scroll-body"
    className={cn("min-h-0 flex-1 overflow-y-auto", className)}
    ref={(node) => {
      if (!node) return;
      const updateFades = () => {
        node.toggleAttribute("data-fade-start", node.scrollTop > 1);
        node.toggleAttribute(
          "data-fade-end",
          node.scrollTop + node.clientHeight < node.scrollHeight - 1,
        );
      };
      updateFades();
      const observer = new ResizeObserver(updateFades);
      observer.observe(node);
      if (node.firstElementChild) observer.observe(node.firstElementChild);
      node.addEventListener("scroll", updateFades, { passive: true });
      return () => {
        observer.disconnect();
        node.removeEventListener("scroll", updateFades);
      };
    }}
  >
    <div>{children}</div>
  </div>
);

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col space-y-1.5 text-center sm:text-left",
      className,
    )}
    {...props}
  />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2",
      className,
    )}
    {...props}
  />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = ({
  ref,
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title> & {
  ref?: React.Ref<React.ComponentRef<typeof DialogPrimitive.Title>>;
}) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-lg font-semibold leading-none tracking-tight text-primary-text",
      className,
    )}
    {...props}
  />
);
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = ({
  ref,
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description> & {
  ref?: React.Ref<React.ComponentRef<typeof DialogPrimitive.Description>>;
}) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-secondary-text", className)}
    {...props}
  />
);
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogScrollBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
};
