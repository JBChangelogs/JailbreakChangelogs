import { afterEach, expect, spyOn, test } from "bun:test";
import sharp from "sharp";
import { GET } from "./route";

const png = (background: string) =>
  sharp({ create: { width: 8, height: 8, channels: 3, background } })
    .png()
    .toBuffer();

const fetchSpy = spyOn(globalThis, "fetch");
const clock = spyOn(Date, "now");

afterEach(() => {
  fetchSpy.mockRestore();
  clock.mockRestore();
});

test("the map is refreshed hourly and survives a Data API outage", async () => {
  const serve = async (color: string) => {
    const body = new Uint8Array(await png(color));
    fetchSpy.mockImplementation(
      (async () => new Response(body)) as unknown as typeof fetch,
    );
  };
  const fail = () =>
    fetchSpy.mockImplementation(
      (async () =>
        new Response(null, { status: 500 })) as unknown as typeof fetch,
    );
  const settle = () => Bun.sleep(400);
  const isRed = async (response: Response) => {
    expect(response.headers.get("content-type")).toBe("image/webp");
    const { dominant } = await sharp(await response.arrayBuffer()).stats();
    return dominant.r > dominant.b;
  };
  let now = 1_000;
  const wait = (ms: number) => clock.mockReturnValue((now += ms));
  wait(0);

  fail();
  const missing = await GET();
  expect(missing.status).toBe(502);
  expect(missing.headers.get("cache-control")).toBe("no-store");
  fetchSpy.mockClear();
  expect((await GET()).status).toBe(502);
  expect(fetchSpy).not.toHaveBeenCalled();

  wait(60_000);

  await serve("red");
  fetchSpy.mockClear();
  const both = await Promise.all([GET(), GET()]);
  expect(await isRed(both[0])).toBe(true);
  expect(fetchSpy).toHaveBeenCalledTimes(1);

  wait(3_600_000);
  fail();
  expect(await isRed(await GET())).toBe(true);
  await settle();
  fetchSpy.mockClear();
  expect(await isRed(await GET())).toBe(true);
  expect(fetchSpy).not.toHaveBeenCalled();
  wait(60_000);

  await serve("blue");
  expect(await isRed(await GET())).toBe(true);
  await settle();
  expect(await isRed(await GET())).toBe(false);
});
