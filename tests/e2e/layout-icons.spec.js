/**
 * The layout icons: the block toolbar's layout menu, grouped by whether the
 * page is dimmed, and icons that stay sharp at 100% and 200% zoom wherever
 * they're shown (the toolbar, its menu, the template chooser and Settings):
 * always 24 px, and no blurrier than the same icon drawn alone.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const { deleteAllModals, newBlankModal } = require( './utils/modals' );

const DIMS = [ 'Centered', 'Full screen', 'Drawer', 'Split', 'Sheet', 'Video' ];
const USABLE = [ 'Corner', 'Bar', 'Inline' ];

// Every layout icon starts with its frame.
const ICON = 'svg:has(> path[d^="M6 4h12a3 3 0 0 1 3 3v10"])';

/**
 * The share of an icon's pixels that are blended between its color and the
 * background: low when its edges are sharp, higher when it's blurred.
 *
 * @param {import('@playwright/test').Page} page Page used to decode the PNG.
 * @param {Buffer}                          png  Screenshot of one icon.
 * @return {Promise<number>} Share, 0 to 1.
 */
function blendedShare( page, png ) {
	return page.evaluate( async ( base64 ) => {
		const image = new window.Image();
		image.src = `data:image/png;base64,${ base64 }`;
		await image.decode();

		const canvas = document.createElement( 'canvas' );
		canvas.width = image.width;
		canvas.height = image.height;
		const context = canvas.getContext( '2d' );
		context.drawImage( image, 0, 0 );
		const { data } = context.getImageData(
			0,
			0,
			image.width,
			image.height
		);

		// The top-left pixel is outside the frame: the background.
		const background = [ data[ 0 ], data[ 1 ], data[ 2 ] ];
		const distance = ( i ) =>
			Math.hypot(
				data[ i ] - background[ 0 ],
				data[ i + 1 ] - background[ 1 ],
				data[ i + 2 ] - background[ 2 ]
			);
		let ink = 0;
		for ( let i = 0; i < data.length; i += 4 ) {
			ink = Math.max( ink, distance( i ) );
		}

		let inked = 0;
		let blended = 0;
		for ( let i = 0; i < data.length; i += 4 ) {
			const share = distance( i ) / ink;
			inked += share > 0.1 ? 1 : 0;
			blended += share > 0.1 && share < 0.9 ? 1 : 0;
		}

		return blended / inked;
	}, png.toString( 'base64' ) );
}

/**
 * Every layout icon on the page is drawn at 24 × 24 CSS pixels and is as
 * sharp as the same icon drawn alone at the same zoom.
 *
 * @param {import('@playwright/test').Page}    page    Page.
 * @param {import('@playwright/test').Browser} browser Browser.
 * @param {number}                             scale   Device pixel ratio.
 * @param {number}                             min     Icons expected at least.
 */
async function expectSharpIcons( page, browser, scale, min ) {
	const icons = page.locator( `${ ICON }:visible` );
	expect( await icons.count() ).toBeGreaterThanOrEqual( min );

	const reference = await browser.newPage( { deviceScaleFactor: scale } );
	const references = {};

	for ( const icon of await icons.all() ) {
		const d = await icon.locator( 'path' ).getAttribute( 'd' );
		const box = await icon.boundingBox();
		expect( box ).toMatchObject( { width: 24, height: 24 } );

		if ( references[ d ] === undefined ) {
			await reference.setContent(
				`<body style="margin:0;background:#fff"><svg style="position:absolute;left:8px;top:8px" width="24" height="24" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${ d }"/></svg></body>`
			);
			references[ d ] = await blendedShare(
				reference,
				await reference.locator( 'svg' ).screenshot()
			);
		}

		const share = await blendedShare( page, await icon.screenshot() );
		expect( share ).toBeLessThanOrEqual( references[ d ] + 0.02 );
	}

	await reference.close();
}

async function openLayoutMenu( editor, page ) {
	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
	await editor.selectBlocks(
		canvas.locator( '.modal-kit.is-editor-preview' )
	);
	await page
		.getByRole( 'toolbar', { name: 'Block tools' } )
		.getByRole( 'button', { name: 'Layout' } )
		.click();

	return page
		.locator( '.modal-kit-layout-menu__popover' )
		.getByRole( 'menu' );
}

