import { useEffect, useMemo, useState } from "react";
import { trackStore } from "../lib/playlists.ts";
import { getPreferences } from "../lib/preferences.ts";
import { matchesSearch } from "../lib/text.ts";
import type { Track } from "../lib/tracks.ts";
import { showError } from "./feedback.ts";

/** Large libraries would make the list slow, so only the first matches are shown. */
const MAX_RESULTS = 100;

export type SortOrder = "title" | "artist" | "album" | "modified";

const compareText = (a = "", b = "") =>
	a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

const comparators: Record<SortOrder, (a: Track, b: Track) => number> = {
	title: (a, b) => compareText(a.title, b.title),
	artist: (a, b) =>
		compareText(a.artist, b.artist) || compareText(a.title, b.title),
	album: (a, b) => compareText(a.album, b.album) || compareText(a.file, b.file),
	modified: (a, b) => b.modified - a.modified,
};

/** Loads and searches the library. */
export function useLibrary(sortOrder: SortOrder) {
	const [tracks, setTracks] = useState<Track[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [query, setQuery] = useState("");

	useEffect(() => {
		trackStore
			.library(getPreferences().musicFolder)
			.then(setTracks)
			.catch((error) => showError("Could not read the music folder", error))
			.finally(() => setIsLoading(false));
	}, []);

	const matches = useMemo(
		() =>
			tracks
				.filter((track) =>
					matchesSearch(
						`${track.title} ${track.artist ?? ""} ${track.album ?? ""} ${track.file}`,
						query,
					),
				)
				.sort(comparators[sortOrder]),
		[tracks, query, sortOrder],
	);

	return {
		matches,
		visible: matches.slice(0, MAX_RESULTS),
		isLoading,
		setQuery,
	};
}

/** Loads the covers of the given tracks, one after the other. */
export function useCovers(files: string[]): Record<string, string | undefined> {
	const [covers, setCovers] = useState<Record<string, string | undefined>>({});
	const key = files.join("\n");

	// `key` stands for `files`.
	useEffect(() => {
		let cancelled = false;
		const load = async () => {
			let batch: Record<string, string | undefined> = {};
			let lastUpdate = Date.now();
			const publish = () => {
				const loaded = batch;
				batch = {};
				lastUpdate = Date.now();
				setCovers((known) => ({ ...known, ...loaded }));
			};
			for (const file of files) {
				if (cancelled) return;
				batch[file] = await trackStore.cover(file);
				// Let key presses through, because decoding blocks this thread.
				await new Promise(setImmediate);
				if (Date.now() - lastUpdate > 250) publish();
			}
			if (!cancelled) publish();
			await trackStore.save();
		};
		load().catch(() => undefined); // Covers are decoration.
		return () => {
			cancelled = true;
		};
	}, [key]);

	return covers;
}
