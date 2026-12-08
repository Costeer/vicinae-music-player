import {
	Action,
	ActionPanel,
	Icon,
	List,
	openExtensionPreferences,
	useNavigation,
} from "@vicinae/api";
import { ICON_STYLES } from "./lib/icon.ts";
import { getPreferences } from "./lib/preferences.ts";
import { PlaylistForm } from "./views/playlist-form.tsx";
import { PlaylistTracks } from "./views/playlist-tracks.tsx";
import { useIconStyles } from "./views/use-icon-style.ts";
import { usePlaylists } from "./views/use-playlists.ts";

const REPEAT = { off: "Off", queue: "Queue", track: "Track" };

export default function Settings() {
	const { playlists, isLoading, reload } = usePlaylists();
	const { pop } = useNavigation();
	const preferences = getPreferences();
	const { styles, choose } = useIconStyles();

	const closeForm = () => {
		pop();
		return reload();
	};

	const defaults = [
		{
			title: "Shuffle",
			value: preferences.shuffle ? "On" : "Off",
			icon: Icon.Shuffle,
		},
		{ title: "Repeat", value: REPEAT[preferences.repeat], icon: Icon.Repeat },
		{
			title: "Volume",
			value: `${preferences.volume}%`,
			icon: Icon.SpeakerHigh,
		},
		{
			title: "Playlists in Root Search",
			value: preferences.rootSearch ? "On" : "Off",
			icon: Icon.MagnifyingGlass,
		},
		{
			title: "Music Folder",
			value: preferences.musicFolder,
			icon: Icon.Folder,
		},
		{
			title: "Playlist Folder",
			value: preferences.playlistFolder,
			icon: Icon.Folder,
		},
		{ title: "mpv Command", value: preferences.mpvPath, icon: Icon.Terminal },
	];

	return (
		<List isLoading={isLoading} searchBarPlaceholder="Search settings...">
			<List.Section title="Playlist Icons">
				{styles.map(({ style, title, preview, isCurrent }) => (
					<List.Item
						key={style}
						id={style}
						title={title}
						icon={preview}
						keywords={["icon", "style"]}
						accessories={isCurrent ? [{ icon: Icon.CheckCircle }] : []}
						actions={
							<ActionPanel>
								<Action
									title="Use This Style"
									icon={Icon.CheckCircle}
									onAction={async () => {
										await choose(style);
										await reload();
									}}
								/>
							</ActionPanel>
						}
					/>
				))}
			</List.Section>
			<List.Section title="Playlists">
				{playlists.map((playlist) => {
					const { shuffle, icon } = playlist.options;
					const custom = [
						shuffle !== undefined && `Shuffle ${shuffle ? "On" : "Off"}`,
						icon === "custom" ? "Custom Image" : icon && ICON_STYLES[icon],
					].filter((text) => typeof text === "string");
					return (
						<List.Item
							key={playlist.path}
							id={playlist.path}
							title={playlist.name}
							icon={playlist.icon ?? Icon.Music}
							accessories={custom.map((tag) => ({ tag }))}
							actions={
								<ActionPanel>
									<Action.Push
										title="Playlist Settings"
										icon={Icon.Pencil}
										target={
											<PlaylistForm playlist={playlist} onSaved={closeForm} />
										}
									/>
									<Action.Push
										title="Edit Tracks"
										icon={Icon.CheckList}
										target={
											<PlaylistTracks path={playlist.path} onChange={reload} />
										}
									/>
								</ActionPanel>
							}
						/>
					);
				})}
			</List.Section>
			<List.Section title="Defaults">
				{defaults.map(({ title, value, icon }) => (
					<List.Item
						key={title}
						id={title}
						title={title}
						icon={icon}
						accessories={[{ text: value }]}
						actions={
							<ActionPanel>
								<Action
									title="Change Defaults"
									icon={Icon.Cog}
									onAction={() => openExtensionPreferences()}
								/>
							</ActionPanel>
						}
					/>
				))}
			</List.Section>
		</List>
	);
}
