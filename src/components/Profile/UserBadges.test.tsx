import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { UserBadges } from "./UserBadges";

test("a flag without a rank never takes the only slot from a ranked one", () => {
  const html = renderToStaticMarkup(
    <UserBadges
      flags={[
        {
          flag: "giveaway_contributor",
          created_at: 0,
          index: null,
        },
        { flag: "is_developer", created_at: 0, index: 2 },
        { flag: "is_owner", created_at: 0, index: 1 },
      ]}
      limit={1}
      noContainer
      disableTooltips
    />,
  );
  expect(html).toContain("jbcl_owner.svg");
  expect(html).not.toContain("jbcl_giveaway_contributor.svg");
  expect(html).not.toContain("jbcl_developer.svg");
});
