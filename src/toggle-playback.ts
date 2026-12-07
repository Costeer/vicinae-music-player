import { runWithHud } from "./lib/playback.ts";
import { togglePause } from "./lib/player.ts";

export default function command() {
	return runWithHud(async () => {
		const paused = await togglePause();
		if (paused === undefined) return "Nothing is playing";
		return paused ? "Paused" : "Playing";
	});
}
