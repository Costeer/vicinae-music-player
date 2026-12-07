import {
	Action,
	ActionPanel,
	Alert,
	closeMainWindow,
	confirmAlert,
	Icon,
	List,
	openExtensionPreferences,
	useNavigation,
} from "@vicinae/api";
import { playPlaylist, queueTracks } from "./lib/playback.ts";
import {
	deletePlaylist,
	describePlaylist,
	type Playlist,
} from "./lib/playlists.ts";
import { getPreferences } from "./lib/preferences.ts";
import { plural } from "./lib/text.ts";
import { attempt } from "./views/feedback.ts";
import { PlaylistForm } from "./views/playlist-form.tsx";
import { PlaylistTracks } from "./views/playlist-tracks.tsx";
import { TrackPicker } from "./views/track-picker.tsx";
import { usePlaylists } from "./views/use-playlists.ts";

export default function Playlists() {
	const { playlists, isLoading, reload } = usePlaylists();
	const { push, pop } = useNavigation();
	const preferences = getPreferences();

	const closeForm = () => {
		pop();
		return reload();
	};

	const play = (playlist: Playlist, shuffle?: boolean) =>
		attempt("Could not play", async () => {
			await playPlaylist(playlist, { shuffle });
			await closeMainWindow();
		});

	const remove = async (playlist: Playlist) => {
		const confirmed = await confirmAlert({
			title: `Delete ${playlist.name}?`,
			message: "The playlist file moves to the trash. Your music stays.",
			primaryAction: { title: "Delete", style: Alert.ActionStyle.Destructive },
		});
		if (!confirmed) return;
		await attempt("Could not delete the playlist", async () => {
			await deletePlaylist(playlist);
			await reload();
			return `Deleted ${playlist.name}`;
		});
	};

	const generalActions = (
		<ActionPanel.Section>
			<Action.Push
				title="Create Playlist"
				icon={Icon.PlusCircle}
				shortcut="new"
				target={
					<PlaylistForm
						onSaved={async (path) => {
							pop();
							push(<TrackPicker path={path} onChange={reload} />);
							await reload();
						}}
					/>
				}
			/>
			<Action
				title="Refresh"
				icon={Icon.ArrowClockwise}
				shortcut="refresh"
				onAction={reload}
			/>
			<Action
				title="Open Default Settings"
				icon={Icon.Cog}
				onAction={() => openExtensionPreferences()}
			/>
		</ActionPanel.Section>
	);

	return (
		<List isLoading={isLoading} searchBarPlaceholder="Search playlists...">
			<List.EmptyView
				title="No playlists found"
				description={`Press Enter to create one in ${preferences.playlistFolder}.`}
				icon={Icon.Music}
				actions={<ActionPanel>{generalActions}</ActionPanel>}
			/>
			{playlists.map((playlist) => {
				const shuffle = playlist.options.shuffle ?? preferences.shuffle;
				return (
					<List.Item
						key={playlist.path}
						id={playlist.path}
						title={playlist.name}
						subtitle={describePlaylist(playlist)}
						icon={playlist.icon ?? Icon.Music}
						accessories={
							shuffle ? [{ icon: Icon.Shuffle, tooltip: "Shuffled" }] : []
						}
						actions={
							<ActionPanel>
								<ActionPanel.Section>
									<Action
										title={shuffle ? "Shuffle Playlist" : "Play Playlist"}
										icon={shuffle ? Icon.Shuffle : Icon.Play}
										onAction={() => play(playlist)}
									/>
									<Action
										title={shuffle ? "Play in Order" : "Shuffle Playlist"}
										icon={shuffle ? Icon.Play : Icon.Shuffle}
										shortcut={{ key: "return", modifiers: ["shift"] }}
										onAction={() => play(playlist, !shuffle)}
									/>
									<Action
										title="Add to Queue"
										icon={Icon.PlusCircle}
										onAction={() =>
											attempt("Could not add to the queue", async () => {
												const files = playlist.tracks
													.filter((track) => !track.missing)
													.map((track) => track.file);
												await queueTracks(files, "end");
												return `Added ${plural(files.length, "track")} to the queue`;
											})
										}
									/>
								</ActionPanel.Section>
								<ActionPanel.Section title="Edit">
									<Action.Push
										title="Edit Tracks"
										icon={Icon.CheckList}
										shortcut="open"
										target={
											<PlaylistTracks path={playlist.path} onChange={reload} />
										}
									/>
									<Action.Push
										title="Playlist Settings"
										icon={Icon.Pencil}
										shortcut="edit"
										target={
											<PlaylistForm playlist={playlist} onSaved={closeForm} />
										}
									/>
									<Action
										title="Delete Playlist"
										icon={Icon.Trash}
										style={Action.Style.Destructive}
										shortcut="remove"
										onAction={() => remove(playlist)}
									/>
								</ActionPanel.Section>
								{generalActions}
							</ActionPanel>
						}
					/>
				);
			})}
		</List>
	);
}
