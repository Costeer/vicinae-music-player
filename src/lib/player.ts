import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { Repeat } from "./preferences.ts";

/**
 * Playback runs in one background mpv process, controlled over its JSON socket.
 * It keeps playing after the Vicinae window closes and quits when the queue ends.
 */
const SOCKET = path.join(
	process.env.XDG_RUNTIME_DIR || os.tmpdir(),
	"vicinae-music-player.sock",
);

export interface PlayerConfig {
	mpvPath: string;
	/** In percent. */
	volume: number;
	/** Folder for the queue file that mpv loads. */
	supportPath: string;
}

export interface PlayOptions {
	/** Index of the first track to play. */
	start?: number;
	repeat: Repeat;
	/** Name shown as the source of the queue, such as the playlist name. */
	source: string;
}

export interface PlayerStatus {
	queue: string[];
	position: number;
	paused: boolean;
	time: number;
	duration: number;
	volume: number;
	title: string;
	repeat: Repeat;
	source: string;
}

type Reply = { request_id?: number; error?: string; data?: unknown };

class MpvConnection {
	private nextId = 1;
	private buffer = "";
	private pending = new Map<number, (reply: Reply) => void>();

	private constructor(private socket: net.Socket) {
		socket.setEncoding("utf8");
		socket.on("data", (chunk: string) => {
			const lines = (this.buffer + chunk).split("\n");
			this.buffer = lines.pop() ?? "";
			for (const line of lines) {
				const reply = JSON.parse(line) as Reply;
				if (reply.request_id) this.settle(reply.request_id, reply);
			}
		});
		const fail = () => {
			for (const id of [...this.pending.keys()])
				this.settle(id, { error: "connection closed" });
		};
		socket.on("error", fail);
		socket.on("close", fail);
	}

	static open(): Promise<MpvConnection | undefined> {
		return new Promise((resolve) => {
			const socket = net.connect(SOCKET);
			socket.once("connect", () => resolve(new MpvConnection(socket)));
			socket.once("error", () => resolve(undefined));
		});
	}

	private settle(id: number, reply: Reply) {
		this.pending.get(id)?.(reply);
		this.pending.delete(id);
	}

	async run(...command: unknown[]): Promise<unknown> {
		const id = this.nextId++;
		const reply = await new Promise<Reply>((resolve) => {
			this.pending.set(id, resolve);
			this.socket.write(`${JSON.stringify({ command, request_id: id })}\n`);
		});
		if (reply.error !== "success")
			throw new Error(`mpv: ${command[0]} failed (${reply.error})`);
		return reply.data;
	}

	/** Reads a property, or returns undefined if mpv does not have it right now. */
	get(property: string): Promise<unknown> {
		return this.run("get_property", property).catch(() => undefined);
	}

	close() {
		this.socket.destroy();
	}
}

/** Runs `action` against the running player. Returns undefined if nothing is playing. */
async function withPlayer<T>(
	action: (mpv: MpvConnection) => Promise<T>,
): Promise<T | undefined> {
	const mpv = await MpvConnection.open();
	if (!mpv) return undefined;
	try {
		return await action(mpv);
	} finally {
		mpv.close();
	}
}

const loopPlaylist = (repeat: Repeat) => (repeat === "queue" ? "inf" : "no");
const loopFile = (repeat: Repeat) => (repeat === "track" ? "inf" : "no");

async function setRepeatOn(mpv: MpvConnection, repeat: Repeat) {
	await mpv.run("set_property", "loop-playlist", loopPlaylist(repeat));
	await mpv.run("set_property", "loop-file", loopFile(repeat));
}

/** mpv 0.36 and newer; the source name is only decoration on older versions. */
async function setSource(mpv: MpvConnection, source: string) {
	await mpv
		.run("set_property", "user-data/vicinae-source", source)
		.catch(() => undefined);
}

/**
 * Applies the volume setting once, so that playing something else keeps a volume
 * picked in Now Playing. mpv before 0.36 cannot remember this and always applies it.
 */
