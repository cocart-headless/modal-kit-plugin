/**
 * The words and positions the Dashboard's Needs a look, Coming up and Where
 * they're seen panels show, kept apart from the panels so they can be
 * tested on their own.
 */
import { date as siteDate } from '@wordpress/date';
import { __, _n, sprintf } from '@wordpress/i18n';

import { daysBetween, locale, percent, shortDay } from './format';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// How many days Coming up shows.
export const DAYS = 30;

/**
 * A timestamp in the site's time zone (Settings → General), which every time
 * on the Dashboard is in.
 *
 * @param {string} format PHP date format.
 * @param {number} time   Seconds.
 * @return {string} Date or time.
 */
const inSiteZone = ( format, time ) =>
	siteDate( format, new Date( time * 1000 ) );

/**
 * A timestamp as a short date in the site's time zone, e.g. Dec 3.
 *
 * @param {number} time Seconds.
 * @return {string} Date.
 */
export function dayOf( time ) {
	return shortDay( inSiteZone( 'Y-m-d', time ) );
}

/**
 * "Checked 6 minutes ago", from a timestamp.
 *
 * @param {number} checked When the checks last ran (seconds), 0 for never.
 * @param {number} now     Now (seconds).
 * @return {string} Words.
 */
export function checkedLabel( checked, now ) {
	if ( ! checked ) {
		return __( 'Not checked yet', 'modal-kit' );
	}

	const ago = Math.max( 0, now - checked );

	if ( ago < MINUTE ) {
		return __( 'Checked just now', 'modal-kit' );
	}

	if ( ago < HOUR ) {
		const minutes = Math.floor( ago / MINUTE );

		return sprintf(
			/* translators: %d: number of minutes. */
			_n(
				'Checked %d minute ago',
				'Checked %d minutes ago',
				minutes,
				'modal-kit'
			),
			minutes
		);
	}

	if ( ago < DAY ) {
		const hours = Math.floor( ago / HOUR );

		return sprintf(
			/* translators: %d: number of hours. */
			_n(
				'Checked %d hour ago',
				'Checked %d hours ago',
				hours,
				'modal-kit'
			),
			hours
		);
	}

	return sprintf(
		/* translators: %s: date, e.g. Dec 3. */
		__( 'Checked %s', 'modal-kit' ),
		dayOf( checked )
	);
}

/**
 * When a problem was found: the time if it was today, else the date.
 *
 * @param {Object} problem Problem ({ since, severity }).
 * @param {number} now     Now (seconds).
 * @return {string} e.g. "since 09:12" or "found Dec 1".
 */
export function sinceLabel( problem, now ) {
	const when =
		inSiteZone( 'Y-m-d', problem.since ) === inSiteZone( 'Y-m-d', now )
			? inSiteZone( 'H:i', problem.since )
			: dayOf( problem.since );

	return problem.severity === 'error'
		? /* translators: %s: time or date, e.g. 09:12 or Dec 1. */
			sprintf( __( 'since %s', 'modal-kit' ), when )
		: /* translators: %s: time or date, e.g. 09:12 or Dec 1. */
			sprintf( __( 'found %s', 'modal-kit' ), when );
}

/**
 * "Goes live Dec 20 at 00:00 · 17 days", for a modal starting soon: today,
 * tomorrow, or the date and how many days away it is on the calendar.
 *
 * @param {Object} item Upcoming item ({ starts: 'Y-m-d H:i' } in the site's time zone).
 * @param {number} now  Now (seconds).
 * @return {string} Words.
 */
export function startsLabel( item, now ) {
	const day = item.starts.slice( 0, 10 );
	const time = item.starts.slice( 11, 16 );
	// daysBetween() counts both ends.
	const days = daysBetween( inSiteZone( 'Y-m-d', now ), day ) - 1;

	if ( days < 1 ) {
		/* translators: %s: time, e.g. 18:00. */
		return sprintf( __( 'Goes live today at %s', 'modal-kit' ), time );
	}

	if ( days === 1 ) {
		/* translators: %s: time, e.g. 18:00. */
		return sprintf( __( 'Goes live tomorrow at %s', 'modal-kit' ), time );
	}

	return sprintf(
		/* translators: 1: date, e.g. Dec 20, 2: time, e.g. 00:00, 3: e.g. "17 days". */
		__( 'Goes live %1$s at %2$s · %3$s', 'modal-kit' ),
		shortDay( day ),
		time,
		sprintf(
			/* translators: %d: number of days. */
			_n( '%d day', '%d days', days, 'modal-kit' ),
			days
		)
	);
}

/**
 * Names as a list in the admin's language, e.g. "A, B and C".
 *
 * @param {string[]} names Names.
 * @return {string} List.
 */
export function listOf( names ) {
	try {
		return new Intl.ListFormat( locale(), { type: 'conjunction' } ).format(
			names
		);
	} catch {
		return names.join( ', ' );
	}
}