test.describe( 'Layout icons', () => {
	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test( 'the toolbar menu groups layouts by whether the page is dimmed', async ( {
		admin,
		editor,
		page,
	} ) => {
		await newBlankModal( admin, page, { title: 'Icons' } );
		const toggle = page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Layout' } );
		const menu = await openLayoutMenu( editor, page );

		await expect( toggle ).toContainText( 'Centered' );

		const dims = menu.getByRole( 'group', { name: 'Dims the page' } );
		const usable = menu.getByRole( 'group', {
			name: 'Page stays usable',
		} );

		// Each item also says what visitors call it.
		await expect( dims.getByRole( 'menuitemradio' ).first() ).toContainText(
			'Popup'
		);

		// Add-ons may add their own layouts after these.
		for ( const [ index, name ] of DIMS.entries() ) {
			await expect(
				dims.getByRole( 'menuitemradio' ).nth( index )
			).toContainText( name );
		}
		await expect( usable.getByRole( 'menuitemradio' ) ).toHaveCount(
			USABLE.length
		);
		for ( const [ index, name ] of USABLE.entries() ) {
			await expect(
				usable.getByRole( 'menuitemradio' ).nth( index )
			).toContainText( name );
		}

		await expect(
			menu.getByRole( 'menuitemradio', { name: /^Centered/ } )
		).toHaveAttribute( 'aria-checked', 'true' );

		await usable.getByRole( 'menuitemradio', { name: /^Corner/ } ).click();

		const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
		await expect(
			canvas.locator( '.modal-kit.is-editor-preview' )
		).toHaveClass( /modal-kit--corner/ );
		await expect( toggle ).toContainText( 'Corner' );
	} );

	test( 'the Modal block has the Modal Kit mark as its icon', async ( {
		admin,
		editor,
		page,
	} ) => {
		await newBlankModal( admin, page, { title: 'Mark' } );
		const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
		await editor.selectBlocks(
			canvas.locator( '.modal-kit.is-editor-preview' )
		);
		await expect(
			page
				.getByRole( 'toolbar', { name: 'Block tools' } )
				.locator( '.modal-kit-mark' )
		).toBeVisible();

		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Document Overview' } )
			.click();
		const row = page.locator( '.block-editor-list-view-leaf.is-selected' );
		const center = row.locator( '.modal-kit-mark__center' );
		await expect( center ).toBeVisible();

		// One color with the row's text, so it shows on the selected row.
		const color = await row
			.locator( '.modal-kit-mark' )
			.evaluate( ( svg ) => window.getComputedStyle( svg ).color );
		await expect( center ).toHaveCSS( 'fill', color );
	} );

	test.describe( 'stay sharp', () => {
		for ( const scale of [ 1, 2 ] ) {
			test.describe( `at ${ scale * 100 }%`, () => {
				test.use( { deviceScaleFactor: scale } );

				test( 'in the toolbar and its menu', async ( {
					admin,
					browser,
					editor,
					page,
				} ) => {
					await newBlankModal( admin, page, { title: 'Sharp' } );
					await openLayoutMenu( editor, page );
					await expectSharpIcons( page, browser, scale, 10 );
				} );

				test( 'in the template chooser', async ( {
					admin,
					browser,
					page,
				} ) => {
					await admin.createNewPost( { postType: 'mk_modal' } );
					await expect(
						page.getByRole( 'dialog', {
							name: 'Choose a starting layout',
						} )
					).toBeVisible();
					await expectSharpIcons( page, browser, scale, 8 );
				} );

				test( 'in Settings', async ( { browser, page } ) => {
					await page.goto(
						'/wp-admin/edit.php?post_type=mk_modal&page=modal-kit-settings#display'
					);
					await expect(
						page.getByRole( 'group', { name: 'Layout' } )
					).toBeVisible();
					await expectSharpIcons( page, browser, scale, 8 );
				} );
			} );
		}
	} );
} );
