/**
 * Starter patterns and the picker: each pattern inserts cleanly,
 * with valid blocks and no hard-coded colors, in Twenty Twenty-Five and Ollie.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const { deleteAllModals } = require( './utils/modals' );

const PATTERNS = [
	[ 'Monthly letter', 'centered' ],
	[ 'Discount code', 'split' ],
	[ 'Shipping notice', 'bar' ],
	[ 'Parting gift', 'full' ],
	[ 'Product drop', 'corner' ],
	[ 'Event announcement', 'drawer' ],
	[ 'Video tour', 'video' ],
	[ 'Maintenance notice', 'centered' ],
];

const HARD_CODED_COLOR = /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/i;

/**
 * Every block in the editor, flattened, with its validity.
 *
 * @param {Object} page Playwright page.
 * @return {Promise<Object[]>} Blocks.
 */
function allBlocks( page ) {
	return page.evaluate( () => {
		const flat = [];
		const walk = ( blocks ) =>
			blocks.forEach( ( block ) => {
				flat.push( {
					name: block.name,
					isValid: block.isValid,
					attributes: block.attributes,
				} );
				walk( block.innerBlocks );
			} );
		walk( window.wp.data.select( 'core/block-editor' ).getBlocks() );
		return flat;
	} );
}

test( 'the picker draws a preview once it is scrolled to', async ( {
	admin,
	page,
} ) => {
	// Two cards to a row, so the last ones start well below the screen.
	await page.setViewportSize( { width: 960, height: 500 } );
	await admin.createNewPost( { postType: 'mk_modal' } );
	const cards = page
		.getByRole( 'dialog', { name: 'Choose a starting layout' } )
		.getByRole( 'listitem' );
	await expect( cards.first().locator( 'iframe' ) ).toBeVisible();

	const last = cards.last();
	await expect( last.locator( '.modal-kit-picker__title' ) ).not.toBeEmpty();
	await expect( last.locator( 'iframe' ) ).toHaveCount( 0 );
	await last.scrollIntoViewIfNeeded();
	await expect( last.locator( 'iframe' ) ).toBeVisible();
} );

test( 'the layout badge shows over the preview', async ( { admin, page } ) => {
	await admin.createNewPost( { postType: 'mk_modal' } );
	const card = page
		.getByRole( 'dialog', { name: 'Choose a starting layout' } )
		.getByRole( 'listitem' )
		.filter( { hasText: 'Discount code' } );
	await expect( card.locator( 'iframe' ) ).toBeVisible();

	// The preview ignores the pointer, so it has to take it here to be found
	// on top of the badge.
	await page.addStyleTag( {
		content:
			'.modal-kit-picker__preview, .modal-kit-picker__preview * { pointer-events: auto !important; }',
	} );
	const badge = card.locator( '.modal-kit-picker__layout' );
	await expect( badge ).toHaveText( 'Split' );
	expect(
		await badge.evaluate( ( node ) => {
			const box = node.getBoundingClientRect();

			return node.contains(
				node.ownerDocument.elementFromPoint(
					box.x + box.width / 2,
					box.y + box.height / 2
				)
			);
		} )
	).toBe( true );
} );

for ( const theme of [ 'twentytwentyfive', 'ollie' ] ) {
	test.describe( `Starter patterns (${ theme })`, () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.activateTheme( theme );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await deleteAllModals( requestUtils );
			await requestUtils.activateTheme( 'twentytwentyfive' );
		} );

		for ( const [ title, layout ] of PATTERNS ) {
			test( `${ title } inserts cleanly`, async ( {
				admin,
				editor,
				page,
			} ) => {
				await admin.createNewPost( { postType: 'mk_modal' } );

				const picker = page.getByRole( 'dialog', {
					name: 'Choose a starting layout',
				} );
				await expect( picker ).toBeVisible();
				await picker.getByRole( 'button', { name: title } ).click();
				await picker
					.getByRole( 'button', { name: `Use “${ title }”` } )
					.click();
				await expect( picker ).toBeHidden();

				const blocks = await allBlocks( page );
				expect( blocks[ 0 ].name ).toBe( 'modal-kit/modal' );
				expect( blocks[ 0 ].attributes.modalLayout ).toBe( layout );
				expect( blocks[ 0 ].attributes.lock ).toEqual( {
					move: true,
					remove: true,
				} );
				expect( blocks.filter( ( block ) => ! block.isValid ) ).toEqual(
					[]
				);

				const content = await editor.getEditedPostContent();
				expect( content ).not.toMatch( HARD_CODED_COLOR );

				// Every preset color slug used exists in the theme.
				const slugs = await page.evaluate( () =>
					window.wp.data
						.select( 'core/block-editor' )
						.getSettings()
						.colors.map( ( color ) => color.slug )
				);
				for ( const block of blocks ) {
					for ( const key of [ 'backgroundColor', 'textColor' ] ) {
						if ( block.attributes[ key ] ) {
							expect( slugs ).toContain(
								block.attributes[ key ]
							);
						}
					}
				}

				expect(
					await page.evaluate( () =>
						window.wp.data
							.select( 'core/editor' )
							.getEditedPostAttribute( 'title' )
					)
				).toBe( title );

				// Publish and open it on the front end.
				const postId = await editor.publishPost();
				const slug = await page.evaluate( () =>
					window.wp.data
						.select( 'core/editor' )
						.getEditedPostAttribute( 'slug' )
				);
				await page.goto( `/?modal=${ slug }` );
				const dialog = page.locator( `#modal-${ slug }` );
				await expect( dialog ).toHaveClass(
					new RegExp( `modal-kit--${ layout }` )
				);
				await expect(
					dialog.locator( '.modal-kit__panel' )
				).toBeVisible();
				expect(
					await dialog.evaluate( ( el ) => el.outerHTML )
				).not.toMatch( /style="[^"]*(#[0-9a-f]{3,8}|rgba?\()/i );
				expect( postId ).toBeTruthy();
			} );
		}
	} );
}

