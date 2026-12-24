"use client";

import { EmojiPicker } from "@/components/ui/EmojiPicker";

import { useCallback, useRef, useState } from "react";
import { Icon } from "../ui/IconWrapper";
import { Spinner } from "@/components/ui/Spinner";
import { Button } from "../ui/button";
import { useCommentsContext } from "./CommentsContext";
import { CommentTextarea } from "./CommentTextarea";
import {
  CommentImageButton,
  CommentImagePreviews,
  useCommentImages,
} from "./CommentImageUploads";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function CommentForm() {
  const {
    profileCommentsDisabled,
    isLoggedIn,
    isBlocked,
    isCommentFormExpanded,
    setIsCommentFormExpanded,
    isSubmittingComment,
    handleSubmitComment,
    type,
    changelogId,
    setLoginModal,
    emojiStringMap,
    openModal,
  } = useCommentsContext();
  const inputBgClass = "bg-tertiary-bg";

  const [newComment, setNewComment] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cursorPosRef = useRef<number | null>(null);
  const images = useCommentImages(isBlocked || isSubmittingComment, openModal);
  const canSubmit =
    (newComment.trim() || images.urls.length > 0) &&
    !images.uploading &&
    !isSubmittingComment &&
    !isBlocked;

  const resetForm = () => {
    setNewComment("");
    images.clear();
  };

  const insertEmoji = useCallback(
    (emoji: string, keepOpen = false) => {
      const cursor = cursorPosRef.current ?? newComment.length;
      const next =
        newComment.slice(0, cursor) + emoji + newComment.slice(cursor);
      setNewComment(next);
      cursorPosRef.current = cursor + emoji.length;
      if (!keepOpen) {
        setEmojiOpen(false);
        requestAnimationFrame(() => {
          const el = textareaRef.current;
          if (!el) return;
          el.focus();
          const pos = cursorPosRef.current ?? next.length;
          el.setSelectionRange(pos, pos);
        });
      }
    },
    [newComment],
  );

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const ok = await handleSubmitComment(newComment, images.urls);
    if (ok) resetForm();
  };

  if (profileCommentsDisabled) {
    return (
      <p className="text-secondary-text text-sm">
        Profile comments are disabled.
      </p>
    );
  }

  return (
    <form
      id="new-comment-form"
      onSubmit={handleFormSubmit}
      {...images.dropProps}
      onDrop={(e) => {
        if (images.dropProps.onDrop(e)) setIsCommentFormExpanded(true);
      }}
    >
      {!isCommentFormExpanded ? (
        <button
          type="button"
          disabled={isBlocked}
          className={`${images.dragging ? "border-button-info border-dashed" : "border-border-card"} text-secondary-text hover:border-button-info w-full cursor-text rounded-lg border px-4 py-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${inputBgClass}`}
          onClick={() => {
            if (!isLoggedIn) {
              setLoginModal({ open: true });
            } else if (!isBlocked) {
              setIsCommentFormExpanded(true);
            }
          }}
        >
          {isLoggedIn ? "Write a comment..." : "Log in to leave a comment..."}
        </button>
      ) : (
        <div
          className={`focus-within:border-button-info rounded-lg border transition-colors ${images.dragging ? "border-button-info border-dashed" : "border-border-card"} ${inputBgClass}`}
        >
          <CommentTextarea
            ref={textareaRef}
            id="new-comment-textarea"
            value={newComment}
            onChange={setNewComment}
            emojiMap={emojiStringMap}
            placeholder="Write a comment..."
            rows={4}
            disabled={isBlocked}
            className="text-primary-text placeholder-secondary-text w-full resize-none bg-transparent p-3 text-sm focus:outline-none disabled:opacity-60"
            autoCorrect="off"
            autoComplete="off"
            spellCheck="false"
            autoCapitalize="off"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setIsCommentFormExpanded(false);
                resetForm();
              }
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                if (canSubmit) {
                  void handleFormSubmit(
                    e as unknown as React.FormEvent<HTMLFormElement>,
                  );
                }
              }
            }}
          />
          <CommentImagePreviews images={images} />
          <div className="border-border-card flex items-center justify-between gap-2 border-t px-3 py-2">
            <div className="flex items-center gap-1">
              <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
                <Tooltip delayDuration={500}>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-secondary-text hover:text-primary-text h-7 w-7 p-0"
                        disabled={isBlocked}
                        onPointerDown={() => {
                          cursorPosRef.current =
                            textareaRef.current?.selectionStart ?? null;
                        }}
                      >
                        <Icon icon="heroicons:face-smile" className="h-4 w-4" />
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent>Add an emoji</TooltipContent>
                </Tooltip>
                <PopoverContent
                  align="start"
                  side="bottom"
                  sideOffset={8}
                  className="w-auto p-0"
                  onOpenAutoFocus={(e) => e.preventDefault()}
                >
                  <EmojiPicker
                    quickEmojis={Object.values(emojiStringMap)}
                    onSelect={insertEmoji}
                  />
                </PopoverContent>
              </Popover>
              <CommentImageButton images={images} textareaRef={textareaRef} />
            </div>
            {/* Mobile: show buttons */}
            <div className="flex items-center gap-2 lg:hidden">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsCommentFormExpanded(false);
                  resetForm();
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!canSubmit}
                data-rybbit-event="Post Comment"
                data-rybbit-prop-type={type}
                data-rybbit-prop-context-id={changelogId.toString()}
              >
                {isSubmittingComment ? (
                  <>
                    <Spinner className="h-3.5 w-3.5" />
                    <span>Posting...</span>
                  </>
                ) : (
                  <>
                    <Icon icon="heroicons:paper-airplane-solid" inline={true} />
                    <span>Post</span>
                  </>
                )}
              </Button>
            </div>
            {/* Desktop: keyboard hints */}
            <div className="text-secondary-text hidden items-center gap-1.5 text-[11px] lg:flex">
              {isSubmittingComment ? (
                <>
                  <Spinner className="h-3 w-3" />
                  <span>Posting...</span>
                </>
              ) : (
                <>
                  <span>Esc to </span>
                  <button
                    type="button"
                    className="text-link cursor-pointer hover:underline"
                    onClick={() => {
                      setIsCommentFormExpanded(false);
                      resetForm();
                    }}
                  >
                    cancel
                  </button>
                  <span> • Enter to </span>
                  <button
                    type="button"
                    className="text-link cursor-pointer hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={!canSubmit}
                    onClick={() => {
                      if (canSubmit) {
                        document
                          .querySelector<HTMLFormElement>("#new-comment-form")
                          ?.requestSubmit();
                      }
                    }}
                  >
                    post
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
