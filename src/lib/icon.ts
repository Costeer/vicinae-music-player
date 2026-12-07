import { SYMBOLS } from "./symbols.ts";
import { hash } from "./text.ts";

/** Raise this when the drawings change, so that saved icons are drawn again. */
export const ICON_VERSION = 1;

export const ICON_STYLES = {
	mosaic: "Cover Mosaic",
	cover: "First Cover",
	stack: "Stacked Covers",
	vinyl: "Vinyl Record",
	colors: "Playlist Icon on Cover Colors",
	equalizer: "Equalizer in Cover Colors",
	initials: "Initials on Cover Colors",
	symbol: "Symbol",
} as const;

export type IconStyle = keyof typeof ICON_STYLES;

export const ICON_COLORS: Record<string, { title: string; hex: string }> = {
	red: { title: "Red", hex: "#dc2f3c" },
	orange: { title: "Orange", hex: "#e8710a" },
	yellow: { title: "Yellow", hex: "#c99700" },
	green: { title: "Green", hex: "#2c9c4b" },
	teal: { title: "Teal", hex: "#12908e" },
	blue: { title: "Blue", hex: "#2f6fe4" },
	purple: { title: "Purple", hex: "#8446dd" },
	pink: { title: "Pink", hex: "#d83a8c" },
	gray: { title: "Gray", hex: "#5d6470" },
};

export interface IconInput {
	style: IconStyle;
	name: string;
	/** Up to four square JPEG covers from the playlist. */
	covers: Uint8Array[];
	/** Main color of each cover. */
	coverColors: [number, number, number][];
	/** Key of SYMBOLS. Picked from the name if missing. */
	symbol?: string;
	/** Key of ICON_COLORS. Cover colors are used if missing. */
	color?: string;
}

const SIZE = 256;
const RADIUS = 56;

type Hsl = [h: number, s: number, l: number];

function toHsl([r, g, b]: [number, number, number]): Hsl {
	const [red, green, blue] = [r / 255, g / 255, b / 255];
	const max = Math.max(red, green, blue);
	const min = Math.min(red, green, blue);
	const l = (max + min) / 2;
	const d = max - min;
	if (d === 0) return [0, 0, l];
	const s = d / (1 - Math.abs(2 * l - 1));
	const h =
		max === red
			? ((green - blue) / d + 6) % 6
			: max === green
				? (blue - red) / d + 2
				: (red - green) / d + 4;
	return [h * 60, s, l];
}

function toHex([h, s, l]: Hsl): string {
	const channel = (n: number) => {
		const k = (n + h / 30) % 12;
		const value =
			l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
		return Math.round(value * 255)
			.toString(16)
			.padStart(2, "0");
	};
	return `#${channel(0)}${channel(8)}${channel(4)}`;
}

function parseHex(hex: string): [number, number, number] {
	const value = Number.parseInt(hex.slice(1), 16);
	return [value >> 16, (value >> 8) & 255, value & 255];
}

/** Four colors that white shapes are readable on. */
function palette(input: IconInput): Hsl[] {
	const chosen = input.color && ICON_COLORS[input.color]?.hex;
	const base: Hsl[] = chosen
		? [toHsl(parseHex(chosen))]
		: input.coverColors.length > 0
			? input.coverColors.map(toHsl)
			: [[Number.parseInt(hash(input.name).slice(0, 4), 16) % 360, 0.6, 0.45]];
	return Array.from({ length: 4 }, (_, i): Hsl => {
		const [h, s, l] = base[i % base.length];
		// Repeated colors are varied, so a single color still makes a gradient.
		const round = Math.floor(i / base.length);
		return [
			(h + round * 14) % 360,
			Math.min(s, 0.85),
			Math.min(0.52, Math.max(0.26, l)) * (1 - round * 0.1),
		];
	});
}

function darker([h, s, l]: Hsl, factor: number): Hsl {
	return [h, s, l * factor];
}

const rounded = (fill: string) =>
	`<rect width="${SIZE}" height="${SIZE}" rx="${RADIUS}" fill="${fill}"/>`;

