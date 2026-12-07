import { Action, ActionPanel, closeMainWindow, Icon, List } from "@vicinae/api";
import { useState } from "react";
import { playTracks, queueTracks } from "./lib/playback.ts";
import {
	addTracks,
	loadPlaylists,
	type Playlist,
	refreshPlaylists,
} from "./lib/playlists.ts";
import { getPreferences } from "./lib/preferences.ts";
import { plural } from "./lib/text.ts";
import type { Track } from "./lib/tracks.ts";
import { attempt, showError } from "./views/feedback.ts";
import { TrackItem } from "./views/track-item.tsx";
import { type SortOrder, useCovers, useLibrary } from "./views/use-library.ts";

export default function Library() {
	const [sortOrder, setSortOrder] = useState<SortOrder>("title");
	const { matches, visible, isLoading, setQuery } = useLibrary(sortOrder);
	const covers = useCovers(visible.map((track) => track.file));

	/** Plays the whole search result, starting with the given track. */
	const play = (track?: Track, shuffle?: boolean) =>
		attempt("Could not play", async () => {
			await playTracks(
				matches.map((match) => match.file),
				"Music Library",
				{ shuffle, startIndex: track && matches.indexOf(track) },
			);
			await closeMainWindow();
		});

	const queue = (track: Track, where: "next" | "end") =>
		attempt("Could not add to the queue", async () => {
			await queueTracks([track.file], where);
			return where === "next"
				? `${track.title} plays next`
				: `Added ${track.title} to the queue`;
		});

	return (
		<List
			isLoading={isLoading}
			filtering={false}
			onSearchTextChange={setQuery}
			searchBarPlaceholder="Search your library..."
			searchBarAccessory={
				<List.Dropdown
					tooltip="Sort by"
					storeValue
					onChange={(value) => setSortOrder(value as SortOrder)}
				>
					<List.Dropdown.Item title="Title" value="title" />
					<List.Dropdown.Item title="Artist" value="artist" />
					<List.Dropdown.Item title="Album" value="album" />
					<List.Dropdown.Item title="Recently Modified" value="modified" />
				</List.Dropdown>
			}
		>
			<List.EmptyView
				title="No tracks found"
				description={`Your music folder is ${getPreferences().musicFolder}.`}
				icon={Icon.Music}
			/>
			<List.Section
				// Vicinae shows reordered items in the wrong place, so draw them again.
				key={sortOrder}
				title={
					matches.length > visible.length
						? `First ${visible.length} of ${matches.length} Tracks`
						: plural(matches.length, "Track")
				}
			>
				{visible.map((track) => (
					<TrackItem
						key={track.file}
						id={track.file}
						track={track}
						cover={covers[track.file]}
						actions={
							<ActionPanel>
								<ActionPanel.Section>
									<Action
										title="Play"
										icon={Icon.Play}
										onAction={() => play(track)}
									/>
									<Action
										title="Play Next"
										icon={Icon.Forward}
										shortcut={{ key: "return", modifiers: ["shift"] }}
										onAction={() => queue(track, "next")}
									/>
									<Action
										title="Add to Queue"
										icon={Icon.PlusCircle}
										onAction={() => queue(track, "end")}
									/>
									<Action
										title={`Shuffle All ${matches.length} Tracks`}
										icon={Icon.Shuffle}
										onAction={() => play(undefined, true)}
									/>
								</ActionPanel.Section>
								<ActionPanel.Section>
									<AddToPlaylist track={track} />
									<Action.ShowInFinder path={track.file} />
								</ActionPanel.Section>
							</ActionPanel>
						}
					/>
				))}
			</List.Section>
		</List>
	);
}

function AddToPlaylist({ track }: { track: Track }) {
	const [playlists, setPlaylists] = useState<Playlist[]>([]);
	return (
		<ActionPanel.Submenu
			title="Add to Playlist"
			icon={Icon.CheckList}
			onOpen={() => {
				loadPlaylists()
					.then(setPlaylists)
					.catch((error) => showError("Could not load playlists", error));
			}}
		>
			{playlists.map((playlist) => (
				<Action
					key={playlist.path}
					title={playlist.name}
					icon={Icon.Music}
					onAction={() =>
						attempt("Could not change the playlist", async () => {
							await addTracks(playlist.path, [track]);
							await refreshPlaylists();
							return `Added to ${playlist.name}`;
						})
					}
				/>
			))}
		</ActionPanel.Submenu>
	);
}
