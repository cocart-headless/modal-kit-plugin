/**
 * Settings → Display: a theme's color works as a style's custom accent (its
 * button color) however the theme writes it, as it does for the overlay.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

const COLORS = [
	[ 'Hex', '#0a7a3c', 'rgb(10, 122, 60)' ],
	// Set by WordPress on the site only, not on this screen.
	[ 'Variable', 'var(--wp--preset--color--vivid-red)', 'rgb(207, 46, 46)' ],
	[ 'Fallback', 'var(--not-set, #123456)', 'rgb(18, 52, 86)' ],
	[ 'Name', 'rebeccapurple', 'rgb(102, 51, 153)' ],
	[ 'Mix', 'color-mix(in srgb, #ff0000 50%, #0000ff)', 'rgb(128, 0, 128)' ],
	[ 'P3', 'color(srgb 0 0.4 0.8)', 'rgb(0, 102, 204)' ],
	[ 'Not set', 'var(--not-set)', null ],
];

test( 'the custom accent takes any theme color', async ( { admin, page } ) => {
	await page.addInitScript(
		( palette ) => {
			let settings;
			Object.defineProperty( window, 'modalKitSettings', {
				configurable: true,
				get: () => settings,
				set: ( value ) => {
					settings = { ...value, palette };
				},
			} );
		},
		COLORS.map( ( [ name, color ], i ) => ( {
			name,
			color,
			slug: `c${ i }`,
		} ) )
	);

	await admin.visitAdminPage(
		'edit.php',
		'post_type=mk_modal&page=modal-kit-settings#display'
	);
	await page.locator( '#modal-kit-style' ).click();
	await page.getByRole( 'menuitemradio', { name: 'Fieldnote' } ).click();
	await page
		.getByRole( 'radiogroup', { name: 'Accent' } )
		.getByRole( 'radio', { name: 'Custom' } )
		.click();

	const button = page
		.frameLocator( '.modal-kit-preview iframe' )
		.locator( '.modal-kit .wp-block-button__link' );
	await expect( button ).toBeVisible( { timeout: 20000 } );

	let last;
	for ( const [ name, , shown ] of COLORS ) {
		await page
			.locator( '.modal-kit-style-options' )
			.getByRole( 'option', { name, exact: true } )
			.click();
		last = shown ?? last;
		await expect( button ).toHaveCSS( 'background-color', last, {
			timeout: 20000,
		} );
	}
} );
