/**
 * The Settings page's logic without its markup: counting unsaved changes,
 * search, merging add-on sections and the frequency summary.
 */
import { __, _n, _x, sprintf } from '@wordpress/i18n';

import schema from '../../../schema/settings.json';

const isObject = ( value ) =>
	value !== null && typeof value === 'object' && ! Array.isArray( value );

/**
 * How many settings differ between two values of one option. An object
 * option counts each changed key, against its defaults where they're known.
 *
 * @param {string}  key    Option name.
 * @param {unknown} before Saved value.
 * @param {unknown} after  Edited value.
 * @return {number} Changed settings.
 */
export function countChanges( key, before, after ) {
	if ( ! isObject( before ) || ! isObject( after ) ) {
		return JSON.stringify( before ) === JSON.stringify( after ) ? 0 : 1;
	}

	const defaults = schema[ key.replace( /^modal_kit_/, '' ) ]?.default ?? {};
	const saved = { ...defaults, ...before };
	const edited = { ...defaults, ...after };

	return [
		...new Set( [ ...Object.keys( saved ), ...Object.keys( edited ) ] ),
	].filter(
		( name ) =>
			JSON.stringify( saved[ name ] ) !== JSON.stringify( edited[ name ] )
	).length;
}

/**
 * Names joined into a list: "General, Display".
 *
 * @param {string[]} names Names.
 * @return {string} List.
 */
export function listOf( names ) {
	return names.reduce( ( list, name ) =>
		sprintf(
			/* translators: 1: list so far, 2: next item. */
			_x( '%1$s, %2$s', 'list of items', 'modal-kit' ),
			list,
			name
		)
	);
}

/**
 * Sections after add-ons built for Modal Kit 1.0 have added their tabs:
 * those tabs are marked legacy, so the page draws them in a card.
 *
 * @param {Object[]} own  Modal Kit's own sections.
 * @param {unknown}  tabs What the `modalKit.settingsTabs` filter returned.
 * @return {Object[]} Sections.
 */
export function withLegacyTabs( own, tabs ) {
	const names = own.map( ( section ) => section.name );

	return ( Array.isArray( tabs ) ? tabs : own ).map( ( tab ) =>
		names.includes( tab?.name ) ? tab : { ...tab, legacy: true }
	);
}

/**
 * Drops anything that can't be shown: no name or no component.
 *
 * @param {unknown}  sections What the `modalKit.settings.sections` filter returned.
 * @param {Object[]} fallback Sections to use if that isn't a list.
 * @return {Object[]} Sections.
 */
export function usableSections( sections, fallback ) {
	return ( Array.isArray( sections ) ? sections : fallback ).filter(
		( section ) => section?.name && section?.Component
	);
}

/**
 * The option names a section edits.
 *
 * @param {Object} section Section.
 * @return {string[]} Option names.
 */
export function sectionOptions( section ) {
	return (
		section.options ?? [
			`modal_kit_${ section.name }`,
			`modal_kit_pro_${ section.name }`,
		]
	);
}

/**
 * What search can find: every section's own entries, and each section by
 * its title.
 *
 * @param {Object[]} sections Sections.
 * @return {Object[]} { section, anchor, label, keywords }.
 */
export function searchIndex( sections ) {
	return sections.flatMap( ( section ) => [
		...( section.search ?? [] ).map( ( item ) => ( {
			...item,
			section: section.name,
		} ) ),
		{
			section: section.name,
			anchor: '',
			label: section.title,
			keywords: section.hint ?? '',
		},
	] );
}

/**
 * Entries that match what was typed: every word must appear in the label
 * or the keywords. Rows come before whole sections.
 *
 * @param {Object[]} index Search index.
 * @param {string}   query What was typed.
 * @param {number}   [max] Most results.
 * @return {Object[]} Matching entries.
 */
export function search( index, query, max = 8 ) {
	const words = query.trim().toLowerCase().split( /\s+/ ).filter( Boolean );

	if ( ! words.length || query.trim().length < 2 ) {
		return [];
	}

	return index
		.filter( ( item ) => {
			const text = `${ item.label } ${ item.keywords }`.toLowerCase();
			return words.every( ( word ) => text.includes( word ) );
		} )
		.sort( ( a, b ) => Number( ! a.anchor ) - Number( ! b.anchor ) )
		.slice( 0, max );
}

/**
 * What a site with no auto-open limit and no memory of closed modals is
 * offered instead. Nothing changes until someone presses the button.
 */
export const RECOMMENDED = { autoOpenLimit: 1, remember: 'browser' };

/**
 * Whether the General settings let the same modal open on every page.
 *
 * @param {Object} general modal_kit_general, with defaults.
 * @return {boolean} Whether to offer the recommended values.
 */
export function isRisky( general ) {
	return general.autoOpenLimit === 0 && general.remember === 'none';
}

/**
 * What visitors get with these settings, in two or three sentences.
 *
 * @param {Object} general modal_kit_general, with defaults.
 * @return {string} Summary.
 */
export function frequencySummary( general ) {
	const limit = general.autoOpenLimit
		? sprintf(
				/* translators: %d: number of modals. */
				_n(
					'Visitors get at most %d modal that opens by itself per page view',
					'Visitors get at most %d modals that open by themselves per page view',
					general.autoOpenLimit,
					'modal-kit'
				),
				general.autoOpenLimit
			)
		: __(
				'Visitors get every modal that opens by itself on a page, as its triggers allow',
				'modal-kit'
			);
	const gap = general.cooldown
		? sprintf(
				/* translators: 1: the sentence so far, 2: number of seconds. */
				_n(
					'%1$s, at least %2$d second apart.',
					'%1$s, at least %2$d seconds apart.',
					general.cooldown,
					'modal-kit'
				),
				limit,
				general.cooldown
			)
		: sprintf(
				/* translators: %s: the sentence so far. */
				__( '%s.', 'modal-kit' ),
				limit
			);
	const memory =
		general.remember === 'browser'
			? __(
					'Each modal’s Frequency rule decides when one they’ve seen opens again.',
					'modal-kit'
				)
			: __(
					'Modals ignore their Frequency rule, so one they’ve closed can open again on the next page view.',
					'modal-kit'
				);

	return `${ gap } ${ memory } ${ __(
		'Modals opened from a link or button always open.',
		'modal-kit'
	) }`;
}

/**
 * The rows only people who can manage the site see.
 */
export const ADMIN_ONLY_ROWS = [
	'modal-kit-row-export',
	'modal-kit-row-import',
	'modal-kit-row-wizard',
	'modal-kit-row-uninstall',
];

/**
 * The sections without what only people who can manage the site see.
 *
 * @param {Object[]} sections Sections.
 * @return {Object[]} Sections.
 */
export function withoutAdminOnly( sections ) {
	return sections
		.filter( ( section ) => section.name !== 'updates' )
		.map( ( section ) => ( {
			...section,
			search: ( section.search ?? [] ).filter(
				( item ) => ! ADMIN_ONLY_ROWS.includes( item.anchor )
			),
		} ) );
}
