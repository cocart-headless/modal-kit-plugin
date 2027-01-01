/**
 * Whether the page is moving. Changing the page's size or its overflow part
 * way through a smooth scroll to a link can stop it, so what does that waits.
 */

// A scroll counts as finished after this long without moving (ms).
export const SETTLED = 100;

// How long after following a link a first step counts as on its way there (ms).
const FOLLOWING = 1000;

let lastScroll = -Infinity;
let lastInput = -Infinity;
let lastLink = -Infinity;
let steps = 0;
let byHand = false;

if ( typeof window !== 'undefined' ) {
	const options = { passive: true, capture: true };
	const onInput = () => {
		lastInput = window.performance.now();
		byHand = true;
	};

	window.addEventListener(
		'scroll',
		() => {
			const now = window.performance.now();
			if ( now - lastScroll >= SETTLED ) {
				steps = 0;
				byHand = now - lastInput < SETTLED;
			}
			steps++;
			lastScroll = now;
		},
		{ passive: true }
	);
	window.addEventListener( 'wheel', onInput, options );
	window.addEventListener( 'touchmove', onInput, options );

	// What moves after a click is the link's doing, not the visitor's.
	window.addEventListener(
		'click',
		() => {
			lastInput = -Infinity;
			byHand = false;
			steps = 0;
		},
		options
	);

	// A link to a modal opens it, and the page stays where it is.
	window.addEventListener( 'hashchange', () => {
		const target = document.querySelector( ':target' );
		lastLink =
			target && ! target.closest( 'dialog' )
				? window.performance.now()
				: -Infinity;
	} );
}

/**
 * @return {boolean} Whether the page has just moved.
 */
export const isScrolling = () =>
	window.performance.now() - lastScroll < SETTLED;

/**
 * @return {boolean} Whether the page is gliding by itself, as it does to a
 *                   link: not a single jump, and not a wheel or a finger.
 */
export const isGliding = () =>
	isScrolling() &&
	! byHand &&
	( steps > 1 || window.performance.now() - lastLink < FOLLOWING );
