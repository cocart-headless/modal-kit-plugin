/**
 * The theme button check: after a modal with a fixed style opens, compares
 * its filled buttons with what the style asks for (background, text color
 * and corners) and tells the site whether the theme changed them. Loaded only
 * for people who can see the Dashboard; each modal is checked once per page.
 * Buttons given their own colors in the editor are left out.
 */

const checked = new Set();

// Wait for the opening animation, so nothing is mid-change.
const SETTLE = 400;

/**
 * Whether a button is the plain kind the style draws: filled, without
 * colors of its own.
 *
 * @param {Element} link Button link.
 * @return {boolean} Whether it's compared.
 */
function comparable( link ) {
	const block = link.closest( '.wp-block-button' );

	return (
		!! block &&
		! block.classList.contains( 'is-style-outline' ) &&
		! link.matches(
			'.has-background, .has-text-color, [style*="background"], [style*="color"]'
		)
	);
}

/**
 * What the style asks a button to look like, as the browser computes it.
 *
 * @param {Element} panel Modal panel (carries the style's tokens).
 * @return {{ background: string, color: string, radius: string }} Expected.
 */
function expected( panel ) {
	const probe = panel.ownerDocument.createElement( 'span' );

	probe.setAttribute( 'aria-hidden', 'true' );
	probe.style.cssText =
		'position:absolute;visibility:hidden;pointer-events:none;' +
		// Corners in em follow the button's text size.
		'font-size:var(--mk-text-control);' +
		'background-color:var(--mk-button, var(--mk-accent));' +
		'color:var(--mk-on-button, var(--mk-on-accent));' +
		'border-top-left-radius:var(--mk-radius-button);';
	panel.append( probe );

	const style = window.getComputedStyle( probe );
	const values = {
		background: style.backgroundColor,
		color: style.color,
		radius: style.borderTopLeftRadius,
	};

	probe.remove();

	return values;
}

/**
 * Checks one modal and reports what it found.
 *
 * @param {Object} entry        Registry entry ({ dialog, config }).
 * @param {Object} report       Where to report: { url, nonce }.
 * @param {string} report.url   REST URL.
 * @param {string} report.nonce REST nonce.
 * @return {Promise<void>} Done.
 */
export function check( entry, { url, nonce } ) {
	const id = entry.config.id;

	if ( checked.has( id ) ) {
		return Promise.resolve();
	}

	checked.add( id );

	return new Promise( ( resolve ) => {
		window.setTimeout( resolve, SETTLE );
	} ).then( () => {
		const panel = entry.dialog.querySelector( '.modal-kit__panel' );
		const links = panel
			? [
					...panel.querySelectorAll(
						'.wp-block-button .wp-block-button__link'
					),
				].filter( comparable )
			: [];

		// Nothing to compare, or the modal closed before it settled.
		if ( ! links.length || ! entry.dialog.open ) {
			return;
		}

		const want = expected( panel );
		const clash = links.some( ( link ) => {
			// A hovered or focused button shows its other state.
			if ( link.matches( ':hover, :focus-visible' ) ) {
				return false;
			}

			const style = window.getComputedStyle( link );

			return (
				style.backgroundColor !== want.background ||
				style.color !== want.color ||
				style.borderTopLeftRadius !== want.radius
			);
		} );

		return window
			.fetch( url, {
				method: 'POST',
				credentials: 'same-origin',
				headers: {
					'Content-Type': 'application/json',
					'X-WP-Nonce': nonce,
				},
				body: JSON.stringify( { modal: id, clash } ),
			} )
			.then( () => {} );
	} );
}
