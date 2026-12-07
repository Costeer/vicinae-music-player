import { Icon, type LaunchProps, List } from "@vicinae/api";
import { useEffect, useState } from "react";
import { loadPlaylists, type Playlist } from "./lib/playlists.ts";
import { findByName } from "./lib/text.ts";
import { showError } from "./views/feedback.ts";
import { PlaylistTracks } from "./views/playlist-tracks.tsx";

export default function EditPlaylist(
	props: LaunchProps<{ arguments: { playlist: string } }>,
) {
	const query = props.arguments.playlist;
	const [playlist, setPlaylist] = useState<Playlist>();
	const [isLoading, setIsLoading] = useState(true);

	useEffect(() => {
		loadPlaylists()
			.then((playlists) => setPlaylist(findByName(playlists, query)))
			.catch((error) => showError("Could not load playlists", error))
			.finally(() => setIsLoading(false));
	}, [query]);

	if (playlist) return <PlaylistTracks path={playlist.path} />;
	return (
		<List isLoading={isLoading}>
			<List.EmptyView
				title={isLoading ? "Loading..." : `No playlist called "${query}"`}
				icon={Icon.Music}
			/>
		</List>
	);
}
