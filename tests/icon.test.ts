import assert from "node:assert/strict";
import { test } from "node:test";
import jpeg from "jpeg-js";
import { drawIcon, ICON_STYLES, type IconStyle } from "../src/lib/icon.ts";
import { mainColor, makeThumbnail } from "../src/lib/image.ts";

const makeCover = (r: number, g: number, b: number) => {
	const [width, height] = [300, 200];
	const data = Buffer.alloc(width * height * 4);
	for (let i = 0; i < data.length; i += 4) data.set([r, g, b, 255], i);
	return makeThumbnail(jpeg.encode({ width, height, data }, 90).data);
};
const red = makeCover(200, 30, 30);
const blue = makeCover(30, 30, 200);

for (const style of Object.keys(ICON_STYLES) as IconStyle[]) {
	for (const covers of [[], [red], [red, blue], [red, blue, red, blue]]) {
		test(`draws the ${style} icon with ${covers.length} covers`, () => {
			const svg = drawIcon({
				style,
				name: "<Mix> & More",
				covers,
				coverColors: covers.map(mainColor),
			});
			assert.match(svg, /^<svg [^>]*>.+<\/svg>\n$/);
			assert.doesNotMatch(svg, /undefined|NaN|<Mix>/);
		});
	}
}

test("covers become square thumbnails that keep their color", () => {
	const { width, height } = jpeg.decode(red);
	assert.equal(width, height);
	const [r, g, b] = mainColor(red);
	assert.ok(r > 150 && g < 80 && b < 80);
});
