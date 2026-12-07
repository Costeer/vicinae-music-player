import assert from "node:assert/strict";
import { test } from "node:test";
import { findByName, formatTime, matchesSearch } from "../src/lib/text.ts";

test("finds a playlist by id, then by the closest name", () => {
	const playlists = ["Neon2 Extra", "Neon", "Neon2", "late-night"].map(
		(name, i) => ({ id: `id-${i}`, name }),
	);
	const find = (query: string) => findByName(playlists, query)?.name;
	assert.equal(find("id-1"), "Neon");
	assert.equal(find("neon 2"), "Neon2");
	assert.equal(find("neon 2 ex"), "Neon2 Extra");
	assert.equal(find("night"), "late-night");
	assert.equal(find("missing"), undefined);
	assert.equal(find("!"), undefined);
});

test("search ignores case, accents and word order", () => {
	assert.equal(
		matchesSearch("Über den Dächern Glass Harbor", "glass uber"),
		true,
	);
	assert.equal(matchesSearch("Glass Harbor", "glass bus"), false);
});

test("formats times", () => {
	assert.equal(formatTime(65.9), "1:05");
	assert.equal(formatTime(3601), "1:00:01");
});
