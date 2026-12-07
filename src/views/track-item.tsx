import { Icon, Image, List } from "@vicinae/api";
import type { ReactNode } from "react";
import { formatTime } from "../lib/text.ts";
import type { Track } from "../lib/tracks.ts";

interface Props {
	id: string;
	track: Track;
	cover?: string;
	accessories?: List.Item.Accessory[];
	actions: ReactNode;
}

export function TrackItem({ id, track, cover, accessories, actions }: Props) {
	return (
		<List.Item
			id={id}
			title={track.title}
			subtitle={track.artist}
			icon={
				cover
					? { source: cover, mask: Image.Mask.RoundedRectangle }
					: Icon.Music
			}
			accessories={[
				...(accessories ?? []),
				...(track.duration ? [{ text: formatTime(track.duration) }] : []),
			]}
			actions={actions}
		/>
	);
}
