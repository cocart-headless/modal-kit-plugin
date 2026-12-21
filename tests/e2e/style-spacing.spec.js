/**
 * Spacing in fixed styles: the style's own scale applies at every level, and
 * styles that follow the theme keep the theme's.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const { createModal, deleteAllModals } = require( './utils/modals' );

const TEXT = `<!-- wp:heading -->
<h2 class="wp-block-heading">Heading</h2>
<!-- /wp:heading -->

<!-- wp:paragraph -->
<p>First line.</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>Second line.</p>
<!-- /wp:paragraph -->

<!-- wp:buttons -->
<div class="wp-block-buttons"><!-- wp:button -->
<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">Shop</a></div>
<!-- /wp:button --></div>
<!-- /wp:buttons -->`;

const group = ( attributes = '' ) => `<!-- wp:group ${ attributes } -->
<div class="wp-block-group">${ TEXT }</div>
<!-- /wp:group -->`;

const NESTED = `${ group( '{"layout":{"type":"constrained"}}' ) }

<!-- wp:columns -->
<div class="wp-block-columns"><!-- wp:column -->
<div class="wp-block-column">${ TEXT }</div>
<!-- /wp:column --></div>
<!-- /wp:columns -->

${ group(
	'{"className":"has-own-gap","style":{"spacing":{"blockGap":"40px"}},"layout":{"type":"constrained"}}'
).replace( '"wp-block-group"', '"wp-block-group has-own-gap"' ) }`;

// WordPress gives both rows the same kind of layout class.
const ROWS = [ '', '"style":{"spacing":{"blockGap":"40px"}},' ]
	.map(
		( own, i ) => `

<!-- wp:group {"className":"row-${ i }",${ own }"layout":{"type":"flex","orientation":"vertical","justifyContent":"center"}} -->
<div class="wp-block-group row-${ i }">${ TEXT }</div>
<!-- /wp:group -->`
	)
	.join( '' );

/**
 * The distances between the blocks inside an element.
 *
 * @param {Object} locator The element.
 * @return {Promise<number[]>} Pixels, rounded.
 */
const gaps = ( locator ) =>
	locator.evaluate( ( node ) => {
		const boxes = [ ...node.children ].map( ( child ) =>
			child.getBoundingClientRect()
		);
		return boxes
			.slice( 1 )
			.map( ( box, i ) => Math.round( box.top - boxes[ i ].bottom ) );
	} );

test.describe( 'Style spacing', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		await createModal( requestUtils, {
			slug: 'gap-fixed',
			attributes: { className: 'is-style-fieldnote' },
			inner: NESTED + ROWS,
		} );
		await createModal( requestUtils, {
			slug: 'gap-theme',
			inner: NESTED,
		} );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test( 'the gap is the same inside groups and columns', async ( {
		page,
	} ) => {
		await page.goto( '/?modal=gap-fixed' );
		const dialog = page.locator( '#modal-gap-fixed' );
		await expect( dialog ).toBeVisible();

		const nested = dialog.locator(
			'.is-layout-constrained.wp-block-group:not(.has-own-gap), .wp-block-column'
		);
		await expect( nested ).toHaveCount( 2 );
		for ( const stack of await nested.all() ) {
			expect( await gaps( stack ) ).toEqual( [ 12, 12, 20 ] );
		}

		// A gap set on the block wins.
		expect( await gaps( dialog.locator( '.has-own-gap' ) ) ).toEqual( [
			40, 40, 40,
		] );

		expect( await gaps( dialog.locator( '.row-0' ) ) ).toEqual( [
			12, 12, 12,
		] );
		expect( await gaps( dialog.locator( '.row-1' ) ) ).toEqual( [
			40, 40, 40,
		] );
	} );

	test( 'styles that follow the theme keep its gap', async ( { page } ) => {
		await page.goto( '/?modal=gap-theme' );
		const dialog = page.locator( '#modal-gap-theme' );
		await expect( dialog ).toBeVisible();

		const expected = await gaps( dialog.locator( '.wp-block-column' ) );
		expect( Math.min( ...expected ) ).toBeGreaterThan( 12 );
	} );
} );
