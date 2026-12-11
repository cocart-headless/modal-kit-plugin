/**
 * The Dashboard's layout model and number formats.
 */
import { describe, expect, it } from 'vitest';

import {
	arrange,
	chosenTiles,
	inColumn,
	move,
	placeBefore,
	positionOf,
	setVisible,
	toggleTile,
	toLayout,
} from '../../src/admin/dashboard/model';
import { change, daysBetween, percent } from '../../src/admin/dashboard/format';

const PANELS = [
	{ id: 'summary', defaultColumn: 'top' },
	{ id: 'modals', defaultColumn: 'main' },
	{ id: 'setup', defaultColumn: 'side' },
	{ id: 'pro-note', defaultColumn: 'side' },
];

const ids = ( list ) => list.map( ( panel ) => panel.id );

describe( 'arrange', () => {
	it( 'uses the default order and columns with nothing saved', () => {
		const arranged = arrange( PANELS, {} );

		expect( ids( inColumn( arranged, 'main' ) ) ).toEqual( [ 'modals' ] );
		expect( ids( inColumn( arranged, 'side' ) ) ).toEqual( [
			'setup',
			'pro-note',
		] );
		expect( ids( inColumn( arranged, 'top' ) ) ).toEqual( [ 'summary' ] );
	} );

	it( 'follows the saved order, hides hidden panels and adds new ones', () => {
		const arranged = arrange( PANELS, {
			panels: [
				{ id: 'pro-note', visible: true, column: 'main' },
				{ id: 'gone', visible: true, column: 'side' },
				{ id: 'setup', visible: false, column: 'side' },
				{ id: 'summary', visible: true, column: 'side' },
			],
		} );

		expect( ids( arranged ) ).toEqual( [
			'pro-note',
			'setup',
			'summary',
			'modals',
		] );
		expect( ids( inColumn( arranged, 'main' ) ) ).toEqual( [
			'pro-note',
			'modals',
		] );
		expect( inColumn( arranged, 'side' ) ).toEqual( [] );
		// The top row can't move.
		expect( arranged.find( ( p ) => p.id === 'summary' ).column ).toBe(
			'top'
		);
	} );

	it( 'keeps panels that are off now when saving', () => {
		const layout = {
			panels: [ { id: 'gone', visible: true, column: 'side' } ],
			tiles: [ 'shown' ],
		};
		const saved = toLayout( arrange( PANELS, layout ), layout );

		expect( saved.tiles ).toEqual( [ 'shown' ] );
		expect( ids( saved.panels ) ).toEqual( [
			'summary',
			'modals',
			'setup',
			'pro-note',
			'gone',
		] );
		expect( saved.panels[ 0 ].column ).toBe( 'main' );
	} );
} );

describe( 'moving panels', () => {
	const extra = [
		...PANELS,
		{ id: 'coming-up', defaultColumn: 'side' },
		{ id: 'needs', defaultColumn: 'main' },
	];

	it( 'moves up and down within a column', () => {
		const arranged = arrange( extra, {} );
		const down = move( arranged, 'setup', 1 );

		expect( ids( inColumn( down, 'side' ) ) ).toEqual( [
			'pro-note',
			'setup',
			'coming-up',
		] );
		expect( positionOf( down, 'setup' ) ).toEqual( {
			position: 2,
			count: 3,
			column: 'side',
		} );

		const last = move( move( down, 'setup', 1 ), 'setup', 1 );
		expect( ids( inColumn( last, 'side' ) ) ).toEqual( [
			'pro-note',
			'coming-up',
			'setup',
		] );

		const up = move( last, 'setup', -1 );
		expect( ids( inColumn( up, 'side' ) ) ).toEqual( [
			'pro-note',
			'setup',
			'coming-up',
		] );
	} );

	it( 'skips hidden panels and stops at the ends', () => {
		const arranged = setVisible( arrange( extra, {} ), 'pro-note', false );

		expect( move( arranged, 'setup', -1 ) ).toBe( arranged );
		expect( move( arranged, 'summary', 1 ) ).toBe( arranged );

		const down = move( arranged, 'setup', 1 );
		expect( ids( inColumn( down, 'side' ) ) ).toEqual( [
			'coming-up',
			'setup',
		] );
	} );

	it( 'drops a panel into the other column', () => {
		const arranged = arrange( extra, {} );
		const dropped = placeBefore( arranged, 'needs', 'setup', 'side' );

		expect( ids( inColumn( dropped, 'side' ) ) ).toEqual( [
			'needs',
			'setup',
			'pro-note',
			'coming-up',
		] );
		expect( ids( inColumn( dropped, 'main' ) ) ).toEqual( [ 'modals' ] );

		const atEnd = placeBefore( dropped, 'modals', null, 'side' );
		expect( ids( inColumn( atEnd, 'side' ) ).at( -1 ) ).toBe( 'modals' );
		expect( inColumn( atEnd, 'main' ) ).toEqual( [] );

		const back = placeBefore( atEnd, 'modals', null, 'main' );
		expect( ids( inColumn( back, 'main' ) ) ).toEqual( [ 'modals' ] );
	} );
} );

describe( 'tiles', () => {
	const tiles = [
		{ id: 'live' },
		{ id: 'shown' },
		{ id: 'clicks' },
		{ id: 'quick-closes' },
		{ id: 'mobile-share' },
		{ id: 'pro-a' },
	];
	const defaults = [ 'live', 'shown', 'clicks', 'quick-closes' ];

	it( 'uses the defaults, then the saved choice', () => {
		expect( chosenTiles( tiles, {}, defaults ) ).toEqual( defaults );
		expect(
			chosenTiles(
				tiles,
				{ tiles: [ 'shown', 'nope', 'shown' ] },
				defaults
			)
		).toEqual( [ 'shown' ] );
		expect( chosenTiles( tiles, { tiles: [] }, defaults ) ).toEqual( [] );
	} );

	it( 'allows five at most and keeps the registered order', () => {
		const five = toggleTile( tiles, defaults, 'mobile-share', true );

		expect( five ).toEqual( [
			'live',
			'shown',
			'clicks',
			'quick-closes',
			'mobile-share',
		] );
		expect( toggleTile( tiles, five, 'pro-a', true ) ).toBe( five );
		expect( toggleTile( tiles, five, 'live', false ) ).toEqual( [
			'shown',
			'clicks',
			'quick-closes',
			'mobile-share',
		] );
	} );
} );

describe( 'formats', () => {
	it( 'works out changes and shares', () => {
		expect( change( 112, 100 ) ).toBe( 12 );
		expect( change( 88, 100 ) ).toBe( -12 );
		expect( change( 5, 0 ) ).toBeNull();
		expect( percent( 1, 0 ) ).toBe( '—' );
		expect( percent( 62, 1000 ) ).toMatch( /6[.,]2/ );
		expect( percent( 64, 100 ) ).toMatch( /^64/ );
		expect( daysBetween( '2026-12-01', '2026-12-30' ) ).toBe( 30 );
		expect( daysBetween( 'x', '2026-12-30' ) ).toBe( 0 );
	} );
} );
