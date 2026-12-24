"use client";

import { useId, useRef, useState } from "react";
import { Button } from "./button";
import { Icon } from "./IconWrapper";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

const hourLabel = (hour: number) =>
  `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;

export function TimePicker({
  value,
  onChange,
  disabled,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  id?: string;
}) {
  const groupId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const parts = value.split(":");
  const [hour, minute, second] = parts;
  const displayTime = `${Number(hour) % 12 || 12}:${minute}${second === undefined ? "" : `:${second}`} ${Number(hour) < 12 ? "AM" : "PM"}`;

  return (
    <Popover open={open && !disabled} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="ghost"
          disabled={disabled}
          aria-label={`Time ${displayTime} (your local time)`}
          className="border-border-card bg-tertiary-bg text-primary-text hover:border-border-focus focus-visible:border-button-info hover:bg-tertiary-bg! active:bg-tertiary-bg! h-10 w-full justify-between rounded-lg border px-3 text-sm font-normal tabular-nums"
        >
          {displayTime}
          <Icon icon="heroicons:clock" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        align="start"
        aria-label="Choose a local time"
        className={
          second === undefined
            ? "bg-secondary-bg w-60 p-3"
            : "bg-secondary-bg w-72 p-3"
        }
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const selected =
            contentRef.current?.querySelectorAll<HTMLInputElement>(
              "input:checked",
            );
          selected?.forEach((input) =>
            input.closest("label")?.scrollIntoView({ block: "center" }),
          );
          selected?.[0]?.focus({ preventScroll: true });
        }}
      >
        <div
          className={
            second === undefined
              ? "grid grid-cols-2 gap-3"
              : "grid grid-cols-3 gap-3"
          }
        >
          {parts.map((part, column) => {
            const label = ["Hour", "Minute", "Second"][column];
            return (
              <fieldset key={label} className="min-w-0">
                <legend className="text-secondary-text mb-2 w-full text-center text-xs">
                  {label}
                </legend>
                <div className="max-h-56 overflow-y-auto overscroll-contain">
                  {Array.from(
                    { length: column === 0 ? 24 : 60 },
                    (_, index) => {
                      const option = String(index).padStart(2, "0");
                      const optionLabel =
                        column === 0 ? hourLabel(index) : option;
                      return (
                        <label
                          key={option}
                          className="relative block cursor-pointer"
                        >
                          <input
                            type="radio"
                            name={`${groupId}-${label}`}
                            value={option}
                            checked={part === option}
                            onChange={() =>
                              onChange(
                                parts
                                  .map((previous, position) =>
                                    position === column ? option : previous,
                                  )
                                  .join(":"),
                              )
                            }
                            onFocus={(event) =>
                              event.currentTarget
                                .closest("label")
                                ?.scrollIntoView({ block: "nearest" })
                            }
                            className="peer sr-only"
                            aria-label={`${label} ${optionLabel}`}
                          />
                          <span className="text-primary-text peer-not-checked:hover:bg-tertiary-bg peer-checked:bg-button-info peer-checked:text-form-button-text peer-focus-visible:ring-button-info mx-1 my-0.5 block rounded-md py-2 text-center text-sm tabular-nums peer-focus-visible:ring-2 peer-focus-visible:ring-inset">
                            {optionLabel}
                          </span>
                        </label>
                      );
                    },
                  )}
                </div>
              </fieldset>
            );
          })}
        </div>
        <Button
          type="button"
          className="mt-3 w-full"
          onClick={() => setOpen(false)}
        >
          Done
        </Button>
      </PopoverContent>
    </Popover>
  );
}
