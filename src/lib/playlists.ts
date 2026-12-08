import fs from "node:fs/promises";
import path from "node:path";
import { environment, LocalStorage } from "@vicinae/api";
import {
	createQueue,
	exists,
	findFiles,
	moveToTrash,
	writeAtomic,
} from "./files.ts";
import { drawIcon, ICON_STYLES, ICON_VERSION, type IconStyle } from "./icon.ts";
import { mainColor } from "./image.ts";
import {
	createEntry,
	emptyM3u,
	isUrl,
	type M3u,
	parseM3u,
	resolveTarget,
	serializeM3u,
	usesMilliseconds,
} from "./m3u.ts";
import { dataHome, getPreferences, type Repeat } from "./preferences.ts";
import { syncRootSearch } from "./root-search.ts";
import { hash, plural } from "./text.ts";
import { type Track, TrackStore } from "./tracks.ts";

/** Settings of one playlist. Missing values follow the extension's preferences. */
export interface PlaylistOptions {
	shuffle?: boolean;
	repeat?: Repeat;
	icon?: IconStyle | "custom";
	symbol?: string;
	color?: string;
	/** Path of the image for `icon: "custom"`. */
	image?: string;
	hiddenFromRootSearch?: boolean;
}

export interface PlaylistTrack {
	/** As written in the playlist. */
	target: string;
	/** Absolute path or URL. */
	file: string;
	missing: boolean;
}

export interface Playlist {
	id: string;
	name: string;
	path: string;
	tracks: PlaylistTrack[];
	options: PlaylistOptions;
	/** Path of the generated or custom icon, once there is one. */
	icon?: string;
}

const PLAYLIST_EXTENSIONS = new Set([".m3u", ".m3u8"]);
/** Each playlist has its own key, so that saving one cannot undo another. */
const OPTIONS_PREFIX = "playlist-options:";
const ICON_STYLE_KEY = "icon-style";
export const DEFAULT_ICON_STYLE: IconStyle = "mosaic";
const iconFolder = path.join(environment.supportPath, "icons");

// Commands run in separate threads, so these only order the work within one.
const refreshQueue = createQueue();
const editQueue = createQueue();

export const trackStore = new TrackStore(environment.supportPath);

function playlistId(file: string): string {
	const slug = path
		.parse(file)
		.name.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
	return slug ? `${slug}-${hash(file)}` : hash(file);
}

async function readOptions(file: string): Promise<PlaylistOptions> {
	const stored = await LocalStorage.getItem<string>(OPTIONS_PREFIX + file);
	return stored ? JSON.parse(stored) : {};
}

export async function saveOptions(
	file: string,
	options: PlaylistOptions | undefined,
): Promise<void> {
	const key = OPTIONS_PREFIX + file;
	if (options) await LocalStorage.setItem(key, JSON.stringify(options));
	else await LocalStorage.removeItem(key);
}

/** Not one of the preferences, because Vicinae cannot show pictures there. */
export async function loadIconStyle(): Promise<IconStyle> {
	const stored = await LocalStorage.getItem<string>(ICON_STYLE_KEY);
	return stored && stored in ICON_STYLES
		? (stored as IconStyle)
		: DEFAULT_ICON_STYLE;
}

export const saveIconStyle = (style: IconStyle) =>
	LocalStorage.setItem(ICON_STYLE_KEY, style);

export async function loadPlaylist(file: string): Promise<Playlist> {
	const m3u = parseM3u(await fs.readFile(file));
	const tracks = await Promise.all(
		m3u.entries.map(async ({ target }): Promise<PlaylistTrack> => {
			const resolved = resolveTarget(file, target);
			return {
				target,
				file: resolved,
				missing: !isUrl(resolved) && !(await exists(resolved)),
			};
		}),
	);
	return {
		id: playlistId(file),
		name: path.parse(file).name,
		path: file,
		tracks,
		options: await readOptions(file),
	};
}

