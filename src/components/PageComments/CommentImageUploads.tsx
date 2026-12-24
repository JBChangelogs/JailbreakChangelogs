"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/ui/IconWrapper";
import { Spinner } from "@/components/ui/Spinner";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAuthContext } from "@/contexts/AuthContext";
import type { useSupporterModal } from "@/hooks/useSupporterModal";
import {
  getCommentImageLimit,
  getTierForImageCount,
  uploadCommentImage,
} from "@/utils/comments/images";
import {
  MESSAGE_IMAGE_TYPES,
  validateMessageImage,
} from "@/utils/messages/images";

interface Upload {
  id: string;
  name: string;
  preview: string;
  controller: AbortController;
  url?: string;
}

const discard = (item: Upload) => {
  item.controller.abort();
  URL.revokeObjectURL(item.preview);
};

export function useCommentImages(
  disabled: boolean,
  openModal: ReturnType<typeof useSupporterModal>["openModal"],
) {
  const { user, setLoginModal } = useAuthContext();
  const premiumType = user?.premiumtype ?? 0;
  const limit = getCommentImageLimit(premiumType);
  const uploadsRef = useRef<Upload[]>([]);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [dragging, setDragging] = useState(false);

  const update = useCallback((next: Upload[]) => {
    uploadsRef.current = next;
    setUploads(next);
  }, []);

  const remove = (id: string) => {
    uploadsRef.current.filter((item) => item.id === id).forEach(discard);
    update(uploadsRef.current.filter((item) => item.id !== id));
  };

  const clear = useCallback(() => {
    if (!uploadsRef.current.length) return;
    uploadsRef.current.forEach(discard);
    update([]);
  }, [update]);

  useEffect(
    () => () => {
      uploadsRef.current.forEach(discard);
      uploadsRef.current = [];
    },
    [],
  );

  const showUpgrade = (count: number) => {
    const requiredTier = getTierForImageCount(count);
    openModal({
      feature: "comment_images",
      currentTier: limit ? premiumType : 0,
      requiredTier,
      currentLimit: limit,
      requiredLimit: getCommentImageLimit(requiredTier),
    });
  };

  const add = (files: File[]): boolean => {
    if (disabled || !files.length) return false;
    if (!user) {
      setLoginModal({ open: true });
      return false;
    }
    const count = uploadsRef.current.length + files.length;
    if (count > limit) {
      if (premiumType === 3)
        toast.info(`You can attach up to ${limit} images per comment.`);
      else showUpgrade(count);
      return false;
    }
    for (const file of files) {
      try {
        validateMessageImage(file, premiumType);
      } catch (error) {
        toast.error((error as Error).message);
        continue;
      }
      const item: Upload = {
        id: crypto.randomUUID(),
        name: file.name,
        preview: URL.createObjectURL(file),
        controller: new AbortController(),
      };
      update([...uploadsRef.current, item]);
      void uploadCommentImage(file, item.controller.signal)
        .then((url) => {
          if (item.controller.signal.aborted) return;
          update(
            uploadsRef.current.map((other) =>
              other.id === item.id ? { ...other, url } : other,
            ),
          );
        })
        .catch((error: unknown) => {
          if (item.controller.signal.aborted) return;
          remove(item.id);
          toast.error(
            error instanceof Error ? error.message : "Failed to upload image.",
          );
        });
    }
    return true;
  };

  return {
    uploads,
    limit,
    disabled,
    dragging,
    uploading: uploads.some((item) => !item.url),
    // Identical files can share a URL, so send each one once.
    urls: [...new Set(uploads.flatMap((item) => item.url ?? []))],
    add,
    remove,
    clear,
    showUpgrade,
    dropProps: {
      onPaste: (event: React.ClipboardEvent) => {
        const files = Array.from(event.clipboardData.files);
        // Office apps put a picture next to copied text; keep the text.
        if (!files.length || event.clipboardData.types.includes("text/plain"))
          return;
        event.preventDefault();
        add(files);
      },
      onDragOver: (event: React.DragEvent) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? "none" : "copy";
        setDragging(!disabled);
      },
      onDragLeave: (event: React.DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDragging(false);
      },
      onDrop: (event: React.DragEvent): boolean => {
        setDragging(false);
        if (!event.dataTransfer.types.includes("Files")) return false;
        event.preventDefault();
        return add(Array.from(event.dataTransfer.files));
      },
    },
  };
}

type CommentImagesState = ReturnType<typeof useCommentImages>;

export function CommentImagePreviews({
  images,
}: {
  images: CommentImagesState;
}) {
  if (!images.uploads.length) return null;
  return (
    <div
      className="flex flex-wrap gap-3 px-3 pt-2 pb-3"
      aria-label="Image attachments"
      aria-live="polite"
    >
      {images.uploads.map((item) => (
        <div key={item.id} className="relative size-20">
          {/* oxlint-disable-next-line next/no-img-element */}
          <img
            src={item.preview}
            alt={item.name}
            className="border-border-card size-full rounded-lg border object-cover"
          />
          {!item.url && (
            <div
              role="progressbar"
              aria-label={`Uploading ${item.name}`}
              className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/40"
            >
              <Spinner className="size-5 text-white" />
            </div>
          )}
          <button
            type="button"
            aria-label={`Remove ${item.name}`}
            disabled={images.disabled}
            onClick={() => images.remove(item.id)}
            className="hover:bg-button-danger focus-visible:outline-border-focus absolute -top-2 -right-2 flex size-6 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-black text-white shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon icon="heroicons:x-mark" className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function CommentImageButton({
  images,
  textareaRef,
}: {
  images: CommentImagesState;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple={images.limit > 1}
        accept={MESSAGE_IMAGE_TYPES.join(",")}
        className="hidden"
        aria-label="Choose comment images"
        onChange={(event) => {
          images.add(Array.from(event.target.files ?? []));
          event.target.value = "";
          textareaRef.current?.focus();
        }}
      />
      <Tooltip delayDuration={500}>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-secondary-text hover:text-primary-text h-7 w-7 p-0"
            aria-label="Attach images"
            disabled={
              images.disabled ||
              (images.limit > 0 && images.uploads.length >= images.limit)
            }
            onClick={() =>
              images.limit ? inputRef.current?.click() : images.showUpgrade(1)
            }
          >
            <Icon icon="heroicons:photo" className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Attach images</TooltipContent>
      </Tooltip>
    </>
  );
}
