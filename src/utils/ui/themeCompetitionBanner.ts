import {
  getCachedPreference,
  hasSyncedPreferences,
} from "@/utils/preferences/realtimePreferencesCache";
import { safeLocalStorage } from "@/utils/storage/safeStorage";

const PREFERENCE_KEY = "theme_competition_banner_dismissed_id";
const CHANGE_EVENT = "themeCompetitionBannerChanged";
let dismissedId: string | null | undefined;

export function getDismissedThemeCompetitionId(): string | null {
  if (dismissedId === undefined) {
    const cached = getCachedPreference(PREFERENCE_KEY);
    dismissedId =
      typeof cached === "string"
        ? cached
        : safeLocalStorage.getItem(PREFERENCE_KEY);
  }
  return dismissedId;
}

function applyDismissedId(value: unknown) {
  if (value !== undefined && value !== null && typeof value !== "string")
    return;
  dismissedId = value ?? null;
  if (dismissedId === null) safeLocalStorage.removeItem(PREFERENCE_KEY);
  else safeLocalStorage.setItem(PREFERENCE_KEY, dismissedId);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function dismissThemeCompetition(id: string) {
  applyDismissedId(id);
  window.dispatchEvent(
    new CustomEvent("sendRealtimePreference", {
      detail: { key: PREFERENCE_KEY, value: id },
    }),
  );
}

export function subscribeThemeCompetitionBanner(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

export function syncThemeCompetitionBannerPreferences() {
  const onSet = (event: Event) => {
    const { key, value } = (
      event as CustomEvent<{ key: string; value?: unknown }>
    ).detail;
    if (key === PREFERENCE_KEY) applyDismissedId(value);
  };
  const onSnapshot = (event: Event) => {
    applyDismissedId(
      (event as CustomEvent<Record<string, unknown>>).detail[PREFERENCE_KEY],
    );
  };
  const onDelete = (event: Event) => {
    if ((event as CustomEvent<{ key: string }>).detail.key === PREFERENCE_KEY)
      applyDismissedId(null);
  };
  window.addEventListener("realtimePreference", onSet);
  window.addEventListener("realtimePreferences", onSnapshot);
  window.addEventListener("realtimePreferenceDeleted", onDelete);
  if (hasSyncedPreferences())
    applyDismissedId(getCachedPreference(PREFERENCE_KEY));
  return () => {
    window.removeEventListener("realtimePreference", onSet);
    window.removeEventListener("realtimePreferences", onSnapshot);
    window.removeEventListener("realtimePreferenceDeleted", onDelete);
  };
}
