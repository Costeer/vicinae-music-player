import { Action, ActionPanel, Icon, List } from "@vicinae/api";
import { useCallback, useEffect, useState } from "react";
import {
	addTracks,
	loadPlaylist,
	type Playlist,
	removeTrack,
} from "../lib/playlists.ts";
import { plural } from "../lib/text.ts";
import type { Track } from "../lib/tracks.ts";
import { attempt, showError } from "./feedback.ts";
import { TrackItem } from "./track-item.tsx";
import { useCovers, useLibrary } from "./use-library.ts";

interface Props {
	path: string;
	onChange: () => void;
}

/** Adds tracks from the library to a playlist, and removes them again. */
export function TrackPicker({ path, onChange }: Props) {
	const { visible, matches, isLoading, setQuery } = useLibrary("title");
	const covers = useCovers(visible.map((track) => track.file));
	const [playlist, setPlaylist] = useState<Playlist>();

	const reload = useCallback(
		() =>
			loadPlaylist(path)
				.then(setPlaylist)
				.catch((error) => showError("Could not read the playlist", error)),
		[path],
	);
	useEffect(() => {
		reload();
	}, [reload]);

	const added = new Set(playlist?.tracks.map((track) => track.file));

	const toggle = (track: Track) =>
		attempt("Could not change the playlist", async () => {
			const index =
				playlist?.tracks.findIndex((item) => item.file === track.file) ?? -1;
			const existing = playlist?.tracks[index];
			if (existing) await removeTrack(path, index, existing.target);
			else await addTracks(path, [track]);
			await reload();
			onChange();
			return existing ? `Removed ${track.title}` : `Added ${track.title}`;
		});

	return (
		<List
			navigationTitle={`Add Tracks to ${playlist?.name ?? "Playlist"}`}
			searchBarPlaceholder="Search your library..."
			isLoading={isLoading || !playlist}
			filtering={false}
			onSearchTextChange={setQuery}
		>
			<List.EmptyView title="No tracks found" icon={Icon.Music} />
			{playlist && (
				<List.Section title={plural(matches.length, "Track")}>
					{visible.map((track) => {
						const isAdded = added.has(track.file);
						return (
							<TrackItem
								key={track.file}
								id={track.file}
								track={track}
								cover={covers[track.file]}
								accessories={isAdded ? [{ icon: Icon.CheckCircle }] : []}
								actions={
									<ActionPanel>
										<Action
											title={
												isAdded ? "Remove from Playlist" : "Add to Playlist"
											}
											icon={isAdded ? Icon.MinusCircle : Icon.PlusCircle}
											onAction={() => toggle(track)}
										/>
										{!isAdded && matches.length > 1 && (
											<Action
												title={`Add All ${matches.length} Results`}
												icon={Icon.PlusCircle}
												shortcut={{
													key: "return",
													modifiers: ["ctrl", "shift"],
												}}
												onAction={() =>
													attempt("Could not change the playlist", async () => {
														const missing = matches.filter(
															(match) => !added.has(match.file),
														);
														await addTracks(path, missing);
														await reload();
														onChange();
														return `Added ${missing.length} tracks`;
													})
												}
											/>
										)}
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
