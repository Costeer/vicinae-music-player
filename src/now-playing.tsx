import path from "node:path";
import { Action, ActionPanel, Icon, List } from "@vicinae/api";
import { useCallback, useEffect, useState } from "react";
import * as player from "./lib/player.ts";
import { trackStore } from "./lib/playlists.ts";
import type { Repeat } from "./lib/preferences.ts";
import { formatTime } from "./lib/text.ts";
import type { Track } from "./lib/tracks.ts";
import { attempt } from "./views/feedback.ts";
import { TrackItem } from "./views/track-item.tsx";
import { useCovers } from "./views/use-library.ts";

/** A queue can hold the whole library, so only the tracks around the current one are listed. */
const UPCOMING = 50;
const REPEAT: Record<Repeat, { next: Repeat; title: string }> = {
	off: { next: "queue", title: "Repeat Queue" },
	queue: { next: "track", title: "Repeat Track" },
	track: { next: "off", title: "Turn Off Repeat" },
};

function usePlayer() {
	const [status, setStatus] = useState<player.PlayerStatus>();
	const [isLoading, setIsLoading] = useState(true);

	const refresh = useCallback(async () => {
		// Treat a player that quits while being asked as stopped.
		setStatus(await player.getStatus().catch(() => undefined));
		setIsLoading(false);
	}, []);

	useEffect(() => {
		refresh();
		const timer = setInterval(refresh, 1000);
		return () => clearInterval(timer);
	}, [refresh]);

	return { status, isLoading, refresh };
}

function useTags(files: string[]): Map<string, Track> {
	const [tags, setTags] = useState<Map<string, Track>>(new Map());
	const key = files.join("\n");
	// `key` stands for `files`.
	useEffect(() => {
		trackStore
			.readAll(files)
			.then((tracks) =>
				setTags(new Map(tracks.map((track) => [track.file, track]))),
			)
			.catch(() => undefined); // File names are shown instead.
	}, [key]);
	return tags;
}

export default function NowPlaying() {
	const { status, isLoading, refresh } = usePlayer();
	const position = status?.position ?? 0;
	const listed = status?.queue.slice(position, position + 1 + UPCOMING) ?? [];
	const tags = useTags(listed);
	const covers = useCovers(listed);

	const run = (action: () => Promise<unknown>) =>
		attempt("Could not control the player", async () => {
			await action();
			await refresh();
		});

	if (!status) {
		return (
			<List navigationTitle="Now Playing" isLoading={isLoading}>
				<List.EmptyView
					title="Nothing is playing"
					description="Start a playlist or a track from your library."
					icon={Icon.Music}
				/>
			</List>
		);
	}

	const describe = (file: string): Track =>
		tags.get(file) ?? { file, title: path.parse(file).name, modified: 0 };

	const controls = (
		<>
			<ActionPanel.Section title="Playback">
				<Action
					title="Next Track"
					icon={Icon.Forward}
					shortcut={{ key: "arrowRight", modifiers: ["ctrl"] }}
					onAction={() => run(player.next)}
				/>
				<Action
					title="Previous Track"
					icon={Icon.Rewind}
					shortcut={{ key: "arrowLeft", modifiers: ["ctrl"] }}
					onAction={() => run(player.previous)}
				/>
				<Action
					title="Skip 10 Seconds Forward"
					icon={Icon.ArrowRight}
					shortcut={{ key: "arrowRight", modifiers: ["ctrl", "shift"] }}
					onAction={() => run(() => player.seek(10))}
				/>
				<Action
					title="Skip 10 Seconds Back"
					icon={Icon.ArrowLeft}
					shortcut={{ key: "arrowLeft", modifiers: ["ctrl", "shift"] }}
					onAction={() => run(() => player.seek(-10))}
				/>
				<Action
					title="Volume Up"
					icon={Icon.SpeakerUp}
					shortcut={{ key: "+", modifiers: ["ctrl"] }}
					onAction={() => run(() => player.changeVolume(5))}
				/>
				<Action
					title="Volume Down"
					icon={Icon.SpeakerDown}
					shortcut={{ key: "-", modifiers: ["ctrl"] }}
					onAction={() => run(() => player.changeVolume(-5))}
				/>
			</ActionPanel.Section>
			<ActionPanel.Section title="Queue">
				<Action
					title="Shuffle Upcoming Tracks"
					icon={Icon.Shuffle}
					shortcut={{ key: "s", modifiers: ["ctrl"] }}
					onAction={() => run(player.shuffleUpcoming)}
				/>
				<Action
					title={REPEAT[status.repeat].title}
					icon={Icon.Repeat}
					shortcut={{ key: "r", modifiers: ["ctrl"] }}
					onAction={() =>
						run(() => player.setRepeat(REPEAT[status.repeat].next))
					}
				/>
				<Action
					title="Stop"
					icon={Icon.Stop}
					style={Action.Style.Destructive}
					onAction={() => run(player.stop)}
				/>
			</ActionPanel.Section>
		</>
	);

	const [current, ...upcoming] = listed;

	return (
		<List
			navigationTitle={status.source || "Now Playing"}
			searchBarPlaceholder="Search the queue..."
		>
			{current && (
				<List.Section title={status.paused ? "Paused" : "Now Playing"}>
					<TrackItem
						key={`current-${position}-${current}`}
						id="current"
						track={{
							...describe(current),
							// Streams only have a title once they play.
							title: tags.get(current)?.title ?? status.title,
							duration: undefined,
						}}
						cover={covers[current]}
						accessories={[
							...(status.repeat === "off" ? [] : [{ icon: Icon.Repeat }]),
							...(status.volume === 100 ? [] : [{ text: `${status.volume}%` }]),
							{
								text: `${formatTime(status.time)} / ${formatTime(status.duration)}`,
							},
						]}
						actions={
							<ActionPanel>
								<Action
									title={status.paused ? "Resume" : "Pause"}
									icon={status.paused ? Icon.Play : Icon.Pause}
									onAction={() => run(player.togglePause)}
								/>
								{controls}
							</ActionPanel>
						}
					/>
				</List.Section>
			)}
			<List.Section title={`Up Next (${status.queue.length - position - 1})`}>
				{upcoming.map((file, offset) => {
					const index = position + 1 + offset;
					const id = `${index}-${file}`;
					return (
						<TrackItem
							key={id}
							id={id}
							track={describe(file)}
							cover={covers[file]}
							actions={
								<ActionPanel>
									<ActionPanel.Section>
										<Action
											title="Play Now"
											icon={Icon.Play}
											onAction={() => run(() => player.playIndex(index))}
										/>
										<Action
											title={status.paused ? "Resume" : "Pause"}
											icon={status.paused ? Icon.Play : Icon.Pause}
											shortcut={{ key: "return", modifiers: ["shift"] }}
											onAction={() => run(player.togglePause)}
										/>
										<Action
											title="Remove from Queue"
											icon={Icon.MinusCircle}
											shortcut="remove"
											onAction={() => run(() => player.removeIndex(index))}
										/>
									</ActionPanel.Section>
									{controls}
								</ActionPanel>
							}
						/>
					);
				})}
			</List.Section>
		</List>
	);
}
