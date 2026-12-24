import sharp from "sharp";
import { createLogger } from "@/services/logger";

const log = createLogger("API");

const REFRESH_MS = 60 * 60 * 1000;

let cached: { image: Uint8Array<ArrayBuffer>; loadedAt: number } | null = null;
let pending: Promise<void> | null = null;

async function loadMap() {
  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_INVENTORY_API_URL}/map`,
      {
        cache: "no-store",
        headers: { "User-Agent": "JailbreakChangelogs-RobberyMap/1.0" },
        signal: AbortSignal.timeout(20_000),
      },
    );
    if (!response.ok) throw new Error(`Data API returned ${response.status}`);
    const image = await sharp(await response.arrayBuffer())
      .resize(2048, 2048)
      .webp({ quality: 80 })
      .toBuffer();
    cached = { image: new Uint8Array(image), loadedAt: Date.now() };
  } catch (error) {
    log.error("Error in /api/robbery-map:", error);
  } finally {
    pending = null;
  }
}

export async function GET() {
  if (!cached || Date.now() - cached.loadedAt >= REFRESH_MS) {
    pending ??= loadMap();
    if (!cached) await pending;
  }
  if (!cached) {
    return new Response(null, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return new Response(cached.image, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
