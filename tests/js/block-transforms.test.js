/**
 * Modal Kit's blocks stay out of "Transform to" (extensions/block-transforms).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock( '@wordpress/blocks', () => ( {
	getBlockType: ( name ) =>
		name === 'modal-kit/step' ? { parent: [ 'modal-kit/modal' ] } : {},
} ) );

import { excludeOwnBlocks } from '../../src/extensions/block-transforms';

const wheel = { name: 'modal-kit/prize-wheel' };
const step = { name: 'modal-kit/step' };
const text = { name: 'core/paragraph' };

const wildcard = ( extra = {} ) => ( {
	transforms: {
		from: [
			{ type: 'block', blocks: [ '*' ], isMultiBlock: true, ...extra },
		],
	},
} );

const matches = ( settings, ...blocks ) =>
	settings.transforms.from[ 0 ].isMatch( [], blocks );

describe( 'excludeOwnBlocks', () => {
	beforeEach( () => {
		vi.stubGlobal( 'window', {
			modalKitEditor: { groupsAnyBlock: true },
		} );
	} );

	it( 'leaves out one of our blocks on its own', () => {
		const columns = excludeOwnBlocks( wildcard(), 'core/columns' );

		expect( matches( columns, wheel ) ).toBe( false );
		expect( matches( columns, text ) ).toBe( true );
		expect( matches( columns, wheel, text ) ).toBe( true );
	} );

	it( 'never takes a block away from the parent it needs', () => {
		const columns = excludeOwnBlocks( wildcard(), 'core/columns' );

		expect( matches( columns, step, step ) ).toBe( false );
		expect( matches( columns, text, step ) ).toBe( false );
	} );

	it( 'keeps the transform’s own check', () => {
		const settings = excludeOwnBlocks(
			wildcard( { isMatch: () => false } ),
			'core/details'
		);

		expect( matches( settings, text ) ).toBe( false );
	} );

	it( 'passes a single block, not a list, when that’s what it gets', () => {
		const { isMatch } = excludeOwnBlocks( wildcard(), 'core/details' )
			.transforms.from[ 0 ];

		expect( isMatch( {}, wheel ) ).toBe( false );
		expect( isMatch( {}, text ) ).toBe( true );
	} );

	it( 'leaves Group alone where its menu item needs the transform', () => {
		window.modalKitEditor = {};
		const settings = wildcard();

		expect( excludeOwnBlocks( settings, 'core/group' ) ).toBe( settings );
	} );

	it( 'doesn’t change transforms from named blocks', () => {
		const settings = {
			transforms: {
				from: [ { type: 'block', blocks: [ 'core/list' ] } ],
			},
		};

		expect( excludeOwnBlocks( settings, 'core/quote' ) ).toBe( settings );
		expect( excludeOwnBlocks( {}, 'core/quote' ) ).toEqual( {} );
	} );
} );
