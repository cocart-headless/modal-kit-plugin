/**
 * The theme's buttons in a modal: outline buttons keep the theme's outline
 * style, and filled ones can be seen on the Editorial style's panel.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const { createModal, deleteAllModals } = require( './utils/modals' );

const FILLED = `<!-- wp:button -->
<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">Filled</a></div>
<!-- /wp:button -->`;

const OUTLINE = `<!-- wp:button {"className":"is-style-outline"} -->
<div class="wp-block-button is-style-outline"><a class="wp-block-button__link wp-element-button">Outline</a></div>
<!-- /wp:button -->`;

const COLORED = `<!-- wp:button {"style":{"color":{"background":"#aa0000","text":"#ffffff"}}} -->
<div class="wp-block-button"><a class="wp-block-button__link has-text-color has-background wp-element-button" style="color:#ffffff;background-color:#aa0000">Colored</a></div>
<!-- /wp:button -->`;

const buttons = ( ...blocks ) => `<!-- wp:buttons -->
<div class="wp-block-buttons">${ blocks.join( '\n\n' ) }</div>
<!-- /wp:buttons -->`;

const css = ( locator, property ) =>
	locator.evaluate(
		( node, name ) =>
			window.getComputedStyle( node ).getPropertyValue( name ),
		property
	);

test.describe( 'Theme buttons', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		await requestUtils.deleteAllPages();
	} );

	// The theme's outline style and WordPress's default weigh the same.
	test( 'an outline button has the theme’s style wherever it comes', async ( {
		page,
		requestUtils,
	} ) => {
		const link =
			'<!-- wp:paragraph --><p><a href="#modal-buttons">Open it</a></p><!-- /wp:paragraph -->';
		const looks = [];

		for ( const [ inner, after ] of [
			[ buttons( OUTLINE, FILLED ), '' ],
			[ buttons( OUTLINE, FILLED ), buttons( FILLED ) ],
			[ buttons( FILLED, OUTLINE ), '' ],
		] ) {
			await deleteAllModals( requestUtils );
			await createModal( requestUtils, { slug: 'buttons', inner } );
			const { link: url } = await requestUtils.createPage( {
				title: 'Buttons',
				status: 'publish',
				content: link + after,
			} );
			await page.goto( url );
			const button = page.locator(
				'#modal-buttons .is-style-outline > a'
			);
			looks.push( [
				await css( button, 'border-top-width' ),
				await css( button, 'padding' ),
			] );
		}

		expect( looks[ 0 ] ).toEqual( looks[ 1 ] );
		expect( looks[ 2 ] ).toEqual( looks[ 1 ] );
	} );

	test( 'a filled button stands out in the Editorial style, as in the editor', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const modal = await createModal( requestUtils, {
			slug: 'buttons',
			attributes: { className: 'is-style-editorial' },
			inner: buttons( FILLED, COLORED ),
		} );
		const check = async ( panel ) => {
			const filled = panel.getByText( 'Filled' );
			const surface = await css( panel, 'background-color' );
			const background = await css( filled, 'background-color' );

			expect( background ).not.toBe( surface );
			expect( background ).toBe( await css( panel, 'color' ) );
			expect( await css( filled, 'color' ) ).toBe( surface );
			// Its own colors stay.
			expect(
				await css( panel.getByText( 'Colored' ), 'background-color' )
			).toBe( 'rgb(170, 0, 0)' );

			return background;
		};

		await page.goto( '/?modal=buttons' );
		const panel = page.locator( '#modal-buttons > .modal-kit__panel' );
		await expect( panel ).toBeVisible();
		const onSite = await check( panel );

		// Hovering changes it, and it still isn't the panel's color.
		const filled = panel.getByText( 'Filled' );
		await filled.hover();
		await expect
			.poll( () => css( filled, 'background-color' ) )
			.not.toBe( onSite );
		expect( await css( filled, 'background-color' ) ).not.toBe(
			await css( panel, 'background-color' )
		);

		await admin.editPost( modal.id );
		const inEditor = editor.canvas.locator(
			'.modal-kit.is-editor-preview .modal-kit__panel'
		);
		await expect( inEditor ).toBeVisible();
		expect( await check( inEditor ) ).toBe( onSite );
	} );
} );