test.describe( 'Pattern picker', () => {
	test( 'filters by category, layout and search', async ( {
		admin,
		page,
	} ) => {
		await admin.createNewPost( { postType: 'mk_modal' } );
		const picker = page.getByRole( 'dialog', {
			name: 'Choose a starting layout',
		} );
		const cards = picker
			.getByRole( 'list', { name: 'Starters' } )
			.getByRole( 'listitem' );

		await expect( cards ).toHaveCount( 8 );

		await picker
			.getByRole( 'button', { name: /^Promo & discount/ } )
			.click();
		await expect( cards ).toHaveCount( 2 );

		await picker.getByRole( 'button', { name: /^All\s*8$/ } ).click();
		await picker
			.getByRole( 'button', { name: 'Drawer', exact: true } )
			.click();
		await expect( cards ).toHaveCount( 1 );
		await expect( cards.first() ).toContainText( 'Event announcement' );

		await picker.getByRole( 'button', { name: 'All layouts' } ).click();
		await picker
			.getByRole( 'searchbox', { name: 'Search patterns' } )
			.fill( 'coupon' );
		await expect( cards ).toHaveCount( 1 );
		await expect( cards.first() ).toContainText( 'Discount code' );
	} );

	for ( const height of [ 900, 600 ] ) {
		test( `the preview stays in view for a starter far down the list (${ height }px tall)`, async ( {
			admin,
			page,
		} ) => {
			await page.setViewportSize( { width: 1280, height } );
			await admin.createNewPost( { postType: 'mk_modal' } );
			await page.evaluate( () =>
				window.wp.hooks.addFilter(
					'modalKit.pickerPreview',
					'modal-kit-e2e/preview',
					() => true
				)
			);

			const picker = page.getByRole( 'dialog', {
				name: 'Choose a starting layout',
			} );
			const last = picker
				.getByRole( 'list', { name: 'Starters' } )
				.getByRole( 'listitem' )
				.last()
				.getByRole( 'button' )
				.first();
			await last.scrollIntoViewIfNeeded();
			await last.click();

			const pane = picker.getByRole( 'complementary', {
				name: 'Preview',
			} );
			await expect(
				pane.getByRole( 'button', { name: 'Desktop' } )
			).toBeInViewport( { ratio: 1 } );
			await expect(
				pane.locator( '.modal-kit-picker__pane-preview' )
			).toBeInViewport();

			// Its last button can be reached, above the footer.
			const use = pane.getByRole( 'button', { name: 'Use template' } );
			await use.click();
			await expect( picker ).toBeHidden();
		} );
	}

	for ( const width of [ 390, 600 ] ) {
		test( `the picker and its preview fit a phone (${ width }px wide)`, async ( {
			admin,
			page,
		} ) => {
			await page.setViewportSize( { width, height: 844 } );
			await admin.createNewPost( { postType: 'mk_modal' } );
			await page.evaluate( () =>
				window.wp.hooks.addFilter(
					'modalKit.pickerPreview',
					'modal-kit-e2e/preview',
					() => true
				)
			);

			const picker = page.getByRole( 'dialog', {
				name: 'Choose a starting layout',
			} );
			const cards = picker
				.getByRole( 'list', { name: 'Starters' } )
				.getByRole( 'listitem' );
			const fits = async ( locator, least ) => {
				const box = await locator.boundingBox();
				expect( box.x ).toBeGreaterThanOrEqual( 0 );
				expect( box.x + box.width ).toBeLessThanOrEqual( width );
				expect( box.width ).toBeGreaterThanOrEqual( least );
			};

			// The first template shows without scrolling, at a readable size.
			await expect( cards.first() ).toBeInViewport( { ratio: 0.8 } );
			await fits( cards.first(), 260 );

			// Categories further along their row can be reached.
			const category = picker
				.getByRole( 'navigation', { name: 'Pattern categories' } )
				.getByRole( 'button', { name: /^Video/ } );
			await category.click();
			await expect( cards ).toHaveCount( 1 );
			await picker.getByRole( 'button', { name: /^All\s*\d+$/ } ).click();

			const last = cards.last();
			await last.scrollIntoViewIfNeeded();
			await last.getByRole( 'button' ).click();

			// The chosen template stays in view above its preview.
			const pane = picker.getByRole( 'complementary', {
				name: 'Preview',
			} );
			const use = picker.getByRole( 'button', { name: /^Use “/ } );
			await expect( pane ).toBeInViewport( { ratio: 1 } );
			await expect( last ).toBeInViewport();
			// From 600px WordPress leaves a margin around the picker.
			await fits( pane, width - 40 );
			const bottom = await pane.boundingBox();
			expect( bottom.y + bottom.height ).toBeLessThanOrEqual(
				( await use.boundingBox() ).y
			);

			// Nothing scrolls the picker sideways.
			expect(
				await picker
					.locator( '.components-modal__content' )
					.evaluate( ( node ) => node.scrollWidth - node.clientWidth )
			).toBe( 0 );

			await use.click();
			await expect( picker ).toBeHidden();
		} );
	}

	test( 'Start blank keeps the default modal', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost( { postType: 'mk_modal' } );
		await page.getByRole( 'button', { name: 'Start blank' } ).click();

		await expect(
			page.getByRole( 'dialog', { name: 'Choose a starting layout' } )
		).toBeHidden();

		const [ block ] = await editor.getBlocks();
		expect( block.name ).toBe( 'modal-kit/modal' );
		expect( block.attributes.modalLayout ).toBe( 'centered' );
	} );

	test( 'Change template replaces the content after confirming, and undoes', async ( {
		admin,
		editor,
		page,
		pageUtils,
	} ) => {
		await admin.createNewPost( { postType: 'mk_modal', title: 'Spring' } );
		await page.getByRole( 'button', { name: 'Start blank' } ).click();

		// Something of the user's own, then select the Modal block.
		await editor.canvas.locator( '.modal-kit__panel p' ).first().click();
		await page.keyboard.type( 'My own words' );
		await page.evaluate( () => {
			const { select, dispatch } = window.wp.data;
			const [ modal ] = select( 'core/block-editor' ).getBlockOrder();
			dispatch( 'core/block-editor' ).selectBlock( modal );
		} );
		await editor.showBlockToolbar();
		await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name: 'Change template' } )
			.click();

		const picker = page.getByRole( 'dialog', { name: 'Change template' } );
		await picker
			.getByRole( 'list', { name: 'Starters' } )
			.getByRole( 'button', { name: /Discount code/ } )
			.first()
			.click();
		await picker
			.getByRole( 'button', { name: 'Use “Discount code”' } )
			.click();

		// Asked first; cancelling goes back to the picker.
		const confirm = page.getByRole( 'dialog', {
			name: 'Replace this modal with “Discount code”?',
		} );
		await expect( confirm ).toContainText( 'stay as they are' );
		await confirm.getByRole( 'button', { name: 'Cancel' } ).click();
		await picker
			.getByRole( 'button', { name: 'Use “Discount code”' } )
			.click();
		await confirm
			.getByRole( 'button', { name: 'Replace content' } )
			.click();
		await expect( confirm ).toBeHidden();

		let [ block ] = await editor.getBlocks();
		expect( block.attributes.modalLayout ).toBe( 'split' );
		expect( JSON.stringify( block ) ).not.toContain( 'My own words' );
		expect(
			await page.evaluate( () =>
				window.wp.data
					.select( 'core/editor' )
					.getEditedPostAttribute( 'title' )
			)
		).toBe( 'Spring' );

		// One undo brings the old content back.
		await pageUtils.pressKeys( 'primary+z' );
		[ block ] = await editor.getBlocks();
		expect( block.attributes.modalLayout ).toBe( 'centered' );
		expect( JSON.stringify( block ) ).toContain( 'My own words' );
	} );
} );
