import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Banner, getProfileBanner } from "./Banner";

test("profile banners request full size from Discord and leave other URLs unchanged", () => {
  const discord = "https://cdn.discordapp.com/banners/123/a_animated.gif";
  const custom = "https://uploads.jailbreakchangelogs.com/banners/custom.webp";
  for (const [bannerUrl, expected] of [
    [discord, `${discord}?size=2048`],
    [`${discord}?size=1024`, `${discord}?size=1024`],
    [custom, custom],
  ]) {
    expect(getProfileBanner({ userId: "123", bannerUrl }).primary).toBe(
      bannerUrl,
    );
    const html = renderToStaticMarkup(
      <Banner userId="123" username="Test" bannerUrl={bannerUrl} />,
    );
    expect(
      html.includes(`src="${expected}"`) ||
        html.includes(`url=${encodeURIComponent(expected)}&amp;`),
    ).toBe(true);
  }
});

test("null banners keep a decorative background without identifying it as a user banner", () => {
  const { primary, fallback } = getProfileBanner({
    userId: "123",
    bannerUrl: null,
  });
  expect(primary).toBeNull();
  const html = renderToStaticMarkup(
    <Banner userId="123" username="Test" bannerUrl={null} expandable />,
  );
  expect(
    html.includes(fallback) || html.includes(encodeURIComponent(fallback)),
  ).toBe(true);
  expect(html).not.toContain("cursor-zoom-in");
});
