/** Reading Tailwind-style utility classes (v3 and v4 default scale). */
export interface ClassToken {
	readonly raw: string;
	/** Variants outermost first: `md:focus-visible:ring-2` gives `["md", "focus-visible"]`. */
	readonly variants: readonly string[];
	readonly utility: string;
}

export function parseClassToken(raw: string): ClassToken {
	const parts: string[] = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < raw.length; i++) {
		const ch = raw[i];
		if (ch === "[" || ch === "(") depth++;
		else if (ch === "]" || ch === ")") depth--;
		else if (ch === ":" && depth === 0) {
			parts.push(raw.slice(start, i));
			start = i + 1;
		}
	}
	const utility = raw.slice(start).replace(/^!|!$/g, "").replace(/^tw-/, "");
	return { raw, variants: parts, utility };
}

export function classTokens(text: string): ClassToken[] {
	return text
		.split(/\s+/)
		.filter((t) => /^[!\w[@&-]/.test(t))
		.map(parseClassToken);
}

const REM_PX = 16;

/** CSS length to px for `px` and `rem` (1rem = 16px); undefined for anything else. */
export function lengthPx(value: string): number | undefined {
	const match = /^(-?\d*\.?\d+)(px|rem)?$/.exec(value.trim().toLowerCase());
	if (!match?.[1]) return undefined;
	const n = Number(match[1]);
	if (match[2] === "rem") return n * REM_PX;
	if (match[2] === "px" || n === 0) return n;
	return undefined;
}

export type SizeProperty =
	"w" | "h" | "size" | "min-w" | "min-h" | "max-w" | "max-h";

/** `h-5` is 20px on the default spacing scale (0.25rem steps); `h-[20px]` is arbitrary. */
export function sizeUtility(
	utility: string,
): { property: SizeProperty; px: number } | undefined {
	const match = /^(min-w|min-h|max-w|max-h|size|w|h)-(.+)$/.exec(utility);
	if (!match?.[1] || !match[2]) return undefined;
	const value = match[2];
	let px: number | undefined;
	if (value === "px") px = 1;
	else if (/^\d+(\.\d+)?$/.test(value)) px = Number(value) * 4;
	else if (/^\[.+\]$/.test(value)) px = lengthPx(value.slice(1, -1));
	return px === undefined
		? undefined
		: { property: match[1] as SizeProperty, px };
}

/** Utilities that draw a visible indicator when used under a focus variant. */
export function isFocusIndicatorUtility(utility: string): boolean {
	if (utility === "ring" || utility === "outline" || utility === "underline")
		return true;
	if (/^ring-(0|inset|offset(-.*)?)$/.test(utility)) return false;
	if (/^ring-/.test(utility)) return true;
	if (/^outline-(\d+|solid|dashed|dotted|double|\[.+\])$/.test(utility))
		return true;
	if (/^shadow(-.+)?$/.test(utility)) return utility !== "shadow-none";
	if (/^border(-.+)?$/.test(utility)) return utility !== "border-0";
	return /^(bg|text|decoration)-/.test(utility);
}

/** `outline-none`, `outline-hidden` (v4) and `outline-0` remove the visible outline. */
export function isOutlineRemovalUtility(utility: string): boolean {
	return /^outline-(none|hidden|0)$/.test(utility);
}

export function hasFocusVariant(token: ClassToken): boolean {
	return token.variants.some((v) => /focus/.test(v));
}
