"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/ui/IconWrapper";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { fetchRobberyServerRegionStats } from "@/utils/api/api";
import { safeSessionStorage } from "@/utils/storage/safeStorage";
import {
  fetchVisitorCountry,
  getNearestServerCountry,
} from "./nearestLocation";
import { getStoredNearestLocation, storeNearestLocation } from "./utils";

const SELECTED_COUNTRIES_STORAGE_KEY = "robberiesSelectedCountries";
const ITEM_CLASS =
  "focus:bg-quaternary-bg focus:text-primary-text cursor-pointer rounded-lg py-2 pr-8 pl-3 text-sm";

function getStoredCountryCodes(): string[] {
  try {
    const codes = JSON.parse(
      safeSessionStorage.getItem(SELECTED_COUNTRIES_STORAGE_KEY) ?? "[]",
    );
    return Array.isArray(codes)
      ? codes.filter((code): code is string => typeof code === "string")
      : [];
  } catch {
    return [];
  }
}

export function useLocationFilter(enabled = true) {
  const [manualCountryCodes, setManualCountryCodes] = useState(
    getStoredCountryCodes,
  );
  const [usesNearestLocation, setUsesNearestLocation] = useState(
    () => manualCountryCodes.length === 0 && getStoredNearestLocation(),
  );

  useEffect(() => {
    safeSessionStorage.setItem(
      SELECTED_COUNTRIES_STORAGE_KEY,
      JSON.stringify(manualCountryCodes),
    );
  }, [manualCountryCodes]);

  const {
    data: stats,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["robberies-server-region-stats"],
    queryFn: fetchRobberyServerRegionStats,
    refetchInterval: 5 * 60_000,
    refetchIntervalInBackground: true,
    staleTime: 60_000,
  });

  const countryOptions = useMemo(() => {
    const displayNames =
      typeof Intl !== "undefined" && "DisplayNames" in Intl
        ? new Intl.DisplayNames(["en"], { type: "region" })
        : null;
    return (stats?.top_countries ?? []).map(([countryCode]) => ({
      countryCode,
      label: displayNames?.of(countryCode) ?? countryCode,
    }));
  }, [stats]);

  const { data: visitorCountry } = useQuery({
    queryKey: ["visitor-country"],
    queryFn: fetchVisitorCountry,
    enabled,
    staleTime: Infinity,
  });
  const nearestCountryCode = useMemo(
    () => getNearestServerCountry(visitorCountry, stats?.top_countries ?? []),
    [visitorCountry, stats],
  );
  const selectedCountryCodes = useMemo(
    () =>
      usesNearestLocation
        ? nearestCountryCode
          ? [nearestCountryCode]
          : []
        : manualCountryCodes,
    [usesNearestLocation, nearestCountryCode, manualCountryCodes],
  );
  const countryCodeSet = useMemo(
    () => new Set(selectedCountryCodes),
    [selectedCountryCodes],
  );

  const chooseCountries = (codes: string[]) => {
    setUsesNearestLocation(false);
    storeNearestLocation(false);
    setManualCountryCodes(codes);
  };
  const toggleNearestLocation = (nearest: boolean) => {
    setUsesNearestLocation(nearest);
    storeNearestLocation(nearest);
    setManualCountryCodes([]);
  };

  return {
    selectedCountryCodes,
    countryCodeSet,
    countryOptions,
    nearestCountryCode,
    usesNearestLocation,
    isLoading,
    isUnavailable: !isLoading && (isError || countryOptions.length === 0),
    chooseCountries,
    toggleNearestLocation,
  };
}

export default function LocationFilter({
  selectedCountryCodes,
  countryOptions,
  nearestCountryCode,
  usesNearestLocation,
  isLoading,
  isUnavailable,
  chooseCountries,
  toggleNearestLocation,
}: ReturnType<typeof useLocationFilter>) {
  const label = isLoading
    ? "Loading Locations..."
    : selectedCountryCodes.length === 0
      ? isUnavailable
        ? "Locations Unavailable"
        : "All Locations"
      : selectedCountryCodes.length === 1
        ? (countryOptions.find(
            (option) => option.countryCode === selectedCountryCodes[0],
          )?.label ?? selectedCountryCodes[0])
        : `${selectedCountryCodes.length} Locations Selected`;

  return (
    <div className="min-w-0 flex-1 sm:w-48 sm:flex-none">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={
              isLoading || (isUnavailable && selectedCountryCodes.length === 0)
            }
            className="border-border-card bg-secondary-bg text-primary-text focus:border-button-info focus:ring-button-info/50 hover:border-border-focus disabled:hover:border-border-card flex h-10 w-full cursor-pointer items-center justify-between rounded-lg border px-3 text-sm transition-all focus:ring-1 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Filter by server location"
          >
            <span className="truncate">{label}</span>
            <Icon
              icon="heroicons:chevron-down"
              className="text-secondary-text h-5 w-5"
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="border-border-card bg-secondary-bg text-primary-text max-h-80 w-(--radix-popper-anchor-width) min-w-(--radix-popper-anchor-width) scrollbar-thin overflow-x-hidden overflow-y-auto rounded-xl border p-1 shadow-lg"
        >
          {countryOptions.length === 0 ? (
            <div className="text-secondary-text px-3 py-2 text-sm">
              {isLoading ? "Loading locations..." : "Location data unavailable"}
            </div>
          ) : (
            <>
              <DropdownMenuCheckboxItem
                disabled={!nearestCountryCode}
                checked={usesNearestLocation}
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={toggleNearestLocation}
                className={ITEM_CLASS}
              >
                Nearest to me
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={selectedCountryCodes.length === 0}
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={() => chooseCountries([])}
                className={ITEM_CLASS}
              >
                All Locations
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              {countryOptions.map(({ countryCode, label: country }) => (
                <DropdownMenuCheckboxItem
                  key={countryCode}
                  checked={selectedCountryCodes.includes(countryCode)}
                  onSelect={(e) => e.preventDefault()}
                  onCheckedChange={(checked) =>
                    chooseCountries(
                      checked
                        ? [...selectedCountryCodes, countryCode]
                        : selectedCountryCodes.filter(
                            (code) => code !== countryCode,
                          ),
                    )
                  }
                  className={ITEM_CLASS}
                >
                  {country}
                </DropdownMenuCheckboxItem>
              ))}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
