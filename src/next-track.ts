import { runWithHud } from "./lib/playback.ts";
import { next } from "./lib/player.ts";

export default function command() {
	return runWithHud(async () =>
		(await next()) ? "Next track" : "Nothing is playing",
	);
}