function colorBackground(input: IconInput): string {
	const colors = palette(input);
	const corners = [
		[0, 0],
		[1, 0.1],
		[0, 1],
		[1, 1],
	];
	const gradients = colors
		.map(
			(color, i) =>
				`<radialGradient id="c${i}" cx="${corners[i][0]}" cy="${corners[i][1]}" r="0.85"><stop offset="0" stop-color="${toHex(color)}"/><stop offset="1" stop-color="${toHex(color)}" stop-opacity="0"/></radialGradient>`,
		)
		.join("");
	return `<defs>${gradients}</defs>${rounded(toHex(darker(colors[0], 0.75)))}${colors.map((_, i) => rounded(`url(#c${i})`)).join("")}`;
}

function glyph(name: string, size: number): string {
	const offset = (SIZE - size) / 2;
	return `<g transform="translate(${offset} ${offset}) scale(${size / 24})" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SYMBOLS[name].svg}</g>`;
}

function image(data: Uint8Array, x: number, y: number, size: number): string {
	const uri = `data:image/jpeg;base64,${Buffer.from(data).toString("base64")}`;
	return `<image xlink:href="${uri}" x="${x}" y="${y}" width="${size}" height="${size}"/>`;
}

function masked(id: string, shape: string, content: string): string {
	return `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${SIZE}" height="${SIZE}">${shape}</mask></defs><g mask="url(#${id})">${content}</g>`;
}

function roundedImage(
	id: string,
	data: Uint8Array,
	x: number,
	y: number,
	size: number,
	radius: number,
): string {
	return masked(
		id,
		`<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${radius}" fill="#fff"/>`,
		image(data, x, y, size),
	);
}

function pickSymbol(input: IconInput): string {
	if (input.symbol && SYMBOLS[input.symbol]) return input.symbol;
	const names = Object.keys(SYMBOLS);
	return names[
		Number.parseInt(hash(input.name).slice(0, 6), 16) % names.length
	];
}

function initials(name: string): string {
	const words = name.match(/\p{Lu}?\p{L}+|\p{N}+/gu) ?? [name];
	const letters = words.map((word) => [...word][0]);
	return letters.slice(0, 2).join("").toUpperCase();
}

const escapeXml = (text: string) =>
	text.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);

const drawings: Record<IconStyle, (input: IconInput) => string> = {
	mosaic({ covers }) {
		if (covers.length === 1)
			return roundedImage("m", covers[0], 0, 0, SIZE, RADIUS);
		const half = SIZE / 2;
		// With two covers, the second row is swapped to make a checkerboard.
		const order = covers.length === 2 ? [0, 1, 1, 0] : [0, 1, 2, 3];
		const tiles = order.map((cover, i) =>
			image(
				covers[cover % covers.length],
				(i % 2) * half,
				Math.floor(i / 2) * half,
				half,
			),
		);
		return masked("m", rounded("#fff"), tiles.join(""));
	},

	cover({ covers }) {
		return roundedImage("m", covers[0], 0, 0, SIZE, RADIUS);
	},

	stack({ covers }) {
		const layers = [
			{ x: 50, y: 4, size: 156, opacity: 0.55 },
			{ x: 30, y: 22, size: 196, opacity: 0.8 },
			{ x: 8, y: 48, size: 208, opacity: 1 },
		];
		return layers
			.map(({ x, y, size, opacity }, i) => {
				const left = (SIZE - size) / 2;
				const cover = covers[(layers.length - 1 - i) % covers.length];
				return `<g opacity="${opacity}">${roundedImage(`m${i}`, cover, i === 2 ? left : x, y, size, 30)}</g>`;
			})
			.join("");
	},

	vinyl(input) {
		const grooves = [102, 92, 82, 72]
			.map(
				(r) =>
					`<circle cx="128" cy="128" r="${r}" fill="none" stroke="#fff" stroke-opacity="0.15" stroke-width="2"/>`,
			)
			.join("");
		const label = input.covers[0]
			? masked(
					"m",
					'<circle cx="128" cy="128" r="60" fill="#fff"/>',
					image(input.covers[0], 68, 68, 120),
				)
			: `<circle cx="128" cy="128" r="60" fill="${toHex(palette(input)[0])}"/>`;
		return `${colorBackground(input)}<circle cx="128" cy="128" r="112" fill="#16161a"/>${grooves}${label}<circle cx="128" cy="128" r="9" fill="#16161a"/>`;
	},

	colors(input) {
		return colorBackground(input) + glyph("list-music", 150);
	},

	equalizer(input) {
		const colors = palette(input).map(([h, s, l]) =>
			toHex([h, s, Math.max(0.5, l + 0.12)]),
		);
		const seed = hash(input.name);
		const bars = Array.from({ length: 5 }, (_, i) => {
			const height = 66 + (Number.parseInt(seed[i], 16) / 15) * 110;
			return `<rect x="${37 + i * 38}" y="${128 - height / 2}" width="30" height="${height}" rx="15" fill="${colors[i % colors.length]}"/>`;
		});
		return rounded("#17171d") + bars.join("");
	},

	initials(input) {
		return `${colorBackground(input)}<text x="128" y="168" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="112" fill="#fff">${escapeXml(initials(input.name))}</text>`;
	},

	symbol(input) {
		const color = palette(input)[0];
		return `<defs><linearGradient id="c0" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${toHex(color)}"/><stop offset="1" stop-color="${toHex(darker(color, 0.65))}"/></linearGradient></defs>${rounded("url(#c0)")}${glyph(pickSymbol(input), 150)}`;
	},
};

const NEEDS_COVER = new Set<IconStyle>(["mosaic", "cover", "stack"]);

/** Draws a playlist icon as an SVG document. */
export function drawIcon(input: IconInput): string {
	const style =
		NEEDS_COVER.has(input.style) && input.covers.length === 0
			? "colors"
			: input.style;
	return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${drawings[style](input)}</svg>\n`;
}
