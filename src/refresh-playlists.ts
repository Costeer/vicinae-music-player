import { environment, LaunchType } from "@vicinae/api";
import { runWithHud } from "./lib/playback.ts";
import { refreshPlaylists } from "./lib/playlists.ts";
import { plural } from "./lib/text.ts";

export default async function command() {
	if (environment.launchType === LaunchType.Background) {
		await refreshPlaylists();
		return;
	}
	await runWithHud(
		async () =>
			`Refreshed ${plural((await refreshPlaylists()).length, "playlist")}`,
	);
}
