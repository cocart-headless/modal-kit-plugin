/**
 * Pause all: the words and choices, with no page needed.
 */
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * What pausing does, for the confirmation.
 *
 * @param {number} live Live modals.
 * @return {string} Sentence.
 */
export function pauseText( live ) {
	if ( ! live ) {
		return __(
			'No modal is live right now. While paused, none shows, even if one goes live. Nothing is deleted, and schedules keep running.',
			'modal-kit'
		);
	}

	return sprintf(
		/* translators: %d: number of live modals. */
		_n(
			'%d live modal stops showing straight away, on every page. Nothing is deleted, and schedules keep running.',
			'%d live modals stop showing straight away, on every page. Nothing is deleted, and schedules keep running.',
			live,
			'modal-kit'
		),
		live
	);
}

/**
 * The resume time picked at first: the one the site marks as the default,
 * else the first.
 *
 * @param {Array<{at: number, default: boolean}>} choices Times offered.
 * @return {number} Unix time, or 0 when none is offered.
 */
export function defaultChoice( choices ) {
	const list = Array.isArray( choices ) ? choices : [];

	return ( list.find( ( choice ) => choice.default ) ?? list[ 0 ] )?.at ?? 0;
}

/**
 * The short line under the banner on phones: "Since 13:40 · resumes today
 * at 18:00".
 *
 * @param {Object} state Pause state.
 * @return {string} Line.
 */
export function shortLine( state ) {
	const since = sprintf(
		/* translators: %s: time, e.g. 13:40. */
		__( 'Since %s', 'modal-kit' ),
		state.since
	);

	return state.resumes
		? sprintf(
				/* translators: 1: "Since 13:40", 2: when, e.g. "today at 18:00". */
				__( '%1$s · resumes %2$s', 'modal-kit' ),
				since,
				state.resumes
			)
		: since;
}

/**
 * One line of the history.
 *
 * @param {Object} entry History entry.
 * @return {string} Line.
 */
export function historyLine( entry ) {
	if ( entry.action === 'resume' ) {
		return entry.auto
			? sprintf(
					/* translators: %s: when, e.g. "today at 18:00". */
					__( 'Resumed on its own %s', 'modal-kit' ),
					entry.when
				)
			: sprintf(
					/* translators: 1: user name, 2: when. */
					__( 'Resumed by %1$s %2$s', 'modal-kit' ),
					entry.by,
					entry.when
				);
	}

	return entry.reason
		? sprintf(
				/* translators: 1: user name, 2: when, 3: reason. */
				__( 'Paused by %1$s %2$s for “%3$s”', 'modal-kit' ),
				entry.by,
				entry.when,
				entry.reason
			)
		: sprintf(
				/* translators: 1: user name, 2: when. */
				__( 'Paused by %1$s %2$s', 'modal-kit' ),
				entry.by,
				entry.when
			);
}
