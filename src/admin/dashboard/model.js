/**
 * The Dashboard's layout, without React: which panels show, in which column
 * and order, and which summary tiles. A person's saved layout only lists
 * what they changed; anything else keeps its default place.
 */

/**
 * The panels in order, each with where it is and whether it shows.
 * Saved panels come first in their saved order, then panels the layout
 * doesn't mention yet, in their default order. Panels in the top row
 * (summary tiles) can't move.
 *
 * @param {Object[]} panels Registered panels ({ id, defaultColumn }).
 * @param {Object}   layout Saved layout.
 * @return {Object[]} [ { ...panel, column, visible } ].
 */
export function arrange( panels, layout = {} ) {
	const known = new Map( panels.map( ( panel ) => [ panel.id, panel ] ) );
	const placed = new Set();
	const result = [];

	for ( const saved of layout.panels ?? [] ) {
		const panel = known.get( saved?.id );

		if ( ! panel || placed.has( panel.id ) ) {
			continue;
		}

		placed.add( panel.id );
		result.push( {
			...panel,
			column: columnFor( panel, saved.column ),
			visible: saved.visible !== false,
		} );
	}

	for ( const panel of panels ) {
		if ( ! placed.has( panel.id ) ) {
			result.push( {
				...panel,
				column: columnFor( panel, panel.defaultColumn ),
				visible: true,
			} );
		}
	}

	return result;
}

/**
 * A panel's column: top for the fixed top row, else main or side.
 *
 * @param {Object} panel  Panel.
 * @param {string} column Wanted column.
 * @return {string} top, main or side.
 */
function columnFor( panel, column ) {
	if ( panel.defaultColumn === 'top' ) {
		return 'top';
	}

	return column === 'side' ? 'side' : 'main';
}

/**
 * The layout to save for an arrangement. Entries for panels that aren't
 * registered now (an add-on that's off) are kept at the end, so they get
 * their place back.
 *
 * @param {Object[]} arranged From arrange().
 * @param {Object}   layout   Current saved layout.
 * @return {Object} New layout.
 */
export function toLayout( arranged, layout = {} ) {
	const ids = new Set( arranged.map( ( panel ) => panel.id ) );
	const others = ( layout.panels ?? [] ).filter(
		( saved ) => saved && ! ids.has( saved.id )
	);

	return {
		...layout,
		panels: [
			...arranged.map( ( { id, column, visible } ) => ( {
				id,
				visible,
				column: column === 'side' ? 'side' : 'main',
			} ) ),
			...others,
		].slice( 0, 50 ),
	};
}

/**
 * The visible panels of one column, in order.
 *
 * @param {Object[]} arranged From arrange().
 * @param {string}   column   top, main or side.
 * @return {Object[]} Panels.
 */
export function inColumn( arranged, column ) {
	return arranged.filter(
		( panel ) => panel.visible && panel.column === column
	);
}

/**
 * Moves a panel up or down among the visible panels of its column.
 *
 * @param {Object[]} arranged From arrange().
 * @param {string}   id       Panel id.
 * @param {number}   by       -1 (up) or 1 (down).
 * @return {Object[]} New arrangement (the same one when it can't move).
 */
export function move( arranged, id, by ) {
	const panel = arranged.find( ( item ) => item.id === id );

	if ( ! panel || panel.column === 'top' ) {
		return arranged;
	}

	const column = inColumn( arranged, panel.column );
	const at = column.findIndex( ( item ) => item.id === id );
	const target = column[ at + by ];

	if ( ! target ) {
		return arranged;
	}

	return placeBefore(
		arranged,
		id,
		by < 0 ? target.id : ( column[ at + by + 1 ]?.id ?? null ),
		panel.column
	);
}

/**
 * Puts a panel in a column before another panel (or at the column's end).
 *
 * @param {Object[]}    arranged From arrange().
 * @param {string}      id       Panel to move.
 * @param {string|null} beforeId Panel it goes before, or null for the end.
 * @param {string}      column   main or side.
 * @return {Object[]} New arrangement.
 */
export function placeBefore( arranged, id, beforeId, column ) {
	const panel = arranged.find( ( item ) => item.id === id );

	if ( ! panel || panel.column === 'top' || id === beforeId ) {
		return arranged;
	}

	const moved = { ...panel, column: column === 'side' ? 'side' : 'main' };
	const rest = arranged.filter( ( item ) => item.id !== id );
	let at = beforeId ? rest.findIndex( ( item ) => item.id === beforeId ) : -1;

	if ( at < 0 ) {
		// After the last panel of that column, or at the very end.
		const last = rest.reduce(
			( found, item, index ) =>
				item.column === moved.column ? index : found,
			-1
		);
		at = last < 0 ? rest.length : last + 1;
	}

	return [ ...rest.slice( 0, at ), moved, ...rest.slice( at ) ];
}

/**
 * Shows or hides a panel.
 *
 * @param {Object[]} arranged From arrange().
 * @param {string}   id       Panel id.
 * @param {boolean}  visible  Whether it shows.
 * @return {Object[]} New arrangement.
 */
export function setVisible( arranged, id, visible ) {
	return arranged.map( ( panel ) =>
		panel.id === id ? { ...panel, visible } : panel
	);
}

/**
 * Where a panel is among the visible panels of its column.
 *
 * @param {Object[]} arranged From arrange().
 * @param {string}   id       Panel id.
 * @return {{ position: number, count: number, column: string }} 1-based.
 */
export function positionOf( arranged, id ) {
	const panel = arranged.find( ( item ) => item.id === id );
	const column = panel ? inColumn( arranged, panel.column ) : [];

	return {
		position: column.findIndex( ( item ) => item.id === id ) + 1,
		count: column.length,
		column: panel?.column ?? 'main',
	};
}

/**
 * The tiles to show: the saved choice (or the defaults), in that order,
 * limited to registered tiles and to `max`.
 *
 * @param {Object[]} tiles    Registered tiles ({ id }).
 * @param {Object}   layout   Saved layout.
 * @param {string[]} defaults Default tile ids.
 * @param {number}   max      Most tiles at once.
 * @return {string[]} Tile ids.
 */
export function chosenTiles( tiles, layout, defaults, max = 5 ) {
	const known = new Set( tiles.map( ( tile ) => tile.id ) );
	const wanted = Array.isArray( layout?.tiles ) ? layout.tiles : defaults;

	return [ ...new Set( wanted ) ]
		.filter( ( id ) => known.has( id ) )
		.slice( 0, max );
}

/**
 * Turns a tile on or off, keeping the order of the registered tiles.
 *
 * @param {Object[]} tiles  Registered tiles.
 * @param {string[]} chosen Current choice.
 * @param {string}   id     Tile id.
 * @param {boolean}  on     Show it.
 * @param {number}   max    Most tiles at once.
 * @return {string[]} New choice.
 */
export function toggleTile( tiles, chosen, id, on, max = 5 ) {
	const next = new Set( chosen );

	if ( on ) {
		if ( next.size >= max ) {
			return chosen;
		}
		next.add( id );
	} else {
		next.delete( id );
	}

	return tiles
		.map( ( tile ) => tile.id )
		.filter( ( item ) => next.has( item ) );
}
