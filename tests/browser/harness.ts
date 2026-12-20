import { type Browser, chromium } from "playwright-core";
import { PlaywrightChromiumLauncher } from "../../src/adapters/browser/playwright-chromium.ts";

/**
 * Tests in tests/browser need a real Chrome or Chromium: installed Google Chrome (CI's ubuntu runner has it), or
 * OPESSEMPER_BROWSER pointing at a binary. Without one these tests fail; they are never skipped.
 */
export const BROWSER_PATH = process.env.OPESSEMPER_BROWSER || undefined;

export const realLauncher = () =>
	new PlaywrightChromiumLauncher(
		BROWSER_PATH ? { executablePath: BROWSER_PATH } : {},
	);

/** A plain browser for the attack harness, with the same network block as the product launcher. */
export function launchHarness(): Promise<Browser> {
	return chromium.launch({
		...(BROWSER_PATH
			? { executablePath: BROWSER_PATH }
			: { channel: "chrome" }),
		headless: true,
		args: ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND"],
	});
}

/** Width and height from a PNG's IHDR chunk. */
export function pngSize(png: Uint8Array): { width: number; height: number } {
	const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
	expectPng(png);
	return { width: view.getUint32(16), height: view.getUint32(20) };
}

function expectPng(png: Uint8Array): void {
	const signature = [137, 80, 78, 71, 13, 10, 26, 10];
	if (!signature.every((b, i) => png[i] === b))
		throw new Error("not a PNG file");
}
