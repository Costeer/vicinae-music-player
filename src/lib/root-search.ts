import fs from "node:fs/promises";
import path from "node:path";
import { environment } from "@vicinae/api";
import { desktopEntry } from "./desktop-entry.ts";
import { exists, writeAtomic } from "./files.ts";
import type { Playlist } from "./playlists.ts";
import { dataHome, getPreferences } from "./preferences.ts";

/**
 * Vicinae extensions cannot add their own items to root search. Vicinae does
 * list apps there, so each playlist gets a .desktop file that plays it.
 */
const APPLICATIONS = path.join(dataHome, "applications");
const PREFIX = "vicinae-music-player-";

/** Writes one app entry per playlist and removes the entries of all others. */
export async function syncRootSearch(playlists: Playlist[]): Promise<void> {
	// The folder name is the extension's id, which depends on how it was installed.
	const extensionId = path.basename(environment.supportPath);
	const provider = `@${environment.ownerOrAuthorName}/${extensionId}`;
	const { shuffle } = getPreferences();

	const wanted = new Map(
		playlists.map((playlist) => [
			`${PREFIX}${playlist.id}.desktop`,
			desktopEntry({
				id: playlist.id,
				name: playlist.name,
				icon: playlist.icon ?? "",
				shuffle: playlist.options.shuffle ?? shuffle,
				provider,
			}),
		]),
	);

	for (const [name, content] of wanted) {
		const file = path.join(APPLICATIONS, name);
		const current = await fs.readFile(file, "utf8").catch(() => undefined);
		if (current !== content) await writeAtomic(file, content);
	}
	if (!(await exists(APPLICATIONS))) return;
	for (const name of await fs.readdir(APPLICATIONS)) {
		if (
			name.startsWith(PREFIX) &&
			name.endsWith(".desktop") &&
			!wanted.has(name)
		)
			await fs.rm(path.join(APPLICATIONS, name), { force: true });
	}
}
