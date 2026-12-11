/**
 * The summary tiles. Each one: { id, label, value( summary ), note( summary,
 * context ), requiresPro }. An add-on adds its own through the JS filter
 * `modalKit.dashboard.tiles`. At most five show at once.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { applyFilters } from '@wordpress/hooks';

import { change, daysBetween, number, percent, shortDay } from './format';

/**
 * Under the times-shown number: "Counting since Dec 3" for the first 30
 * days, then the change on the previous period. While modals are paused,
 * says nothing is counted.
 *
 * @param {Object} summary   Summary from the REST route.
 * @param {Object} [context] Dashboard context.
 * @return {Object|string} { text, trend } or ''.
 */
function shownNote( summary, context ) {
	const { since, range, totals, previous } = summary;

	if ( context?.pause?.paused ) {
		return __( 'nothing counted while paused', 'modal-kit' );
	}

	if ( since && daysBetween( since, range.to ) <= 30 ) {
		return sprintf(
			/* translators: %s: date, e.g. Dec 3. */
			__( 'Counting since %s', 'modal-kit' ),
			shortDay( since )
		);
	}

	const diff = change( totals.shown, previous.shown );

	if ( diff === null ) {
		return '';
	}

	return {
		trend: diff >= 0 ? 'up' : 'down',
		text: sprintf(
			/* translators: 1: change in percent, 2: number of days. */
			__( '%1$d%% on previous %2$d days', 'modal-kit' ),
			Math.abs( diff ),
			range.days
		),
	};
}

/**
 * Free's tiles.
 *
 * @return {Object[]} Tiles.
 */
function ownTiles() {
	return [
		{
			id: 'live',
			label: __( 'Live modals', 'modal-kit' ),
			value: ( summary, context ) =>
				context?.pause?.paused
					? sprintf(
							/* translators: %s: number of live modals. */
							__( '0 of %s', 'modal-kit' ),
							number( summary.modals.live )
						)
					: number( summary.modals.live ),
			note: ( summary, context ) => {
				const { scheduled, drafts } = summary.modals;
				const paused = context?.pause?.paused;
				const parts = paused ? [ __( 'paused', 'modal-kit' ) ] : [];

				if ( scheduled ) {
					parts.push(
						sprintf(
							/* translators: %d: number of modals. */
							__( '%d scheduled', 'modal-kit' ),
							scheduled
						)
					);
				}

				if ( drafts ) {
					parts.push(
						sprintf(
							/* translators: %d: number of drafts. */
							_n( '%d draft', '%d drafts', drafts, 'modal-kit' ),
							drafts
						)
					);
				}

				return paused
					? { tone: 'alert', text: parts.join( ' · ' ) }
					: parts.join( ' · ' );
			},
		},
		{
			id: 'shown',
			label: __( 'Times shown', 'modal-kit' ),
			value: ( summary ) => number( summary.totals.shown ),
			note: shownNote,
		},
		{
			id: 'clicks',
			label: __( 'Button clicks', 'modal-kit' ),
			value: ( summary ) => number( summary.totals.clicks ),
			note: ( summary ) =>
				summary.totals.shown
					? sprintf(
							/* translators: %s: percentage. */
							__( '%s of times shown', 'modal-kit' ),
							percent(
								summary.totals.clicks,
								summary.totals.shown
							)
						)
					: '',
		},
		{
			id: 'quick-closes',
			label: __( 'Closed straight away', 'modal-kit' ),
			value: ( summary ) =>
				percent( summary.totals.quickCloses, summary.totals.shown ),
			note: () => __( 'within 3 seconds of opening', 'modal-kit' ),
		},
		{
			id: 'mobile-share',
			label: __( 'Mobile share', 'modal-kit' ),
			value: ( summary ) =>
				percent( summary.totals.mobileShown, summary.totals.shown ),
			note: () => __( 'of times shown were on phones', 'modal-kit' ),
		},
	];
}

/**
 * Every tile, with add-ons'.
 *
 * @param {Object} context { isProActive }.
 * @return {Object[]} Tiles.
 */
export function registeredTiles( context ) {
	const tiles = applyFilters(
		'modalKit.dashboard.tiles',
		ownTiles(),
		context
	);

	return ( Array.isArray( tiles ) ? tiles : ownTiles() ).filter(
		( tile ) =>
			tile?.id &&
			typeof tile.value === 'function' &&
			( ! tile.requiresPro || context.isProActive )
	);
}
