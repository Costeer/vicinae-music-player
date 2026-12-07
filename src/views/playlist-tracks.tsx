import path from "node:path";
import {
	Action,
	ActionPanel,
	Color,
	Icon,
	List,
	showToast,
	useNavigation,
} from "@vicinae/api";
import { useCallback, useEffect, useMemo, useState } from "react";
import { playPlaylist, queueTracks } from "../lib/playback.ts";
import {
	describePlaylist,
	loadPlaylist,
	moveTrack,
	type Playlist,
	refreshPlaylists,
	removeTrack,
	trackStore,
} from "../lib/playlists.ts";
import type { Track } from "../lib/tracks.ts";
import { attempt, showError } from "./feedback.ts";
import { PlaylistForm } from "./playlist-form.tsx";
import { TrackItem } from "./track-item.tsx";
import { TrackPicker } from "./track-picker.tsx";
import { useCovers } from "./use-library.ts";

interface Props {
	path: string;
	/** Called after the playlist was changed and its icon was updated. */
	onChange?: () => void;
}

/** The tracks of a playlist, with everything needed to edit it. */
export function PlaylistTracks({ path: initialPath, onChange }: Props) {
	const { pop } = useNavigation();
	const [playlistPath, setPlaylistPath] = useState(initialPath);
	const [playlist, setPlaylist] = useState<Playlist>();
	/** Index of the track that is being moved. */
	const [moving, setMoving] = useState<number>();
	const [tags, setTags] = useState<Map<string, Track>>(new Map());

	const load = useCallback(async () => {
		try {
			const loaded = await loadPlaylist(playlistPath);
			const tracks = await trackStore.readAll(
				loaded.tracks.map((track) => track.file),
			);
			await trackStore.save();
			setTags(new Map(tracks.map((track) => [track.file, track])));
			setPlaylist(loaded);
			setMoving(undefined);
		} catch (error) {
			await showError("Could not read the playlist", error);
		}
	}, [playlistPath]);

	useEffect(() => {
		load();
	}, [load]);

	const changed = useCallback(async () => {
		await load();
		await refreshPlaylists();
		onChange?.();
	}, [load, onChange]);

	const files = useMemo(
		() => playlist?.tracks.map((track) => track.file) ?? [],
		[playlist],
	);
	const covers = useCovers(files);

	const edit = (action: () => Promise<void>) =>
		attempt("Could not change the playlist", async () => {
			try {
				await action();
			} finally {
				await changed();
			}
		});

	const playlistActions = playlist && (
		<ActionPanel.Section title="Playlist">
			<Action.Push
				title="Add Tracks"
				icon={Icon.PlusCircle}
				shortcut="new"
				target={<TrackPicker path={playlistPath} onChange={changed} />}
			/>
			<Action.Push
				title="Playlist Settings"
				icon={Icon.Cog}
				shortcut="edit"
				target={
					<PlaylistForm
						playlist={playlist}
						onSaved={async (saved) => {
							pop();
							setPlaylistPath(saved);
							await refreshPlaylists();
							if (saved === playlistPath) await load();
							onChange?.();
						}}
					/>
				}
			/>
			<Action.ShowInFinder title="Show Playlist File" path={playlistPath} />
		</ActionPanel.Section>
	);

	const tracks = files.map(
		(file) =>
			tags.get(file) ?? { file, title: path.parse(file).name, modified: 0 },
	);
	const seen = new Map<string, number>();

	return (
		<List
			isLoading={!playlist}
			navigationTitle={playlist?.name ?? path.parse(playlistPath).name}
			searchBarPlaceholder="Search this playlist..."
			actions={<ActionPanel>{playlistActions}</ActionPanel>}
		>
			<List.EmptyView
				title="This playlist is empty"
				description="Press Enter to add tracks."
				icon={Icon.Music}
				actions={<ActionPanel>{playlistActions}</ActionPanel>}
			/>
			{playlist && playlist.tracks.length > 0 && (
				<List.Section
					// Vicinae shows reordered items in the wrong place, so draw them again.
					key={files.join("\n")}
					title={`${playlist.name}, ${describePlaylist(playlist)}`}
				>
					{playlist.tracks.map(({ file, target, missing }, index) => {
						const count = seen.get(file) ?? 0;
						seen.set(file, count + 1);
						const id = `${file}#${count}`;
						const track = tracks[index];
						return (
							<TrackItem
								key={id}
								id={id}
								track={track}
								cover={covers[file]}
								accessories={[
									...(missing
										? [{ tag: { value: "Missing", color: Color.Red } }]
										: []),
									...(index === moving
										? [{ tag: { value: "Moving", color: Color.Blue } }]
										: []),
								]}
								actions={
									<ActionPanel>
										{moving !== undefined && (
											<ActionPanel.Section title="Move">
												<Action
													title={`Move ${tracks[moving].title} Here`}
													icon={Icon.ArrowRight}
													onAction={() => {
														setMoving(undefined);
														edit(() =>
															moveTrack(
																playlistPath,
																moving,
																playlist.tracks[moving].target,
																index,
															),
														);
													}}
												/>
												<Action
													title="Cancel Move"
													icon={Icon.XMarkCircle}
													onAction={() => setMoving(undefined)}
												/>
											</ActionPanel.Section>
										)}
										{!missing && (
											<ActionPanel.Section>
												<Action
													title="Play from Here"
													icon={Icon.Play}
													onAction={() =>
														attempt("Could not play", async () => {
															await playPlaylist(playlist, {
																startIndex: index,
															});
															return `Playing ${track.title}`;
														})
													}
												/>
												<Action
													title="Play Next"
													icon={Icon.Forward}
													onAction={() =>
														attempt("Could not add to the queue", async () => {
															await queueTracks([file], "next");
															return `${track.title} plays next`;
														})
													}
												/>
											</ActionPanel.Section>
										)}
										<ActionPanel.Section title="Edit">
											<Action
												title="Move Track"
												icon={Icon.Switch}
												shortcut={{ key: "m", modifiers: ["ctrl"] }}
												onAction={() => {
													setMoving(index);
													showToast({
														title: "Select the new position and press Enter",
													});
												}}
											/>
											<Action
												title="Remove from Playlist"
												icon={Icon.MinusCircle}
												style={Action.Style.Destructive}
												shortcut="remove"
												onAction={() => {
													setMoving(undefined);
													edit(() => removeTrack(playlistPath, index, target));
												}}
											/>
										</ActionPanel.Section>
										{playlistActions}
									</ActionPanel>
								}
							/>
						);
					})}
				</List.Section>
			)}
		</List>
	);
}
