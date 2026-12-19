import type { Color } from "./model.ts";

/**
 * CSS colour subset accepted in a design contract: hex, rgb()/rgba(), hsl()/hsla(), oklch(), oklab().
 * Everything is converted to sRGB for WCAG 2 contrast, as the pinned DESIGN.md spec requires.
 * Named colours, lab(), lch(), hwb() and color-mix() are rejected (ADR-0003).
 */
export type ColorParse =
	| { readonly ok: true; readonly color: Color }
	| { readonly ok: false; readonly message: string };

const SUPPORTED = "use hex, rgb(), hsl(), oklch() or oklab()";
const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNCTION = /^(rgba?|hsla?|oklch|oklab)\(([^()]*)\)$/i;
const NUMBER = /^(-?(?:\d+(?:\.\d*)?|\.\d+))(%|deg)?$/;
/** Tolerance for floating-point noise when deciding whether a colour is inside sRGB. */
const GAMUT_EPSILON = 5e-4;

interface Num {
	readonly value: number;
	readonly unit: "" | "%" | "deg";
}

export function parseColor(source: string): ColorParse {
	const text = source.trim();
	if (HEX.test(text)) return { ok: true, color: fromHex(text) };
	const fn = FUNCTION.exec(text);
	if (!fn) {
		return {
			ok: false,
			message: `unsupported colour "${source}": ${SUPPORTED}`,
		};
	}
	const name = (fn[1] ?? "").toLowerCase();
	const args = splitArgs(fn[2] ?? "", name);
	if (!args) {
		return {
			ok: false,
			message: `malformed ${name}() arguments in "${source}"`,
		};
	}
	const [x, y, z] = args.channels;
	const alpha = args.alpha
		? clamp01(
				args.alpha.unit === "%" ? args.alpha.value / 100 : args.alpha.value,
			)
		: 1;
	switch (name) {
		case "rgb":
		case "rgba":
			return srgb(source, rgbChannel(x), rgbChannel(y), rgbChannel(z), alpha);
		case "hsl":
		case "hsla":
			return hsl(source, x.value, percent(y), percent(z), alpha);
		case "oklab":
			return oklab(source, lightness(x), labAxis(y), labAxis(z), alpha);
		default: {
			const chroma = y.unit === "%" ? (y.value / 100) * 0.4 : y.value;
			const hue = (z.value * Math.PI) / 180;
			return oklab(
				source,
				lightness(x),
				chroma * Math.cos(hue),
				chroma * Math.sin(hue),
				alpha,
			);
		}
	}
}

/** WCAG 2 relative luminance of an opaque sRGB colour. */
export function relativeLuminance(color: Pick<Color, "r" | "g" | "b">): number {
	const lin = (c: number) =>
		c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	return 0.2126 * lin(color.r) + 0.7152 * lin(color.g) + 0.0722 * lin(color.b);
}

export type ContrastResult =
	| { readonly ok: true; readonly ratio: number }
	| { readonly ok: false; readonly reason: "translucent-background" };

/**
 * WCAG 2 contrast ratio of `text` over `background`. A translucent text colour is composited
 * over the background; a translucent background has an unknown backdrop, so no ratio is claimed.
 */
export function contrastRatio(text: Color, background: Color): ContrastResult {
	if (background.alpha < 1)
		return { ok: false, reason: "translucent-background" };
	const mix = (fg: number, bg: number) =>
		fg * text.alpha + bg * (1 - text.alpha);
	const fg = {
		r: mix(text.r, background.r),
		g: mix(text.g, background.g),
		b: mix(text.b, background.b),
	};
	const a = relativeLuminance(fg);
	const b = relativeLuminance(background);
	return { ok: true, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
}

export function toHex(color: Pick<Color, "r" | "g" | "b">): string {
	const byte = (c: number) =>
		Math.round(clamp01(c) * 255)
			.toString(16)
			.padStart(2, "0");
	return `#${byte(color.r)}${byte(color.g)}${byte(color.b)}`;
}

function fromHex(text: string): Color {
	let hex = text.slice(1);
	if (hex.length <= 4) hex = [...hex].map((c) => c + c).join("");
	const at = (i: number) => Number.parseInt(hex.slice(i, i + 2), 16) / 255;
	return {
		source: text,
		r: at(0),
		g: at(2),
		b: at(4),
		alpha: hex.length === 8 ? at(6) : 1,
		inGamut: true,
	};
}

function splitArgs(
	body: string,
	name: string,
): { channels: [Num, Num, Num]; alpha?: Num } | undefined {
	const legacy = body.includes(",");
	if (legacy && name.startsWith("ok")) return undefined;
	let parts: string[];
	let alphaText: string | undefined;
	if (legacy) {
		parts = body.split(",").map((p) => p.trim());
		if (parts.length === 4) alphaText = parts.pop();
	} else {
		const [main, rest, ...extra] = body.split("/");
		if (extra.length > 0) return undefined;
		parts = (main ?? "").trim().split(/\s+/);
		alphaText = rest?.trim();
	}
	if (parts.length !== 3) return undefined;
	const nums = parts.map(parseNum);
	const alpha = alphaText === undefined ? undefined : parseNum(alphaText);
	const [x, y, z] = nums;
	if (!x || !y || !z || (alphaText !== undefined && !alpha)) return undefined;
	return alpha ? { channels: [x, y, z], alpha } : { channels: [x, y, z] };
}

function parseNum(text: string): Num | undefined {
	const match = NUMBER.exec(text);
	if (!match) return undefined;
	return { value: Number(match[1]), unit: (match[2] ?? "") as Num["unit"] };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const rgbChannel = (n: Num) =>
	clamp01(n.unit === "%" ? n.value / 100 : n.value / 255);
const percent = (n: Num) => clamp01(n.value / 100);
const lightness = (n: Num) => (n.unit === "%" ? n.value / 100 : n.value);
const labAxis = (n: Num) => (n.unit === "%" ? (n.value / 100) * 0.4 : n.value);

function srgb(
	source: string,
	r: number,
	g: number,
	b: number,
	alpha: number,
): ColorParse {
	return { ok: true, color: { source, r, g, b, alpha, inGamut: true } };
}

function hsl(
	source: string,
	hueDeg: number,
	s: number,
	l: number,
	alpha: number,
): ColorParse {
	const h = (((hueDeg % 360) + 360) % 360) / 30;
	const a = s * Math.min(l, 1 - l);
	const f = (n: number) => {
		const k = (n + h) % 12;
		return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
	};
	return srgb(source, f(0), f(8), f(4), alpha);
}

/** Oklab to sRGB (Björn Ottosson's reference matrices), clipped to the sRGB gamut. */
function oklab(
	source: string,
	L: number,
	a: number,
	b: number,
	alpha: number,
): ColorParse {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const linear = [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	];
	const inGamut = linear.every(
		(c) => c >= -GAMUT_EPSILON && c <= 1 + GAMUT_EPSILON,
	);
	const [r, g, bl] = linear.map((c) => {
		const v = clamp01(c);
		return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
	});
	return {
		ok: true,
		color: { source, r: r ?? 0, g: g ?? 0, b: bl ?? 0, alpha, inGamut },
	};
}