/**
 * A range of days, e.g. "Dec 20 – 24" or "Dec 31".
 *
 * @param {string} from First day (Y-m-d).
 * @param {string} to   Last day (Y-m-d).
 * @return {string} Words.
 */
export function rangeOf( from, to ) {
	if ( ! to || from === to ) {
		return shortDay( from );
	}

	const end =
		from.slice( 0, 7 ) === to.slice( 0, 7 )
			? String( Number( to.slice( 8, 10 ) ) )
			: shortDay( to );

	/* translators: 1: first day, e.g. Dec 20, 2: last day, e.g. 24 or Jan 2. */
	return sprintf( __( '%1$s – %2$s', 'modal-kit' ), shortDay( from ), end );
}

/**
 * The words on a modal's bar.
 *
 * @param {Object} row Schedule row.
 * @return {string} e.g. "Ends Dec 7", "Dec 10 – 24", "Draft · no dates set".
 */
export function barLabel( row ) {
	if ( row.status === 'draft' && ! row.from ) {
		return __( 'Draft · no dates set', 'modal-kit' );
	}

	const start = row.starts ? row.starts.slice( 0, 10 ) : '';
	const end = row.ends ? row.ends.slice( 0, 10 ) : '';
	let words;

	if ( start && end ) {
		words = rangeOf( start, end );
	} else if ( start ) {
		/* translators: %s: date, e.g. Dec 31. */
		words = sprintf( __( 'From %s', 'modal-kit' ), shortDay( start ) );
	} else if ( end ) {
		/* translators: %s: date, e.g. Dec 7. */
		words = sprintf( __( 'Ends %s', 'modal-kit' ), shortDay( end ) );
	} else {
		words = __( 'Live · no end date', 'modal-kit' );
	}

	if ( row.status === 'draft' ) {
		/* translators: %s: dates, e.g. Dec 10 – 24. */
		words = sprintf( __( 'Draft · %s', 'modal-kit' ), words );
	}

	// Bars, corners and inline modals are the ones that can share a page.
	return row.covers ? words : `${ words } · ${ row.label }`;
}

/**
 * Where a span of days sits on the track, in percent.
 *
 * @param {string} first First day of the window.
 * @param {string} from  First day.
 * @param {string} to    Last day ('' for past the window).
 * @return {{ left: number, width: number }} Position.
 */
export function placeOf( first, from, to ) {
	const start = Math.max( 0, daysBetween( first, from ) - 1 );
	const end = to ? Math.min( DAYS, daysBetween( first, to ) ) : DAYS;

	return {
		left: ( start / DAYS ) * 100,
		width: ( Math.max( 1, end - start ) / DAYS ) * 100,
	};
}

/**
 * What an overlap means, in words.
 *
 * @param {Object} conflict Overlap ({ titles, where, always }).
 * @param {number} limit    Modals that can open by themselves per page.
 * @return {string} Text.
 */
export function conflictText( conflict, limit ) {
	const names = listOf( conflict.titles );
	const cap = sprintf(
		/* translators: %d: number of modals. */
		_n(
			'only %d modal opens by itself per page',
			'only %d modals open by themselves per page',
			limit,
			'modal-kit'
		),
		limit
	);

	let text;

	if ( conflict.titles.length === 2 ) {
		text = conflict.always
			? /* translators: 1: two modal names, 2: where, e.g. "on the homepage", 3: "only 1 modal opens by itself per page". */
				__(
					'%1$s both wait to open %2$s, but %3$s, so whichever opens first can keep the other from ever appearing.',
					'modal-kit'
				)
			: /* translators: 1: two modal names, 2: where, e.g. "on the homepage", 3: "only 1 modal opens by itself per page". */
				__(
					'%1$s both wait to open %2$s, but %3$s, so whichever opens first holds the other back until a later page.',
					'modal-kit'
				);
	} else {
		text = conflict.always
			? /* translators: 1: modal names, 2: where, e.g. "on the homepage", 3: "only 2 modals open by themselves per page". */
				__(
					'%1$s all wait to open %2$s, but %3$s, so whichever open first can keep the others from ever appearing.',
					'modal-kit'
				)
			: /* translators: 1: modal names, 2: where, e.g. "on the homepage", 3: "only 2 modals open by themselves per page". */
				__(
					'%1$s all wait to open %2$s, but %3$s, so whichever open first hold the others back until a later page.',
					'modal-kit'
				);
	}

	return sprintf( text, names, conflict.where, cap );
}

/**
 * A modal's click rate on one device, e.g. "5.9% on mobile".
 *
 * @param {Object} row Modal row ({ shown, clicks }).
 * @param {string} id  mobile or desktop.
 * @return {string} Words.
 */
export function rateLine( row, id ) {
	const rate = percent( row.clicks[ id ], row.shown[ id ] );

	return id === 'mobile'
		? /* translators: %s: click rate, e.g. 5.9%. */
			sprintf( __( '%s on mobile', 'modal-kit' ), rate )
		: /* translators: %s: click rate, e.g. 10.2%. */
			sprintf( __( '%s on desktop', 'modal-kit' ), rate );
}
