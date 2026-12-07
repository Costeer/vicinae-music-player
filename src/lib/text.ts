import { createHash } from "node:crypto";

/** Lowercase letters and digits only, so "Neon 2", "neon2" and "NEON-2" are equal. */
export function normalize(text: string): string {
	return text
		.normalize("NFKD")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]/gu, "");
}

export function matchesSearch(haystack: string, query: string): boolean {
	const fold = (text: string) =>
		text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
	const folded = fold(haystack);
	return fold(query)
		.split(/\s+/)
		.every((word) => folded.includes(word));
}

/** Finds an item by id, then by name: exact, then prefix, then substring. */
export function findByName<T extends { id: string; name: string }>(
	items: T[],
	query: string,
): T | undefined {
	const wanted = normalize(query);
	const byId = items.find((item) => item.id === query);
	if (byId || !wanted) return byId;
	return (
		items.find((item) => normalize(item.name) === wanted) ??
		items.find((item) => normalize(item.name).startsWith(wanted)) ??
		items.find((item) => normalize(item.name).includes(wanted))
	);
}

export function hash(data: string | Uint8Array): string {
	return createHash("sha1").update(data).digest("hex").slice(0, 12);
}

export function formatTime(seconds: number): string {
	const total = Math.max(0, Math.floor(seconds));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = String(total % 60).padStart(2, "0");
	return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function plural(count: number, word: string): string {
	return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

export function shuffled<T>(items: readonly T[]): T[] {
	const result = [...items];
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}
