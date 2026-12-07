import jpeg from "jpeg-js";
import { PNG } from "pngjs";

interface Pixels {
	width: number;
	height: number;
	/** RGBA */
	data: Uint8Array;
}

const THUMBNAIL_SIZE = 160;

function decode(data: Uint8Array): Pixels {
	const buffer = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
	const isPng = buffer.subarray(1, 4).toString("latin1") === "PNG";
	return isPng
		? PNG.sync.read(buffer)
		: jpeg.decode(buffer, { useTArray: true, maxMemoryUsageInMB: 512 });
}

/** Crops an image to a square and averages it down to a small JPEG. */
export function makeThumbnail(data: Uint8Array): Uint8Array {
	const source = decode(data);
	const side = Math.min(source.width, source.height);
	const left = (source.width - side) >> 1;
	const top = (source.height - side) >> 1;
	const size = Math.min(THUMBNAIL_SIZE, side);
	const pixels = Buffer.alloc(size * size * 4, 255);

	for (let y = 0; y < size; y++) {
		const y0 = top + Math.floor((y * side) / size);
		const y1 = top + Math.floor(((y + 1) * side) / size);
		for (let x = 0; x < size; x++) {
			const x0 = left + Math.floor((x * side) / size);
			const x1 = left + Math.floor(((x + 1) * side) / size);
			let r = 0;
			let g = 0;
			let b = 0;
			for (let sy = y0; sy < y1; sy++) {
				for (let sx = x0; sx < x1; sx++) {
					const i = (sy * source.width + sx) * 4;
					r += source.data[i];
					g += source.data[i + 1];
					b += source.data[i + 2];
				}
			}
			const count = (y1 - y0) * (x1 - x0);
			const o = (y * size + x) * 4;
			pixels[o] = r / count;
			pixels[o + 1] = g / count;
			pixels[o + 2] = b / count;
		}
	}
	return jpeg.encode({ width: size, height: size, data: pixels }, 85).data;
}

/** The most prominent color of an image as RGB. Prefers vivid colors over gray. */
export function mainColor(data: Uint8Array): [number, number, number] {
	const image = decode(data);
	const buckets = new Map<
		number,
		{ score: number; count: number; rgb: number[] }
	>();
	for (let i = 0; i < image.data.length; i += 4) {
		const [r, g, b] = image.data.subarray(i, i + 3);
		const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
		const max = Math.max(r, g, b);
		const chroma = (max - Math.min(r, g, b)) / 255;
		const bucket = buckets.get(key) ?? { score: 0, count: 0, rgb: [0, 0, 0] };
		bucket.score += 0.02 + chroma * chroma;
		bucket.count++;
		bucket.rgb[0] += r;
		bucket.rgb[1] += g;
		bucket.rgb[2] += b;
		buckets.set(key, bucket);
	}
	const best = [...buckets.values()].reduce((a, b) =>
		b.score > a.score ? b : a,
	);
	const [r, g, b] = best.rgb.map((sum) => Math.round(sum / best.count));
	return [r, g, b];
}
