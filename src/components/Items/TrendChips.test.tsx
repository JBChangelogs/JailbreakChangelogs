import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { SuggestionValueChange } from "./TrendChips";

test("suggestions keep current and suggested labels by default", () => {
  const html = renderToStaticMarkup(
    <SuggestionValueChange current="1m" suggested="1.5m" />,
  );
  expect(html).toContain(">Current<");
  expect(html).toContain(">Suggested<");
  expect(html).toContain("1,000,000");
  expect(html).toContain("1,500,000");
});

test("recorded changes use previous and updated labels with neutral styling", () => {
  const html = renderToStaticMarkup(
    <SuggestionValueChange
      variant="changes"
      current={["Stable", "Hyped"]}
      suggested={[]}
    />,
  );
  expect(html).toContain(">Previous<");
  expect(html).toContain(">Updated<");
  expect(html).not.toContain(">Suggested<");
  expect(html).toContain("Stable, Hyped");
  expect(html).toContain("N/A");
  expect(html).toContain("line-through");
  expect(html).not.toContain("text-button-danger");
  expect(html).not.toContain("text-button-success");
});
