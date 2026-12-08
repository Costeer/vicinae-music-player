import { Action, ActionPanel, Grid, Icon } from "@vicinae/api";
import { useIconStyles } from "./views/use-icon-style.ts";

/** Picks the icon style of all playlists that do not have their own. */
export default function PlaylistIcons() {
	const { styles, choose } = useIconStyles();

	return (
		<Grid
			columns={4}
			aspectRatio="4/3"
			inset={Grid.Inset.Small}
			searchBarPlaceholder="Search icon styles..."
		>
			{styles.map(({ style, title, preview, isCurrent }) => (
				<Grid.Item
					key={style}
					id={style}
					title={isCurrent ? `✓ ${title}` : title}
					content={{ value: preview, tooltip: title }}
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
