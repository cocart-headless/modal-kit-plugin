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
			expect( await gaps( stack ) ).toEqual( [ 12, 12, 24 ] );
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

	test( 'every layout has the same padding and close button place', async ( {
		page,
		requestUtils,
	} ) => {
		// Padding: top, side, bottom. Close: from the top, from the side.
		const layouts = {
			centered: { width: 520, padding: [ 48, 32, 32 ], close: [ 4, 4 ] },
			sheet: { width: 520, padding: [ 48, 32, 32 ], close: [ 4, 4 ] },
			drawer: { width: 400, padding: [ 48, 32, 32 ], close: [ 4, 4 ] },
			corner: { width: 360, padding: [ 48, 24, 24 ], close: [ 4, 4 ] },
			split: { width: 720, padding: [ 48, 0, 48 ], close: [ 4, 4 ] },
			full: { width: 1280, padding: [ 64, 32, 64 ], close: [ 16, 16 ] },
			bar: { width: 1280, padding: [ 16, 48, 16 ], close: [ null, 4 ] },
		};
		await page.setViewportSize( { width: 1280, height: 800 } );

		for ( const [ layout, expected ] of Object.entries( layouts ) ) {
			await createModal( requestUtils, {
				slug: `space-${ layout }`,
				attributes: {
					modalLayout: layout,
					className: 'is-style-harbor',
				},
				inner: ( layout === 'split' ? group() : '' ) + TEXT,
			} );
			await page.goto( `/?modal=space-${ layout }` );
			const panel = page.locator(
				`#modal-space-${ layout } .modal-kit__panel`
			);
			await expect( panel ).toBeVisible();

			const found = await panel.evaluate( ( node ) => {
				const style = window.getComputedStyle( node );
				const box = node.getBoundingClientRect();
				const close = node
					.querySelector( '.modal-kit__close' )
					.getBoundingClientRect();
				return {
					width: node.offsetWidth,
					padding: [
						style.paddingTop,
						style.paddingRight,
						style.paddingBottom,
					].map( parseFloat ),
					close: [
						Math.round( close.top - box.top ),
						Math.round( box.right - close.right ),
					],
				};
			} );
			if ( layout === 'bar' ) {
				found.close[ 0 ] = null;
			}
			// The locked page's scrollbar can take some of the width.
			if ( expected.width === 1280 ) {
				expect( found.width ).toBeGreaterThan( 1240 );
				found.width = 1280;
			}
			expect( { layout, ...found } ).toEqual( { layout, ...expected } );
		}
	} );

	// A Modal Kit style, and one that follows the theme.
	for ( const [ slug, className ] of [
		[ 'space-video', 'is-style-harbor' ],
		[ 'space-video-theme', undefined ],
	] ) {
		test( `the video fills its panel, just below the close button (${ className || 'theme' })`, async ( {
			page,
			requestUtils,
		} ) => {
			await createModal( requestUtils, {
				slug,
				attributes: {
					modalLayout: 'video',
					...( className ? { className } : {} ),
				},
				inner: `<!-- wp:video -->
<figure class="wp-block-video"><video controls src="/missing.mp4"></video></figure>
<!-- /wp:video -->

${ TEXT }`,
			} );
			await page.setViewportSize( { width: 1280, height: 800 } );
			await page.goto( `/?modal=${ slug }` );
			const dialog = page.locator( `#modal-${ slug }` );
			await expect( dialog ).toBeVisible();

			const player = await dialog
				.locator( '.wp-block-video' )
				.boundingBox();
			const close = await dialog
				.getByRole( 'button', { name: 'Close' } )
				.boundingBox();
			expect( player.y - close.y - close.height ).toBeCloseTo( 8, 0 );
			expect( close.x + close.width ).toBeCloseTo(
				player.x + player.width,
				0
			);

			// The text and button below it are on the screen too.
			const button = await dialog
				.locator( '.wp-block-button' )
				.boundingBox();
			expect( button.y + button.height ).toBeLessThan( 800 );
		} );
	}

	test( 'an empty video block holds its place', async ( {
		page,
		requestUtils,
	} ) => {
		for ( const style of [ '', 'is-style-harbor' ] ) {
			const slug = `empty-video-${ style || 'theme' }`;
			await createModal( requestUtils, {
				slug,
				attributes: { modalLayout: 'video', className: style },
				inner: `<!-- wp:video -->
<figure class="wp-block-video"></figure>
<!-- /wp:video -->`,
			} );
			await page.goto( `/?modal=${ slug }` );
			const frame = page.locator( `#modal-${ slug } .wp-block-video` );
			await expect( frame ).toBeVisible();
			await expect( frame ).toHaveCSS( 'border-top-style', 'dashed' );
			const box = await frame.boundingBox();
			expect( box.width / box.height ).toBeCloseTo( 16 / 9, 1 );
		}
	} );

	test( 'styles that follow the theme keep its gap', async ( { page } ) => {
		await page.goto( '/?modal=gap-theme' );
		const dialog = page.locator( '#modal-gap-theme' );
		await expect( dialog ).toBeVisible();

		const expected = await gaps( dialog.locator( '.wp-block-column' ) );
		expect( Math.min( ...expected ) ).toBeGreaterThan( 12 );
	} );
} );
