/**
 * The editor guide's pages for each start (editor/guide/pages.js), and how
 * the template chooser hands the start over (editor/guide/start.js).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { guideTexts } from '../../src/editor/guide/pages';

describe( 'guideTexts', () => {
	it( 'has five pages, the first for the start', () => {
		const template = guideTexts( 'template:modal-kit/sale', 'Sale', 0 );
		const blank = guideTexts( 'blank', '', 0 );

		expect( template.map( ( page ) => page.art ) ).toEqual( [
			'modal',
			'layouts',
			'triggers',
			'who',
			'publish',
		] );
		expect( blank[ 0 ].art ).toBe( 'blank' );
		expect( blank[ 0 ].heading ).toBe( 'A blank modal' );
		expect( blank.slice( 1 ) ).toEqual( template.slice( 1 ) );
	} );

	it( 'names the template when it is known', () => {
		expect(
			guideTexts( 'template:x', 'Autumn sale', 0 )[ 0 ].text
		).toMatch(
			/^This is the Autumn sale template, built from normal blocks\./
		);
		expect( guideTexts( '', '', 0 )[ 0 ].text ).toMatch(
			/^It’s built from normal blocks\./
		);
	} );

	it( 'mentions the site-wide limit only when there is one', () => {
		const who = ( limit ) =>
			guideTexts( 'blank', '', limit ).find(
				( page ) => page.art === 'who'
			).text;

		expect( who( 0 ) ).not.toMatch( /site-wide limit/ );
		expect( who( 1 ) ).toMatch(
			/limit of 1 modal opening by itself per page still applies\.$/
		);
		expect( who( 2 ) ).toMatch(
			/limit of 2 modals opening by themselves per page still applies\.$/
		);
	} );

	it( 'leaves out Add to cart', () => {
		const words = JSON.stringify( guideTexts( 'blank', '', 1 ) );

		expect( words ).not.toMatch( /cart/i );
	} );
} );

describe( 'start', () => {
	afterEach( () => {
		vi.unstubAllGlobals();
		vi.resetModules();
	} );

	it( 'keeps the start until the guide takes it, once', async () => {
		const events = [];

		vi.stubGlobal( 'window', {
			CustomEvent: class {
				constructor( type, init ) {
					this.type = type;
					this.detail = init?.detail;
				}
			},
			dispatchEvent: ( event ) => events.push( event ),
		} );

		const { patternOf, startedFrom, takePending, START_EVENT } =
			await import( '../../src/editor/guide/start' );

		expect( takePending() ).toBeNull();

		startedFrom( 'template:modal-kit/autumn-sale' );
		expect( events ).toEqual( [
			expect.objectContaining( {
				type: START_EVENT,
				detail: { source: 'template:modal-kit/autumn-sale' },
			} ),
		] );
		expect( takePending() ).toBe( 'template:modal-kit/autumn-sale' );
		expect( takePending() ).toBeNull();

		expect( patternOf( 'template:modal-kit/autumn-sale' ) ).toBe(
			'modal-kit/autumn-sale'
		);
		expect( patternOf( 'blank' ) ).toBe( '' );
		expect( patternOf( undefined ) ).toBe( '' );
	} );
} );
