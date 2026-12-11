/**
 * How the template chooser tells the editor guide a modal was just started.
 * Kept here, not in an event alone, because the chooser can start a modal
 * before the guide is listening.
 */

export const START_EVENT = 'modal-kit-guide-start';
export const SHOW_EVENT = 'modal-kit-show-guide';

let pending = null;

/**
 * A new modal was started from a template or blank.
 *
 * @param {string} source template:{pattern name} or blank.
 */
export function startedFrom( source ) {
	pending = source;
	window.dispatchEvent(
		new window.CustomEvent( START_EVENT, { detail: { source } } )
	);
}

/**
 * The start the guide hasn't handled yet, once.
 *
 * @return {string|null} Source, or null.
 */
export function takePending() {
	const source = pending;

	pending = null;

	return source;
}

/**
 * The source's pattern name, or '' for blank and unknown starts.
 *
 * @param {string} source Source.
 * @return {string} Pattern name.
 */
export function patternOf( source ) {
	return typeof source === 'string' && source.startsWith( 'template:' )
		? source.slice( 'template:'.length )
		: '';
}
