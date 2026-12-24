import { expect, test } from "bun:test";
import type { ReactElement } from "react";
import { HYPERCHROMES } from "@/utils/items/hyperchrome";
import HyperchromePresets from "./HyperchromePresets";
import { getRobberyFilterTypes } from "./utils";

type Preset = ReactElement<{
  "aria-pressed": boolean;
  "aria-label": string;
  onClick: () => void;
}>;

function renderPresets(selectedTypes: string[]) {
  const changes: string[][] = [];
  const group = HyperchromePresets({
    selectedTypes,
    typeCounts: new Map([
      ["TrainCargo", 2],
      ["TrainPassenger", 3],
    ]),
    onChange: (types) => changes.push(types),
  });
  const tooltips: ReactElement<{
    children: [ReactElement<{ children: Preset }>, ReactElement];
  }>[] = group.props.children[1].props.children;
  const buttons = tooltips.map(({ key, props }) => ({
    key,
    props: props.children[0].props.children.props,
  }));
  return {
    changes,
    preset: (name: string) => buttons.find((button) => button.key === name)!,
    active: buttons.filter((b) => b.props["aria-pressed"]).map((b) => b.key),
  };
}

test("every hyperchrome maps to known robbery types", () => {
  const known = getRobberyFilterTypes([], []).map((type) => type.marker_name);
  for (const { markers } of HYPERCHROMES)
    for (const marker of markers) expect(known).toContain(marker);
});

test("a preset replaces the selection and clears it when clicked again", () => {
  const bank = renderPresets(["Bank"]);
  expect(bank.active).toEqual(["HyperGreen"]);
  expect(bank.preset("HyperYellow").props["aria-label"]).toContain(
    "5 available",
  );
  bank.preset("HyperYellow").props.onClick();
  bank.preset("HyperGreen").props.onClick();
  expect(bank.changes).toEqual([["TrainCargo", "TrainPassenger"], []]);

  expect(renderPresets(["TrainPassenger", "TrainCargo"]).active).toEqual([
    "HyperYellow",
  ]);
  for (const train of ["TrainCargo", "TrainPassenger"])
    expect(renderPresets([train]).active).toEqual(["HyperYellow"]);

  const mixed = renderPresets(["TrainCargo", "Bank"]);
  mixed.preset("HyperYellow").props.onClick();
  expect(mixed.changes).toEqual([["TrainCargo", "TrainPassenger"]]);

  const combo = renderPresets(["Jewelry", "PowerPlant"]);
  expect([...combo.active].sort()).toEqual(["HyperDiamond", "HyperPurple"]);
  combo.preset("HyperPurple").props.onClick();
  expect(combo.changes).toEqual([["PowerPlant"]]);
});
