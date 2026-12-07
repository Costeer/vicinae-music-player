import assert from "node:assert/strict";
import { test } from "node:test";
import {
	createEntry,
	parseM3u,
	resolveTarget,
	serializeM3u,
	usesMilliseconds,
} from "../src/lib/m3u.ts";

const PLAYLIST = "/music/Mix.m3u";

const ROUND_TRIPS: Record<string, Buffer> = {
	"plain list": Buffer.from("One.mp3\nTwo.mp3\n"),
	"unknown tags and comments": Buffer.from(
		"#EXTM3U\n#PLAYLIST:Mix\n\n# a comment\n#EXTINF:61,One\n#EXTALB:Album\nOne.mp3\n\n#EXTINF:5,Two\nsub/Two.flac\n# the end\n",
	),
	"Windows line ends and byte order mark": Buffer.from(
		"﻿#EXTM3U\r\n#EXTINF:1,Ü\r\nÜ.mp3\r\n",
	),
	"Latin-1": Buffer.from("#EXTM3U\nÜber.mp3\n", "latin1"),
	empty: Buffer.from(""),
};

for (const [name, data] of Object.entries(ROUND_TRIPS)) {
	test(`keeps a playlist unchanged: ${name}`, () => {
		assert.deepEqual(serializeM3u(parseM3u(data)), data);
	});
}

test("removing an entry also removes its tags", () => {
	const m3u = parseM3u(
		Buffer.from("#EXTM3U\n#EXTINF:1,A\nA.mp3\n#EXTINF:2,B\nB.mp3\nC.mp3\n"),
	);
	m3u.entries.splice(1, 1);
	assert.equal(
		serializeM3u(m3u).toString(),
		"#EXTM3U\n#EXTINF:1,A\nA.mp3\nC.mp3\n",
	);
});

test("tags of the playlist stay when its first entry is removed", () => {
	const header =
		"#EXTM3U\r\n#EXTNAME:Mix\r\n#EXTALB:A\r\n#EXTART:B\r\n#EXTGENRE:C\r\n";
	const m3u = parseM3u(Buffer.from(`${header}#EXTINF:1,A\r\nA.mp3\r\n`));
	m3u.entries.splice(0, 1);
	assert.equal(serializeM3u(m3u).toString(), header);
});

test("a Latin-1 playlist becomes UTF-8 when a new entry needs it", () => {
	const m3u = parseM3u(Buffer.from("Über.mp3\n", "latin1"));
	m3u.entries.push({ target: "夜.mp3", lines: ["夜.mp3"] });
	assert.equal(serializeM3u(m3u).toString(), "Über.mp3\n夜.mp3\n");
});

test("new entries follow the playlist's unit for durations", () => {
	const inMs = parseM3u(Buffer.from("#EXTINF:187000,A\nA.mp3\n"));
	const inSeconds = parseM3u(Buffer.from("#EXTINF:187,A\nA.mp3\n"));
	assert.equal(usesMilliseconds(inMs), true);
	assert.equal(usesMilliseconds(inSeconds), false);

	const track = {
		file: "/music/sub/Song.mp3",
		title: "Song",
		artist: "Band",
		duration: 12.4,
	};
	assert.deepEqual(createEntry(PLAYLIST, track, true).lines, [
		"#EXTINF:12400,Song",
		"sub/Song.mp3",
	]);
	assert.deepEqual(createEntry(PLAYLIST, track, false).lines, [
		"#EXTINF:12,Band - Song",
		"sub/Song.mp3",
	]);
});

test("a file name starting with # does not become a comment", () => {
	const entry = createEntry(
		PLAYLIST,
		{ file: "/music/#1 Hit.mp3", title: "#1 Hit" },
		false,
	);
	const parsed = parseM3u(Buffer.from(entry.lines.join("\n")));
	assert.equal(
		resolveTarget(PLAYLIST, parsed.entries[0].target),
		"/music/#1 Hit.mp3",
	);
});

test("resolves relative paths, absolute paths, file URLs and streams", () => {
	const resolve = (target: string) => resolveTarget(PLAYLIST, target);
	assert.equal(resolve("../other/A.mp3"), "/other/A.mp3");
	assert.equal(resolve("/abs/A.mp3"), "/abs/A.mp3");
	assert.equal(resolve("file:///abs/A%20B.mp3"), "/abs/A B.mp3");
	assert.equal(
		resolve("https://radio.example/live"),
		"https://radio.example/live",
	);
});
