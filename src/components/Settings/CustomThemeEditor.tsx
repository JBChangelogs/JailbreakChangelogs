"use client";

import { offerThemePack } from "@/components/Settings/ThemeDetailsActions";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Popover as PopoverPrimitive } from "radix-ui";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ColorPicker, ColorSwatch } from "@/components/ui/color-picker";
import { Popover, PopoverContent } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Icon } from "@/components/ui/IconWrapper";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { parseThemeCss, themeToCss } from "@/utils/ui/themeCss";
import CustomThemePreview from "@/components/Settings/CustomThemePreview";
import ThemePreviewUploader from "@/components/Settings/ThemePreviewUploader";
import { ThemePackEditor } from "@/components/Settings/ThemePack";
import ThemeIconPicker from "@/components/Settings/ThemeIconPicker";
import { ThemeCard } from "@/components/Settings/ThemeSettings";
import { customThemeOption } from "@/components/Settings/CustomThemeSettings";
import { useAuthContext } from "@/contexts/AuthContext";
import LogoFilterBuilder, {
  matchLogoFilter,
} from "@/components/Settings/LogoFilterBuilder";
import { useTheme } from "@/contexts/ThemeContext";
import {
  checkMyTheme,
  createMyTheme,
  fetchSharedTheme,
  fetchSiteThemes,
  listMyThemes,
  ThemeApiError,
  updateMyTheme,
  type CustomThemeInput,
  type UserTheme,
  type ThemePack,
} from "@/utils/api/userThemes";
import {
  endCustomThemePreview,
  getCustomTheme,
  parseShareCode,
  previewCustomTheme,
  previewCustomThemeLogo,
  setCustomTheme,
} from "@/utils/ui/customTheme";
import type { SiteTheme } from "@/utils/ui/themeOptions";
import {
  COLOR_GROUPS,
  COLOR_VAR,
  colorGroup,
  colorName,
  FOLLOWS,
  groupProblems,
  HIDDEN_COLORS,
  MAIN_COLORS,
  withDefaultColors,
} from "@/utils/ui/themeColors";
import { cn } from "@/lib/utils";
import {
  BOTTOM_PANEL_FOOTER_SPACE,
  BottomPanelFooter,
  BottomPanelHeader,
  useBottomPanel,
  useDesktopDock,
} from "@/components/ui/bottom-panel";
import { colorKeysAt } from "@/utils/ui/elementColors";

let canvas: CanvasRenderingContext2D | null | undefined;

/**
 * Any CSS color as #rrggbb plus its opacity, read through a canvas. The
 * picker only edits hex, so opacity is kept aside and put back on change.
 */
