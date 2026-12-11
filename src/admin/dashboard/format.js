/**
 * Number formatting for the Dashboard, in the admin's language.
 */
import { __, sprintf } from '@wordpress/i18n';

/**
 * The admin's locale for Intl, e.g. en-US.
 *
 * @return {string|undefined} Locale.
 */
export function locale() {
	const lang =
		typeof document !== 'undefined'
			? document.documentElement.lang
			: undefined;

	return lang || undefined;
}

/**
 * A whole number with grouping, e.g. 18,240.
 *
 * @param {number} value Number.
 * @return {string} Formatted.
 */
export function number( value ) {
	return new Intl.NumberFormat( locale() ).format( value || 0 );
}

/**
 * A share as a percentage with one decimal under 10%, e.g. 6.2% or 64%;
 * '—' when there's nothing to divide by.
 *
 * @param {number} part  Part.
 * @param {number} whole Whole.
 * @return {string} Formatted.
 */
export function percent( part, whole ) {
	if ( ! whole ) {
		return '—';
	}

	const share = part / whole;

	return new Intl.NumberFormat( locale(), {
		style: 'percent',
		maximumFractionDigits: share < 0.1 ? 1 : 0,
		minimumFractionDigits: share < 0.1 && share > 0 ? 1 : 0,
	} ).format( share );
}

/**
 * The change from one period to the last, as a rounded percentage, or null
 * when the last period had nothing.
 *
 * @param {number} now    This period.
 * @param {number} before Previous period.
 * @return {number|null} Change in percent.
 */
export function change( now, before ) {
	if ( ! before ) {
		return null;
	}

	return Math.round( ( ( now - before ) / before ) * 100 );
}

/**
 * A day (Y-m-d) as a short date, e.g. Dec 3.
 *
 * @param {string} day Day.
 * @return {string} Formatted.
 */
export function shortDay( day ) {
	const [ year, month, date ] = String( day ).split( '-' ).map( Number );

	if ( ! year || ! month || ! date ) {
		return '';
	}

	return new Intl.DateTimeFormat( locale(), {
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC',
	} ).format( new Date( Date.UTC( year, month - 1, date ) ) );
}

/**
 * How many days lie between two days (Y-m-d), counting both.
 *
 * @param {string} from First day.
 * @param {string} to   Last day.
 * @return {number} Days.
 */
export function daysBetween( from, to ) {
	const start = Date.parse( `${ from }T00:00:00Z` );
	const end = Date.parse( `${ to }T00:00:00Z` );

	if ( Number.isNaN( start ) || Number.isNaN( end ) ) {
		return 0;
	}

	return Math.round( ( end - start ) / 86400000 ) + 1;
}

/**
 * The words for a date range, e.g. "Last 30 days".
 *
 * @param {string} range 7d, 30d or 90d.
 * @return {string} Label.
 */
export function rangeLabel( range ) {
	const days = parseInt( range, 10 ) || 30;

	/* translators: %d: number of days. */
	return sprintf( __( 'Last %d days', 'modal-kit' ), days );
}
