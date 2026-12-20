/**
 * Room for bars: a top or bottom bar that leaves the page usable pushes the
 * page by its own height while it shows, so it never covers what's under it.
 * The page gets padding at that edge (`--modal-kit-bar-top` /
 * `--modal-kit-bar-bottom` on <html>, used in the modal block's style), kept
 * in step with the bar's height as it wraps or the window changes size.
 */

const bars = new Map();

// A scroll counts as finished after this long without moving (ms).
const SETTLED = 100;

let lastScroll = -Infinity;
let waiting = 0;

if ( typeof window !== 'undefined' ) {
	window.addEventListener(
		'scroll',
		() => {
			lastScroll = window.performance.now();
		},
		{ passive: true }
	);
}

/**
 * Which edge a bar sits on: the one nearer its panel's middle. On phones a
 * top bar can move to the bottom (Settings → Display), so this is measured.
 *
 * @param {DOMRect} rect Panel box.
 * @return {string} top | bottom.
 */
export function edgeOf( rect ) {
	return rect.top + rect.height / 2 < window.innerHeight / 2
		? 'top'
		: 'bottom';
}

/**
 * The room each edge needs: the tallest open bar there.
 *
 * @param {Array<{edge: string, height: number}>} sizes Open bars.
 * @return {{top: number, bottom: number}} Pixels.
 */
export function roomFor( sizes ) {
	return sizes.reduce(
		( room, { edge, height } ) => ( {
			...room,
			[ edge ]: Math.max( room[ edge ], Math.ceil( height ) ),
		} ),
		{ top: 0, bottom: 0 }
	);
}

function update() {
	const root = document.documentElement;
	const sizes = [];

	for ( const panel of bars.values() ) {
		const rect = panel.getBoundingClientRect();
		sizes.push( { edge: edgeOf( rect ), height: rect.height } );
	}

	const room = roomFor( sizes );

	for ( const edge of [ 'top', 'bottom' ] ) {
		if ( room[ edge ] ) {
			root.style.setProperty(
				`--modal-kit-bar-${ edge }`,
				`${ room[ edge ] }px`
			);
			root.classList.add( `modal-kit-bar-${ edge }` );
		} else {
			root.style.removeProperty( `--modal-kit-bar-${ edge }` );
			root.classList.remove( `modal-kit-bar-${ edge }` );
		}
	}
}

/**
 * Whether a bar sits on the page and scrolls away with it. One that has moved
 * to the bottom of a phone's screen doesn't.
 *
 * @param {HTMLDialogElement} dialog Bar.
 * @return {boolean} Scrolls.
 */
const scrolls = ( dialog ) =>
	dialog.classList.contains( 'modal-kit--scrolls' ) &&
	window.getComputedStyle( dialog ).position === 'absolute';

/**
 * Updates the room for a bar that scrolls with the page without moving what
 * the visitor is reading: they may be further down, where it doesn't show.
 * Moving the page stops a smooth scroll to a link part way, so this waits
 * until the page is still.
 */
function updateInPlace() {
	window.clearTimeout( waiting );
	waiting = 0;

	if ( window.performance.now() - lastScroll < SETTLED ) {
		waiting = window.setTimeout( updateInPlace, SETTLED );
		return;
	}

	const padding = () =>
		parseFloat(
			window.getComputedStyle( document.body ).paddingBlockStart
		) || 0;
	const before = padding();

	update();

	const moved = padding() - before;

	if ( moved && window.scrollY > 0 ) {
		window.scrollBy( { top: moved, behavior: 'instant' } );
	}
}

/**
 * Updates the room when a bar or the window changes size.
 */
function refresh() {
	if ( ! waiting ) {
		update();
	}
}

let observer = null;

/**
 * Makes room for an open bar.
 *
 * @param {HTMLDialogElement} dialog Bar.
 */
export function reserveBarSpace( dialog ) {
	const panel = dialog.querySelector( ':scope > .modal-kit__panel' );

	if ( ! panel ) {
		return;
	}

	bars.set( dialog, panel );

	const inPlace = scrolls( dialog );

	// Where a theme positions the page's body, the bar's top is the body's,
	// which is already below the admin bar.
	if (
		inPlace &&
		window.getComputedStyle( document.body ).position !== 'static'
	) {
		dialog.style.insetBlockStart = '0px';
	}

	if ( ! observer && 'ResizeObserver' in window ) {
		observer = new window.ResizeObserver( refresh );
		window.addEventListener( 'resize', refresh );
	}

	observer?.observe( panel );
	( inPlace ? updateInPlace : update )();
}

/**
 * Gives a closed bar's room back.
 *
 * @param {HTMLDialogElement} dialog Bar.
 */
export function releaseBarSpace( dialog ) {
	const panel = bars.get( dialog );

	if ( ! panel ) {
		return;
	}

	observer?.unobserve( panel );
	bars.delete( dialog );

	// A closed dialog has no position of its own to read.
	( dialog.classList.contains( 'modal-kit--scrolls' ) &&
		( ! dialog.classList.contains( 'is-mobile' ) ||
			dialog.classList.contains( 'modal-kit--m-bar-top' ) )
		? updateInPlace
		: update )();
}
