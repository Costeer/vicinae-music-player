import { useCallback, useEffect, useState } from "react";
import {
	loadPlaylists,
	type Playlist,
	refreshPlaylists,
} from "../lib/playlists.ts";
import { showError } from "./feedback.ts";

/** Loads all playlists, then updates their icons and root search entries. */
export function usePlaylists() {
	const [playlists, setPlaylists] = useState<Playlist[]>([]);
	const [isLoading, setIsLoading] = useState(true);

	const reload = useCallback(async () => {
		try {
			const loaded = await loadPlaylists();
			// Keep the old icons until the new ones are ready, so nothing flickers.
			setPlaylists((previous) =>
				loaded.map((playlist) => ({
					...playlist,
					icon: previous.find((old) => old.path === playlist.path)?.icon,
				})),
			);
			setPlaylists(await refreshPlaylists());
		} catch (error) {
			await showError("Could not load playlists", error);
		} finally {
			setIsLoading(false);
		}
	}, []);

	useEffect(() => {
		reload();
	}, [reload]);

	return { playlists, isLoading, reload };
}
