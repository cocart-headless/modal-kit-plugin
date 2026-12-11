import { describe, expect, it } from 'vitest';

import {
	CAPS,
	accessPayload,
	columns,
	countAccessChanges,
	list,
	summary,
	toggle,
} from '../../src/admin/settings/access-model';
import {
	ADMIN_ONLY_ROWS,
	withoutAdminOnly,
} from '../../src/admin/settings/model';

const none = {
	[ CAPS.view ]: false,
	[ CAPS.edit ]: false,
	[ CAPS.publish ]: false,
	[ CAPS.pause ]: false,
	[ CAPS.settings ]: false,
};

describe( 'Access columns', () => {
	it( 'lists the five capabilities in the screen’s order', () => {
		expect( columns().map( ( col ) => col.cap ) ).toEqual( [
			'mk_view_dashboard',
			'mk_edit_modals',
			'mk_publish_modals',
			'mk_pause_all',
			'mk_manage_settings',
		] );
	} );
} );

describe( 'toggle', () => {
	it( 'ticking Publish ticks Edit', () => {
		const caps = toggle( none, CAPS.publish, true );

		expect( caps[ CAPS.publish ] ).toBe( true );
		expect( caps[ CAPS.edit ] ).toBe( true );
	} );

	it( 'unticking Edit unticks Publish', () => {
		const caps = toggle(
			{ ...none, [ CAPS.edit ]: true, [ CAPS.publish ]: true },
			CAPS.edit,
			false
		);

		expect( caps[ CAPS.edit ] ).toBe( false );
		expect( caps[ CAPS.publish ] ).toBe( false );
	} );

	it( 'unticking Publish keeps Edit, and other boxes stand alone', () => {
		const start = { ...none, [ CAPS.edit ]: true, [ CAPS.publish ]: true };

		expect( toggle( start, CAPS.publish, false )[ CAPS.edit ] ).toBe(
			true
		);
		expect( toggle( none, CAPS.pause, true ) ).toEqual( {
			...none,
			[ CAPS.pause ]: true,
		} );
		// The original is left alone.
		expect( none[ CAPS.pause ] ).toBe( false );
	} );
} );

describe( 'summary', () => {
	const role = ( label, caps ) => ( {
		label,
		caps: { ...none, ...caps },
	} );

	it( 'names who drafts and who publishes', () => {
		expect(
			summary( [
				role( 'Administrator', {
					[ CAPS.edit ]: true,
					[ CAPS.publish ]: true,
				} ),
				role( 'Shop manager', { [ CAPS.edit ]: true } ),
				role( 'Editor', {
					[ CAPS.edit ]: true,
					[ CAPS.publish ]: true,
				} ),
				role( 'Author', {} ),
			] )
		).toBe(
			'Can draft modals: Shop manager. Can publish them: Administrator and Editor.'
		);
	} );

	it( 'says nothing when nobody only drafts', () => {
		expect(
			summary( [
				role( 'Administrator', {
					[ CAPS.edit ]: true,
					[ CAPS.publish ]: true,
				} ),
				role( 'Author', {} ),
			] )
		).toBe( '' );
	} );

	it( 'joins longer lists', () => {
		expect( list( [ 'A', 'B', 'C' ] ) ).toBe( 'A, B, and C' );
	} );
} );

describe( 'withoutAdminOnly', () => {
	it( 'drops Updates and the admin-only rows from search', () => {
		const sections = withoutAdminOnly( [
			{
				name: 'tools',
				search: [
					{ anchor: 'modal-kit-row-pause-all' },
					...ADMIN_ONLY_ROWS.map( ( anchor ) => ( { anchor } ) ),
				],
			},
			{ name: 'updates', search: [ { anchor: 'x' } ] },
			{ name: 'access' },
		] );

		expect( sections.map( ( section ) => section.name ) ).toEqual( [
			'tools',
			'access',
		] );
		expect( sections[ 0 ].search ).toEqual( [
			{ anchor: 'modal-kit-row-pause-all' },
		] );
		expect( sections[ 1 ].search ).toEqual( [] );
	} );
} );

describe( 'unsaved boxes', () => {
	const admin = {
		name: 'administrator',
		locked: true,
		caps: { ...none, [ CAPS.view ]: true },
	};
	const shop = { name: 'shop_manager', locked: false, caps: { ...none } };

	it( 'counts each box that differs from what is saved', () => {
		expect( countAccessChanges( [ admin, shop ], [ admin, shop ] ) ).toBe(
			0
		);

		const edited = {
			...shop,
			caps: toggle( shop.caps, CAPS.publish, true ),
		};
		// Publish brought Edit with it: two boxes.
		expect( countAccessChanges( [ admin, shop ], [ admin, edited ] ) ).toBe(
			2
		);

		// Back as it was: nothing to save.
		const back = {
			...edited,
			caps: toggle( edited.caps, CAPS.edit, false ),
		};
		expect( countAccessChanges( [ admin, shop ], [ admin, back ] ) ).toBe(
			0
		);
	} );

	it( 'sends every role but the locked ones, with what is ticked', () => {
		expect(
			accessPayload( [
				admin,
				{ ...shop, caps: { ...none, [ CAPS.view ]: true } },
			] )
		).toEqual( { shop_manager: [ CAPS.view ] } );
	} );
} );
