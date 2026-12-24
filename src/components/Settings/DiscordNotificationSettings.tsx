"use client";

import { FRONTEND_SETTINGS } from "@/config/settings";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { SettingRow } from "@/components/Settings/SettingRow";
import {
  fetchDiscordNotificationStatus,
  setDiscordNotifications,
} from "@/utils/api/api";
import { createLogger } from "@/services/logger";

const log = createLogger("UI");

export function DiscordNotificationSettings({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["discord", "notifications", userId] as const;
  const status = useQuery({
    queryKey,
    queryFn: fetchDiscordNotificationStatus,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const [saving, setSaving] = useState(false);
  const setting = FRONTEND_SETTINGS["discord-notifications"];

  const handleToggle = async (checked: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      const { ok, status: code, data } = await setDiscordNotifications(checked);
      if (ok) {
        queryClient.setQueryData(queryKey, {
          enabled: data.enabled ?? checked,
        });
        toast.success(
          checked ? "Discord DMs Enabled" : "Discord DMs Disabled",
          checked
            ? { description: "You will now get notifications as Discord DMs." }
            : undefined,
        );
      } else {
        toast.error("Error", {
          description:
            code >= 500
              ? "Something went wrong. Please try again later."
              : data.message ||
                data.detail ||
                (checked
                  ? "Failed to enable Discord DMs."
                  : "Failed to disable Discord DMs."),
        });
      }
    } catch (error) {
      log.error("Error toggling Discord notifications:", error);
      toast.error("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingRow
      title={setting.title}
      highlight
      description={
        status.isError
          ? "Could not load Discord DM settings. Please try again."
          : setting.description
      }
      action={
        <Switch
          aria-label="Discord DMs"
          aria-describedby="discord-dm-note"
          checked={status.data?.enabled === true}
          onCheckedChange={handleToggle}
          disabled={saving || status.isPending || status.isError}
        />
      }
    >
      <p id="discord-dm-note" className="text-tertiary-text mt-2 text-xs">
        Allow DMs from the Jailbreak Changelogs bot, or from members of a server
        you share with it. If your DMs are closed, the bot turns this off.
      </p>
    </SettingRow>
  );
}
