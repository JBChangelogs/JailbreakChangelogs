import { safeLocalStorage } from "@/utils/storage/safeStorage";

const STORAGE_KEY = "holiday-effects";
const CHANGE_EVENT = "holidayEffectsChanged";

export const HOLIDAY_EFFECTS_INIT_SCRIPT = `(function(){try{if(localStorage.getItem('${STORAGE_KEY}')==='off')document.documentElement.setAttribute('data-holiday-effects','off');}catch(e){}})();`;

export function getHolidayEffectsEnabled(): boolean {
  return document.documentElement.dataset.holidayEffects !== "off";
}

export function setHolidayEffectsEnabled(enabled: boolean) {
  const value = enabled ? "on" : "off";
  document.documentElement.dataset.holidayEffects = value;
  safeLocalStorage.setItem(STORAGE_KEY, value);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeHolidayEffects(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}
