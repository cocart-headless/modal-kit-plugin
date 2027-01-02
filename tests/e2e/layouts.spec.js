/**
 * Every layout looks the same in the editor and on the front end, at desktop
 * and at 375px. The panel's placement inside its container
 * (which edges it touches, whether it is centered) must match, and each view
 * is compared against a visual baseline.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createModal,
	deleteAllModals,
	newBlankModal,
	SHORT_SPLIT,
} = require( './utils/modals' );

const LAYOUTS = [
	[ 'centered' ],
	[ 'corner', 'bottom-right' ],
	[ 'bar', 'top' ],
	[ 'full' ],
	[ 'drawer', 'right' ],
	[ 'split', 'media-left' ],
	[ 'sheet' ],
	[ 'inline' ],
];

const VIEWPORTS = {
	desktop: { width: 1280, height: 800 },
	mobile: { width: 375, height: 740 },
};

/**
 * Describes where a panel sits inside its container, in a form that does
 * not depend on the container's size.
 *
 * @param {Object} panel     Panel bounding box.
 * @param {Object} container Container bounding box.
 * @return {Object} Placement.
 */
function placement( panel, container ) {
	const tolerance = 3;
	const near = ( a, b ) => Math.abs( a - b ) <= tolerance;

	return {
		top: near( panel.y, container.y ),
		bottom: near( panel.y + panel.height, container.y + container.height ),
		left: near( panel.x, container.x ),
		right: near( panel.x + panel.width, container.x + container.width ),
		centredX: near(
			panel.x + panel.width / 2,
			container.x + container.width / 2
		),
		fullWidth: panel.width >= container.width - 2 * tolerance,
	};
}

