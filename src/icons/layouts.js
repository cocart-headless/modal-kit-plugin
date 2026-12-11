/**
 * The layout icons, only ever drawn at 24 px and in currentColor: every
 * straight edge sits on a whole pixel, so they stay sharp.
 *
 * Also each layout's name, what visitors call it, and whether it dims the
 * page, which is said in words wherever an icon is shown.
 */
import { __ } from '@wordpress/i18n';
import { Path, SVG } from '@wordpress/primitives';

import { allLayouts } from '../blocks/modal/layouts';
import { ICON_LAYOUTS, iconPath } from './layout-paths';

/**
 * One layout icon.
 *
 * @param {string} layout Layout with an icon of its own.
 * @return {Element} SVG.
 */
const icon = ( layout ) => (
	<SVG
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 24 24"
		width="24"
		height="24"
		aria-hidden="true"
		focusable="false"
		className="modal-kit-layout-icon"
	>
		<Path
			fillRule="evenodd"
			clipRule="evenodd"
			fill="currentColor"
			d={ iconPath( layout ) }
		/>
	</SVG>
);

export const LAYOUT_ICONS = Object.fromEntries(
	ICON_LAYOUTS.map( ( layout ) => [ layout, icon( layout ) ] )
);

/**
 * A layout's icon. An add-on layout may bring its own (`icon`); otherwise it
 * shows the icon of the layout it extends (`base`).
 *
 * @param {string} name Layout (bar-bottom is a bar).
 * @return {Element} SVG.
 */
export function layoutIcon( name ) {
	if ( name === 'bar-bottom' ) {
		return LAYOUT_ICONS.bar;
	}

	const layout = allLayouts()[ name ];

	return (
		LAYOUT_ICONS[ name ] ??
		layout?.icon ??
		LAYOUT_ICONS[ layout?.base ] ??
		LAYOUT_ICONS.centered
	);
}

/**
 * The layout icon as a component.
 *
 * @param {Object} props        Props.
 * @param {string} props.layout Layout.
 * @return {Element} SVG.
 */
export function LayoutIcon( { layout } ) {
	return layoutIcon( layout );
}

/**
 * Each layout's name, and what visitors call it.
 *
 * @return {Object<string, string[]>} [ name, visitor name ] by layout.
 */
function names() {
	return {
		centered: [ __( 'Centered', 'modal-kit' ), __( 'Popup', 'modal-kit' ) ],
		corner: [ __( 'Corner', 'modal-kit' ), __( 'Fly-in', 'modal-kit' ) ],
		bar: [ __( 'Bar', 'modal-kit' ), __( 'Banner', 'modal-kit' ) ],
		full: [
			__( 'Full screen', 'modal-kit' ),
			__( 'Takeover', 'modal-kit' ),
		],
		drawer: [ __( 'Drawer', 'modal-kit' ), __( 'Slide-in', 'modal-kit' ) ],
		split: [
			__( 'Split', 'modal-kit' ),
			__( 'Popup with image', 'modal-kit' ),
		],
		sheet: [
			__( 'Sheet', 'modal-kit' ),
			__( 'Bottom sheet', 'modal-kit' ),
		],
		inline: [
			__( 'Inline', 'modal-kit' ),
			__( 'In-content', 'modal-kit' ),
		],
		video: [ __( 'Video', 'modal-kit' ), __( 'Lightbox', 'modal-kit' ) ],
	};
}

/**
 * What to say about a layout next to its icon. Add-on layouts bring their
 * own `label` (and may bring `visitorLabel`).
 *
 * @param {string} name Layout.
 * @return {{label: string, visitor: string, dims: boolean}} Facts.
 */
export function layoutFacts( name ) {
	const layout = allLayouts()[ name ] ?? {};
	const [ label, visitor ] = names()[ name ] ?? [
		layout.label ?? name,
		layout.visitorLabel ?? '',
	];

	// A layout that dims the page also makes it inert: the page can't be
	// used until the modal closes.
	return { label, visitor, dims: false !== layout.modal };
}

/**
 * Layouts split by whether they dim the page, each in the order given.
 *
 * @param {string[]} layouts Layout names.
 * @return {{dims: string[], usable: string[]}} Groups.
 */
export function groupByDimming( layouts ) {
	return {
		dims: layouts.filter( ( name ) => layoutFacts( name ).dims ),
		usable: layouts.filter( ( name ) => ! layoutFacts( name ).dims ),
	};
}

/**
 * The words for each group.
 *
 * @return {{dims: string, usable: string}} Labels.
 */
export function dimmingLabels() {
	return {
		dims: __( 'Dims the page', 'modal-kit' ),
		usable: __( 'Page stays usable', 'modal-kit' ),
	};
}
