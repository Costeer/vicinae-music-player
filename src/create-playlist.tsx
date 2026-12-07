import { useState } from "react";
import { refreshPlaylists } from "./lib/playlists.ts";
import { PlaylistForm } from "./views/playlist-form.tsx";
import { TrackPicker } from "./views/track-picker.tsx";

export default function CreatePlaylist() {
	const [path, setPath] = useState<string>();
	if (path) return <TrackPicker path={path} onChange={refreshPlaylists} />;
	return (
		<PlaylistForm
			onSaved={async (saved) => {
				setPath(saved);
				await refreshPlaylists();
			}}
		/>
	);
}
