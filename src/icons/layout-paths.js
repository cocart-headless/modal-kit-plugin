/**
 * The layout icons' shapes, on a 24 × 24 grid: a 2 px frame (the screen)
 * and solid shapes where the modal appears. Drawn as one even-odd path, so
 * the frame's inside is cut out and each shape is filled again.
 */

const FRAME =
	'M6 4h12a3 3 0 0 1 3 3v10a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-10a3 3 0 0 1 3 -3Z';
const INSIDE =
	'M6 6h12a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-12a1 1 0 0 1 -1 -1v-10a1 1 0 0 1 1 -1Z';

/**
 * Each layout's shapes. Full screen fills the frame, so it has no inside.
 */
const SHAPES = {
	centered: [
		INSIDE,
		'M9 9h6a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-6a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1Z',
	],
	corner: [
		INSIDE,
		'M7 8h7v2h-7ZM7 11h4v2h-4ZM13 12h3a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-3a1 1 0 0 1 -1 -1v-2a1 1 0 0 1 1 -1Z',
	],
	bar: [ INSIDE, 'M5 6h14v3h-14ZM7 11h10v2h-10ZM7 14h6v2h-6Z' ],
	full: [ 'M8 10h8v2h-8ZM10 13h4v2h-4Z' ],
	drawer: [ INSIDE, 'M7 9h4v2h-4ZM7 12h3v2h-3ZM13 6h6v12h-6Z' ],
	split: [
		INSIDE,
		'M8 9h2a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1ZM12 10h5v2h-5ZM12 13h3v2h-3Z',
	],
	sheet: [ INSIDE, 'M5 12h14v6h-14ZM10 13h4v1h-4Z' ],
	inline: [
		INSIDE,
		'M7 8h10v2h-10ZM7.5 11h9a0.5 0.5 0 0 1 0.5 0.5v2a0.5 0.5 0 0 1 -0.5 0.5h-9a0.5 0.5 0 0 1 -0.5 -0.5v-2a0.5 0.5 0 0 1 0.5 -0.5ZM7 15h6v2h-6Z',
	],
	video: [
		INSIDE,
		'M8 8h8a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-8a1 1 0 0 1 -1 -1v-6a1 1 0 0 1 1 -1ZM11 10v4l3.5-2Z',
	],
};

export const ICON_LAYOUTS = Object.keys( SHAPES );

/**
 * A layout icon's path data.
 *
 * @param {string} layout One of ICON_LAYOUTS.
 * @return {string} Path data.
 */
export function iconPath( layout ) {
	return [ FRAME, ...SHAPES[ layout ] ].join( '' );
}
