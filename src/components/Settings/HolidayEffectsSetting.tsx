"use client";

import { useId, useSyncExternalStore } from "react";
import { SETTING_HIGHLIGHT } from "@/components/Settings/SettingsCard";
import { Switch } from "@/components/ui/switch";
import { FRONTEND_SETTINGS } from "@/config/settings";
import {
  getHolidayEffectsEnabled,
  setHolidayEffectsEnabled,
  subscribeHolidayEffects,
} from "@/utils/ui/holidayEffects";

export default function HolidayEffectsSetting() {
  const id = useId();
  const enabled = useSyncExternalStore(
    subscribeHolidayEffects,
    getHolidayEffectsEnabled,
    () => true,
  );

  return (
    <div
      className={`${SETTING_HIGHLIGHT} flex items-center justify-between gap-4`}
    >
      <div>
        <label htmlFor={id} className="text-primary-text font-medium">
          {FRONTEND_SETTINGS["holiday-effects"].title}
        </label>
        <p className="text-secondary-text mt-1 text-sm">
          {FRONTEND_SETTINGS["holiday-effects"].description}
        </p>
      </div>
      <Switch
        id={id}
        checked={enabled}
        onCheckedChange={setHolidayEffectsEnabled}
      />
    </div>
  );
}
