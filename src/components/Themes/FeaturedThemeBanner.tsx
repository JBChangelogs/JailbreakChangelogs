"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/IconWrapper";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/contexts/ThemeContext";
import { safeLocalStorage } from "@/utils/storage/safeStorage";
import { FALLBACK_THEMES } from "@/utils/ui/themeOptions";

const DISMISSED_KEY = "featured-theme-dismissed";

// Offers a seasonal default theme (any default other than dark) to people on
// another theme; otherwise renders `children` so one header banner shows.
export default function FeaturedThemeBanner({
  children,
}: {
  children?: React.ReactNode;
}) {
  const { theme, setTheme, themes, defaultTheme, customTheme } = useTheme();
  const [dismissed, setDismissed] = useState<string | null>(defaultTheme);
  useEffect(() => setDismissed(safeLocalStorage.getItem(DISMISSED_KEY)), []);

  const featured = themes.find((option) => option.value === defaultTheme);
  if (
    !featured ||
    defaultTheme === FALLBACK_THEMES[0].slug ||
    (theme === defaultTheme && !customTheme) ||
    dismissed === defaultTheme
  )
    return children;

  const dismiss = () => {
    safeLocalStorage.setItem(DISMISSED_KEY, defaultTheme);
    setDismissed(defaultTheme);
  };

  return (
    <div className="bg-secondary-bg/70 border-border-card text-primary-text relative border-b px-10 py-1 text-xs">
      <div className="flex min-h-7 items-center justify-center gap-4 pointer-coarse:min-h-9">
        <span className="inline-flex min-w-0 items-center gap-2 font-medium">
          <Icon
            icon={featured.icon}
            className="text-link size-3.5 shrink-0"
            aria-hidden="true"
          />
          The {featured.label} theme is here
        </span>
        <Button
          size="xs"
          onClick={() => {
            setTheme(defaultTheme);
            dismiss();
          }}
        >
          Try it
        </Button>
      </div>
      <button
        type="button"
        aria-label={`Hide ${featured.label} theme banner`}
        className="text-primary-text hover:bg-tertiary-bg focus-visible:ring-border-focus absolute top-1/2 right-4 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none pointer-coarse:right-2.5 pointer-coarse:size-11"
        onClick={dismiss}
      >
        <Icon icon="heroicons:x-mark" className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
