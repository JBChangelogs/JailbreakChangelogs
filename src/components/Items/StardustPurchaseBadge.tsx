"use client";

import {
  getStardustPaidPrice,
  STARDUST_ITEM_ID,
} from "@/utils/items/stardustSale";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export default function StardustPurchaseBadge({
  itemId,
  boughtAt,
}: {
  itemId: number;
  boughtAt?: number;
}) {
  if (
    itemId !== STARDUST_ITEM_ID ||
    !boughtAt ||
    !Number.isFinite(boughtAt) ||
    boughtAt < 0
  )
    return null;
  const price = getStardustPaidPrice(boughtAt);
  if (price === undefined) return null;
  return (
    <Tooltip delayDuration={400}>
      <TooltipTrigger asChild>
        <span className="bg-button-info text-form-button-text absolute bottom-2 left-2 z-10 inline-flex h-6 cursor-help items-center rounded-md px-2 text-xs leading-none font-bold">
          Paid {price.toLocaleString("en-US")}
        </span>
      </TooltipTrigger>
      <TooltipContent>Estimated original purchase price</TooltipContent>
    </Tooltip>
  );
}
