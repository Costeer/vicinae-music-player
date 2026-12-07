import assert from "node:assert/strict";
import { test } from "node:test";
import { desktopEntry } from "../src/lib/desktop-entry.ts";

const entry = (name: string, shuffle = false) =>
	desktopEntry({
		id: "neon2-abc",
		name,
		icon: "/icons/neon.svg",
		shuffle,
		provider: "@someone/music-player",
	}).split("\n");

test("plays the playlist and offers the other order", () => {
	const lines = entry("Neon2");
	const launch = "Exec=vicinae cmd launch @someone/music-player:";
	assert.ok(lines.includes("Name=Neon2"));
	assert.ok(lines.includes("Keywords=Neon 2;playlist;music;"));
	assert.ok(lines.includes(`${launch}play-playlist neon2-abc`));
	assert.ok(lines.includes(`${launch}play-playlist neon2-abc shuffle`));
	assert.ok(lines.includes(`${launch}edit-playlist neon2-abc`));
	assert.ok(
		entry("Neon2", true).includes(`${launch}play-playlist neon2-abc in-order`),
	);
});

test("a name cannot add lines or keywords", () => {
	const lines = entry("a\nExec=evil;b\\c");
	assert.equal(lines.filter((line) => line.startsWith("Exec=")).length, 3);
	assert.ok(lines.includes("Name=a\\nExec=evil;b\\\\c"));
});
