import { expect, spyOn, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import type { RobberyData } from "@/hooks/useRobberyTrackerWebSocket";
import { safeSessionStorage } from "@/utils/storage/safeStorage";
import RobberyCard from "./RobberyCard";
import RobberyComboCard from "./RobberyComboCard";
import RobberyServerGroupCard from "./RobberyServerGroupCard";

const robbery: RobberyData = {
  marker_name: "Casino",
  name: "Crown Jewel",
  status: 2,
  progress: null,
  metadata: { casino_time: 1061 },
  job_id: "test-server",
  server_time: 12,
  timestamp: 990,
};

const cardProps = {
  joinedUsers: [],
  onJoin: () => {},
  useExternalRegionData: true,
};

function renderCard(card: ReactNode) {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      {card}
    </QueryClientProvider>,
  );
}

test("matching icons appear in all card views, missing icons stay hidden", () => {
  for (const markerName of ["Tomb", "Museum", "MissingRobberyIcon"]) {
    const entry = { ...robbery, marker_name: markerName, name: markerName };
    const views = [
      <RobberyCard key="individual" {...cardProps} robbery={entry} />,
      <RobberyComboCard
        key="combo"
        {...cardProps}
        comboId="museum-power"
        comboLabel="Museum + Power"
        serverId={entry.job_id}
        robberies={[entry]}
      />,
      <RobberyServerGroupCard
        key="grouped"
        {...cardProps}
        serverId={entry.job_id}
        robberies={[entry]}
      />,
    ];

    for (const view of views) {
      const markup = renderCard(view);
      expect(markup.includes("robbery-marker-icon")).toBe(
        markerName !== "MissingRobberyIcon",
      );
    }
  }
});

test("casino countdown appears only while a casino robbery is in progress", () => {
  const clock = spyOn(Date, "now").mockReturnValue(1_000_000);
  try {
    const render = (changes: Partial<RobberyData>) =>
      renderCard(
        <RobberyCard {...cardProps} robbery={{ ...robbery, ...changes }} />,
      );

    expect(render({})).toContain("Closes in");
    expect(render({})).toContain("1m 1s");
    expect(render({ metadata: { casino_time: 939 } })).toContain("0s");
    expect(render({ status: 1 })).not.toContain("Closes in");
    expect(render({ metadata: null })).not.toContain("Closes in");
    expect(render({ marker_name: "Museum" })).not.toContain("Closes in");
  } finally {
    clock.mockRestore();
  }
});

test("plane cards immediately show departure times and remove them when inactive", () => {
  const clock = spyOn(Date, "now").mockReturnValue(1_000_000);
  const plane = {
    ...robbery,
    marker_name: "CargoPlane",
    status: 1,
    metadata: { plane_time: 1061 },
  };
  try {
    expect(
      renderCard(<RobberyCard {...cardProps} robbery={plane} />),
    ).toContain("Departs in 1m 1s");
    expect(
      renderCard(<RobberyCard {...cardProps} robbery={plane} onMap />),
    ).not.toContain("Departs in");
    expect(
      renderCard(
        <RobberyCard
          {...cardProps}
          robbery={{ ...plane, metadata: { plane_time: 939 } }}
        />,
      ),
    ).toContain("Departed 1m 1s ago");
    expect(
      renderCard(
        <RobberyCard {...cardProps} robbery={{ ...plane, status: 2 }} />,
      ),
    ).not.toContain("Departs in");
    expect(
      renderCard(
        <RobberyCard {...cardProps} robbery={{ ...plane, metadata: null }} />,
      ),
    ).not.toContain("Departs in");
  } finally {
    clock.mockRestore();
  }
});

test("all card views render logged time without exposing session state during SSR", () => {
  const storage = spyOn(safeSessionStorage, "getItem");
  const views = [
    <RobberyCard key="individual" {...cardProps} robbery={robbery} />,
    <RobberyComboCard
      key="combo"
      {...cardProps}
      comboId="museum-power"
      comboLabel="Museum + Power"
      serverId={robbery.job_id}
      robberies={[robbery]}
    />,
    <RobberyServerGroupCard
      key="grouped"
      {...cardProps}
      serverId={robbery.job_id}
      robberies={[robbery]}
    />,
  ];
  try {
    storage.mockReturnValue(
      JSON.stringify({
        kind: "robbery",
        jobId: robbery.job_id,
        markerName: "Casino",
        joinedAt: 990,
      }),
    );
    for (const view of views) {
      const markup = renderCard(view);
      expect(markup).toContain("Logged");
      expect(markup).not.toContain("Last joined");
    }
  } finally {
    storage.mockRestore();
  }
});

test("bank floors are shown by name and unknown values stay hidden", () => {
  const show = (marker_name: string, floor?: string) => {
    const entry = { ...robbery, marker_name, name: marker_name };
    const withFloor = { ...entry, metadata: { floor } };
    return [
      renderCard(<RobberyCard {...cardProps} robbery={withFloor} />),
      renderCard(
        <RobberyServerGroupCard
          {...cardProps}
          serverId={entry.job_id}
          robberies={[withFloor]}
        />,
      ),
    ];
  };
  const [card, grouped] = show("Bank", "01UpperManagement");
  expect(card).toContain("Upper Management");
  expect(grouped).toContain("(Upper Management)");
  expect(show("Bank", "07TheMint")[0]).toContain("The Mint");
  for (const [marker, floor] of [
    ["Bank", undefined],
    ["Bank", "???"],
    ["Jewelry", "8-946810493"],
  ] as const) {
    for (const markup of show(marker, floor)) {
      expect(markup).not.toContain("lucide:layers");
      expect(markup).not.toContain("8-946810493");
      expect(markup).not.toContain("???");
    }
  }
});

test("tomb gems are shown only when both counts were sent", () => {
  const show = (metadata: RobberyData["metadata"]) => {
    const tomb = { ...robbery, marker_name: "Tomb", name: "Tomb", metadata };
    return [
      renderCard(<RobberyCard {...cardProps} robbery={tomb} />),
      renderCard(
        <RobberyServerGroupCard
          {...cardProps}
          serverId={tomb.job_id}
          robberies={[tomb]}
        />,
      ),
    ];
  };
  for (const markup of show({ gems_left: 0, gems_total: 13 })) {
    expect(markup).toContain("0 of 13 gems left");
  }
  for (const metadata of [null, {}, { gems_left: 4 }]) {
    for (const markup of show(metadata)) {
      expect(markup).not.toContain("gems left");
    }
  }
});
