/**
 * The Updates screen's status: which card shows for Modal Kit and the
 * plugins that update with it.
 */
import { describe, expect, it } from 'vitest';

import { updateStatus } from '../../src/admin/components/update-status/model';

const NOW = Math.floor( Date.now() / 1000 );

const free = ( changes = {} ) => ( {
	version: '1.1.0',
	update: '',
	offline: false,
	failed: '',
	checkedAt: NOW - 60,
	pausedUntil: 0,
	pluginsUrl: 'plugins.php?plugin_status=upgrade',
	products: [],
	...changes,
} );

const pro = ( changes = {} ) => ( {
	name: 'Modal Kit Pro',
	version: '1.1.0',
	update: '',
	offline: false,
	failed: '',
	checkedAt: NOW - 60,
	licensed: true,
	licenseUrl: 'license',
	...changes,
} );

describe( 'updateStatus', () => {
	it( 'up to date: one plugin, then both', () => {
		expect( updateStatus( free() ) ).toMatchObject( {
			tone: 'ok',
			title: 'Modal Kit 1.1.0 is up to date',
		} );
		const both = updateStatus( free( { products: [ pro() ] } ) );
		expect( both.title ).toBe(
			'Modal Kit 1.1.0 and Modal Kit Pro 1.1.0 are up to date'
		);
		expect( both.detail ).toContain(
			'Updates come from ModalKitWP.com. Modal Kit Pro updates need an active license.'
		);
	} );

	it( 'an update, or updates for both', () => {
		expect(
			updateStatus( free( { update: '1.2.0', products: [ pro() ] } ) )
		).toMatchObject( {
			tone: 'new',
			kind: 'update',
			title: 'Modal Kit 1.2.0 is ready to install',
		} );
		expect(
			updateStatus(
				free( {
					update: '1.2.0',
					products: [ pro( { update: '1.2.0' } ) ],
				} )
			).title
		).toBe( 'Updates are ready for Modal Kit and Modal Kit Pro' );
	} );

	it( 'a failed check, a failed install, and pause', () => {
		expect(
			updateStatus( free( { products: [ pro( { offline: true } ) ] } ) )
		).toMatchObject( {
			tone: 'warn',
			title: 'Couldn’t check for updates',
		} );
		expect( updateStatus( free( { failed: '1.2.0' } ) ) ).toMatchObject( {
			tone: 'bad',
			title: 'Modal Kit 1.2.0 didn’t install',
		} );
		expect(
			updateStatus( free( { pausedUntil: NOW + 86400 } ) ).tone
		).toBe( 'paused' );
	} );

	it( 'says when a plugin’s license is off', () => {
		expect(
			updateStatus( free( { products: [ pro( { licensed: false } ) ] } ) )
		).toMatchObject( {
			tone: 'warn',
			kind: 'license',
			url: 'license',
			title: 'Modal Kit 1.1.0 is up to date · Modal Kit Pro updates are off',
		} );
	} );

	it( 'never names the package server', () => {
		const texts = [
			free(),
			free( { products: [ pro() ] } ),
			free( { offline: true } ),
			free( { failed: '1.2.0' } ),
		].map( ( state ) => JSON.stringify( updateStatus( state ) ) );

		texts.forEach( ( text ) =>
			expect( text ).not.toContain( 'cocartheadless' )
		);
	} );
} );
