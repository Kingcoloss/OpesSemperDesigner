/** A page on the user's own machine, for rendering a running dev server (ADR-0007). */
export interface LocalUrl {
	/** Normalised absolute URL. */
	readonly href: string;
	/** `scheme://host:port`; the only origin the page may load from. */
	readonly origin: string;
}

export type LocalUrlParse =
	| { readonly ok: true; readonly url: LocalUrl }
	| { readonly ok: false; readonly reason: string };

/** Loopback names only. Other names, even ones that resolve to 127.0.0.1, are refused (OWASP LLM06, SSRF). */
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const MAX_URL_LENGTH = 2048;

export function parseLocalUrl(input: string): LocalUrlParse {
	if (input.length > MAX_URL_LENGTH) {
		return {
			ok: false,
			reason: `The URL is longer than ${MAX_URL_LENGTH} characters.`,
		};
	}
	let url: URL;
	try {
		url = new URL(input);
	} catch {
		return { ok: false, reason: `Not a URL: ${input.slice(0, 200)}` };
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		return { ok: false, reason: "Only http: and https: URLs can be rendered." };
	}
	if (url.username !== "" || url.password !== "") {
		return {
			ok: false,
			reason: "The URL must not contain a user name or password.",
		};
	}
	if (!LOOPBACK_HOSTS.has(url.hostname)) {
		return {
			ok: false,
			reason: `Only a dev server on this machine can be rendered (localhost, 127.0.0.1 or [::1]), not ${url.hostname}.`,
		};
	}
	return { ok: true, url: { href: url.href, origin: url.origin } };
}