test.describe( 'Layouts', () => {
	const ids = {};

	test.beforeAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );

		for ( const [ layout, position ] of LAYOUTS ) {
			const post = await createModal( requestUtils, {
				slug: `layout-${ layout }`,
				attributes: {
					modalLayout: layout,
					...( position ? { position } : {} ),
				},
			} );
			ids[ layout ] = post.id;
		}
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
	} );

	test( 'a top bar has a "Scroll with the page" setting', async ( {
		admin,
		editor,
		page,
	} ) => {
		await newBlankModal( admin, page, { title: 'Scrolling bar' } );
		const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
		const container = canvas.locator( '.modal-kit.is-editor-preview' );

		await editor.selectBlocks( container );
		await editor.openDocumentSettingsSidebar();
		const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
		const toggle = sidebar.getByRole( 'checkbox', {
			name: 'Scroll with the page',
		} );

		await expect( toggle ).toBeHidden();
		await sidebar
			.getByRole( 'radiogroup', { name: 'Layout' } )
			.getByRole( 'radio', { name: 'Bar' } )
			.click();
		await toggle.click();
		await expect( toggle ).toBeChecked();
		await expect( container ).toHaveClass( /modal-kit--scrolls/ );

		const [ block ] = await editor.getBlocks();
		expect( block.attributes.scrollWithPage ).toBe( true );

		// A bottom bar has nowhere to scroll from.
		await sidebar
			.getByRole( 'combobox', { name: 'Position' } )
			.selectOption( 'bottom' );
		await expect( toggle ).toBeHidden();
		await expect( container ).not.toHaveClass( /modal-kit--scrolls/ );
	} );

	test( 'the sidebar switches layout, position and size', async ( {
		admin,
		editor,
		page,
	} ) => {
		await newBlankModal( admin, page, { title: 'Switch' } );
		const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
		const container = canvas.locator( '.modal-kit.is-editor-preview' );

		await editor.selectBlocks( container );
		await editor.openDocumentSettingsSidebar();
		const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );

		await sidebar
			.getByRole( 'radiogroup', { name: 'Layout' } )
			.getByRole( 'radio', { name: 'Drawer' } )
			.click();
		await expect( container ).toHaveClass( /modal-kit--drawer/ );
		await expect( container ).toHaveClass( /modal-kit--pos-right/ );

		await sidebar
			.getByRole( 'combobox', { name: 'Position' } )
			.selectOption( 'left' );
		await expect( container ).toHaveClass( /modal-kit--pos-left/ );

		await sidebar
			.getByRole( 'radiogroup', { name: 'Size' } )
			.getByRole( 'radio', { name: 'L' } )
			.click();
		await expect( container ).toHaveClass( /modal-kit--size-l/ );

		const [ block ] = await editor.getBlocks();
		expect( block.attributes ).toMatchObject( {
			modalLayout: 'drawer',
			position: 'left',
			size: 'l',
		} );

		await sidebar.getByRole( 'tab', { name: 'Styles' } ).click();
		await sidebar.getByRole( 'button', { name: /^Style: / } ).click();
		await expect(
			page.getByRole( 'radio', { name: 'Soft' } )
		).toBeVisible();
		await expect(
			page.getByRole( 'radio', { name: 'Editorial' } )
		).toBeVisible();
	} );

	// Short text once left a gap above the media (the split's minimum height).
	for ( const [ name, viewportName, attributes ] of [
		[ 'a phone sheet', 'mobile', { position: 'media-left' } ],
		[ 'media on top', 'desktop', { position: 'media-top' } ],
		[
			'media on top, full screen on a phone',
			'mobile',
			{ position: 'media-top', mobileLayout: 'full' },
		],
	] ) {
		test( `split media starts at the panel's top with short text: ${ name }`, async ( {
			page,
			requestUtils,
		} ) => {
			const post = await createModal( requestUtils, {
				slug: 'short-split',
				attributes: { modalLayout: 'split', ...attributes },
				inner: SHORT_SPLIT,
			} );

			await page.setViewportSize( VIEWPORTS[ viewportName ] );
			await page.goto( '/?modal=short-split' );
			const panel = page.locator(
				'#modal-short-split > .modal-kit__panel'
			);
			await expect( panel ).toBeVisible();

			// Offsets ignore the opening animation's transform.
			const { gap, media } = await panel.evaluate( ( node ) => ( {
				gap: node.firstElementChild.offsetTop - node.scrollTop,
				media: node.firstElementChild.offsetHeight,
			} ) );
			expect( gap ).toBe( 0 );
			expect( media ).toBeGreaterThan( 100 );

			await requestUtils.rest( {
				path: `/wp/v2/mk_modal/${ post.id }`,
				method: 'DELETE',
				params: { force: true },
			} );
		} );
	}

	// A Cover saves its minimum height as an inline style.
	for ( const position of [ 'media-left', 'media-right' ] ) {
		test( `a tall Cover fills its half of a split modal: ${ position }`, async ( {
			page,
			requestUtils,
		} ) => {
			const post = await createModal( requestUtils, {
				slug: 'tall-cover',
				attributes: { modalLayout: 'split', position },
				inner: `<!-- wp:cover {"customOverlayColor":"#6a584b","isUserOverlayColor":true,"minHeight":700} -->
<div class="wp-block-cover" style="min-height:700px"><span aria-hidden="true" class="wp-block-cover__background has-background-dim-100 has-background-dim" style="background-color:#6a584b"></span><div class="wp-block-cover__inner-container"></div></div>
<!-- /wp:cover -->

<!-- wp:paragraph -->
<p>New coffee on Monday.</p>
<!-- /wp:paragraph -->`,
			} );

			await page.setViewportSize( VIEWPORTS.desktop );
			await page.goto( '/?modal=tall-cover' );
			const panel = page.locator(
				'#modal-tall-cover > .modal-kit__panel'
			);
			await expect( panel ).toBeVisible();

			const { height, content, media } = await panel.evaluate(
				( node ) => ( {
					height: node.clientHeight,
					content: node.scrollHeight,
					media: node.querySelector( '.wp-block-cover' ).offsetHeight,
				} )
			);
			expect( content ).toBe( height );
			expect( media ).toBe( height );

			await requestUtils.rest( {
				path: `/wp/v2/mk_modal/${ post.id }`,
				method: 'DELETE',
				params: { force: true },
			} );
		} );
	}

	test( 'an image fills its half of a split modal in the editor, selected or not', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const post = await createModal( requestUtils, {
			slug: 'split-image',
			attributes: { modalLayout: 'split', position: 'media-left' },
			inner: `<!-- wp:image -->
<figure class="wp-block-image"><img src="/split-image.svg" alt=""/></figure>
<!-- /wp:image -->

<!-- wp:paragraph -->
<p>New coffee on Monday.</p>
<!-- /wp:paragraph -->`,
		} );
		await page.route( '**/split-image.svg', ( route ) =>
			route.fulfill( {
				contentType: 'image/svg+xml',
				body: '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="480"><rect width="960" height="480"/></svg>',
			} )
		);
		await page.setViewportSize( VIEWPORTS.desktop );
		await admin.editPost( post.id );

		const panel = editor.canvas.locator(
			'.modal-kit.is-editor-preview .modal-kit__panel'
		);
		const image = panel.locator( '.wp-block-image img' );
		const empty = () =>
			panel.evaluate(
				( node ) =>
					node.clientHeight -
					node.querySelector( '.wp-block-image img' ).offsetHeight
			);
		await expect( image ).toBeVisible();
		await expect.poll( empty ).toBe( 0 );

		await editor.selectBlocks( panel.locator( '.wp-block-image' ) );
		await expect( panel.locator( '.wp-block-image' ) ).toHaveClass(
			/is-selected/
		);
		await expect.poll( empty ).toBe( 0 );

		await requestUtils.rest( {
			path: `/wp/v2/mk_modal/${ post.id }`,
			method: 'DELETE',
			params: { force: true },
		} );
	} );

	for ( const [ viewportName, viewport ] of Object.entries( VIEWPORTS ) ) {
		for ( const [ layout ] of LAYOUTS ) {
			test( `${ layout } matches in the editor and on the front end (${ viewportName })`, async ( {
				admin,
				page,
			} ) => {
				await page.setViewportSize( viewport );

				// Front end.
				await page.goto( `/?modal=layout-${ layout }` );
				const dialog = page.locator( `#modal-layout-${ layout }` );
				if ( layout === 'inline' ) {
					await expect( dialog ).toHaveAttribute( 'open', '' );
				} else {
					await expect( dialog ).toBeVisible();
				}
				const frontPanel = dialog.locator( '.modal-kit__panel' );
				await expect( frontPanel ).toBeVisible();
				await page.waitForTimeout( 500 ); // Opening animation.

				const front = placement(
					await frontPanel.boundingBox(),
					await dialog.boundingBox()
				);
				await expect( dialog ).toHaveScreenshot(
					`front-${ layout }-${ viewportName }.png`,
					{ maxDiffPixelRatio: 0.02 }
				);

				// Editor.
				await admin.editPost( ids[ layout ] );
				// Same canvas width every time: the sidebar state persists.
				await page.evaluate( () =>
					window.wp.data
						.dispatch( 'core/edit-post' )
						.closeGeneralSidebar()
				);
				const canvas = page.frameLocator(
					'iframe[name="editor-canvas"]'
				);
				const container = canvas.locator(
					'.modal-kit.is-editor-preview'
				);
				const editorPanel = container.locator( '.modal-kit__panel' );
				await expect( editorPanel ).toBeVisible();

				const editor = placement(
					await editorPanel.boundingBox(),
					await container.boundingBox()
				);

				if ( layout === 'inline' ) {
					// Inline sits in the page flow on the front end and on a
					// stage in the editor: only the horizontal placement compares.
					expect( editor.centredX ).toBe( front.centredX );
					expect( editor.fullWidth ).toBe( front.fullWidth );
				} else {
					expect( editor ).toEqual( front );
				}

				await expect( container ).toHaveScreenshot(
					`editor-${ layout }-${ viewportName }.png`,
					{ maxDiffPixelRatio: 0.02 }
				);
			} );
		}
	}
} );