/** Reads every playlist, without updating icons. */
export async function loadPlaylists(): Promise<Playlist[]> {
	const { playlistFolder } = getPreferences();
	const files = await findFiles(playlistFolder, PLAYLIST_EXTENSIONS);
	const playlists = await Promise.all(
		files.map((file) =>
			// Skip a playlist that disappeared or cannot be read.
			loadPlaylist(file).catch(() => undefined),
		),
	);
	return playlists
		.filter((playlist) => playlist !== undefined)
		.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** Up to four different covers of the tracks in a playlist. */
async function findCovers(playlist: Playlist): Promise<string[]> {
	const covers = new Set<string>();
	for (const track of playlist.tracks) {
		if (track.missing || isUrl(track.file)) continue;
		const cover = await trackStore.cover(track.file);
		if (cover) covers.add(cover);
		if (covers.size === 4) break;
	}
	return [...covers];
}

async function readCovers(files: string[]) {
	const covers = await Promise.all(files.map((file) => fs.readFile(file)));
	return { covers, coverColors: covers.map(mainColor) };
}

function iconSettings(playlist: Playlist, style: IconStyle) {
	const { symbol, color } = playlist.options;
	return { style, symbol, color, name: playlist.name };
}

async function createIcon(
	playlist: Playlist,
	defaultStyle: IconStyle,
): Promise<string> {
	const { icon, image } = playlist.options;
	if (icon === "custom" && image && (await exists(image))) return image;

	const style = icon && icon !== "custom" ? icon : defaultStyle;
	const settings = iconSettings(playlist, style);
	const covers = await findCovers(playlist);
	// The name changes with the content, because Vicinae caches images by path.
	const version = hash(JSON.stringify([ICON_VERSION, settings, covers]));
	const file = path.join(iconFolder, `${playlist.id}-${version}.svg`);
	if (!(await exists(file)))
		await writeAtomic(
			file,
			drawIcon({ ...settings, ...(await readCovers(covers)) }),
		);
	return file;
}

/** A playlist that shows what the icon styles look like: the one with the most covers. */
export async function examplePlaylist(): Promise<Playlist> {
	let best: Playlist | undefined;
	let most = 0;
	for (const playlist of await loadPlaylists()) {
		const { length } = await findCovers(playlist);
		if (!best || length > most) {
			best = playlist;
			most = length;
		}
		if (most === 4) break;
	}
	const blank = { id: "", name: "My Playlist", path: "", tracks: [] };
	return { ...(best ?? blank), options: {} };
}

/** Draws a playlist in every style, for the icon picker. */
export async function previewIcons(
	playlist: Playlist,
	styles: IconStyle[],
): Promise<Record<string, string>> {
	const covers = await readCovers(await findCovers(playlist));
	const previews: Record<string, string> = {};
	for (const style of styles) {
		const svg = drawIcon({ ...iconSettings(playlist, style), ...covers });
		previews[style] =
			`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
	}
	return previews;
}

/**
 * Reads all playlists and updates their icons and root search entries. Runs one
 * at a time, so that an older state never replaces a newer one.
 */
export const refreshPlaylists = () => refreshQueue(syncPlaylists);

async function syncPlaylists(): Promise<Playlist[]> {
	const playlists = await loadPlaylists();
	const { rootSearch } = getPreferences();
	const iconStyle = await loadIconStyle();
	const result: Playlist[] = [];
	for (const playlist of playlists)
		result.push({ ...playlist, icon: await createIcon(playlist, iconStyle) });
	await trackStore.save();

	await syncRootSearch(
		rootSearch
			? result.filter((playlist) => !playlist.options.hiddenFromRootSearch)
			: [],
	);

	// Root search no longer uses the old icons, so they can go now.
	const used = new Set(result.map((playlist) => playlist.icon));
	for (const name of await fs.readdir(iconFolder).catch(() => [])) {
		const file = path.join(iconFolder, name);
		if (!used.has(file)) await fs.rm(file, { force: true });
	}
	return result;
}

/** Edits a playlist. Starts over if a sync tool or another edit changes it meanwhile. */
function editM3u(file: string, edit: (m3u: M3u) => void): Promise<void> {
	return editQueue(() => tryEditM3u(file, edit));
}

async function tryEditM3u(file: string, edit: (m3u: M3u) => void) {
	for (let attempt = 0; attempt < 10; attempt++) {
		const before = await fs.readFile(file);
		const m3u = parseM3u(before);
		edit(m3u);
		const isCurrent = async () => before.equals(await fs.readFile(file));
		if (await writeAtomic(file, serializeM3u(m3u), isCurrent)) return;
	}
	throw new Error("The playlist keeps being changed by another app.");
}

/** Playlists in the folder agree on a unit for #EXTINF, so new ones follow it. */
async function folderUsesMilliseconds(): Promise<boolean> {
	const { playlistFolder } = getPreferences();
	for (const file of await findFiles(playlistFolder, PLAYLIST_EXTENSIONS)) {
		if (usesMilliseconds(parseM3u(await fs.readFile(file)))) return true;
	}
	return false;
}

export async function addTracks(
	playlistPath: string,
	tracks: Track[],
): Promise<void> {
	const fallback = await folderUsesMilliseconds();
	await editM3u(playlistPath, (m3u) => {
		const hasDurations = m3u.entries.some((entry) =>
			entry.lines.some((line) => line.startsWith("#EXTINF:")),
		);
		const milliseconds = hasDurations ? usesMilliseconds(m3u) : fallback;
		for (const track of tracks)
			m3u.entries.push(createEntry(playlistPath, track, milliseconds));
	});
}

/** Guards against edits to a playlist that another app has changed meanwhile. */
function expectEntry(m3u: M3u, index: number, target: string) {
	if (m3u.entries[index]?.target !== target)
		throw new Error("The playlist was changed by another app. Try again.");
}

export async function removeTrack(
	playlistPath: string,
	index: number,
	target: string,
): Promise<void> {
	await editM3u(playlistPath, (m3u) => {
		expectEntry(m3u, index, target);
		m3u.entries.splice(index, 1);
	});
}

export async function moveTrack(
	playlistPath: string,
	index: number,
	target: string,
	destination: number,
): Promise<void> {
	await editM3u(playlistPath, (m3u) => {
		expectEntry(m3u, index, target);
		if (destination < 0 || destination >= m3u.entries.length) return;
		const [entry] = m3u.entries.splice(index, 1);
		m3u.entries.splice(destination, 0, entry);
	});
}

/** Returns why a playlist name cannot be used, or undefined if it can. */
export function nameProblem(name: string): string | undefined {
	if (!name.trim()) return "Enter a name";
	if (/[/\\\0\n]/.test(name)) return "A name cannot contain slashes";
	if (name.trim().startsWith(".")) return "A name cannot start with a dot";
	if (Buffer.byteLength(name) > 200) return "This name is too long";
	return undefined;
}

async function expectFree(file: string) {
	if (await exists(file))
		throw new Error(`"${path.basename(file)}" already exists.`);
}

export async function createPlaylist(name: string): Promise<Playlist> {
	const file = path.join(getPreferences().playlistFolder, `${name.trim()}.m3u`);
	await expectFree(file);
	await writeAtomic(file, serializeM3u(emptyM3u()));
	return loadPlaylist(file);
}

/** Returns the new path. The playlist's settings move along. */
export async function renamePlaylist(
	playlist: Playlist,
	name: string,
): Promise<string> {
	const { dir, ext } = path.parse(playlist.path);
	const file = path.join(dir, name.trim() + ext);
	if (file === playlist.path) return file;
	await expectFree(file);
	await fs.rename(playlist.path, file);
	await saveOptions(playlist.path, undefined);
	await saveOptions(file, playlist.options);
	return file;
}

export async function deletePlaylist(playlist: Playlist): Promise<void> {
	await moveToTrash(playlist.path, dataHome);
	await saveOptions(playlist.path, undefined);
}

export function describePlaylist(playlist: Playlist): string {
	const missing = playlist.tracks.filter((track) => track.missing).length;
	const count = plural(playlist.tracks.length, "track");
	return missing > 0 ? `${count}, ${missing} missing` : count;
}
