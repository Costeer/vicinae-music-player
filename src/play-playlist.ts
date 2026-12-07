import type { LaunchProps } from "@vicinae/api";
import { playPlaylist, runWithHud } from "./lib/playback.ts";
import { loadPlaylists } from "./lib/playlists.ts";
import { findByName } from "./lib/text.ts";

type Arguments = { playlist: string; order?: string };

export default function command(props: LaunchProps<{ arguments: Arguments }>) {
	return runWithHud(async () => {
		const { playlist: query, order } = props.arguments;
		const playlist = findByName(await loadPlaylists(), query);
		if (!playlist) throw new Error(`There is no playlist called "${query}".`);
		const shuffled = await playPlaylist(playlist, {
			shuffle:
				order === "shuffle" ? true : order === "in-order" ? false : undefined,
		});
		return `${shuffled ? "Shuffling" : "Playing"} ${playlist.name}`;
	});
}
