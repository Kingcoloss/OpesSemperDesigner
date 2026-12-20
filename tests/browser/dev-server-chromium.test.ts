import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { PlaywrightChromiumLauncher } from "../../src/adapters/browser/playwright-chromium.ts";
import { verifyVisualUrl } from "../../src/application/use-cases/verify-visual.ts";
import {
	type LocalUrl,
	parseLocalUrl,
} from "../../src/domain/visual/local-url.ts";
import { BROWSER_PATH } from "./harness.ts";

/**
 * ADR-0007: a running dev server on this machine, rendered with scripts on. Two local servers stand in for the
 * user's dev server and for another local service the page must not reach.
 */
const TIMEOUT = 60_000;

type Server = ReturnType<typeof Bun.serve>;
let app: Server;
let other: Server;
const hits: string[] = [];

const APP_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Dev app</title>
<link rel="stylesheet" href="https://cdn.example.com/framework.css">
<script type="module" src="/main.js"></script></head><body><div id="app">loading</div></body></html>`;

beforeAll(() => {
	other = Bun.serve({
		hostname: "127.0.0.1",
		port: 0,
		fetch(request) {
			hits.push(new URL(request.url).pathname);
			return new Response("secret");
		},
	});
	const otherOrigin = `http://127.0.0.1:${other.port}`;
	const MAIN_JS = `
const app = document.getElementById("app");
app.innerHTML = '<h1>Rendered by script</h1><div style="width:900px;height:40px;background:#c33">wide</div>';
fetch("https://api.example.com/track").catch(() => {});
fetch("${otherOrigin}/admin").catch(() => {});
window.open("${otherOrigin}/popup");
alert("hello");
`;
	app = Bun.serve({
		hostname: "127.0.0.1",
		port: 0,
		fetch(request) {
			const { pathname } = new URL(request.url);
			if (pathname === "/main.js")
				return new Response(MAIN_JS, {
					headers: { "content-type": "text/javascript" },
				});
			if (pathname === "/away")
				return Response.redirect(`${otherOrigin}/landing`, 302);
			return new Response(APP_HTML, {
				headers: { "content-type": "text/html; charset=utf-8" },
			});
		},
	});
});

afterAll(() => {
	app?.stop(true);
	other?.stop(true);
});

const launcher = (url: LocalUrl) =>
	new PlaywrightChromiumLauncher({
		...(BROWSER_PATH ? { executablePath: BROWSER_PATH } : {}),
		allowOrigin: url.origin,
	});
const render = (url: LocalUrl) => verifyVisualUrl(url, launcher(url));

function target(path: string, host = "localhost"): LocalUrl {
	const parsed = parseLocalUrl(`http://${host}:${app.port}${path}`);
	if (!parsed.ok) throw new Error(parsed.reason);
	return parsed.url;
}

describe("dev server mode in headless Chromium (ADR-0007)", () => {
	test(
		"scripts run, same-origin files load, every other origin is refused and listed",
		async () => {
			hits.length = 0;
			const report = await render(target("/"));
			if (report.verification !== "complete") throw new Error(report.reason);
			expect(report.mode).toBe("url");
			expect(report.captures.map((c) => c.viewport.width)).toEqual([
				390, 768, 1280, 1440,
			]);
			// The 900 px element exists only if /main.js loaded from the dev server and ran.
			expect(report.findings.map((f) => f.message)).toEqual([
				expect.stringContaining("at the 390 px viewport"),
				expect.stringContaining("at the 768 px viewport"),
			]);
			const blocked = report.blocked.join("\n");
			expect(blocked).toContain("https://cdn.example.com/framework.css");
			expect(blocked).toContain("https://api.example.com/track");
			expect(blocked).toContain(`http://127.0.0.1:${other.port}/admin`);
			expect(hits).toEqual([]);
		},
		TIMEOUT,
	);

	test(
		"127.0.0.1 works as well as localhost",
		async () => {
			const report = await render(target("/", "127.0.0.1"));
			expect(report.verification).toBe("complete");
		},
		TIMEOUT,
	);

	test(
		"a redirect to another origin is incomplete, and the other server is never reached",
		async () => {
			hits.length = 0;
			const report = await render(target("/away"));
			expect(report.verification).toBe("incomplete");
			expect(hits).toEqual([]);
		},
		TIMEOUT,
	);

	test(
		"a dev server that is not running is incomplete, never a pass",
		async () => {
			const probe = Bun.serve({
				hostname: "127.0.0.1",
				port: 0,
				fetch: () => new Response(""),
			});
			const port = probe.port;
			probe.stop(true);
			const parsed = parseLocalUrl(`http://127.0.0.1:${port}/`);
			if (!parsed.ok) throw new Error(parsed.reason);
			const report = await render(parsed.url);
			expect(report.verification).toBe("incomplete");
			expect(report.pass).toBe(false);
		},
		TIMEOUT,
	);
});
