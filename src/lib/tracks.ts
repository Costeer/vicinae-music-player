import fs from "node:fs/promises";
import path from "node:path";
import { type IPicture, parseFile, selectCover } from "music-metadata";
import { findFiles, writeAtomic } from "./files.ts";
import { makeThumbnail } from "./image.ts";
import { hash } from "./text.ts";

/** Everything mpv plays that commonly turns up in a music folder. */
const MEDIA_EXTENSIONS = new Set(
	"mp3 mp2 mpga flac m4a m4b aac alac ogg oga opus wav wma aif aiff aifc caf au amr ape tak wv mpc tta dsf dff mka weba ac3 dts spx mp4 m4v mkv webm ogv mov avi wmv flv mpg mpeg 3gp"
		.split(" ")
		.map((extension) => `.${extension}`),
);

const FOLDER_COVERS = ["cover", "folder", "front"].flatMap((name) =>
	["jpg", "jpeg", "png"].map((extension) => `${name}.${extension}`),
);

export interface Track {
	file: string;
	title: string;
	artist?: string;
	album?: string;
	/** Seconds */
	duration?: number;
	/** Modification time in milliseconds */
	modified: number;
}

interface CacheEntry extends Track {
	size: number;
	/** Thumbnail name; null if the track has no usable cover; undefined if not checked yet. */
	cover?: string | null;
}

function fromFileName(file: string): { title: string; artist?: string } {
	const name = path.parse(file).name;
	const separator = name.indexOf(" - ");
	return separator > 0
		? {
				artist: name.slice(0, separator).trim(),
				title: name.slice(separator + 3).trim() || name,
			}
		: { title: name };
}

export function findMedia(musicFolder: string): Promise<string[]> {
	return findFiles(musicFolder, MEDIA_EXTENSIONS);
}

/** Reads tags and cover art, and remembers them in the extension's support folder. */
export class TrackStore {
	private cache = new Map<string, CacheEntry>();
	private loaded: Promise<void>;
	private changed = false;
	private cacheFile: string;
	private coverFolder: string;

	constructor(supportPath: string) {
		this.cacheFile = path.join(supportPath, "tracks.json");
		this.coverFolder = path.join(supportPath, "covers");
		this.loaded = this.load();
	}

	private async load() {
		try {
			const entries: CacheEntry[] = JSON.parse(
				await fs.readFile(this.cacheFile, "utf8"),
			);
			for (const entry of entries) this.cache.set(entry.file, entry);
		} catch {
			// First run, or a broken cache that is rebuilt now.
		}
	}

	async save(): Promise<void> {
		if (!this.changed) return;
		this.changed = false;
		await writeAtomic(this.cacheFile, JSON.stringify([...this.cache.values()]));
	}

	/** Tags of one file, or undefined if it does not exist. */
	async read(file: string): Promise<Track | undefined> {
		return this.entry(file);
	}

	private async entry(file: string): Promise<CacheEntry | undefined> {
		await this.loaded;
		const info = await fs.stat(file).catch(() => undefined);
		if (!info?.isFile()) return undefined;
		const cached = this.cache.get(file);
		if (cached?.modified === info.mtimeMs && cached.size === info.size)
			return cached;

		const fallback = fromFileName(file);
		const metadata = await parseFile(file, { skipCovers: true }).catch(
			() => undefined,
		);
		const common = metadata?.common;
		const entry: CacheEntry = {
			file,
			size: info.size,
			modified: info.mtimeMs,
			title: common?.title?.trim() || fallback.title,
			artist:
				common?.artist?.trim() || (common?.title ? undefined : fallback.artist),
			album: common?.album?.trim() || undefined,
			duration: metadata?.format.duration,
		};
		this.cache.set(file, entry);
		this.changed = true;
		return entry;
	}

	/** Tags of many files, in the same order. Missing files are left out. */
	async readAll(files: string[]): Promise<Track[]> {
		const tracks = new Array<Track | undefined>(files.length);
		let next = 0;
		const worker = async () => {
			for (let i = next++; i < files.length; i = next++)
				tracks[i] = await this.read(files[i]);
		};
		await Promise.all(Array.from({ length: 8 }, worker));
		return tracks.filter((track) => track !== undefined);
	}

	/** Every track in the music folder. */
	async library(musicFolder: string): Promise<Track[]> {
		const files = await findMedia(musicFolder);
		const tracks = await this.readAll(files);
		const present = new Set(files);
		for (const file of this.cache.keys()) {
			if (file.startsWith(`${musicFolder}/`) && !present.has(file)) {
				this.cache.delete(file);
				this.changed = true;
			}
		}
		await this.save();
		return tracks;
	}

	/** Path of a small square JPEG of the track's cover. */
	async cover(file: string): Promise<string | undefined> {
		const entry = await this.entry(file);
		if (!entry) return undefined;
		if (entry.cover) {
			const thumbnail = path.join(this.coverFolder, entry.cover);
			if (await fs.stat(thumbnail).catch(() => undefined)) return thumbnail;
		} else if (entry.cover === null) {
			return undefined;
		}

		entry.cover = await this.createThumbnail(file);
		this.changed = true;
		return entry.cover ? path.join(this.coverFolder, entry.cover) : undefined;
	}

	private async createThumbnail(file: string): Promise<string | null> {
		const picture = await findPicture(file).catch(() => undefined);
		if (!picture) return null;
		const name = `${hash(picture)}.jpg`;
		const thumbnail = path.join(this.coverFolder, name);
		// Tracks of one album share the same picture.
		if (await fs.stat(thumbnail).catch(() => undefined)) return name;
		try {
			await writeAtomic(thumbnail, makeThumbnail(picture));
			return name;
		} catch {
			return null; // Unsupported image format
		}
	}
}

async function findPicture(file: string): Promise<Uint8Array | undefined> {
	const metadata = await parseFile(file).catch(() => undefined);
	const embedded: IPicture | null = selectCover(metadata?.common.picture);
	if (embedded) return embedded.data;

	const folder = path.dirname(file);
	const names = await fs.readdir(folder);
	for (const wanted of FOLDER_COVERS) {
		const name = names.find((name) => name.toLowerCase() === wanted);
		if (name) return fs.readFile(path.join(folder, name));
	}
	return undefined;
}
