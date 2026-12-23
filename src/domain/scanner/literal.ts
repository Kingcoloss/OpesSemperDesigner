/**
 * Text of a string or template literal, or of several joined with `+`, as a browser would receive it. Escapes are
 * decoded and each part known only at run time is one `HOLE`. `at` maps an offset in `text` back to the file.
 */
export interface LiteralText {
	readonly text: string;
	/** A tagged template: styled-components, `css`, `html`. */
	readonly tagged: boolean;
	at(offset: number): number;
}

/** Stands for `${...}` or a joined expression. A private-use character, so no tag, name or CSS value matches it. */
export const HOLE = "\uE000";

const WHITESPACE_ESCAPES = "nrtvf\n\r";

export class LiteralBuilder {
	private readonly parts: string[] = [];
	private length = 0;
	/** Parallel lists: where a part starts in the decoded text, and in the file. */
	private readonly starts: number[] = [];
	private readonly sources: number[] = [];
	/** An expression was joined after the last string, so the next string needs a hole before it. */
	pendingHole = false;

	constructor(readonly tagged = false) {}

	/** Adds the raw source between `from` and `to`, decoding `\"`, `\/`, `\n` and the like. */
	raw(source: string, from: number, to: number): void {
		// Searching `source` itself would read on to the next escape in the file for every string.
		const body = source.slice(from, to);
		let start = 0;
		for (;;) {
			const slash = body.indexOf("\\", start);
			const escaped = body[slash + 1];
			if (slash < 0 || escaped === undefined) break;
			this.add(body.slice(start, slash), from + start);
			this.add(
				WHITESPACE_ESCAPES.includes(escaped) ? " " : escaped,
				from + slash + 1,
			);
			start = slash + 2;
		}
		this.add(body.slice(start), from + start);
	}

	hole(offset: number): void {
		this.add(HOLE, offset);
	}

	private add(part: string, source: number): void {
		if (!part) return;
		this.parts.push(part);
		this.starts.push(this.length);
		this.sources.push(source);
		this.length += part.length;
	}

	build(): LiteralText {
		const { starts, sources } = this;
		return {
			text: this.parts.join(""),
			tagged: this.tagged,
			at(offset) {
				let low = 0;
				let high = starts.length - 1;
				while (low < high) {
					const mid = (low + high + 1) >> 1;
					if ((starts[mid] ?? 0) <= offset) low = mid;
					else high = mid - 1;
				}
				return (sources[low] ?? 0) + offset - (starts[low] ?? 0);
			},
		};
	}
}