async function applyVolume(mpv: MpvConnection, volume: number) {
	if ((await mpv.get("user-data/vicinae-volume")) === volume) return;
	await mpv.run("set_property", "volume", volume);
	await mpv
		.run("set_property", "user-data/vicinae-volume", volume)
		.catch(() => undefined);
}

async function start(
	config: PlayerConfig,
	queueFile: string,
	options: PlayOptions,
): Promise<void> {
	const child = spawn(
		config.mpvPath,
		[
			"--no-terminal",
			"--vid=no",
			"--audio-display=no",
			"--force-window=no",
			"--idle=no",
			"--keep-open=no",
			"--shuffle=no",
			"--pause=no",
			"--resume-playback=no",
			"--save-position-on-quit=no",
			`--volume=${config.volume}`,
			`--loop-playlist=${loopPlaylist(options.repeat)}`,
			`--loop-file=${loopFile(options.repeat)}`,
			`--input-ipc-server=${SOCKET}`,
			`--playlist-start=${options.start ?? 0}`,
			`--playlist=${queueFile}`,
		],
		{ detached: true, stdio: "ignore" },
	);

	let failure: Error | undefined;
	child.once("error", (error: NodeJS.ErrnoException) => {
		failure =
			error.code === "ENOENT"
				? new Error(
						`Could not find "${config.mpvPath}". Install mpv to play music.`,
					)
				: error;
	});
	child.once("exit", (code) => {
		failure ??= new Error(`mpv exited right away (code ${code}).`);
	});
	child.unref();

	for (let waited = 0; waited < 5000 && !failure; waited += 50) {
		const connected = await withPlayer(async (mpv) => {
			await setSource(mpv, options.source);
			await applyVolume(mpv, config.volume);
			return true;
		}).catch(() => false);
		if (connected) return;
		await sleep(50);
	}
	throw failure ?? new Error("mpv did not start.");
}

/** Keeps two commands from starting a player each; only one could be controlled. */
async function oneAtATime<T>(action: () => Promise<T>): Promise<T> {
	const lock = `${SOCKET}.lock`;
	for (;;) {
		try {
			await fs.mkdir(lock);
			break;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
		}
		const info = await fs.stat(lock).catch(() => undefined);
		// Left behind by a command that was killed.
		if (info && Date.now() - info.mtimeMs > 10_000)
			await fs.rmdir(lock).catch(() => undefined);
		await sleep(50);
	}
	try {
		return await action();
	} finally {
		await fs.rmdir(lock).catch(() => undefined);
	}
}

/** Replaces the queue and starts playing. */
export function play(
	config: PlayerConfig,
	tracks: string[],
	options: PlayOptions,
): Promise<void> {
	return oneAtATime(() => replaceQueue(config, tracks, options));
}

async function replaceQueue(
	config: PlayerConfig,
	tracks: string[],
	options: PlayOptions,
): Promise<void> {
	if (tracks.length === 0) throw new Error("There are no tracks to play.");

	const queueFile = path.join(config.supportPath, "queue.m3u8");
	await fs.mkdir(config.supportPath, { recursive: true });
	await fs.writeFile(queueFile, `#EXTM3U\n${tracks.join("\n")}\n`);

	const replaced = await withPlayer(async (mpv) => {
		// Paused while loading, so the first track is not heard before seeking to `start`.
		await mpv.run("set_property", "pause", true);
		await mpv.run("loadlist", queueFile, "replace");
		if (options.start) await mpv.run("playlist-play-index", options.start);
		await setRepeatOn(mpv, options.repeat);
		await setSource(mpv, options.source);
		await applyVolume(mpv, config.volume);
		await mpv.run("set_property", "pause", false);
		return true;
	}).catch(() => false);

	// Not running, or it quit at the end of the queue in this very moment.
	if (!replaced) await start(config, queueFile, options);
}

