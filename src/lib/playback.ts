import { environment, showHUD } from "@vicinae/api";
import * as player from "./player.ts";
import type { Playlist } from "./playlists.ts";
import { getPreferences } from "./preferences.ts";
import { errorMessage, shuffled } from "./text.ts";

function config(): player.PlayerConfig {
	const { mpvPath, volume } = getPreferences();
	return {
		mpvPath,
		volume,
		supportPath: environment.supportPath,
	};
}

export interface StartOptions {
	/** Overrides the settings. */
	shuffle?: boolean;
	/** The track to start with. Shuffling keeps it first. */
	startIndex?: number;
}

/** Plays a list of tracks in the order given by the settings. Returns whether it was shuffled. */
async function playFiles(
	files: string[],
	source: string,
	settings: { shuffle: boolean; repeat: player.PlayOptions["repeat"] },
	startIndex?: number,
): Promise<boolean> {
	const { shuffle, repeat } = settings;
	if (!shuffle) {
		await player.play(config(), files, { start: startIndex, repeat, source });
	} else if (startIndex === undefined) {
		await player.play(config(), shuffled(files), { repeat, source });
	} else {
		const rest = files.filter((_, index) => index !== startIndex);
		await player.play(config(), [files[startIndex], ...shuffled(rest)], {
			repeat,
			source,
		});
	}
	return shuffle;
}

export async function playPlaylist(
	playlist: Playlist,
	options: StartOptions = {},
): Promise<boolean> {
	const preferences = getPreferences();
	const playable = playlist.tracks.filter((track) => !track.missing);
	if (playable.length === 0)
		throw new Error(
			playlist.tracks.length === 0
				? `"${playlist.name}" is empty.`
				: `All tracks in "${playlist.name}" are missing.`,
		);

	const startTrack =
		options.startIndex === undefined
			? undefined
			: playlist.tracks[options.startIndex];
	return playFiles(
		playable.map((track) => track.file),
		playlist.name,
		{
			shuffle:
				options.shuffle ?? playlist.options.shuffle ?? preferences.shuffle,
			repeat: playlist.options.repeat ?? preferences.repeat,
		},
		startTrack && playable.indexOf(startTrack),
	);
}

/** Plays tracks outside of a playlist, such as the library. */
export async function playTracks(
	files: string[],
	source: string,
	options: StartOptions = {},
): Promise<boolean> {
	const { shuffle, repeat } = getPreferences();
	return playFiles(
		files,
		source,
		{ shuffle: options.shuffle ?? shuffle, repeat },
		options.startIndex,
	);
}

export async function queueTracks(
	files: string[],
	where: "next" | "end",
): Promise<void> {
	const { repeat } = getPreferences();
	await player.enqueue(config(), files, where, { repeat, source: "Queue" });
}

/** Runs a command without a view, and shows its result in the HUD. */
export async function runWithHud(
	action: () => Promise<string | undefined>,
): Promise<void> {
	try {
		const message = await action();
		if (message) await showHUD(message);
	} catch (error) {
		await showHUD(errorMessage(error));
	}
}
