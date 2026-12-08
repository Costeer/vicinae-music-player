import { Action, ActionPanel, Grid, Icon } from "@vicinae/api";
import { useEffect, useState } from "react";
import { ICON_STYLES, type IconStyle } from "../lib/icon.ts";
import {
	examplePlaylist,
	previewIcons,
	refreshPlaylists,
	saveIconStyle,
} from "../lib/playlists.ts";
import { attempt, showError } from "./feedback.ts";
import { useIconStyle } from "./use-icon-style.ts";

const STYLES = Object.keys(ICON_STYLES) as IconStyle[];

interface Props {
	/** Called once all icons are drawn in the new style. */
	onChange?: (style: IconStyle) => void;
}

/** Picks the icon style of all playlists that do not have their own. */
export function IconPicker({ onChange }: Props) {
	const [current, setCurrent] = useIconStyle();
	const [previews, setPreviews] = useState<Record<string, string>>();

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
			onChange?.(style);
			return `Playlist icons: ${ICON_STYLES[style]}`;
		});

	return (
		<Grid
			columns={4}
			aspectRatio="4/3"
			inset={Grid.Inset.Small}
			isLoading={!previews}
			navigationTitle="Playlist Icons"
			searchBarPlaceholder="Search icon styles..."
		>
			{previews &&
				STYLES.map((style) => (
					<Grid.Item
						key={style}
						id={style}
						title={(style === current ? "✓ " : "") + ICON_STYLES[style]}
						content={{ value: previews[style], tooltip: ICON_STYLES[style] }}
						actions={
							<ActionPanel>
								<Action
									title="Use This Style"
									icon={Icon.CheckCircle}
									onAction={() => choose(style)}
								/>
							</ActionPanel>
						}
					/>
				))}
		</Grid>
	);
}
