/**
 * Keeps the page behind an overlay modal still.
 */
import { SETTLED, isGliding } from './scrolling';

const CLASS = 'modal-kit-locked';

// The longest a lock waits for the page to finish moving (ms).
const LONGEST = 1000;

let waiting = 0;

/**
 * Locks the page. Firefox drops a smooth scroll to a link when the page stops
 * being scrollable, so a page that's gliding to one is locked once it's still.
 * A page moved by hand is locked at once.
 */
export function lockScroll() {
	const start = window.performance.now();
	const lock = () => {
		if ( isGliding() && window.performance.now() - start < LONGEST ) {
			waiting = window.setTimeout( lock, SETTLED );
			return;
		}
		waiting = 0;
		document.documentElement.classList.add( CLASS );
	};

	window.clearTimeout( waiting );
	lock();
}

/**
 * Unlocks the page, or drops a lock that's still waiting.
 */
export function unlockScroll() {
	window.clearTimeout( waiting );
	waiting = 0;
	document.documentElement.classList.remove( CLASS );
}
