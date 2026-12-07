import { playTracks, runWithHud } from "./lib/playback.ts";
import { getPreferences } from "./lib/preferences.ts";
import { plural } from "./lib/text.ts";
import { findMedia } from "./lib/tracks.ts";

export default function command() {
	return runWithHud(async () => {
		const files = await findMedia(getPreferences().musicFolder);
		const shuffled = await playTracks(files, "All Music");
		return `${shuffled ? "Shuffling" : "Playing"} ${plural(files.length, "track")}`;
	});
}
