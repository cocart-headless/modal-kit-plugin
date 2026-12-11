// @vitest-environment jsdom

/**
 * Usage counts in the browser: batches of at most 50, sent with sendBeacon
 * every 15 seconds and when the page goes away, with fetch as a fallback.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const URL = 'https://example.test/wp-json/modal-kit/v1/events';

async function load() {
	vi.resetModules();
	return import( '../../src/runtime/stats' );
}

async function bodies( calls ) {
	return Promise.all(
		calls.map( async ( [ , blob ] ) => JSON.parse( await blob.text() ) )
	);
}

const event = ( type = 'shown' ) => ( { type, modal: 7, device: 'desktop' } );

describe( 'usage counts', () => {
	beforeEach( () => {
		vi.useFakeTimers();
	} );

	afterEach( () => {
		vi.useRealTimers();
		delete window.navigator.sendBeacon;
	} );

	it( 'sends nothing until 15 seconds pass', async () => {
		const beacon = vi.fn( () => true );
		window.navigator.sendBeacon = beacon;
		const stats = await load();

		stats.start( URL );
		stats.count( event() );
		stats.count( event( 'click' ) );
		expect( beacon ).not.toHaveBeenCalled();

		vi.advanceTimersByTime( 15000 );
		expect( beacon ).toHaveBeenCalledTimes( 1 );
		expect( beacon.mock.calls[ 0 ][ 0 ] ).toBe( URL );
		expect( await bodies( beacon.mock.calls ) ).toEqual( [
			{ events: [ event(), event( 'click' ) ] },
		] );

		vi.advanceTimersByTime( 15000 );
		expect( beacon ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'sends at once when 50 are waiting, and when the page is hidden', async () => {
		const beacon = vi.fn( () => true );
		window.navigator.sendBeacon = beacon;
		const stats = await load();

		stats.start( URL );

		for ( let i = 0; i < 52; i++ ) {
			stats.count( event() );
		}

		expect( beacon ).toHaveBeenCalledTimes( 1 );
		expect(
			( await bodies( beacon.mock.calls ) )[ 0 ].events
		).toHaveLength( 50 );

		window.dispatchEvent( new window.Event( 'pagehide' ) );
		expect( beacon ).toHaveBeenCalledTimes( 2 );
		expect(
			( await bodies( beacon.mock.calls ) )[ 1 ].events
		).toHaveLength( 2 );
	} );

	it( 'falls back to fetch, and never throws when that fails', async () => {
		window.navigator.sendBeacon = vi.fn( () => false );
		const fetch = vi
			.spyOn( window, 'fetch' )
			.mockImplementation( () =>
				Promise.reject( new Error( 'offline' ) )
			);
		const stats = await load();

		stats.start( URL );
		stats.count( event() );
		vi.advanceTimersByTime( 15000 );

		expect( fetch ).toHaveBeenCalledWith(
			URL,
			expect.objectContaining( { method: 'POST', keepalive: true } )
		);
		expect( JSON.parse( fetch.mock.calls[ 0 ][ 1 ].body ) ).toEqual( {
			events: [ event() ],
		} );
		// The rejected fetch is caught: no unhandled rejection.
		await vi.advanceTimersByTimeAsync( 0 );
	} );
} );
