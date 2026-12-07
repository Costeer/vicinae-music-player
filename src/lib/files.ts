import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Writes through a temporary file, so readers and sync tools never see half a file.
 * `isCurrent` is asked right before the file is replaced. Returns whether it was.
 */
export async function writeAtomic(
	file: string,
	data: string | Uint8Array,
	isCurrent: () => Promise<boolean> = async () => true,
): Promise<boolean> {
	await fs.mkdir(path.dirname(file), { recursive: true });
	const target = await fs.realpath(file).catch(() => file);
	const temporary = path.join(
		path.dirname(target),
		`.${path.basename(target)}.${randomUUID()}.tmp`,
	);
	try {
		await fs.writeFile(temporary, data);
		if (!(await isCurrent())) return false;
		await fs.rename(temporary, target);
		return true;
	} finally {
		await fs.rm(temporary, { force: true });
	}
}

/** Returns a function that runs actions one after another. */
export function createQueue() {
	let last: Promise<unknown> = Promise.resolve();
	return <T>(action: () => Promise<T>): Promise<T> => {
		const result = last.then(action, action);
		last = result;
		return result;
	};
}

export async function exists(file: string): Promise<boolean> {
	return fs.access(file).then(
		() => true,
		() => false,
	);
}

/** All files below a folder whose extension is in `extensions`. Skips hidden folders. */
export async function findFiles(
	root: string,
	extensions: ReadonlySet<string>,
): Promise<string[]> {
	const found: string[] = [];
	const visited = new Set<string>();

	const walk = async (folder: string) => {
		const real = await fs.realpath(folder);
		if (visited.has(real)) return;
		visited.add(real);
		for (const item of await fs.readdir(folder, { withFileTypes: true })) {
			if (item.name.startsWith(".")) continue;
			const file = path.join(folder, item.name);
			const info = item.isSymbolicLink()
				? await fs.stat(file).catch(() => undefined)
				: item;
			if (info?.isDirectory()) {
				// An unreadable subfolder should not hide the rest of the library.
				await walk(file).catch(() => undefined);
			} else if (
				info?.isFile() &&
				extensions.has(path.extname(item.name).toLowerCase())
			) {
				found.push(file);
			}
		}
	};

	await walk(root);
	return found.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** Moves a file to the desktop trash (freedesktop.org trash specification). */
export async function moveToTrash(
	file: string,
	dataHome: string,
): Promise<void> {
	const trash = path.join(dataHome, "Trash");
	await fs.mkdir(path.join(trash, "files"), { recursive: true, mode: 0o700 });
	await fs.mkdir(path.join(trash, "info"), { recursive: true, mode: 0o700 });

	const { name, ext } = path.parse(file);
	const date = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000)
		.toISOString()
		.slice(0, 19);
	const info = `[Trash Info]\nPath=${file.split("/").map(encodeURIComponent).join("/")}\nDeletionDate=${date}\n`;

	for (let attempt = 1; ; attempt++) {
		const target = attempt === 1 ? name + ext : `${name}.${attempt}${ext}`;
		const infoFile = path.join(trash, "info", `${target}.trashinfo`);
		try {
			await fs.writeFile(infoFile, info, { flag: "wx" });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "EEXIST") continue;
			throw error;
		}
		const destination = path.join(trash, "files", target);
		try {
			await fs.rename(file, destination);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EXDEV") {
				await fs.rm(infoFile, { force: true });
				throw error;
			}
			await fs.copyFile(file, destination);
			await fs.rm(file);
		}
		return;
	}
}
