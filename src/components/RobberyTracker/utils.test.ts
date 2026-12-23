import { expect, test } from "bun:test";
import { getRobberyFilterTypes } from "./utils";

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
