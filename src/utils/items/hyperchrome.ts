const HYPERCHROME_CHANCE_DENOMINATORS = [179, 378, 608, 696, 1068] as const;
const HYPERCHROME_PITY_MULTIPLIER = 1.25;
const HYPERCHROME_SMALL_SERVER_ODDS_MULTIPLIER = 0.66;

export const HYPERCHROME_PITY_PUBLIC = HYPERCHROME_CHANCE_DENOMINATORS.map(
  (chanceDenominator) =>
    Math.ceil(chanceDenominator * HYPERCHROME_PITY_MULTIPLIER),
);

export const HYPERCHROME_PITY_SMALL = HYPERCHROME_CHANCE_DENOMINATORS.map(
  (chanceDenominator) =>
    Math.ceil(
      (chanceDenominator / HYPERCHROME_SMALL_SERVER_ODDS_MULTIPLIER) *
        HYPERCHROME_PITY_MULTIPLIER,
    ),
);

export type HyperchromeLevel = 0 | 1 | 2 | 3 | 4;

export function calculateRobberiesToLevelUp(
  currentLevel: HyperchromeLevel,
  currentPityPercent: number,
  isSmallServer: boolean,
): number {
  const pityBases = isSmallServer
    ? HYPERCHROME_PITY_SMALL
    : HYPERCHROME_PITY_PUBLIC;
  const base = pityBases[currentLevel];
  const remainingPercent =
    (100 - Math.min(Math.max(currentPityPercent, 0), 100)) / 100;
  return Math.ceil(base * remainingPercent);
}

export function calculateRobberiesToPublicPityGoal(
  currentLevel: HyperchromeLevel,
  currentPityPercent: number,
  isSmallServer: boolean,
): number {
  const currentPityBase = isSmallServer
    ? HYPERCHROME_PITY_SMALL[currentLevel]
    : HYPERCHROME_PITY_PUBLIC[currentLevel];
  const robberiesDone = (currentPityPercent / 100) * currentPityBase;
  const publicGoal = HYPERCHROME_PITY_PUBLIC[currentLevel];

  return Math.max(0, Math.ceil(publicGoal - robberiesDone));
}

export const HYPERCHROMES = [
  {
    name: "HyperRed",
    robbery: "Tomb",
    markers: ["Tomb"],
    hsl: "358, 99%, 53%",
  },
  {
    name: "HyperOrange",
    robbery: "Museum",
    markers: ["Museum"],
    hsl: "45, 87%, 66%",
  },
  {
    name: "HyperYellow",
    robbery: "Cargo Train / Passenger Train",
    markers: ["TrainCargo", "TrainPassenger"],
    hsl: "57, 99%, 59%",
  },
  {
    name: "HyperGreen",
    robbery: "Rising City Bank",
    markers: ["Bank"],
    hsl: "119, 100%, 60%",
  },
  {
    name: "HyperDiamond",
    robbery: "Jewelry Store",
    markers: ["Jewelry"],
    hsl: "180, 99%, 51%",
  },
  {
    name: "HyperBlue",
    robbery: "Cargo Plane",
    markers: ["CargoPlane"],
    hsl: "275, 99%, 52%",
  },
  {
    name: "HyperPurple",
    robbery: "Power Plant",
    markers: ["PowerPlant"],
    hsl: "296, 88%, 78%",
  },
  {
    name: "HyperPink",
    robbery: "Crown Jewel",
    markers: ["Casino"],
    hsl: "327, 93%, 54%",
  },
];

export const getHyperchromeJarUrl = (name: string) =>
  `https://assets.jailbreakchangelogs.com/assets/images/items/hyperchromes/jars/${name}.webp`;
