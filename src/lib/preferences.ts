import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { getPreferenceValues } from "@vicinae/api";
import type { IconStyle } from "./icon.ts";

export type Repeat = "off" | "queue" | "track";

export interface Preferences {
	musicFolder: string;
	playlistFolder: string;
	shuffle: boolean;
	repeat: Repeat;
	/** In percent. */
	volume: number;
	iconStyle: IconStyle;
	rootSearch: boolean;
	mpvPath: string;
}

export const dataHome =
	process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local/share");

function defaultMusicFolder(): string {
	const configHome =
		process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
	try {
		const dirs = readFileSync(path.join(configHome, "user-dirs.dirs"), "utf8");
		const folder = /^XDG_MUSIC_DIR="(.+)"$/m.exec(dirs)?.[1];
		if (folder) return folder.replace("$HOME", os.homedir());
	} catch {
		// No user-dirs.dirs file.
	}
	return path.join(os.homedir(), "Music");
}

/** The directory picker returns a path, a list of paths, or nothing. */
function folder(value: unknown, fallback: string): string {
	const first = Array.isArray(value) ? value[0] : value;
	if (typeof first !== "string" || !first.trim()) return fallback;
	return path.resolve(first.trim().replace(/^~(?=\/|$)/, os.homedir()));
}

export function getPreferences(): Preferences {
	const raw = getPreferenceValues<Record<string, unknown>>();
	const musicFolder = folder(raw.musicFolder, defaultMusicFolder());
	return {
		musicFolder,
		playlistFolder: folder(raw.playlistFolder, musicFolder),
		shuffle: raw.shuffle === true,
		repeat: (raw.repeat as Repeat) || "off",
		volume: Number(raw.volume) || 100,
		iconStyle: (raw.iconStyle as IconStyle) || "mosaic",
		rootSearch: raw.rootSearch !== false,
		mpvPath: String(raw.mpvPath || "mpv").replace(/^~(?=\/)/, os.homedir()),
	};
}
