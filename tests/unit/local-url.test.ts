import { expect, test } from "bun:test";
import { parseLocalUrl } from "../../src/domain/visual/local-url.ts";

test("accepts loopback dev servers and keeps their origin", () => {
	for (const [input, origin] of [
		["http://localhost:5173/", "http://localhost:5173"],
		["http://localhost:3000/dashboard?tab=2#x", "http://localhost:3000"],
		["https://127.0.0.1:8443/app", "https://127.0.0.1:8443"],
		["http://[::1]:4321/", "http://[::1]:4321"],
		["http://LOCALHOST:5173", "http://localhost:5173"],
		// The WHATWG URL parser normalises a decimal IPv4 to 127.0.0.1, which is loopback.
		["http://2130706433/", "http://127.0.0.1"],
	] as const) {
		const parsed = parseLocalUrl(input);
		expect(parsed.ok && parsed.url.origin).toBe(origin);
	}
});

test("refuses anything that is not a loopback http(s) URL (SSRF)", () => {
	for (const input of [
		"https://example.com/",
		"http://localhost.example.com/",
		"http://127.0.0.2/",
		"http://0.0.0.0:5173/",
		"http://192.168.1.10:5173/",
		"http://169.254.169.254/latest/meta-data/",
		"http://user:pass@localhost:5173/",
		"file:///etc/passwd",
		"javascript:alert(1)",
		"ws://localhost:5173/",
		"localhost:5173",
		"not a url",
		`http://localhost/${"a".repeat(2100)}`,
	]) {
		expect(parseLocalUrl(input).ok).toBe(false);
	}
});
