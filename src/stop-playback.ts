import { runWithHud } from "./lib/playback.ts";
import { stop } from "./lib/player.ts";

export default function command() {
	return runWithHud(async () =>
		(await stop()) ? "Stopped" : "Nothing is playing",
	);
}
