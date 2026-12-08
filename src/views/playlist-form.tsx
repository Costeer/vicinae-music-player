import {
	Action,
	ActionPanel,
	Form,
	Icon,
	type Image,
	openExtensionPreferences,
} from "@vicinae/api";
import { useEffect, useState } from "react";
import { ICON_COLORS, ICON_STYLES, type IconStyle } from "../lib/icon.ts";
import {
	createPlaylist,
	nameProblem,
	type Playlist,
	type PlaylistOptions,
	previewIcons,
	renamePlaylist,
	saveOptions,
} from "../lib/playlists.ts";
import { getPreferences, type Repeat } from "../lib/preferences.ts";
import { SYMBOLS } from "../lib/symbols.ts";
import { attempt } from "./feedback.ts";
import { useIconStyle } from "./use-icon-style.ts";

const DEFAULT = "default";
const REPEAT_TITLES: Record<Repeat, string> = {
	off: "Off",
	queue: "Repeat Queue",
	track: "Repeat Track",
};
const COLORED_STYLES = new Set(["colors", "equalizer", "initials", "symbol"]);

const svgIcon = (svg: string): Image.ImageLike =>
	`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

const symbolIcon = (svg: string) =>
	svgIcon(
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#8b93a3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>`,
	);

const colorIcon = (hex: string) =>
	svgIcon(
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="${hex}"/></svg>`,
	);

interface Props {
	/** The playlist to edit. Leave out to create one. */
	playlist?: Playlist;
	/** Called with the path of the saved playlist. Should leave the form. */
	onSaved: (path: string) => void | Promise<void>;
}

/** Creates a playlist, or edits its name and settings. */
export function PlaylistForm({ playlist, onSaved }: Props) {
	const preferences = getPreferences();
	const [iconStyle] = useIconStyle();
	const current = playlist?.options ?? {};
	const [nameError, setNameError] = useState<string>();
	const [icon, setIcon] = useState<string>(current.icon ?? DEFAULT);
	const [previews, setPreviews] = useState<Record<string, string>>({});

	const style = icon === DEFAULT ? iconStyle : icon;

	useEffect(() => {
		if (!playlist) return;
		previewIcons(playlist, Object.keys(ICON_STYLES) as IconStyle[]).then(
			setPreviews,
			() => undefined, // The picker still works without previews.
		);
	}, [playlist]);

	const submit = async (values: Form.Values) => {
		const name = String(values.name ?? "").trim();
		const problem = nameProblem(name);
		setNameError(problem);
		if (problem) return;

		/** Settings that are hidden right now keep their value. */
		const choice = (id: string, value: string | undefined) => {
			const selected = values[id];
			if (typeof selected !== "string") return value;
			return selected === DEFAULT ? undefined : selected;
		};
		const image = Array.isArray(values.image)
			? String(values.image[0] ?? "")
			: current.image;
		const shuffle = choice(
			"shuffle",
			current.shuffle === undefined ? undefined : String(current.shuffle),
		);
		const options: PlaylistOptions = {
			shuffle: shuffle === undefined ? undefined : shuffle === "true",
			repeat: choice("repeat", current.repeat) as Repeat | undefined,
			icon: choice("icon", current.icon) as PlaylistOptions["icon"],
			symbol: choice("symbol", current.symbol),
			color: choice("color", current.color),
			image: image || undefined,
			hiddenFromRootSearch: values.rootSearch === false ? true : undefined,
		};

		const saved = await attempt("Could not save the playlist", async () => {
			const path = playlist
				? await renamePlaylist(playlist, name)
				: (await createPlaylist(name)).path;
			await saveOptions(path, options);
			await onSaved(path);
		});
		return saved;
	};

	return (
		<Form
			navigationTitle={playlist ? `Edit ${playlist.name}` : "Create Playlist"}
			actions={
				<ActionPanel>
					<Action.SubmitForm
						title={playlist ? "Save Playlist" : "Create Playlist"}
						icon={Icon.CheckCircle}
						onSubmit={submit}
					/>
					<Action
						title="Open Default Settings"
						icon={Icon.Cog}
						onAction={() => openExtensionPreferences()}
					/>
				</ActionPanel>
			}
		>
			<Form.TextField
				id="name"
				title="Name"
				placeholder="My Playlist"
				defaultValue={playlist?.name ?? ""}
				error={nameError}
				autoFocus
			/>
			<Form.Dropdown
				id="shuffle"
				title="Shuffle"
				defaultValue={
					current.shuffle === undefined ? DEFAULT : String(current.shuffle)
				}
			>
				<Form.Dropdown.Item
					value={DEFAULT}
					title={`Default (${preferences.shuffle ? "On" : "Off"})`}
				/>
				<Form.Dropdown.Item value="true" title="On" icon={Icon.Shuffle} />
				<Form.Dropdown.Item value="false" title="Off" icon={Icon.CheckList} />
			</Form.Dropdown>
			<Form.Dropdown
				id="repeat"
				title="Repeat"
				defaultValue={current.repeat ?? DEFAULT}
			>
				<Form.Dropdown.Item
					value={DEFAULT}
					title={`Default (${REPEAT_TITLES[preferences.repeat]})`}
				/>
				{Object.entries(REPEAT_TITLES).map(([value, title]) => (
					<Form.Dropdown.Item key={value} value={value} title={title} />
				))}
			</Form.Dropdown>
			<Form.Dropdown id="icon" title="Icon" value={icon} onChange={setIcon}>
				<Form.Dropdown.Item
					value={DEFAULT}
					title={`Default (${ICON_STYLES[iconStyle]})`}
					icon={previews[iconStyle] ?? Icon.Image}
				/>
				{Object.entries(ICON_STYLES).map(([value, title]) => (
					<Form.Dropdown.Item
						key={value}
						value={value}
						title={title}
						icon={previews[value] ?? Icon.Image}
					/>
				))}
				<Form.Dropdown.Item
					value="custom"
					title="Custom Image"
					icon={Icon.Folder}
				/>
			</Form.Dropdown>
			{style === "symbol" && (
				<Form.Dropdown
					id="symbol"
					title="Symbol"
					defaultValue={current.symbol ?? DEFAULT}
				>
					<Form.Dropdown.Item
						value={DEFAULT}
						title="Pick for Me"
						icon={Icon.Stars}
					/>
					{Object.entries(SYMBOLS).map(([value, { title, svg }]) => (
						<Form.Dropdown.Item
							key={value}
							value={value}
							title={title}
							icon={symbolIcon(svg)}
						/>
					))}
				</Form.Dropdown>
			)}
			{COLORED_STYLES.has(style) && (
				<Form.Dropdown
					id="color"
					title="Color"
					defaultValue={current.color ?? DEFAULT}
				>
					<Form.Dropdown.Item
						value={DEFAULT}
						title="From Covers"
						icon={Icon.Image}
					/>
					{Object.entries(ICON_COLORS).map(([value, { title, hex }]) => (
						<Form.Dropdown.Item
							key={value}
							value={value}
							title={title}
							icon={colorIcon(hex)}
						/>
					))}
				</Form.Dropdown>
			)}
			{icon === "custom" && (
				<Form.FilePicker
					id="image"
					title="Image"
					allowMultipleSelection={false}
					defaultValue={current.image ? [current.image] : []}
				/>
			)}
			<Form.Checkbox
				id="rootSearch"
				title="Root Search"
				label="Show in root search"
				defaultValue={!current.hiddenFromRootSearch}
			/>
		</Form>
	);
}
