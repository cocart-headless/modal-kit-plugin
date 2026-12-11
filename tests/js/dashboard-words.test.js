/**
 * The words and positions of Needs a look, Coming up and Where they're seen
 * (admin/dashboard/words.js).
 */
import { describe, expect, it } from 'vitest';

import {
	barLabel,
	checkedLabel,
	conflictText,
	DAYS,
	listOf,
	placeOf,
	rangeOf,
	rateLine,
	sinceLabel,
	startsLabel,
} from '../../src/admin/dashboard/words';

const NOW = Date.parse( '2026-12-03T12:00:00' ) / 1000;

describe( 'checkedLabel', () => {
	it.each( [
		[ 0, 'Not checked yet' ],
		[ NOW - 20, 'Checked just now' ],
		[ NOW - 60, 'Checked 1 minute ago' ],
		[ NOW - 6 * 60, 'Checked 6 minutes ago' ],
		[ NOW - 3 * 3600, 'Checked 3 hours ago' ],
		[ Date.parse( '2026-11-29T09:00:00' ) / 1000, 'Checked Nov 29' ],
	] )( '%i', ( checked, words ) => {
		expect( checkedLabel( checked, NOW ) ).toBe( words );
	} );
} );

describe( 'sinceLabel', () => {
	it( 'says the time for today and the date before', () => {
		const morning = Date.parse( '2026-12-03T09:12:00' ) / 1000;
		const earlier = Date.parse( '2026-11-19T09:12:00' ) / 1000;

		expect(
			sinceLabel( { since: morning, severity: 'error' }, NOW )
		).toMatch( /^since 0?9:12/ );
		expect( sinceLabel( { since: earlier, severity: 'error' }, NOW ) ).toBe(
			'since Nov 19'
		);
		expect(
			sinceLabel( { since: earlier, severity: 'warning' }, NOW )
		).toBe( 'found Nov 19' );
	} );
} );

describe( 'startsLabel', () => {
	it( 'counts whole days, at least one', () => {
		expect(
			startsLabel(
				{ starts: '2026-12-20 00:00', at: NOW + 16.5 * 86400 },
				NOW
			)
		).toBe( 'Goes live Dec 20 at 00:00 · 17 days' );
		expect(
			startsLabel( { starts: '2026-12-03 18:00', at: NOW + 3600 }, NOW )
		).toBe( 'Goes live Dec 3 at 18:00 · 1 day' );
	} );
} );

describe( 'rangeOf and listOf', () => {
	it( 'shortens the month when it stays the same', () => {
		expect( rangeOf( '2026-12-20', '2026-12-24' ) ).toBe( 'Dec 20 – 24' );
		expect( rangeOf( '2026-12-20', '2027-01-02' ) ).toBe(
			'Dec 20 – Jan 2'
		);
		expect( rangeOf( '2026-12-31', '2026-12-31' ) ).toBe( 'Dec 31' );
		expect( rangeOf( '2026-12-31', '' ) ).toBe( 'Dec 31' );
	} );

	it( 'joins names', () => {
		expect( listOf( [ 'A', 'B' ] ) ).toBe( 'A and B' );
		expect( listOf( [ 'A', 'B', 'C' ] ) ).toBe( 'A, B, and C' );
	} );
} );

describe( 'barLabel', () => {
	const row = ( extra ) => ( {
		status: 'live',
		covers: true,
		label: 'Centered',
		from: '2026-12-03',
		to: '',
		starts: '',
		ends: '',
		...extra,
	} );

	it.each( [
		[ { ends: '2026-12-07 23:59' }, 'Ends Dec 7' ],
		[
			{
				status: 'scheduled',
				starts: '2026-12-10 00:00',
				ends: '2026-12-24 23:59',
			},
			'Dec 10 – 24',
		],
		[ { status: 'scheduled', starts: '2026-12-31 00:00' }, 'From Dec 31' ],
		[ {}, 'Live · no end date' ],
		[
			{
				covers: false,
				label: 'Bar',
				starts: '2026-12-20 00:00',
				ends: '2027-01-02 00:00',
			},
			'Dec 20 – Jan 2 · Bar',
		],
		[ { status: 'draft', from: '' }, 'Draft · no dates set' ],
		[
			{ status: 'draft', starts: '2026-12-10 00:00' },
			'Draft · From Dec 10',
		],
	] )( '%o', ( extra, words ) => {
		expect( barLabel( row( extra ) ) ).toBe( words );
	} );
} );

describe( 'placeOf', () => {
	it( 'places days on the 30-day track', () => {
		expect( DAYS ).toBe( 30 );
		expect( placeOf( '2026-12-03', '2026-12-03', '2026-12-03' ) ).toEqual( {
			left: 0,
			width: ( 1 / 30 ) * 100,
		} );
		expect( placeOf( '2026-12-03', '2026-12-10', '2026-12-24' ) ).toEqual( {
			left: ( 7 / 30 ) * 100,
			width: ( 15 / 30 ) * 100,
		} );
		// No end inside the window: to the end of the track.
		expect( placeOf( '2026-12-03', '2026-12-31', '' ) ).toEqual( {
			left: ( 28 / 30 ) * 100,
			width: ( 2 / 30 ) * 100,
		} );
	} );
} );

describe( 'conflictText', () => {
	it( 'says what happens for two modals and for more', () => {
		const two = {
			titles: [ 'Christmas gift guide', 'Holiday hours' ],
			where: 'on the homepage',
			always: false,
		};

		expect( conflictText( two, 1 ) ).toBe(
			'Christmas gift guide and Holiday hours both wait to open on the homepage, but only 1 modal opens by itself per page, so whichever opens first holds the other back until a later page.'
		);
		expect( conflictText( { ...two, always: true }, 1 ) ).toMatch(
			/can keep the other from ever appearing\.$/
		);
		expect( conflictText( { ...two, titles: [ 'A', 'B', 'C' ] }, 2 ) ).toBe(
			'A, B, and C all wait to open on the homepage, but only 2 modals open by themselves per page, so whichever open first hold the others back until a later page.'
		);
	} );
} );

describe( 'rateLine', () => {
	it( 'is the click rate on one device', () => {
		const row = {
			shown: { mobile: 1000, desktop: 0 },
			clicks: { mobile: 59, desktop: 0 },
		};

		expect( rateLine( row, 'mobile' ) ).toBe( '5.9% on mobile' );
		expect( rateLine( row, 'desktop' ) ).toBe( '— on desktop' );
	} );
} );