function parseColor(value: string): { hex: string; alpha: number } {
  canvas ??= document.createElement("canvas").getContext("2d");
  if (!canvas) return { hex: "#000000", alpha: 1 };
  canvas.fillStyle = "#000000";
  canvas.fillStyle = value;
  const out = String(canvas.fillStyle);
  if (/^#[0-9a-f]{6}$/i.test(out)) return { hex: out, alpha: 1 };
  const rgba = out.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
  if (!rgba) {
    // Canvas keeps modern colors such as OKLCH in their original notation.
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return {
      hex: `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`,
      alpha: a / 255,
    };
  }
  const hex = `#${rgba
    .slice(1, 4)
    .map((n) => Number(n).toString(16).padStart(2, "0"))
    .join("")}`;
  return { hex, alpha: rgba[4] === undefined ? 1 : Number(rgba[4]) };
}

function ThemeColor({
  colorKey,
  value,
  vars,
  onChange,
  onReset,
  canReset,
  inline = false,
}: {
  colorKey: string;
  value: string;
  vars: Record<string, string>;
  onChange: (value: string) => void;
  onReset: () => void;
  canReset: boolean;
  inline?: boolean;
}) {
  // var(--color-x) values show the color they point to.
  const resolved =
    vars[value.match(/^var\((--[a-z0-9-]+)\)$/)?.[1] ?? ""] ?? value;
  // Gradients (badges) show their first color; picking one makes it solid.
  const firstStop = resolved.includes("gradient(")
    ? resolved.match(/#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^)]*\)/i)?.[0]
    : undefined;
  const { hex, alpha } = parseColor(firstStop ?? resolved);
  const change = (next: string) => {
    if (alpha >= 1) return onChange(next);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(next.slice(i, i + 2), 16));
    onChange(`rgb(${r} ${g} ${b} / ${Math.round(alpha * 100)}%)`);
  };
  if (inline)
    return (
      <ColorPicker
        value={hex}
        onChange={change}
        onReset={onReset}
        canReset={canReset}
        compact
      />
    );
  return (
    <div id={`theme-color-${colorKey}`} className="flex [&>button]:w-full">
      <ColorSwatch
        label={colorName(colorKey)}
        value={hex}
        canOpen={() => true}
        onChange={change}
        onReset={onReset}
        canReset={canReset}
      />
    </div>
  );
}

// The draft's pack: images upload on their own, so they stay out of it.
const packDraft = ({ banner: _b, background: _bg, ...rest }: ThemePack = {}) =>
  rest;

const fromSiteTheme = (theme: SiteTheme): Omit<CustomThemeInput, "label"> => ({
  scheme: theme.scheme,
  vars: withDefaultColors({ ...theme.vars }),
  logo_filter: theme.logo_filter,
});

/**
 * Creates a theme, or edits `theme`. New themes start from the site theme in
 * use; "Start from" swaps every color for another site theme's.
 */
/** Whether the editor closed after saving or cancelling. */
export type EditorCloseReason = "saved" | "cancelled";

export default function CustomThemeEditor({
  theme,
  open,
  onClose,
  onSaved,
}: {
  theme?: UserTheme;
  open: boolean;
  onClose: (reason: EditorCloseReason) => void;
  onSaved: (theme: UserTheme) => void;
}) {
  // The theme as last saved here; a new theme has one after its first save,
  // so later saves update it instead of making another.
  const [savedTheme, setSavedTheme] = useState(theme);
  const [themeToApply, setThemeToApply] = useState<UserTheme | null>(null);
  const [askDiscard, setAskDiscard] = useState(false);
  // Phones get a bottom panel instead of a full-screen side sheet, so the
  // page stays visible while editing.
  const bottomPanel = useBottomPanel("the editor");
  const { isMobile } = bottomPanel;
  const dock = useDesktopDock("the editor");
  const { minimized } = dock;
  const collapsed = isMobile ? bottomPanel.collapsed : minimized;
  const { theme: siteTheme, customTheme } = useTheme();
  const { data: siteThemes } = useQuery({
    queryKey: ["site-themes"],
    queryFn: fetchSiteThemes,
    staleTime: 5 * 60_000,
    enabled: open,
  });
  const [draft, setDraft] = useState<CustomThemeInput | null>(
    theme
      ? {
          label: theme.label,
          description: theme.description ?? "",
          scheme: theme.scheme,
          vars: withDefaultColors({ ...theme.vars }),
          logo_filter: theme.logo_filter,
          icon: theme.icon ?? null,
          published: theme.published_at != null,
          pack: packDraft(theme.pack),
        }
      : null,
  );
  const [saving, setSaving] = useState(false);
  const [updatingPreviews, setUpdatingPreviews] = useState(false);
  // Problems from a save rejected as unreadable, for the colors it sent.
  const [rejected, setRejected] = useState<{
    colors: string;
    problems: string[];
  } | null>(null);
  // Colors show one group at a time ("Main" first), or search results.
  const [colorTab, setColorTab] = useState("Main");
  const [colorSearch, setColorSearch] = useState("");
  const [floatingColors, setFloatingColors] = useState<string[] | null>(null);
  const [floatingColor, setFloatingColor] = useState("");
  const floatingRef = useRef<HTMLDivElement>(null);
  // While typing, the phone keyboard can push the anchor off screen; hiding
  // the popup then would drop focus and close the keyboard.
  const [typingHex, setTypingHex] = useState(false);
  const floatingAnchor = useRef<{
    getBoundingClientRect: () => DOMRect;
    contextElement: Element;
  } | null>(null);
  const [picking, setPicking] = useState(false);

  // A new theme starts from the theme on screen, so the page doesn't shift
  // color when the editor opens: the custom theme in use (its colors only,
  // not its name or icon), or else the site theme once the list has loaded.
  const base = siteThemes?.find((t) => t.slug === siteTheme) ?? siteThemes?.[0];
  const start: Omit<CustomThemeInput, "label"> | null = customTheme
    ? {
        scheme: customTheme.scheme,
        vars: withDefaultColors({ ...customTheme.vars }),
        logo_filter: customTheme.logo_filter,
        icon: null,
      }
    : base
      ? fromSiteTheme(base)
      : null;
  const current: CustomThemeInput | null =
    draft ??
    (start ? { label: "", description: "", published: false, ...start } : null);
  // What the theme was when the editor opened or last saved, to tell
  // whether closing would lose changes.
  const snapshot = current && JSON.stringify(current);
  const baselineRef = useRef<string | null>(null);
  if (baselineRef.current === null && snapshot) baselineRef.current = snapshot;
  const dirty = snapshot !== baselineRef.current;
  const original = baselineRef.current
    ? (JSON.parse(baselineRef.current) as CustomThemeInput)
    : null;
  const originalVars: Record<string, string> = original?.vars ?? {};
  const update = (change: Partial<CustomThemeInput>) =>
    current && setDraft({ ...current, ...change });

  // Readability, checked by the API while colors change (debounced), so
  // problems show before saving. Only scheme and colors affect it.
  const colorsKey = current
    ? JSON.stringify({ scheme: current.scheme, vars: current.vars })
    : "";
  const [checkKey, setCheckKey] = useState(colorsKey);
  useEffect(() => {
    const timeout = setTimeout(() => setCheckKey(colorsKey), 400);
    return () => clearTimeout(timeout);
  }, [colorsKey]);
  const { user } = useAuthContext();
  const { data: check, isPlaceholderData } = useQuery({
    queryKey: ["theme-check", checkKey],
    queryFn: () => checkMyTheme(JSON.parse(checkKey)),
    enabled: open && !!user && !!checkKey,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    retry: false,
  });
  // A rejected save's list stands until the colors change; the check
  // catches up after that.
  const problems =
    rejected?.colors === colorsKey
      ? rejected.problems
      : (check?.problems ?? []);
  const problemGroups = groupProblems(problems);
  // Only fixes worked out for the colors on screen now: not while the last
  // result stands in (debouncing, or keepPreviousData during a new check).
  // The problem list may lag a moment instead of flickering; it only
  // points at colors, while a stale fix would change them.
  const fixes =
    checkKey === colorsKey && !isPlaceholderData ? (check?.fixes ?? {}) : {};

  // The button color as #rrggbb, following a var(--color-x) value.
  const buttonHex = (vars: Record<string, string>) => {
    const value = vars["--color-button-info"] ?? "";
    return parseColor(
      vars[value.match(/^var\((--[a-z0-9-]+)\)$/)?.[1] ?? ""] ?? value,
    ).hex;
  };
  // With "Match buttons" on, the logo follows the button color. A saved
  // theme starts matched if its logo already is.
  const [mode, setMode] = useState<"visual" | "css" | "import">("visual");
  const [importInput, setImportInput] = useState("");
  const importInputRef = useRef<HTMLInputElement>(null);
  const [cssDraft, setCssDraft] = useState<string | null>(null);
  const [cssErrors, setCssErrors] = useState<string[]>([]);
  const cssGutterRef = useRef<HTMLPreElement>(null);
  const cssInputRef = useRef<HTMLTextAreaElement>(null);
  const [matchLogo, setMatchLogo] = useState(
    () =>
      !!theme?.logo_filter &&
      theme.logo_filter === matchLogoFilter(buttonHex(theme.vars)),
  );
  const setColor = (key: string, value: string, reset = false) => {
    if (!current) return;
    // Show the new value in the CSS text instead of overwriting it later.
    setCssDraft(null);
    setCssErrors([]);
    const vars = { ...current.vars, [key]: value };
    // Hover, active and focus colors follow their main color unless they
    // were changed since the editor opened or last saved.
    for (const [dep, linked] of FOLLOWS[key] ?? []) {
      if (reset) {
        if (vars[dep] === linked) vars[dep] = originalVars[dep];
      } else if (dep in vars && vars[dep] === originalVars[dep]) {
        vars[dep] = linked;
      }
    }
    update(
      matchLogo
        ? { vars, logo_filter: matchLogoFilter(buttonHex(vars)) }
        : { vars },
    );
  };

  const copyCss = async () => {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(cssDraft ?? themeToCss(current));
      toast.success("CSS copied");
    } catch {
      toast.error("Couldn't copy the CSS");
    }
  };

  const cssText = cssDraft ?? (current ? themeToCss(current) : "");
  const pasteCss = async () => {
    try {
      setCssDraft(await navigator.clipboard.readText());
      setCssErrors([]);
    } catch {
      toast.error("Couldn't read your clipboard", {
        description: "Paste into the box instead.",
      });
    }
  };

  const applyCss = (css: string) => {
    if (!current) return null;
    const { theme: parsed, errors } = parseThemeCss(
      css,
      Object.keys(current.vars),
    );
    if ("logo_filter" in parsed && parsed.logo_filter !== current.logo_filter)
      setMatchLogo(false);
    setCssErrors(errors);
    const next = {
      ...current,
      ...parsed,
      vars: { ...current.vars, ...parsed.vars },
    };
    setDraft(next);
    return next;
  };
  // Typing applies after a short pause, so half-typed values don't flash.
  useEffect(() => {
    if (cssDraft === null) return;
    const id = setTimeout(() => applyCss(cssDraft), 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cssDraft]);
  const cssChanged =
    !!original && !!current && themeToCss(current) !== themeToCss(original);
  const resetCss = () => {
    setCssDraft(null);
    setCssErrors([]);
    if (!original) return;
    const { scheme, vars, logo_filter } = original;
    setMatchLogo(
      !!logo_filter && logo_filter === matchLogoFilter(buttonHex(vars)),
    );
    update({ scheme, vars, logo_filter });
  };

  // Saves without closing. Returns the saved theme, or null if it failed.
  const save = async (): Promise<UserTheme | null> => {
    if (!current || saving || updatingPreviews) return null;
    // CSS typed in the last moment hasn't applied yet; include it.
    const theme = (cssDraft !== null && applyCss(cssDraft)) || current;
    // icon is sent only when it changed, so themes without one save on
    // API versions that don't know the field yet.
    const { icon = null, ...rest } = theme;
    const defaultLabel = !savedTheme && !rest.label.trim();
    const label = defaultLabel ? "My theme" : rest.label.trim();
    if (!label) {
      toast.error("Give your theme a name.");
      return null;
    }
    const input =
      icon !== (savedTheme?.icon ?? null)
        ? { ...rest, icon, label }
        : { ...rest, label };
    setSaving(true);
    try {
      const saved = savedTheme
        ? await updateMyTheme(savedTheme.id, input)
        : await createMyTheme(input);
      if (getCustomTheme()?.share_code === saved.share_code) {
        setCustomTheme(saved);
      } else {
        setThemeToApply(saved);
      }
      toast.success(savedTheme ? "Theme saved" : "Theme created");
      setSavedTheme(saved);
      if (defaultLabel) {
        setDraft((draft) => {
          const latest = draft ?? theme;
          return latest.label === theme.label ? { ...latest, label } : latest;
        });
      }
      baselineRef.current = JSON.stringify(
        defaultLabel ? { ...theme, label } : theme,
      );
      onSaved(saved);
      return saved;
    } catch (err) {
      const unreadable =
        err instanceof ThemeApiError && err.code === "theme_unreadable";
      if (unreadable) {
        setRejected({
          colors: colorsKey,
          problems: err.problems.length ? err.problems : [err.message],
        });
      }
      toast.error("Couldn't save your theme", {
        description: unreadable
          ? "Some colors are hard to read. See the list in the editor."
          : err instanceof Error
            ? err.message
            : undefined,
      });
      return null;
    } finally {
      setSaving(false);
    }
  };

  // Closing (the X, or Escape) is immediate when nothing changed since
  // opening or the last save, or with Shift held; otherwise it asks first.
  // A save this session counts as "saved", so the host can offer settings.
  const cancel = (skipPrompt = false) => {
    if (skipPrompt || !dirty)
      onClose(savedTheme !== theme ? "saved" : "cancelled");
    else setAskDiscard(true);
  };

  // Ctrl+S / Cmd+S saves without closing.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const mainKeys = new Set(MAIN_COLORS.map(([key]) => key));

  // Edit next to the selected element without moving the preview.
  const pickColors = (keys: string[], element: Element) => {
    const available = keys.filter((key) => current && key in current.vars);
    if (!available.length) return;
    setPicking(false);
    if (mode === "css") {
      // After render, so a Fix's new value is in the text first.
      requestAnimationFrame(() => {
        const input = cssInputRef.current;
        const start = input?.value.indexOf(`${available[0]}:`) ?? -1;
        if (!input || start < 0) return;
        const end = input.value.indexOf("\n", start);
        input.focus({ preventScroll: true });
        input.setSelectionRange(start, end < 0 ? input.value.length : end);
        const line = input.value.slice(0, start).split("\n").length - 1;
        input.scrollTop = Math.max(0, line - 3) * 20; // leading-5 rows
        input.scrollIntoView({ block: "nearest" });
      });
      return;
    }
    floatingAnchor.current = {
      getBoundingClientRect: () => element.getBoundingClientRect(),
      contextElement: element,
    };
    setFloatingColors(available);
    setFloatingColor(available[0]);
  };
  const otherColors = current
    ? Object.keys(current.vars).filter(
        (key) => !mainKeys.has(key) && !HIDDEN_COLORS.has(key),
      )
    : [];
  const colorGroups = [
    {
      name: "Main",
      keys: MAIN_COLORS.map(([key]) => key).filter(
        (key) => current && key in current.vars,
      ),
    },
    ...COLOR_GROUPS.map((name) => ({
      name,
      keys: otherColors.filter((key) => colorGroup(key) === name),
    })).filter((group) => group.keys.length),
  ];
  const search = colorSearch.trim().toLowerCase();
  const shownColors = search
    ? Object.keys(current?.vars ?? {}).filter(
        (key) =>
          !HIDDEN_COLORS.has(key) &&
          (colorName(key).toLowerCase().includes(search) ||
            key.includes(search)),
      )
    : (colorGroups.find((group) => group.name === colorTab) ?? colorGroups[0])
        .keys;

  // The element picker, like devtools': hovering outlines an element on
  // the page and names its colors; clicking opens those colors here.
  useEffect(() => {
    if (!picking || !current) return;
    const known = new Set(Object.keys(current.vars));
    const outline = document.createElement("div");
    outline.className =
      "pointer-events-none fixed z-[2147483646] hidden bg-button-info/10 outline-2 outline-offset-1 outline-button-info";
    const label = document.createElement("div");
    label.className =
      "pointer-events-none fixed z-[2147483647] hidden max-w-80 rounded-md bg-black/85 px-2 py-1 text-[11px] font-medium text-white shadow-md";
    const cursor = document.createElement("style");
    cursor.textContent = "*{cursor:crosshair !important}";
    document.body.append(outline, label);
    document.head.append(cursor);

    const hitAt = (target: EventTarget | null) => {
      const el = target instanceof Element ? target : null;
      // The editor and its popups aren't pickable.
      if (
        !el ||
        el.closest("[data-theme-editor], [data-radix-popper-content-wrapper]")
      )
        return null;
      return colorKeysAt(el, known);
    };
    const onMove = (event: MouseEvent) => {
      const hit = hitAt(event.target);
      outline.classList.toggle("hidden", !hit);
      label.classList.toggle("hidden", !hit);
      if (!hit) return;
      const box = hit.el.getBoundingClientRect();
      Object.assign(outline.style, {
        // Follows the element's own corners, so rounded cards outline cleanly.
        borderRadius: getComputedStyle(hit.el).borderRadius,
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
      });
      label.textContent = hit.keys.map(colorName).join(" · ");
      Object.assign(label.style, {
        left: `${Math.max(4, box.left)}px`,
        top: `${box.top > 28 ? box.top - 26 : box.bottom + 4}px`,
      });
    };
    // Clicks pick instead of following links or pressing buttons.
    const block = (event: Event) => {
      if (!hitAt(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const onClick = (event: MouseEvent) => {
      const hit = hitAt(event.target);
      if (!hit) return;
      block(event);
      pickColors(hit.keys, hit.el);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPicking(false);
    };
    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("pointerdown", block, true);
    document.addEventListener("mousedown", block, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      outline.remove();
      label.remove();
      cursor.remove();
      document.removeEventListener("mousemove", onMove, true);
      document.removeEventListener("pointerdown", block, true);
      document.removeEventListener("mousedown", block, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey, true);
    };
    // Started fresh per pick: the colors a theme has don't change mid-pick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picking]);

  // Import: a valid code or link loads that theme into the draft as soon
  // as it's typed, once per theme, so the page shows it right away.
  const importCode = mode === "import" ? parseShareCode(importInput) : null;
  const imported = useQuery({
    queryKey: ["shared-theme", importCode],
    queryFn: () => fetchSharedTheme(importCode!),
    enabled: !!importCode,
    retry: false,
    staleTime: 60_000,
  });
  const importedRef = useRef<string | null>(null);
  // Ready to paste into on desktop. Not on phones: it would pop up the
  // keyboard, and scrolling to the field jumped the panel to its bottom.
  useEffect(() => {
    if (mode === "import" && !isMobile) {
      importInputRef.current?.focus({ preventScroll: true });
    }
  }, [mode, isMobile]);
  // The user's other saved themes, as one-click imports.
  const { data: myThemes } = useQuery({
    queryKey: ["my-themes", user?.id],
    queryFn: listMyThemes,
    enabled: open && mode === "import" && !!user,
  });
  const importableThemes = (myThemes?.themes ?? []).filter(
    (t) => t.share_code !== savedTheme?.share_code,
  );
  const pasteImport = async () => {
    try {
      setImportInput(await navigator.clipboard.readText());
    } catch {
      toast.error("Couldn't read your clipboard", {
        description: "Paste into the box instead.",
      });
    }
  };
  useEffect(() => {
    const loaded = imported.data;
    if (!loaded || !current || importedRef.current === loaded.share_code) {
      return;
    }
    importedRef.current = loaded.share_code;
    setMatchLogo(false);
    setCssDraft(null);
    setDraft({
      // A new theme takes the imported name; an existing one keeps its own.
      label: savedTheme ? current.label : loaded.label,
      description: savedTheme
        ? current.description
        : (loaded.description ?? ""),
      scheme: loaded.scheme,
      vars: withDefaultColors({ ...loaded.vars }),
      logo_filter: loaded.logo_filter,
      icon: loaded.icon ?? null,
      published: current.published,
      pack: current.pack,
    });
    // current and theme are read when a new theme arrives, not tracked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imported.data]);

  // The page itself is the preview: the draft shows on it while editing,
  // and closing (saved or not) puts back the theme in use.
  useEffect(() => () => endCustomThemePreview("editor"), []);
  useEffect(() => {
    if (current) previewCustomTheme("editor", current);
  });

  return (
    <Sheet open={open} onOpenChange={(next) => !next && cancel()} modal={false}>
      {/* Not modal and no overlay: the user browses the site with the draft
          applied. Clicks on the page don't close it, so work isn't lost. */}
      <SheetContent
        side={isMobile ? bottomPanel.sheet.side : dock.side}
        hideOverlay
        onInteractOutside={(event) => event.preventDefault()}
        // Escape while picking only ends the pick (see the picker's onKey).
        onEscapeKeyDown={(event) => {
          if (picking) event.preventDefault();
        }}
        data-theme-editor=""
        style={bottomPanel.sheet.style}
        className={cn(
          "bg-secondary-bg @container flex w-full flex-col gap-0 p-0",
          isMobile
            ? bottomPanel.sheet.className
            : minimized
              ? dock.minimizedClassName
              : "h-full sm:max-w-xl",
        )}
      >
        {current && (
          <Popover
            open={open && floatingColors !== null && !collapsed}
            onOpenChange={(next) => !next && setFloatingColors(null)}
          >
            <PopoverPrimitive.Anchor virtualRef={floatingAnchor} />
            <PopoverContent
              ref={floatingRef}
              side="top"
              align="center"
              sideOffset={8}
              collisionPadding={12}
              aria-label="Adjust selected color"
              hideWhenDetached={!typingHex}
              onFocus={(event) =>
                setTypingHex(event.target instanceof HTMLInputElement)
              }
              onBlur={() => setTypingHex(false)}
              className="z-[10001] max-h-(--radix-popover-content-available-height) w-60 max-w-[calc(100vw-1.5rem)] overflow-y-auto p-2.5"
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                floatingRef.current?.focus({ preventScroll: true });
              }}
              onCloseAutoFocus={(event) => event.preventDefault()}
              onInteractOutside={(event) => {
                const target = event.target as Element | null;
                // A preview click switches colors; dismissal can run after it on touch.
                if (
                  target?.closest?.("[data-theme-color-preview] [data-color]")
                ) {
                  event.preventDefault();
                }
              }}
            >
              <div className="mb-2 flex items-center gap-1">
                {floatingColors?.length === 1 ? (
                  <span className="text-primary-text min-w-0 flex-1 text-xs font-medium">
                    {colorName(floatingColor)}
                  </span>
                ) : (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="secondary"
                        size="xs"
                        aria-label="Selected element colors"
                        className="border-border-card h-auto! min-w-0 flex-1 justify-between border py-1.5! text-left whitespace-normal"
                      >
                        <span className="min-w-0">
                          {colorName(floatingColor)}
                        </span>
                        <Icon icon="lucide:chevron-down" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="z-[10002]">
                      <DropdownMenuRadioGroup
                        value={floatingColor}
                        onValueChange={setFloatingColor}
                      >
                        {floatingColors?.map((key) => (
                          <DropdownMenuRadioItem key={key} value={key}>
                            {colorName(key)}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <Button
                  variant="ghost"
                  size="xs"
                  aria-label="Close color picker"
                  className="size-7! shrink-0 p-0!"
                  onClick={() => setFloatingColors(null)}
                >
                  <Icon icon="lucide:x" aria-hidden="true" />
                </Button>
              </div>
              {floatingColor in current.vars && (
                <ThemeColor
                  key={floatingColor}
                  colorKey={floatingColor}
                  value={current.vars[floatingColor]}
                  vars={current.vars}
                  inline
                  onChange={(value) => setColor(floatingColor, value)}
                  canReset={
                    current.vars[floatingColor] !== originalVars[floatingColor]
                  }
                  onReset={() =>
                    setColor(floatingColor, originalVars[floatingColor], true)
                  }
                />
              )}
            </PopoverContent>
          </Popover>
        )}
        {isMobile ? (
          <>
            {/* Close and Save are in the footer, in thumb reach. */}
            <BottomPanelHeader
              handle={bottomPanel.handle}
              showCloseButton={false}
            >
              <SheetTitle className="min-w-0 flex-1 truncate text-base">
                {savedTheme ? "Edit theme" : "New theme"}
              </SheetTitle>
            </BottomPanelHeader>
            <SheetDescription className="sr-only">
              Your changes show on the page above as you go.
            </SheetDescription>
          </>
        ) : (
          <>
            <div className="absolute top-3 right-3 flex gap-1">
              {dock.controls}
              {!minimized && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Close the editor"
                      onClick={(event) => cancel(event.shiftKey)}
                    >
                      <Icon icon="lucide:x" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    Close (Shift+click to skip unsaved changes)
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
            <SheetHeader className="shrink-0 px-6 pt-6 pb-2">
              <SheetTitle className="pr-28">
                {savedTheme ? "Edit theme" : "New theme"}
              </SheetTitle>
              <SheetDescription
                className={cn("text-secondary-text", minimized && "sr-only")}
              >
                Browse the site to see your theme anywhere. Changes show as you
                go.
              </SheetDescription>
            </SheetHeader>
          </>
        )}

        {collapsed ? null : !current ? (
          <p className="text-secondary-text px-6 py-8 text-sm">
            Loading colors…
          </p>
        ) : (
          <>
            {/* The settings scroll; the preview stays pinned below them. */}
            <div
              className={cn(
                "min-h-0 flex-1 space-y-6 overflow-y-auto px-6 pt-2",
                isMobile ? BOTTOM_PANEL_FOOTER_SPACE : "pb-6",
              )}
            >
              <Tabs
                value={mode}
                onValueChange={(value) => {
                  // Leaving CSS applies what's pending; the text then
                  // follows the theme again, so it can't go stale.
                  if (cssDraft !== null) applyCss(cssDraft);
                  setCssDraft(null);
                  setCssErrors([]);
                  setMode(value as "visual" | "css" | "import");
                }}
              >
                <TabsList fullWidth>
                  <TabsTrigger value="visual" fullWidth>
                    Visual
                  </TabsTrigger>
                  <TabsTrigger value="css" fullWidth>
                    CSS
                  </TabsTrigger>
                  <TabsTrigger value="import" fullWidth>
                    Import
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              {mode === "visual" && (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <label
                        htmlFor="publish-theme"
                        className="text-primary-text text-sm font-medium"
                      >
                        Publish to marketplace
                      </label>
                      <p
                        id="publish-theme-description"
                        className="text-secondary-text text-xs"
                      >
                        Your theme and author name will be public after saving.
                        Any style is welcome. This does not enter a competition.
                      </p>
                      <Link
                        href="/themes"
                        className="text-link hover:text-link-hover mt-1 inline-block text-xs hover:underline"
                      >
                        Browse marketplace
                      </Link>
                    </div>
                    <Switch
                      id="publish-theme"
                      aria-describedby="publish-theme-description"
                      checked={current.published ?? false}
                      disabled={saving}
                      onCheckedChange={(published) => update({ published })}
                    />
                  </div>
                  <ThemePreviewUploader
                    theme={savedTheme}
                    disabled={saving}
                    onBusyChange={setUpdatingPreviews}
                    onChange={(previews) => {
                      if (!savedTheme) return;
                      const updated = { ...savedTheme, previews };
                      setSavedTheme(updated);
                      onSaved(updated);
                    }}
                  />
                  <ThemePackEditor
                    pack={current.pack ?? {}}
                    images={savedTheme?.pack ?? {}}
                    themeId={savedTheme?.id}
                    disabled={saving}
                    onChange={(pack) => update({ pack })}
                    onBusyChange={setUpdatingPreviews}
                    onImagesChange={(pack) => {
                      if (!savedTheme) return;
                      const updated = { ...savedTheme, pack };
                      setSavedTheme(updated);
                      onSaved(updated);
                    }}
                  />
                  {/* On phones: name and icon side by side, "Start from a theme"
                  full width below them. */}
                  <div className="flex flex-wrap items-end gap-3">
                    <label
                      className={cn(
                        "flex-1",
                        isMobile ? "min-w-0" : "min-w-48",
                      )}
                    >
                      <span className="text-primary-text text-sm font-medium">
                        Name
                      </span>
                      <Input
                        value={current.label}
                        placeholder="My theme"
                        maxLength={64}
                        onChange={(event) =>
                          update({ label: event.target.value })
                        }
                        className="mt-1"
                      />
                    </label>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="secondary"
                          size="md"
                          className={cn(
                            isMobile && "order-last w-full justify-between",
                          )}
                        >
                          <span className="flex items-center gap-2">
                            <Icon icon="lucide:copy" aria-hidden="true" />
                            Start from a theme
                          </span>
                          <Icon icon="lucide:chevron-down" aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        className={cn(
                          "border-border-card bg-secondary-bg text-primary-text max-h-80 overflow-y-auto rounded-xl border p-1 shadow-lg",
                          // As wide as the full-width button on phones.
                          isMobile && "w-(--radix-popper-anchor-width)",
                        )}
                      >
                        {siteThemes?.map((t) => (
                          <DropdownMenuItem
                            key={t.slug}
                            onSelect={() => {
                              setMatchLogo(false);
                              update(fromSiteTheme(t));
                            }}
                            // pl-[11px] + the menu's 1px border and p-1 = the button's px-4,
                            // so each icon lines up under its icon.
                            className="focus:bg-quaternary-bg focus:text-primary-text flex cursor-pointer items-center gap-2 rounded-lg py-2 pr-3 pl-[11px] text-sm"
                          >
                            <Icon
                              icon={t.icon}
                              aria-hidden="true"
                              className="text-secondary-text size-4 shrink-0"
                            />
                            {t.label}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <ThemeIconPicker
                      value={current.icon ?? null}
                      onChange={(icon) => update({ icon })}
                    />
                  </div>

                  <label
                    htmlFor="theme-description"
                    className="block space-y-1"
                  >
                    <span className="text-primary-text text-sm font-medium">
                      Description (optional)
                    </span>
                    <span className="relative block">
                      <Textarea
                        id="theme-description"
                        value={current.description ?? ""}
                        maxLength={500}
                        rows={3}
                        onChange={(event) =>
                          update({ description: event.target.value })
                        }
                        aria-describedby="theme-description-count"
                        placeholder="Tell people about your theme…"
                        className="border-border-card bg-tertiary-bg text-primary-text placeholder:text-secondary-text hover:border-border-focus focus:border-button-info min-h-30 resize-y rounded p-3 pb-7 shadow-none focus-visible:ring-0"
                      />
                      <span
                        id="theme-description-count"
                        className="text-secondary-text pointer-events-none absolute right-2 bottom-2 text-xs"
                      >
                        {(current.description ?? "").length}/500
                      </span>
                    </span>
                  </label>

                  <div className="space-y-2">
                    <div>
                      <h3 className="text-primary-text text-sm font-medium">
                        Light or dark
                      </h3>
                      <p className="text-secondary-text text-xs">
                        Matches scrollbars and other browser parts to your
                        colors.
                      </p>
                    </div>
                    <Tabs
                      radio
                      value={current.scheme}
                      onValueChange={(scheme) =>
                        update({ scheme: scheme as "dark" | "light" })
                      }
                    >
                      <TabsList aria-label="Light or dark" fullWidth>
                        <TabsTrigger value="dark" fullWidth>
                          Dark
                        </TabsTrigger>
                        <TabsTrigger value="light" fullWidth>
                          Light
                        </TabsTrigger>
                      </TabsList>
                    </Tabs>
                  </div>
                </>
              )}

              {problemGroups.length > 0 && (
                <div
                  role="status"
                  className="border-status-warning/30 bg-status-warning/10 rounded-lg border p-3"
                >
                  <p className="text-status-warning mb-2 flex items-center gap-1.5 text-xs font-medium">
                    <Icon icon="lucide:triangle-alert" aria-hidden="true" />
                    {problemGroups.length === 1
                      ? "Fix 1 color to save."
                      : `Fix ${problemGroups.length} colors to save.`}
                  </p>
                  <ul className="space-y-1.5 text-xs">
                    {problemGroups.map(([key, items]) => {
                      // Each opens the colors it names.
                      const details = items.map(({ problem, keys }) => (
                        <button
                          key={problem}
                          type="button"
                          onClick={(event) =>
                            keys.length && pickColors(keys, event.currentTarget)
                          }
                          className="text-secondary-text hover:text-primary-text block cursor-pointer text-left"
                        >
                          {/* The API names vars; show the editor's names. */}
                          {problem.replace(COLOR_VAR, colorName)}
                        </button>
                      ));
                      // The group's own color if the API can fix it, else
                      // any other color its problems name that it can.
                      const fixKey = [
                        key,
                        ...items.flatMap((item) => item.keys),
                      ].find((k) => k && fixes[k]);
                      const fix = fixKey
                        ? { key: fixKey, value: fixes[fixKey] }
                        : undefined;
                      return (
                        <li key={key} className="flex items-start gap-2">
                          {/* Centers the first line on the Fix button beside it. */}
                          <div className={cn("min-w-0 flex-1", fix && "pt-2")}>
                            {key && items.length > 1 ? (
                              // One line per color; opening it also shows the color.
                              <details>
                                <summary
                                  onClick={(event) =>
                                    pickColors([key], event.currentTarget)
                                  }
                                  className="text-primary-text cursor-pointer font-medium"
                                >
                                  {colorName(key)}
                                  <span className="text-secondary-text font-normal">
                                    {` · ${items.length} problems`}
                                  </span>
                                </summary>
                                <div className="mt-1 space-y-0.5 pl-4">
                                  {details}
                                </div>
                              </details>
                            ) : (
                              details
                            )}
                          </div>
                          {fix && (
                            // The API's nearest passing shade of this color.
                            <Button
                              size="sm"
                              className="shrink-0"
                              variant="secondary"
                              aria-label={`Fix ${colorName(fix.key)}`}
                              onClick={(event) => {
                                setColor(fix.key, fix.value);
                                pickColors([fix.key], event.currentTarget);
                              }}
                            >
                              <Icon
                                icon="lucide:wand-sparkles"
                                aria-hidden="true"
                              />
                              Fix
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {mode === "visual" ? (
                <>
                  <div className="space-y-3">
                    <h3 className="text-primary-text text-sm font-medium">
                      Colors
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="secondary"
                            size="md"
                            className="min-w-40 flex-1 justify-between"
                          >
                            <span className="flex items-center gap-2">
                              {
                                (
                                  colorGroups.find(
                                    (g) => g.name === colorTab,
                                  ) ?? colorGroups[0]
                                ).name
                              }
                              <span className="tabular-nums opacity-70">
                                {
                                  (
                                    colorGroups.find(
                                      (g) => g.name === colorTab,
                                    ) ?? colorGroups[0]
                                  ).keys.length
                                }
                              </span>
                            </span>
                            <Icon
                              icon="lucide:chevron-down"
                              aria-hidden="true"
                            />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="start"
                          className="border-border-card bg-secondary-bg text-primary-text max-h-80 w-(--radix-popper-anchor-width) overflow-y-auto rounded-xl border p-1 shadow-lg"
                        >
                          <DropdownMenuRadioGroup
                            value={colorTab}
                            onValueChange={(value) => {
                              setColorTab(value);
                              setColorSearch("");
                            }}
                          >
                            {colorGroups.map((g) => (
                              <DropdownMenuRadioItem
                                key={g.name}
                                value={g.name}
                                className="focus:bg-quaternary-bg focus:text-primary-text flex cursor-pointer justify-between gap-3 rounded-lg py-2 text-sm"
                              >
                                {g.name}
                                <span className="text-secondary-text tabular-nums">
                                  {g.keys.length}
                                </span>
                              </DropdownMenuRadioItem>
                            ))}
                          </DropdownMenuRadioGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                      <Input
                        value={colorSearch}
                        onChange={(event) => {
                          setColorSearch(event.target.value);
                        }}
                        placeholder="Search colors"
                        aria-label="Search colors"
                        className="min-w-40 flex-1"
                      />
                      <Button
                        variant={picking ? "default" : "secondary"}
                        size="md"
                        aria-pressed={picking}
                        onClick={() => setPicking(!picking)}
                      >
                        <Icon icon="lucide:pipette" aria-hidden="true" />
                        {picking ? "Click on the page…" : "Pick"}
                      </Button>
                    </div>
                    <div className="grid gap-2 @md:grid-cols-2">
                      {shownColors.map((key) => (
                        <ThemeColor
                          key={key}
                          colorKey={key}
                          value={current.vars[key]}
                          vars={current.vars}
                          onChange={(value) => setColor(key, value)}
                          canReset={current.vars[key] !== originalVars[key]}
                          onReset={() => setColor(key, originalVars[key], true)}
                        />
                      ))}
                    </div>
                    {search && !shownColors.length && (
                      <p className="text-secondary-text text-sm">
                        No colors match &ldquo;{colorSearch.trim()}&rdquo;.
                      </p>
                    )}
                  </div>

                  {/* Its own card, so the logo controls read as one setting. */}
                  <div className="border-border-card bg-tertiary-bg/40 rounded-xl border p-4">
                    <h3 className="text-primary-text flex items-center gap-2 text-sm font-medium">
                      <Icon
                        icon="lucide:image"
                        aria-hidden="true"
                        className="text-link size-4"
                      />
                      Logo color
                    </h3>
                    <p className="text-secondary-text mb-3 text-xs">
                      Recolor the site logo: match your buttons, or pick one.
                    </p>
                    <LogoFilterBuilder
                      value={current.logo_filter}
                      onChange={(logo_filter) => update({ logo_filter })}
                      onPreview={(logo_filter) =>
                        previewCustomThemeLogo("editor", logo_filter)
                      }
                      matchColor={buttonHex(current.vars)}
                      matching={matchLogo}
                      onMatchingChange={setMatchLogo}
                      background={
                        current.vars["--color-secondary-bg"] ??
                        "var(--color-secondary-bg)"
                      }
                    />
                  </div>
                </>
              ) : mode === "import" ? (
                <div className="space-y-5">
                  <div className="flex items-start gap-3">
                    <div>
                      <h3 className="text-primary-text text-sm font-medium">
                        Import a theme
                      </h3>
                      <p className="text-secondary-text text-xs">
                        Paste a theme code or share link. It loads into this
                        theme right away.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <Input
                        value={importInput}
                        onChange={(event) => setImportInput(event.target.value)}
                        ref={importInputRef}
                        placeholder="Theme code or share link"
                        aria-label="Theme code or share link"
                        spellCheck={false}
                        autoComplete="off"
                      />
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => void pasteImport()}
                      >
                        <Icon
                          icon="lucide:clipboard-paste"
                          aria-hidden="true"
                        />
                        Paste
                      </Button>
                    </div>
                    {importInput.trim() && !imported.data && (
                      <p
                        className={cn(
                          "text-xs",
                          imported.isError || !importCode
                            ? "text-status-error"
                            : "text-secondary-text",
                        )}
                      >
                        {!importCode
                          ? "That isn't a theme code or link."
                          : imported.isLoading
                            ? "Loading the theme…"
                            : "No theme has that code, or its owner deleted it."}
                      </p>
                    )}
                  </div>

                  {imported.data && (
                    <div className="border-border-card bg-tertiary-bg/40 flex items-center gap-4 rounded-xl border p-3">
                      <div className="w-36 shrink-0">
                        <ThemeCard
                          compact
                          option={customThemeOption(imported.data)}
                          name="import-loaded"
                          checked
                          onChange={() => {}}
                        />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <p className="text-status-success flex items-center gap-1.5 text-xs font-medium">
                          <Icon icon="lucide:check" aria-hidden="true" />
                          Loaded into your theme
                        </p>
                        <p className="text-primary-text truncate font-medium">
                          {imported.data.label}
                        </p>
                        <p className="text-secondary-text font-mono text-xs">
                          {imported.data.share_code}
                        </p>
                        <button
                          type="button"
                          onClick={() => setMode("visual")}
                          className="text-link cursor-pointer text-xs font-medium"
                        >
                          Change its colors
                        </button>
                      </div>
                    </div>
                  )}

                  {importableThemes.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-primary-text text-sm font-medium">
                        Or start from one of yours
                      </h3>
                      <div
                        role="radiogroup"
                        aria-label="Your themes"
                        className="grid grid-cols-2 gap-2 @md:grid-cols-3"
                      >
                        {importableThemes.map((t) => (
                          <ThemeCard
                            key={t.share_code}
                            compact
                            option={customThemeOption(t)}
                            name="import-mine"
                            checked={importCode === t.share_code}
                            onChange={() => setImportInput(t.share_code)}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div>
                      <h3 className="text-primary-text text-sm font-medium">
                        Edit as CSS
                      </h3>
                      <p className="text-secondary-text text-xs">
                        Copy your theme, or paste or edit CSS. Only the
                        theme&apos;s colors, color-scheme and --logo-filter are
                        read.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="ml-auto flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void copyCss()}
                      >
                        <Icon icon="lucide:copy" aria-hidden="true" />
                        Copy
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void pasteCss()}
                      >
                        <Icon
                          icon="lucide:clipboard-paste"
                          aria-hidden="true"
                        />
                        Paste
                      </Button>
                      {(cssDraft !== null || cssChanged) && (
                        <Button variant="ghost" size="sm" onClick={resetCss}>
                          Reset
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Line numbers beside the text, scrolled along with it. */}
                  <div className="border-border-card bg-tertiary-bg focus-within:border-button-info flex overflow-hidden rounded-lg border transition-colors">
                    <pre
                      ref={cssGutterRef}
                      aria-hidden="true"
                      className={cn(
                        "text-quaternary-text border-border-card shrink-0 overflow-hidden border-r py-2 pr-2 pl-3 text-right font-mono text-xs leading-5 select-none",
                        isMobile ? "h-56" : "h-96",
                      )}
                    >
                      {Array.from(
                        { length: cssText.split("\n").length },
                        (_, i) => i + 1,
                      ).join("\n")}
                    </pre>
                    <Textarea
                      ref={cssInputRef}
                      value={cssText}
                      onChange={(event) => setCssDraft(event.target.value)}
                      onScroll={(event) => {
                        if (cssGutterRef.current) {
                          cssGutterRef.current.scrollTop =
                            event.currentTarget.scrollTop;
                        }
                      }}
                      spellCheck={false}
                      wrap="off"
                      aria-label="Theme CSS"
                      className={cn(
                        "text-primary-text min-h-0 flex-1 resize-none rounded-none border-0 bg-transparent px-3 py-2 font-mono text-xs leading-5 shadow-none focus-visible:ring-0 md:text-xs",
                        isMobile ? "h-56" : "h-96",
                      )}
                    />
                  </div>
                  <p className="text-tertiary-text text-xs">
                    Changes apply as you type. Lines that aren&apos;t theme
                    colors are skipped and listed.
                  </p>

                  {cssErrors.length > 0 && (
                    <div className="border-status-error/30 bg-status-error/10 rounded-lg border p-3">
                      <p className="text-status-error mb-1 flex items-center gap-1.5 text-xs font-medium">
                        <Icon icon="lucide:triangle-alert" aria-hidden="true" />
                        {cssErrors.length === 1
                          ? "1 line was skipped"
                          : `${cssErrors.length} lines were skipped`}
                      </p>
                      <ul className="text-secondary-text list-disc space-y-0.5 pl-5 text-xs">
                        {cssErrors.map((error) => (
                          <li key={error}>{error}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <details className="group">
                <summary className="text-link cursor-pointer text-sm font-medium">
                  All colors
                </summary>
                <p className="text-secondary-text mt-1 mb-2 text-xs">
                  Things the page might not show right now. Click anything to
                  find its color.
                </p>
                <CustomThemePreview
                  vars={current.vars}
                  scheme={current.scheme}
                  logoFilter={current.logo_filter}
                  onPick={pickColors}
                  hideTooltips={floatingColors !== null && !collapsed}
                />
              </details>
            </div>
          </>
        )}

        {isMobile ? (
          <BottomPanelFooter collapsed={bottomPanel.collapsed}>
            <Button
              variant="secondary"
              size="md"
              onClick={(event) => cancel(event.shiftKey)}
            >
              Close
            </Button>
            <Button
              size="md"
              onClick={() => void save()}
              disabled={!current || saving || updatingPreviews}
            >
              {saving ? "Saving…" : "Save"}
            </Button>
          </BottomPanelFooter>
        ) : minimized ? (
          <div className="flex shrink-0 justify-end gap-2 px-4 pb-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={(event) => cancel(event.shiftKey)}
            >
              Close
            </Button>
            <Button
              size="sm"
              onClick={() => void save()}
              disabled={!current || saving || updatingPreviews}
              title="Save (Ctrl+S)"
            >
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        ) : (
          <div className="border-border-card shrink-0 border-t px-6 py-4">
            <Button
              size="md"
              onClick={() => void save()}
              disabled={!current || saving || updatingPreviews}
              title="Save (Ctrl+S)"
              className="w-full"
            >
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        )}
      </SheetContent>

      <ConfirmDialog
        isOpen={themeToApply !== null}
        onClose={() => setThemeToApply(null)}
        onConfirm={() => {
          if (themeToApply) {
            setCustomTheme(themeToApply);
            toast.success("Theme applied");
            offerThemePack(themeToApply);
          }
        }}
        title="Apply this theme?"
        message="Your theme is saved. Apply it now, or keep it saved for later."
        confirmText="Apply theme"
        cancelText="Not now"
        confirmVariant="default"
      />

      <Dialog open={askDiscard} onOpenChange={setAskDiscard}>
        <DialogContent className="max-w-md rounded-lg p-6" showClose>
          <DialogHeader>
            <DialogTitle>Discard your changes?</DialogTitle>
            <DialogDescription>
              Your latest changes haven&apos;t been saved.
            </DialogDescription>
            <p className="text-secondary-text hidden text-xs [@media(hover:hover)_and_(pointer:fine)]:block">
              Tip: hold Shift when you click the X to skip this.
            </p>
          </DialogHeader>
          <DialogFooter className="mt-2 flex-wrap gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setAskDiscard(false);
                onClose("cancelled");
              }}
            >
              Discard
            </Button>
            <Button size="sm" onClick={() => setAskDiscard(false)}>
              Keep editing
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Sheet>
  );
}
