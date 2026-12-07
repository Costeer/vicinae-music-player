import { runWithHud } from "./lib/playback.ts";
import { previous } from "./lib/player.ts";

export default function command() {
	return runWithHud(async () =>
		(await previous()) ? "Previous track" : "Nothing is playing",
	);
}
