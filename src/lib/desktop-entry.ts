export interface DesktopEntryInput {
	/** Lowercase letters, digits and dashes. */
	id: string;
	name: string;
	icon: string;
	shuffle: boolean;
	/** The extension's id in Vicinae, such as "@author/extension". */
	provider: string;
}

/** Escapes a value for a .desktop file. */
function escapeValue(text: string): string {
	return text
		.replace(/\\/g, "\\\\")
		.replace(/\n/g, "\\n")
		.replace(/\r/g, "\\r")
		.replace(/\t/g, "\\t")
		.replace(/^ /, "\\s");
}

/** "Neon2" and "lateNight" also become findable as "Neon 2" and "late Night". */
function spaced(name: string): string {
	return name
		.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
		.replace(/(\p{L})(\p{N})/gu, "$1 $2");
}

/**
 * An app entry that plays a playlist. Vicinae also searches the comment, so it
 * must not contain numbers: "12 tracks" would be a match for "mix 2".
 */
export function desktopEntry(input: DesktopEntryInput): string {
	const launch = (command: string, ...args: string[]) =>
		["vicinae", "cmd", "launch", `${input.provider}:${command}`, ...args].join(
			" ",
		);
	const otherOrder = input.shuffle
		? { name: "Play in Order", value: "in-order" }
		: { name: "Shuffle", value: "shuffle" };
	const keyword = spaced(input.name).replace(/;/g, " ");

	return `[Desktop Entry]
Type=Application
Name=${escapeValue(input.name)}
Comment=Playlist
Icon=${escapeValue(input.icon)}
Keywords=${escapeValue(keyword)};playlist;music;
Categories=AudioVideo;Audio;
Exec=${launch("play-playlist", input.id)}
Terminal=false
StartupNotify=false
Actions=other-order;edit;

[Desktop Action other-order]
Name=${otherOrder.name}
Exec=${launch("play-playlist", input.id, otherOrder.value)}

[Desktop Action edit]
Name=Edit Playlist
Exec=${launch("edit-playlist", input.id)}
`;
}
