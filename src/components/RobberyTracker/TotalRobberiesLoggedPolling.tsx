"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchTotalRobberiesLogged } from "@/utils/api/api";

export default function TotalRobberiesLoggedPolling() {
  const { data } = useQuery({
    queryKey: ["robberies-total-logged"],
    queryFn: fetchTotalRobberiesLogged,
    refetchInterval: 60000,
    refetchIntervalInBackground: true,
  });

  if (!data) return null;
  return (
    <span className="tabular-nums">
      {data.toLocaleString()} robberies logged so far
    </span>
  );
}
