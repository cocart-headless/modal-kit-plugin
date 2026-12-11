/**
 * The Settings page's logic: unsaved changes, search, add-on sections and
 * the frequency summary.
 */
import { describe, expect, it } from 'vitest';

import {
	RECOMMENDED,
	countChanges,
	frequencySummary,
	isRisky,
	listOf,
	search,
	searchIndex,
	sectionOptions,
	usableSections,
	withLegacyTabs,
} from '../../src/admin/settings/model';
import schema from '../../schema/settings.json';

const GENERAL = schema.general.default;
const Component = () => null;

describe( 'countChanges', () => {
	it( 'counts each changed key of an option', () => {
		expect(
			countChanges( 'modal_kit_general', GENERAL, {
				...GENERAL,
				cooldown: 90,
				autoOpenLimit: 3,
			} )
		).toBe( 2 );
	} );

	it( 'counts nothing when an edit puts the saved value back', () => {
		expect(
			countChanges( 'modal_kit_general', GENERAL, { ...GENERAL } )
		).toBe( 0 );
	} );

	it( 'treats a key missing from the saved option as its default', () => {
		const { cooldown, ...older } = GENERAL;

		expect( cooldown ).toBe( 20 );
		expect(
			countChanges( 'modal_kit_general', older, { ...GENERAL } )
		).toBe( 0 );
	} );

	it( 'compares arrays as one setting', () => {
		expect(
			countChanges( 'modal_kit_general', GENERAL, {
				...GENERAL,
				hideForRoles: [ 'editor', 'author' ],
			} )
		).toBe( 1 );
	} );

	it( 'counts an option that isn’t an object as one setting', () => {
		expect( countChanges( 'modal_kit_pro_other', 'a', 'b' ) ).toBe( 1 );
		expect( countChanges( 'modal_kit_pro_other', 3, 3 ) ).toBe( 0 );
		expect( countChanges( 'blogname', undefined, 'x' ) ).toBe( 1 );
	} );
} );

describe( 'listOf', () => {
	it( 'joins names', () => {
		expect( listOf( [ 'General' ] ) ).toBe( 'General' );
		expect( listOf( [ 'General', 'Display', 'Tools' ] ) ).toBe(
			'General, Display, Tools'
		);
	} );
} );

describe( 'add-on sections', () => {
	const own = [
		{ name: 'general', title: 'General', Component },
		{ name: 'tools', title: 'Tools', Component },
		{ name: 'pro', title: 'Pro', Component },
	];

	it( 'marks tabs added through the 1.0 filter as legacy', () => {
		const tabs = [
			own[ 0 ],
			{ name: 'results', title: 'Results', Component },
			own[ 1 ],
			{ name: 'license', title: 'License', Component, saves: false },
		];
		const sections = withLegacyTabs( own, tabs );

		expect( sections.map( ( section ) => section.name ) ).toEqual( [
			'general',
			'results',
			'tools',
			'license',
		] );
		expect( sections.map( ( section ) => !! section.legacy ) ).toEqual( [
			false,
			true,
			false,
			true,
		] );
		expect( sections[ 3 ].saves ).toBe( false );
	} );

	it( 'keeps its own sections when a filter returns something else', () => {
		expect( withLegacyTabs( own, null ) ).toEqual( own );
		expect( usableSections( 'oops', own ) ).toEqual( own );
	} );

	it( 'drops sections without a name or a component', () => {
		expect(
			usableSections(
				[ own[ 0 ], { name: 'broken' }, null, { Component } ],
				own
			)
		).toEqual( [ own[ 0 ] ] );
	} );

	it( 'knows which options a section edits', () => {
		expect( sectionOptions( { name: 'results' } ) ).toEqual( [
			'modal_kit_results',
			'modal_kit_pro_results',
		] );
		expect(
			sectionOptions( { name: 'reports', options: [ 'x_reports' ] } )
		).toEqual( [ 'x_reports' ] );
	} );
} );

describe( 'search', () => {
	const index = searchIndex( [
		{
			name: 'general',
			title: 'General',
			hint: 'How often modals open',
			search: [
				{
					anchor: 'row-limit',
					label: 'Auto-open limit',
					keywords: 'frequency popups',
				},
			],
		},
		{
			name: 'display',
			title: 'Display',
			search: [
				{
					anchor: 'row-z',
					label: 'Stacking (z-index)',
					keywords: 'sticky header',
				},
			],
		},
		{ name: 'results', title: 'Results' },
	] );

	it( 'finds a row by its label or its keywords', () => {
		expect( search( index, 'z-index' ) ).toEqual( [
			expect.objectContaining( { section: 'display', anchor: 'row-z' } ),
		] );
		expect( search( index, 'STICKY' )[ 0 ].anchor ).toBe( 'row-z' );
		expect( search( index, 'frequency' )[ 0 ].anchor ).toBe( 'row-limit' );
	} );

	it( 'needs every word to match', () => {
		expect( search( index, 'auto limit' ) ).toHaveLength( 1 );
		expect( search( index, 'auto header' ) ).toHaveLength( 0 );
	} );

	it( 'finds sections by title, after rows', () => {
		expect( search( index, 'results' ) ).toEqual( [
			{ section: 'results', anchor: '', label: 'Results', keywords: '' },
		] );
		expect(
			search( index, 'open' ).map( ( result ) => result.anchor )
		).toEqual( [ 'row-limit', '' ] );
	} );

	it( 'waits for two characters and caps the list', () => {
		expect( search( index, 'z' ) ).toEqual( [] );
		expect( search( index, '   ' ) ).toEqual( [] );
		expect( search( index, 'e', 1 ) ).toEqual( [] );
		expect( search( index, 'ge', 1 ) ).toHaveLength( 1 );
	} );
} );

describe( 'frequency', () => {
	it( 'offers the recommended values only when both are risky', () => {
		expect( isRisky( GENERAL ) ).toBe( false );
		expect(
			isRisky( { ...GENERAL, autoOpenLimit: 0, remember: 'none' } )
		).toBe( true );
		expect( isRisky( { ...GENERAL, autoOpenLimit: 0 } ) ).toBe( false );
		expect( isRisky( { ...GENERAL, ...RECOMMENDED } ) ).toBe( false );
	} );

	it( 'recommends the defaults', () => {
		expect( RECOMMENDED ).toEqual( {
			autoOpenLimit: GENERAL.autoOpenLimit,
			remember: GENERAL.remember,
		} );
	} );

	it( 'sums up the defaults', () => {
		expect( frequencySummary( GENERAL ) ).toBe(
			'Visitors get at most 1 modal that opens by itself per page view, at least 20 seconds apart. Each modal’s Frequency rule decides when one they’ve seen opens again. Modals opened from a link or button always open.'
		);
	} );

	it( 'sums up no limit, no pause and no memory', () => {
		expect(
			frequencySummary( {
				...GENERAL,
				autoOpenLimit: 0,
				cooldown: 0,
				remember: 'none',
			} )
		).toBe(
			'Visitors get every modal that opens by itself on a page, as its triggers allow. Modals ignore their Frequency rule, so one they’ve closed can open again on the next page view. Modals opened from a link or button always open.'
		);
	} );

	it( 'uses plurals', () => {
		expect(
			frequencySummary( { ...GENERAL, autoOpenLimit: 3, cooldown: 1 } )
		).toMatch(
			/^Visitors get at most 3 modals that open by themselves per page view, at least 1 second apart\./
		);
	} );
} );
