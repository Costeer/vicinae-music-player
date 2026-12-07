import path from "node:path";
import { fileURLToPath } from "node:url";

/** One playlist entry. `lines` holds its raw lines, so unknown tags survive an edit. */
export interface M3uEntry {
	target: string;
	lines: string[];
}

export interface M3u {
	header: string[];
	entries: M3uEntry[];
	trailer: string[];
	eol: string;
	encoding: "utf8" | "latin1";
	bom: boolean;
}

export interface NewEntry {
	file: string;
	title: string;
	artist?: string;
	/** Seconds */
	duration?: number;
}

/** Gramophone puts the last four at the top, where they describe the playlist. */
const HEADER_TAG =
	/^#(EXTM3U|PLAYLIST|EXTENC|EXTNAME|EXTALB|EXTART|EXTGENRE)\b/;
const EXTINF = /^#EXTINF:\s*(-?\d+(?:\.\d+)?)/;

export function emptyM3u(): M3u {
	return {
		header: ["#EXTM3U"],
		entries: [],
		trailer: [],
		eol: "\n",
		encoding: "utf8",
		bom: false,
	};
}

export function parseM3u(data: Buffer): M3u {
	let text = data.toString("utf8");
	const encoding = text.includes("�") ? "latin1" : "utf8";
	if (encoding === "latin1") text = data.toString("latin1");
	const bom = text.startsWith("﻿");
	if (bom) text = text.slice(1);

	const m3u: M3u = {
		...emptyM3u(),
		header: [],
		eol: text.includes("\r\n") ? "\r\n" : "\n",
		encoding,
		bom,
	};
	const lines = text.split(/\r?\n/);
	if (lines.at(-1) === "") lines.pop();

	let pending: string[] = [];
	for (const line of lines) {
		const isHeader = HEADER_TAG.test(line) || line.trim() === "";
		if (isHeader && m3u.entries.length === 0 && pending.length === 0) {
			m3u.header.push(line);
		} else if (line.trim() === "" || line.startsWith("#")) {
			pending.push(line);
		} else {
			m3u.entries.push({ target: line.trim(), lines: [...pending, line] });
			pending = [];
		}
	}
	m3u.trailer = pending;
	return m3u;
}

export function serializeM3u(m3u: M3u): Buffer {
	const lines = [
		...m3u.header,
		...m3u.entries.flatMap((entry) => entry.lines),
		...m3u.trailer,
	];
	const text =
		(m3u.bom ? "﻿" : "") + lines.map((line) => line + m3u.eol).join("");
	const fitsLatin1 = [...text].every((char) => char.charCodeAt(0) <= 0xff);
	return Buffer.from(
		text,
		m3u.encoding === "latin1" && fitsLatin1 ? "latin1" : "utf8",
	);
}

/**
 * Some players (such as Gramophone on Android) write #EXTINF durations in
 * milliseconds instead of seconds. No track is longer than 10000 seconds.
 */
export function usesMilliseconds(m3u: M3u): boolean {
	return m3u.entries.some((entry) =>
		entry.lines.some((line) => Number(EXTINF.exec(line)?.[1] ?? 0) > 10_000),
	);
}

export function createEntry(
	playlistPath: string,
	track: NewEntry,
	milliseconds: boolean,
): M3uEntry {
	const target = path.relative(path.dirname(playlistPath), track.file);
	// A leading "#" would turn the path into a comment.
	const safeTarget = target.startsWith("#") ? `./${target}` : target;
	const duration =
		track.duration === undefined
			? -1
			: Math.round(track.duration * (milliseconds ? 1000 : 1));
	const label =
		track.artist && !milliseconds
			? `${track.artist} - ${track.title}`
			: track.title;
	return {
		target: safeTarget,
		lines: [
			`#EXTINF:${duration},${label.replace(/[\r\n]+/g, " ")}`,
			safeTarget,
		],
	};
}

export function isUrl(target: string): boolean {
	return /^https?:\/\//i.test(target);
}

/** Absolute path (or URL) of an entry. Paths are relative to the playlist. */
export function resolveTarget(playlistPath: string, target: string): string {
	if (isUrl(target)) return target;
	if (target.startsWith("file://")) {
		try {
			return fileURLToPath(target);
		} catch {
			return target;
		}
	}
	return path.resolve(path.dirname(playlistPath), target);
}
