/**
 * The sample data's names, translated, and its number formats.
 */
import { __ } from '@wordpress/i18n';

/**
 * Sample modal names by key.
 *
 * @param {string} key Key from sample.json.
 * @return {string} Name.
 */
export function modalName( key ) {
	const names = {
		'autumn-sale': __( 'Autumn sale', 'modal-kit' ),
		'welcome-offer': __( 'Welcome offer', 'modal-kit' ),
		'autumn-spin': __( 'Autumn spin', 'modal-kit' ),
		'field-notes': __( 'Field Notes newsletter', 'modal-kit' ),
		'exit-offer': __( 'Exit offer', 'modal-kit' ),
		workshop: __( 'Bookbinding workshop', 'modal-kit' ),
	};

	return names[ key ] ?? key;
}

/**
 * Sample A/B test subjects and variant names by key.
 *
 * @param {string} key Key from sample.json.
 * @return {string} Name.
 */
export function variantName( key ) {
	const names = {
		headline: __( 'headline', 'modal-kit' ),
		layout: __( 'layout', 'modal-kit' ),
		reward: __( 'reward', 'modal-kit' ),
		'twenty-off': __( '“20% off everything”', 'modal-kit' ),
		'your-notebook': __( '“Your notebook, 20% off”', 'modal-kit' ),
		'slide-in': __( 'Slide-in', 'modal-kit' ),
		'bottom-sheet': __( 'Bottom sheet', 'modal-kit' ),
		'ten-off': __( '10% off', 'modal-kit' ),
		'fifteen-off': __( '15% off', 'modal-kit' ),
		'free-shipping': __( 'Free shipping', 'modal-kit' ),
	};

	return names[ key ] ?? key;
}

/**
 * The admin's locale for Intl.
 *
 * @return {string|undefined} Locale.
 */
function locale() {
	return document.documentElement.lang || undefined;
}

/**
 * A whole number, e.g. 18,240.
 *
 * @param {number} value Number.
 * @return {string} Formatted.
 */
export function number( value ) {
	return new Intl.NumberFormat( locale() ).format( value );
}

/**
 * Sample money, in dollars.
 *
 * @param {number} value    Amount.
 * @param {number} [digits] Decimals.
 * @return {string} Formatted.
 */
export function money( value, digits = 0 ) {
	return new Intl.NumberFormat( locale(), {
		style: 'currency',
		currency: 'USD',
		minimumFractionDigits: digits,
		maximumFractionDigits: digits,
	} ).format( value );
}

/**
 * A rate in percent, e.g. 6.1%.
 *
 * @param {number} value Percent.
 * @return {string} Formatted.
 */
export function rate( value ) {
	return new Intl.NumberFormat( locale(), {
		style: 'percent',
		minimumFractionDigits: 1,
		maximumFractionDigits: 1,
	} ).format( value / 100 );
}

/**
 * A sample date, e.g. Dec 3 or Dec 3, 10:42.
 *
 * @param {string}  iso      Date (and time), site time.
 * @param {boolean} withTime Add the time.
 * @return {string} Formatted.
 */
export function sampleDate( iso, withTime = false ) {
	const [ day, time = '00:00' ] = iso.split( 'T' );
	const [ year, month, date ] = day.split( '-' ).map( Number );
	const [ hour, minute ] = time.split( ':' ).map( Number );

	return new Intl.DateTimeFormat( locale(), {
		month: 'short',
		day: 'numeric',
		...( withTime
			? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
			: {} ),
		timeZone: 'UTC',
	} ).format( new Date( Date.UTC( year, month - 1, date, hour, minute ) ) );
}
