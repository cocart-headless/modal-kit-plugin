/**
 * The layout icons stay sharp at 24 px: every straight edge sits on a whole
 * pixel, inside the 24 × 24 grid, and every layout has an icon.
 */
import { describe, expect, it } from 'vitest';

import { ICON_LAYOUTS, iconPath } from '../../src/icons/layout-paths';
import layouts from '../../schema/layouts.json';

const ARGS = { M: 2, h: 1, v: 1, l: 2, a: 7, Z: 0 };

/**
 * The straight edges of a path: horizontal ones by their y, vertical ones
 * by their x. Diagonals and arcs (rounded corners) are left out.
 *
 * @param {string} d Path data (M, h, v, l, a, Z).
 * @return {{points: number[][], horizontal: number[], vertical: number[]}} Edges.
 */
function edges( d ) {
	const tokens = d.match( /[a-zA-Z]|-?\d*\.?\d+/g );
	const points = [];
	const horizontal = [];
	const vertical = [];
	let x = 0;
	let y = 0;
	let start = [ 0, 0 ];
	let i = 0;

	while ( i < tokens.length ) {
		const command = tokens[ i++ ];
		expect( ARGS ).toHaveProperty( command );
		const args = tokens
			.slice( i, i + ARGS[ command ] )
			.map( ( value ) => Number( value ) );
		i += ARGS[ command ];

		if ( command === 'M' ) {
			[ x, y ] = args;
			start = [ x, y ];
		} else if ( command === 'h' ) {
			horizontal.push( y );
			x += args[ 0 ];
		} else if ( command === 'v' ) {
			vertical.push( x );
			y += args[ 0 ];
		} else if ( command === 'l' ) {
			x += args[ 0 ];
			y += args[ 1 ];
		} else if ( command === 'a' ) {
			x += args[ 5 ];
			y += args[ 6 ];
		} else {
			if ( y === start[ 1 ] && x !== start[ 0 ] ) {
				horizontal.push( y );
			}
			if ( x === start[ 0 ] && y !== start[ 1 ] ) {
				vertical.push( x );
			}
			[ x, y ] = start;
		}

		points.push( [ x, y ] );
	}

	return { points, horizontal, vertical };
}

describe( 'layout icons', () => {
	it( 'has one for every layout', () => {
		expect( [ ...ICON_LAYOUTS ].sort() ).toEqual(
			Object.keys( layouts.layouts ).sort()
		);
	} );

	it.each( ICON_LAYOUTS )(
		'%s has every straight edge on a pixel',
		( name ) => {
			const { horizontal, vertical } = edges( iconPath( name ) );

			expect( horizontal.length + vertical.length ).toBeGreaterThan( 0 );
			for ( const position of [ ...horizontal, ...vertical ] ) {
				expect( Number.isInteger( position ) ).toBe( true );
			}
		}
	);

	it.each( ICON_LAYOUTS )( '%s stays inside the 24 px grid', ( name ) => {
		for ( const [ x, y ] of edges( iconPath( name ) ).points ) {
			expect( x ).toBeGreaterThanOrEqual( 0 );
			expect( x ).toBeLessThanOrEqual( 24 );
			expect( y ).toBeGreaterThanOrEqual( 0 );
			expect( y ).toBeLessThanOrEqual( 24 );
		}
	} );

	it( 'draws the frame 2 px wide', () => {
		const { horizontal, vertical } = edges( iconPath( 'centered' ) );

		// Outer edges at 4 and 20, x 3 and 21; inner ones 2 px in.
		expect( horizontal.slice( 0, 4 ) ).toEqual( [ 4, 20, 6, 18 ] );
		expect( vertical.slice( 0, 4 ) ).toEqual( [ 21, 3, 19, 5 ] );
	} );
} );
