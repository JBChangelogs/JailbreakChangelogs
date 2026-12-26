import { expect, test } from "bun:test";
import { getRobberyFilterTypes, getVaultCriminals } from "./utils";

test("robbery filters include new live types once and keep selected ones", () => {
  const known = getRobberyFilterTypes([], []);
  const live = [
    { marker_name: "NewMarker", name: "Zoo" },
    { marker_name: "NewMarker", name: "Zoo" },
    { marker_name: "Bank", name: "Bank" },
  ];

  expect(known).toContainEqual({
    marker_name: "Dealership",
    name: "Dealership",
  });
  expect(getRobberyFilterTypes(live, ["NewMarker"])).toEqual([
    ...known,
    { marker_name: "NewMarker", name: "Zoo" },
  ]);
  expect(getRobberyFilterTypes([], ["NewMarker"])).toContainEqual({
    marker_name: "NewMarker",
    name: "NewMarker",
  });
});

test("vault criminals only count for a bank robbery in progress", () => {
  const metadata = { vault_players: [{}, {}] };
  expect(getVaultCriminals({ marker_name: "Bank", status: 2, metadata })).toBe(
    2,
  );
  for (const robbery of [
    { marker_name: "Bank", status: 1, metadata },
    { marker_name: "Bank", status: 2, metadata: {} },
    { marker_name: "Bank", status: 2, metadata: null },
    { marker_name: "Jewelry", status: 2, metadata },
  ])
    expect(getVaultCriminals(robbery)).toBe(0);
});
