import React from "react";
import { TradeItem } from "@/types/trading";
import { Icon } from "../../ui/IconWrapper";
import { CalculatorItemGrid } from "./CalculatorItemGrid";
import { Button } from "../../ui/button";
import { TradeSideHeading } from "./TradeSideHeading";

import { Tooltip, TooltipContent, TooltipTrigger } from "../../ui/tooltip";

interface TradeSidePanelProps {
  side: "offering" | "requesting";
  items: TradeItem[];
  catalogItems: TradeItem[];
  useCatalogApi?: boolean;
  onRemoveItem: (instanceId: string) => void;
  onDuplicateItem: (item: TradeItem) => void;
  onValueTypeChange: (
    id: number,
    valueType: "cash" | "duped",
    instanceId?: string,
  ) => void;
  getSelectedValueType: (item: TradeItem) => "cash" | "duped";
  getSelectedValue: (item: TradeItem) => number;
  onMirror: () => void;
}

export const TradeSidePanel: React.FC<TradeSidePanelProps> = ({
  side,
  items,
  catalogItems,
  useCatalogApi = false,
  onRemoveItem,
  onDuplicateItem,
  onValueTypeChange,
  getSelectedValueType,
  getSelectedValue,
  onMirror,
}) => {
  return (
    <div className="border-border-card bg-secondary-bg min-w-0 flex-1 rounded-lg border p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <TradeSideHeading
          side={side}
          count={items.length}
          total={items.reduce((sum, item) => sum + getSelectedValue(item), 0)}
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="default" onClick={onMirror} size="sm">
              <Icon icon="heroicons:arrows-right-left" />
              Mirror
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top">
            <p>{`Mirror to ${side === "offering" ? "You receive" : "You give"}`}</p>
          </TooltipContent>
        </Tooltip>
      </div>
      <CalculatorItemGrid
        items={items}
        catalogItems={catalogItems}
        useCatalogApi={useCatalogApi}
        onRemove={onRemoveItem}
        onDuplicate={onDuplicateItem}
        onValueTypeChange={onValueTypeChange}
        getSelectedValueType={getSelectedValueType}
        getSelectedValue={getSelectedValue}
      />
    </div>
  );
};
