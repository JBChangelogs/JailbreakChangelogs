"use client";

import { useId } from "react";
import { useOptimizedRealTimeRelativeDate } from "@/hooks/useSharedTimer";

export function LiveRelativeDate({
  timestamp,
}: {
  timestamp: string | number;
}) {
  return useOptimizedRealTimeRelativeDate(timestamp, useId());
}
