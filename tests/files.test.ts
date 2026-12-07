import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createQueue, writeAtomic } from "../src/lib/files.ts";

test("a file that changed meanwhile is left alone", async (t) => {
	const folder = await fs.mkdtemp(path.join(os.tmpdir(), "music-player-"));
	t.after(() => fs.rm(folder, { recursive: true }));
	const file = path.join(folder, "Mix.m3u");

	assert.equal(await writeAtomic(file, "old"), true);
	assert.equal(await writeAtomic(file, "new", async () => false), false);
	assert.equal(await fs.readFile(file, "utf8"), "old");
	assert.deepEqual(await fs.readdir(folder), ["Mix.m3u"]);
});

test("a queue runs one action at a time, also after a failure", async () => {
	const queue = createQueue();
	const log: string[] = [];
	const action = (name: string) => async () => {
		log.push(`${name} starts`);
		await new Promise((resolve) => setTimeout(resolve, 5));
		log.push(`${name} ends`);
		if (name === "A") throw new Error("failed");
	};
	const results = await Promise.allSettled([
		queue(action("A")),
		queue(action("B")),
	]);
	assert.deepEqual(log, ["A starts", "A ends", "B starts", "B ends"]);
	assert.deepEqual(
		results.map((result) => result.status),
		["rejected", "fulfilled"],
	);
});
