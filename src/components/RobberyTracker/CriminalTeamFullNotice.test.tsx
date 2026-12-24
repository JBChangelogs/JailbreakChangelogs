import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import CriminalTeamFullNotice from "./CriminalTeamFullNotice";

const team = (name: string, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    user_id: `${name}-${i}`,
    username: null,
    team: name,
  }));

test("warns when the criminal team is full", () => {
  const warns = (criminals: number, prisoners: number, cops: number) =>
    renderToStaticMarkup(
      <CriminalTeamFullNotice
        players={[
          ...team("Criminal", criminals),
          ...team("Prisoner", prisoners),
          ...team("Police", cops),
        ]}
      />,
    ).includes("Criminal team full");

  expect(warns(5, 0, 0)).toBe(true);
  expect(warns(3, 0, 0)).toBe(false);

  expect(warns(0, 0, 0)).toBe(false);
  expect(warns(4, 0, 0)).toBe(true);
  expect(warns(6, 1, 0)).toBe(true);
  expect(warns(4, 0, 1)).toBe(false);
  expect(warns(7, 1, 1)).toBe(true);
  expect(warns(16, 0, 4)).toBe(false);
  expect(warns(17, 0, 3)).toBe(true);
});