/** Adds tracks to the queue, either right after the current track or at the end. */
export async function enqueue(
	config: PlayerConfig,
	tracks: string[],
	where: "next" | "end",
	options: PlayOptions,
): Promise<void> {
	const added = await withPlayer(async (mpv) => {
		const position = Number((await mpv.get("playlist-pos")) ?? -1);
		let target = position + 1;
		for (const track of tracks) {
			await mpv.run("loadfile", track, "append");
			if (where === "next") {
				const count = Number(await mpv.get("playlist-count"));
				await mpv.run("playlist-move", count - 1, target++);
			}
		}
		return true;
	});
	if (!added) await play(config, tracks, options);
}

export async function getStatus(): Promise<PlayerStatus | undefined> {
	return withPlayer(async (mpv) => {
		const [queue, position, paused, time, duration, volume, title, list, file] =
			await Promise.all(
				[
					"playlist",
					"playlist-pos",
					"pause",
					"time-pos",
					"duration",
					"volume",
					"media-title",
					"loop-playlist",
					"loop-file",
				].map((property) => mpv.get(property)),
			);
		const source = await mpv.get("user-data/vicinae-source");
		if (!Array.isArray(queue)) return undefined;
		return {
			queue: (queue as { filename: string }[]).map((item) => item.filename),
			position: Number(position ?? -1),
			paused: paused === true,
			time: Number(time ?? 0),
			duration: Number(duration ?? 0),
			volume: Math.round(Number(volume ?? 100)),
			title: String(title ?? ""),
			repeat:
				file === "inf" || file === true
					? "track"
					: list === "inf" || list === true
						? "queue"
						: "off",
			source: typeof source === "string" ? source : "",
		} satisfies PlayerStatus;
	});
}

async function control(...command: unknown[]): Promise<boolean> {
	const done = await withPlayer(async (mpv) => {
		await mpv.run(...command);
		return true;
	});
	return done ?? false;
}

// Each of these returns false if nothing is playing.

export const stop = () => control("quit").catch(() => true);

export const next = () => control("playlist-next", "force").catch(() => true);

/** Restarts the track like other players do, unless it only just started. */
export async function previous(): Promise<boolean> {
	const done = await withPlayer(async (mpv) => {
		const time = Number((await mpv.get("time-pos")) ?? 0);
		const position = Number((await mpv.get("playlist-pos")) ?? 0);
		if (time > 3 || position <= 0) await mpv.run("seek", 0, "absolute");
		else await mpv.run("playlist-prev");
		return true;
	});
	return done ?? false;
}

/** Returns the new paused state, or undefined if nothing is playing. */
export const togglePause = () =>
	withPlayer(async (mpv) => {
		const paused = !(await mpv.get("pause"));
		await mpv.run("set_property", "pause", paused);
		return paused;
	});

export const seek = (seconds: number) => control("seek", seconds, "relative");

export const changeVolume = (amount: number) =>
	withPlayer(async (mpv) => {
		const volume = Number((await mpv.get("volume")) ?? 100) + amount;
		await mpv.run("set_property", "volume", Math.min(100, Math.max(0, volume)));
	});

export const setRepeat = (repeat: Repeat) =>
	withPlayer((mpv) => setRepeatOn(mpv, repeat));

export const playIndex = (index: number) =>
	withPlayer(async (mpv) => {
		await mpv.run("playlist-play-index", index);
		await mpv.run("set_property", "pause", false);
	});

export const removeIndex = (index: number) => control("playlist-remove", index);

/** Shuffles the tracks after the current one. */
export const shuffleUpcoming = () =>
	withPlayer(async (mpv) => {
		const count = Number(await mpv.get("playlist-count"));
		const first = Number((await mpv.get("playlist-pos")) ?? -1) + 1;
		for (let i = count - 1; i > first; i--) {
			const j = first + Math.floor(Math.random() * (i - first + 1));
			if (j !== i) await mpv.run("playlist-move", j, i + 1);
		}
	});
