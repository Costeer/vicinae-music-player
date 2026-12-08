import { useEffect, useState } from "react";
import type { IconStyle } from "../lib/icon.ts";
import { DEFAULT_ICON_STYLE, loadIconStyle } from "../lib/playlists.ts";

/** The icon style of playlists that do not have their own. */
export function useIconStyle() {
	const [style, setStyle] = useState<IconStyle>(DEFAULT_ICON_STYLE);

	useEffect(() => {
		loadIconStyle().then(setStyle, () => undefined);
	}, []);

	return [style, setStyle] as const;
}
