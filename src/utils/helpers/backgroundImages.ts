/**
 * Total number of available background images
 */
export const TOTAL_BACKGROUND_IMAGES = 36;

/**
 * Base URL for background images
 */
export const BACKGROUNDS_BASE_URL =
  "https://assets.jailbreakchangelogs.com/assets/backgrounds/v2";

export const HERO_BACKGROUND_IMAGES = Array.from(
  { length: 4 },
  (_, i) =>
    `https://assets.jailbreakchangelogs.com/assets/backgrounds/Winter/Winter_${i + 1}.webp`,
);

/**
 * Get a specific background image URL by index (1-based or 0-based mapped to 1-based)
 * @param index - The index of the background image
 * @returns The background image URL
 */
export function getBackgroundImageByIndex(index: number): string {
  return HERO_BACKGROUND_IMAGES[index % HERO_BACKGROUND_IMAGES.length];
}

/**
 * Get a single random background image URL
 * @returns A single random background image URL
 */
export function getRandomBackgroundImage(): string {
  return HERO_BACKGROUND_IMAGES[
    Math.floor(Math.random() * HERO_BACKGROUND_IMAGES.length)
  ];
}
