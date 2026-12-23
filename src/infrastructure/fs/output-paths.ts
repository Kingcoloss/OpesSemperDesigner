import {
	basename,
	extname,
	isAbsolute,
	relative,
	resolve,
	sep,
} from "node:path";

/** True when `target` is `root` or below it, so tools never write outside the project (instructions A4.21). */
export function inside(root: string, target: string): boolean {
	const rel = relative(resolve(root), target);
	return (
		rel === "" ||
		(rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
	);
}

/** File name without extension, reduced to characters that cannot steer a path. */
export function safeStem(file: string): string {
	const stem = basename(file, extname(file)).replace(/[^A-Za-z0-9._-]/g, "_");
	return stem === "" || stem.startsWith(".") ? "page" : stem.slice(0, 80);
}

/** `http://localhost:5173/app/` becomes `localhost_5173_app`. */
export function urlStem(href: string): string {
	const { host, pathname } = new URL(href);
	let stem = `${host}${pathname}`.replace(/[^A-Za-z0-9.-]/g, "_");
	while (stem.endsWith("_")) stem = stem.slice(0, -1);
	return stem === "" ? "page" : stem.slice(0, 80);
}
