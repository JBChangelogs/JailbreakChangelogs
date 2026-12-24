import sharp from "sharp";
import { createLogger } from "@/services/logger";

const log = createLogger("API");

const REFRESH_MS = 60 * 60 * 1000;
const RETRY_MS = 60 * 1000;

let cached: Uint8Array<ArrayBuffer> | null = null;
let nextLoadAt = 0;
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
    cached = new Uint8Array(image);
    nextLoadAt = Date.now() + REFRESH_MS;
  } catch (error) {
    log.error("Error in /api/robbery-map:", error);
    nextLoadAt = Date.now() + RETRY_MS;
  } finally {
    pending = null;
  }
}

export async function GET() {
  if (Date.now() >= nextLoadAt) {
    pending ??= loadMap();
    if (!cached) await pending;
  }
  if (!cached) {
    return new Response(null, {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return new Response(cached, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
