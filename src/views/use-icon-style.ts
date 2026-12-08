import { Icon } from "@vicinae/api";
import { useEffect, useState } from "react";
import { ICON_STYLES, type IconStyle } from "../lib/icon.ts";
import {
	DEFAULT_ICON_STYLE,
	examplePlaylist,
	loadIconStyle,
	previewIcons,
	refreshPlaylists,
	saveIconStyle,
} from "../lib/playlists.ts";
import { attempt, showError } from "./feedback.ts";

const STYLES = Object.keys(ICON_STYLES) as IconStyle[];

/** The icon style of playlists that do not have their own. */
export function useIconStyle() {
	const [style, setStyle] = useState<IconStyle>(DEFAULT_ICON_STYLE);

	useEffect(() => {
		loadIconStyle().then(setStyle, () => undefined);
	}, []);

	return [style, setStyle] as const;
}

/** Everything to show and change the icon style. */
export function useIconStyles() {
	const [current, setCurrent] = useIconStyle();
	const [previews, setPreviews] = useState<Record<string, string>>({});

	useEffect(() => {
		examplePlaylist()
			.then((playlist) => previewIcons(playlist, STYLES))
			.then(setPreviews)
			.catch((error) => showError("Could not draw the icons", error));
	}, []);

	const choose = (style: IconStyle) =>
		attempt("Could not change the icons", async () => {
			await saveIconStyle(style);
			setCurrent(style);
			await refreshPlaylists();
			return `Playlist icons: ${ICON_STYLES[style]}`;
		});

	const styles = STYLES.map((style) => ({
		style,
		title: ICON_STYLES[style],
		preview: previews[style] ?? Icon.Image,
		isCurrent: style === current,
	}));
	return { styles, choose };
}
