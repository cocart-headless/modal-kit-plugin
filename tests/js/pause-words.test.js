/**
 * Pause all's words and its first resume time (admin/pause/words.js).
 */
import { describe, expect, it } from 'vitest';

import {
	defaultChoice,
	historyLine,
	pauseText,
	shortLine,
} from '../../src/admin/pause/words';

describe( 'pauseText', () => {
	it( 'counts the live modals that stop', () => {
		expect( pauseText( 1 ) ).toMatch( /^1 live modal stops showing/ );
		expect( pauseText( 3 ) ).toMatch( /^3 live modals stop showing/ );
	} );

	it( 'says what happens when none is live', () => {
		expect( pauseText( 0 ) ).toMatch( /^No modal is live right now\./ );
		expect( pauseText( undefined ) ).toMatch( /^No modal is live/ );
	} );
} );

describe( 'defaultChoice', () => {
	it( 'picks the time the site marks, else the first', () => {
		expect(
			defaultChoice( [
				{ at: 100, default: false },
				{ at: 200, default: true },
			] )
		).toBe( 200 );
		expect(
			defaultChoice( [
				{ at: 100, default: false },
				{ at: 200, default: false },
			] )
		).toBe( 100 );
	} );

	it( 'is 0 when nothing is offered', () => {
		expect( defaultChoice( [] ) ).toBe( 0 );
		expect( defaultChoice( undefined ) ).toBe( 0 );
	} );
} );

describe( 'shortLine', () => {
	it( 'says since when, and when it resumes', () => {
		expect( shortLine( { since: '13:40', resumes: '' } ) ).toBe(
			'Since 13:40'
		);
		expect(
			shortLine( { since: '13:40', resumes: 'today at 18:00' } )
		).toBe( 'Since 13:40 · resumes today at 18:00' );
	} );
} );

describe( 'historyLine', () => {
	it( 'names who paused, and why', () => {
		expect(
			historyLine( {
				action: 'pause',
				by: 'Ana',
				when: 'today at 13:40',
				reason: 'Checkout bug',
			} )
		).toBe( 'Paused by Ana today at 13:40 for “Checkout bug”' );
		expect(
			historyLine( {
				action: 'pause',
				by: 'Ana',
				when: 'today at 13:40',
				reason: '',
			} )
		).toBe( 'Paused by Ana today at 13:40' );
	} );

	it( 'tells a resume on its own from one by a person', () => {
		expect(
			historyLine( {
				action: 'resume',
				by: '',
				when: 'today at 18:00',
				auto: true,
			} )
		).toBe( 'Resumed on its own today at 18:00' );
		expect(
			historyLine( {
				action: 'resume',
				by: 'Ben',
				when: 'today at 15:02',
				auto: false,
			} )
		).toBe( 'Resumed by Ben today at 15:02' );
	} );
} );
