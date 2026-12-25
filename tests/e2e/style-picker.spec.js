/**
 * The style picker, search, import and export:
 * keyboard selection with preview and revert, search with 7+ styles, an
 * import → apply → export round trip that gives the same JSON, deleting a
 * style in use, and the picker's look in Twenty Twenty-Five and Ollie.
 */
const { readFileSync, writeFileSync, mkdtempSync } = require( 'node:fs' );
const { join } = require( 'node:path' );
const { tmpdir } = require( 'node:os' );
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createModal,
	deleteAllModals,
	newBlankModal,
} = require( './utils/modals' );

// The export format: two-space JSON, keys in the schema's order.
const TERRACOTTA = `${ JSON.stringify(
	{
		slug: 'terracotta',
		label: 'Terracotta',
		description: 'Warm cream, rust, serif headings',
		version: 1,
		color: {
			surface: '#FFFAF6',
			ink: '#3B2219',
			muted: '#6B4A3E',
			line: '#EADFD6',
			field: '#9C8478',
			accent: '#9E3A1F',
			'accent-strong': '#7A2E14',
			'on-accent': '#FFFFFF',
			tint: '#F6E9E1',
			overlay: 'rgba(40,20,12,.5)',
			'full-bg': '#3B2219',
			'full-ink': '#FFFAF6',
			'full-accent': '#F0B49E',
		},
		font: {
			head: "'Instrument Serif', serif",
			body: "'Instrument Sans', sans-serif",
			mono: "'IBM Plex Mono', monospace",
			'head-weight': 400,
			'head-tracking': '-0.01em',
		},
		radius: { panel: '6px', button: '3px', field: '3px' },
		shadow: '0 18px 40px rgba(40,20,12,.22)',
	},
	null,
	2
) }\n`;

/**
 * Imports a style through the REST route.
 *
 * @param {Object} requestUtils e2e request utils.
 * @param {Object} style        Style JSON.
 * @return {Promise<Object>} Saved item.
 */
async function importStyle( requestUtils, style ) {
	const { item } = await requestUtils.rest( {
		path: '/modal-kit/v1/styles',
		method: 'POST',
		data: { style },
	} );

	return item;
}

/**
 * Deletes every style of yours.
 *
 * @param {Object} requestUtils e2e request utils.
 */
async function deleteStyles( requestUtils ) {
	const { styles } = await requestUtils.rest( {
		path: '/modal-kit/v1/styles',
	} );

	for ( const style of styles ) {
		if ( [ 'yours', 'imported' ].includes( style.source ) ) {
			await requestUtils.rest( {
				path: `/modal-kit/v1/styles/${ style.slug }?reassign=default`,
				method: 'DELETE',
			} );
		}
	}
}

/**
 * Opens a new blank modal with the Styles tab showing.
 *
 * @param {Object} admin  Admin utils.
 * @param {Object} editor Editor utils.
 * @param {Object} page   Page.
 * @return {Promise<Object>} { sidebar, container, toggle, group }.
 */
async function openPicker( admin, editor, page ) {
	await newBlankModal( admin, page, { title: 'Picker' } );
	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
	const container = canvas.locator( '.modal-kit.is-editor-preview' );

	await editor.selectBlocks( container );
	await editor.openDocumentSettingsSidebar();
	const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
	await sidebar.getByRole( 'tab', { name: 'Styles' } ).click();

	return {
		sidebar,
		container,
		toggle: sidebar.getByRole( 'button', { name: /^Style: / } ),
		// The menu opens in a popover, outside the sidebar.
		group: page.getByRole( 'radiogroup', { name: 'Style' } ),
	};
}

test.describe( 'Style picker', () => {
	test.beforeEach( async ( { requestUtils } ) => {
		await deleteStyles( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await deleteStyles( requestUtils );
		await deleteAllModals( requestUtils );
		await requestUtils.activateTheme( 'twentytwentyfive' );
	} );

	test( 'arrow keys preview on the canvas, Enter applies as one undo step, Esc reverts', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await requestUtils.activateTheme( 'twentytwentyfive' );
		const { toggle, group, container } = await openPicker(
			admin,
			editor,
			page
		);

		// Core's block style buttons are gone; the menu replaces them.
		await expect(
			page.locator( '.block-editor-block-styles' )
		).toHaveCount( 0 );
		await expect( toggle ).toHaveAccessibleName( 'Style: Native' );

		// Opened, the menu focuses the applied style, like a select.
		await toggle.click();
		const native = group.getByRole( 'radio', { name: 'Native' } );
		await expect( native ).toBeFocused();
		await expect( native ).toHaveAttribute( 'aria-checked', 'true' );
		await expect( native ).toHaveAttribute( 'tabindex', '0' );
		await expect(
			group.getByRole( 'radio', { name: 'Harbor' } )
		).toHaveAttribute( 'tabindex', '-1' );

		// Arrow to Fieldnote (Native, Soft, Editorial, Fieldnote).
		for ( let step = 0; step < 3; step++ ) {
			await page.keyboard.press( 'ArrowDown' );
		}
		await expect(
			group.getByRole( 'radio', { name: 'Fieldnote' } )
		).toBeFocused();
		await expect( container ).toHaveClass( /mk-style-fieldnote/ );
		expect( ( await editor.getBlocks() )[ 0 ].attributes.className ).toBe(
			undefined
		);

		// Esc reverts to what's applied and closes the menu.
		await page.keyboard.press( 'Escape' );
		await expect( container ).not.toHaveClass( /mk-style-fieldnote/ );
		await expect( group ).toBeHidden();

		// Arrow to Harbor and apply it; the menu closes.
		await toggle.click();
		for ( let step = 0; step < 4; step++ ) {
			await page.keyboard.press( 'ArrowDown' );
		}
		await page.keyboard.press( 'Enter' );
		await expect( group ).toBeHidden();
		await expect( toggle ).toHaveAccessibleName( 'Style: Harbor' );
		await expect( container ).toHaveClass( /mk-style-harbor/ );
		expect( ( await editor.getBlocks() )[ 0 ].attributes.className ).toBe(
			'is-style-harbor'
		);

		// Hover previews, mouse-out reverts.
		await toggle.click();
		await group.getByRole( 'radio', { name: 'Night' } ).hover();
		await expect( container ).toHaveClass( /mk-style-night/ );
		await page.mouse.move( 0, 0 );
		await expect( container ).toHaveClass( /mk-style-harbor/ );
		await page.keyboard.press( 'Escape' );
		await expect( group ).toBeHidden();

		// One undo step back to Native.
		await page.keyboard.press( 'Control+z' );
		await expect
			.poll(
				async () =>
					( await editor.getBlocks() )[ 0 ].attributes.className
			)
			.toBeFalsy();
	} );

	test( 'the menu filters by group, and search marks the match', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const base = JSON.parse( TERRACOTTA );
		await importStyle( requestUtils, base );
		await importStyle( requestUtils, {
			...base,
			slug: 'clinic',
			label: 'Clinic',
			description: 'Calm and clean',
		} );

		const { toggle, group } = await openPicker( admin, editor, page );
		await toggle.click();
		const filter = page.getByRole( 'group', { name: 'Show styles' } );
		const search = page.getByRole( 'searchbox', {
			name: 'Search styles',
		} );

		// Three styles follow the theme, eight are Modal Kit's, two are yours.
		await expect( group.getByRole( 'radio' ) ).toHaveCount( 13 );
		await filter.getByRole( 'button', { name: 'Yours' } ).click();
		await expect( group.getByRole( 'radio' ) ).toHaveCount( 2 );
		await expect(
			page.getByRole( 'group', { name: 'Your styles' } )
		).toBeVisible();
		await filter.getByRole( 'button', { name: 'Theme' } ).click();
		await expect( group.getByRole( 'radio' ) ).toHaveCount( 3 );
		await filter.getByRole( 'button', { name: 'All' } ).click();

		await search.fill( 'dark' );
		await expect( page.getByText( '3 of 13 styles' ) ).toBeVisible();
		await expect( group.getByRole( 'radio' ) ).toHaveCount( 3 );
		await expect( group.locator( 'mark' ).first() ).toHaveText( /dark/i );
		await expect(
			page.getByRole( 'group', { name: 'Your styles' } )
		).toHaveCount( 0 );

		await search.fill( 'neon' );
		await expect(
			page.getByText( 'No styles match “neon”.' )
		).toBeVisible();
		await expect(
			page.getByRole( 'button', { name: 'Import a style' } )
		).toBeVisible();

		// Esc clears the search first, then closes the menu.
		await search.press( 'Escape' );
		await expect( search ).toHaveValue( '' );
		await expect( group.getByRole( 'radio' ) ).toHaveCount( 13 );
	} );

	test.describe( 'a missing Google font', () => {
		const LORA = 'https://fonts.gstatic.com/s/lora/';

		const removeLora = async ( requestUtils ) => {
			const families = await requestUtils.rest( {
				path: '/wp/v2/font-families',
				params: { slug: 'lora' },
			} );

			for ( const { id } of families ) {
				await requestUtils.rest( {
					path: `/wp/v2/font-families/${ id }`,
					params: { force: true },
					method: 'DELETE',
				} );
			}
		};

		/**
		 * Opens the import dialog with a style whose headings use Lora.
		 *
		 * @param {Object} page Page.
		 * @return {Promise<Object>} The dialog.
		 */
		const chooseLora = async ( page ) => {
			const style = JSON.parse( TERRACOTTA );
			style.font.head = 'Lora, Georgia, serif';
			const file = join(
				mkdtempSync( join( tmpdir(), 'modal-kit-style-' ) ),
				'lora.json'
			);
			writeFileSync( file, JSON.stringify( style ) );

			// What Google Fonts has, without asking it.
			await page.route( /style-fonts/, ( route ) =>
				route.request().method() === 'GET'
					? route.fulfill( {
							json: {
								fonts: [
									{
										font: 'Lora',
										name: 'Lora',
										slug: 'lora',
										fontFamily: 'Lora, serif',
										fontFace: [
											{
												src: `${ LORA }400.woff2`,
												fontWeight: '400',
												fontStyle: 'normal',
												fontFamily: 'Lora',
											},
										],
									},
								],
							},
						} )
					: route.continue()
			);

			const chooser = page.waitForEvent( 'filechooser' );
			const dialog = page.getByRole( 'dialog', {
				name: 'Import a style',
			} );
			await dialog
				.getByRole( 'button', { name: 'Choose a file' } )
				.click();
			await ( await chooser ).setFiles( file );

			return dialog;
		};

		const openImport = async ( { admin, editor, page } ) => {
			const { sidebar } = await openPicker( admin, editor, page );
			await sidebar
				.getByRole( 'button', { name: 'Style actions' } )
				.click();
			await page
				.getByRole( 'menuitem', { name: /Import style/ } )
				.click();
		};

		// Out of the Font Library, and turned off for the site.
		const forgetLora = async ( { requestUtils } ) => {
			await removeLora( requestUtils );

			const [ theme ] = await requestUtils.rest( {
				path: '/wp/v2/themes',
				params: { status: 'active' },
			} );
			const path = new URL(
				theme._links[ 'wp:user-global-styles' ][ 0 ].href
			).href.match( /\/wp\/v2\/global-styles\/\d+/ )[ 0 ];
			const { settings } = await requestUtils.rest( {
				path,
				params: { context: 'edit' },
			} );
			const custom = settings?.typography?.fontFamilies?.custom;

			if ( custom ) {
				settings.typography.fontFamilies.custom = custom.filter(
					( { slug } ) => slug !== 'lora'
				);
				await requestUtils.rest( {
					path,
					method: 'POST',
					data: { settings },
				} );
			}
		};

		test.beforeEach( forgetLora );
		test.afterAll( forgetLora );

		test( 'is installed to the site and used', async ( {
			admin,
			editor,
			page,
		} ) => {
			await page.route( `${ LORA }**`, ( route ) =>
				route.fulfill( {
					contentType: 'font/woff2',
					headers: { 'access-control-allow-origin': '*' },
					body: readFileSync(
						'assets/fonts/ibm-plex-mono-latin-400.woff2'
					),
				} )
			);
			await openImport( { admin, editor, page } );
			const dialog = await chooseLora( page );

			await expect(
				dialog.getByLabel( 'Install Lora from Google Fonts' )
			).toBeChecked();
			await dialog
				.getByRole( 'button', { name: 'Import and apply' } )
				.click();
			// Five requests, one after another.
			await expect( dialog ).toBeHidden( { timeout: 20000 } );

			// It shows in the canvas without a reload.
			expect(
				await page
					.frame( 'editor-canvas' )
					.evaluate( () =>
						[ ...document.fonts ].some(
							( { family } ) => family === 'Lora'
						)
					)
			).toBe( true );

			// Visitors get the file from the site.
			await page.goto( '/' );
			const css = await page
				.locator( 'style.wp-fonts-local' )
				.textContent();
			const [ , src ] = css.match(
				/font-family:\s*Lora;[^}]*url\(['"]?([^'")]+)/
			);
			expect( new URL( src ).host ).toBe( new URL( page.url() ).host );
			expect( ( await page.request.get( src ) ).status() ).toBe( 200 );
		} );

		test( 'can be left out, and a failed download still imports the style', async ( {
			admin,
			editor,
			page,
			requestUtils,
		} ) => {
			let asked = 0;
			await page.route( `${ LORA }**`, ( route ) => {
				asked++;
				return route.abort();
			} );
			await openImport( { admin, editor, page } );
			const dialog = await chooseLora( page );
			const box = dialog.getByLabel( 'Install Lora from Google Fonts' );

			await box.uncheck();
			await expect( dialog ).toContainText(
				'Georgia is used until you upload it in Appearance → Fonts.'
			);
			expect( asked ).toBe( 0 );

			await box.check();
			await dialog
				.getByRole( 'button', { name: 'Import and apply' } )
				.click();

			const done = page.getByRole( 'dialog', { name: 'Style imported' } );
			await expect( done ).toContainText(
				'these fonts couldn’t be installed: Lora'
			);
			await done.getByRole( 'button', { name: 'Done' } ).click();
			await expect( done ).toBeHidden();

			expect(
				( await editor.getBlocks() )[ 0 ].attributes.className
			).toBe( 'is-style-terracotta' );
			expect(
				await requestUtils.rest( {
					path: '/wp/v2/font-families',
					params: { slug: 'lora' },
				} )
			).toEqual( [] );
		} );
	} );

	test( 'import → apply → export gives the same JSON', async ( {
		admin,
		editor,
		page,
	} ) => {
		const dir = mkdtempSync( join( tmpdir(), 'modal-kit-style-' ) );
		const file = join( dir, 'terracotta.json' );
		writeFileSync( file, TERRACOTTA );

		const { sidebar, container } = await openPicker( admin, editor, page );

		await sidebar.getByRole( 'button', { name: 'Style actions' } ).click();
		await page.getByRole( 'menuitem', { name: /Import style/ } ).click();

		const dialog = page.getByRole( 'dialog', { name: 'Import a style' } );
		const chooser = page.waitForEvent( 'filechooser' );
		await dialog.getByRole( 'button', { name: 'Choose a file' } ).click();
		await ( await chooser ).setFiles( file );

		await expect( dialog.getByLabel( 'Name' ) ).toHaveValue( 'Terracotta' );
		await expect( dialog ).toContainText(
			'13 of 13 colors and 3 of 3 corner sizes found'
		);
		await expect( dialog ).toContainText( 'Contrast passes' );
		await dialog
			.getByRole( 'button', { name: 'Import and apply' } )
			.click();
		await expect( dialog ).toBeHidden();

		await expect( container ).toHaveClass( /mk-style-terracotta/ );
		// Its rule reached the canvas without a reload.
		await expect( container.locator( '.modal-kit__panel' ) ).toHaveCSS(
			'background-color',
			'rgb(255, 250, 246)'
		);
		expect( ( await editor.getBlocks() )[ 0 ].attributes.className ).toBe(
			'is-style-terracotta'
		);

		// Keep what the export hands the browser (a Blob URL download).
		await page.evaluate( () => {
			const create = window.URL.createObjectURL;
			window.URL.createObjectURL = ( blob ) => {
				blob.text().then(
					( text ) => ( window.modalKitExported = text )
				);
				return create.call( window.URL, blob );
			};
		} );
		await sidebar.getByRole( 'button', { name: 'Style actions' } ).click();
		const download = page.waitForEvent( 'download' );
		await page
			.getByRole( 'menuitem', { name: 'Export “Terracotta”' } )
			.click();
		expect( ( await download ).suggestedFilename() ).toBe(
			'modalkit-style-terracotta.json'
		);
		await page.waitForFunction( () => window.modalKitExported );

		expect( await page.evaluate( () => window.modalKitExported ) ).toBe(
			TERRACOTTA
		);
	} );

	test( 'a selected style shows its tick', async ( { admin, page } ) => {
		for ( const screen of [ '', '&classic=1' ] ) {
			await admin.visitAdminPage(
				'edit.php',
				`post_type=mk_modal&page=modal-kit-settings${ screen }#styles`
			);
			const box = page.getByRole( 'checkbox', { name: 'Select Harbor' } );
			await box.check();

			// The tick is centered on the box and drawn above it.
			const tick = await box.evaluate( ( input ) => {
				const svg = input.parentElement.querySelector( 'svg' );
				const a = input.getBoundingClientRect();
				const b = svg.getBoundingClientRect();
				svg.style.pointerEvents = 'all';
				const label = input.closest( '.components-checkbox-control' );
				label.querySelector( 'label' ).style.pointerEvents = 'none';
				const path = svg.querySelector( 'path' );
				path.style.pointerEvents = 'all';
				return {
					x: Math.abs( a.x + a.width / 2 - b.x - b.width / 2 ),
					y: Math.abs( a.y + a.height / 2 - b.y - b.height / 2 ),
					onTop: svg.contains(
						document.elementFromPoint(
							a.x + a.width / 2,
							a.y + a.height / 2
						)
					),
				};
			} );
			expect( tick.x ).toBeLessThan( 1 );
			expect( tick.y ).toBeLessThan( 1 );
			expect( tick.onTop ).toBe( true );
		}
	} );

	test( 'the search in Settings finds styles by name', async ( {
		admin,
		page,
	} ) => {
		for ( const screen of [ '', '&classic=1' ] ) {
			await admin.visitAdminPage(
				'edit.php',
				`post_type=mk_modal&page=modal-kit-settings${ screen }#styles`
			);
			const search = page.getByRole( 'searchbox', {
				name: 'Search styles',
			} );
			const names = page.locator(
				'.modal-kit-styles__table tbody th[scope="row"] b'
			);

			// Night's description says "amber", which isn't its name.
			await search.fill( 'BE' );
			await expect( names ).toHaveText( [ 'Bee-eater' ] );

			await search.fill( 'neon' );
			await expect( names ).toHaveCount( 0 );
			await expect(
				page.getByText( 'No styles match “neon”.' )
			).toBeVisible();

			await search.fill( '' );
			await expect( names ).toHaveCount( 8 );
		}
	} );

	test( 'deleting a style in use asks which style its modals switch to', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await importStyle( requestUtils, JSON.parse( TERRACOTTA ) );
		const modal = await createModal( requestUtils, {
			slug: 'uses-terracotta',
			attributes: { className: 'is-style-terracotta' },
		} );

		await admin.visitAdminPage(
			'edit.php',
			'post_type=mk_modal&page=modal-kit-settings#styles'
		);
		const row = page.getByRole( 'row', { name: /Terracotta/ } );
		await expect( row ).toContainText( 'Imported' );
		await expect( row ).toContainText( '1 modal' );
		await expect(
			page
				.getByRole( 'row', { name: /Harbor/ } )
				.getByRole( 'button', { name: 'Delete' } )
		).toHaveCount( 0 );

		await row.getByRole( 'button', { name: 'Delete' } ).click();
		const dialog = page.getByRole( 'dialog', {
			name: 'Delete “Terracotta”?',
		} );
		await expect( dialog ).toContainText( '1 modal uses this style' );
		await dialog
			.getByRole( 'combobox', { name: 'Switch them to' } )
			.selectOption( 'harbor' );
		await dialog
			.getByRole( 'button', { name: 'Switch and delete' } )
			.click();
		// The open dialog hides the table from the accessibility tree, so
		// wait for it to close and the notice before looking at the modal.
		await expect( dialog ).toBeHidden();
		await expect(
			page.getByText( '“Terracotta” deleted.' ).first()
		).toBeVisible();
		await expect( row ).toHaveCount( 0 );

		const updated = await requestUtils.rest( {
			path: `/wp/v2/mk_modal/${ modal.id }`,
			params: { context: 'edit' },
		} );
		expect( updated.content.raw ).toContain( 'is-style-harbor' );
		expect( updated.content.raw ).not.toContain( 'is-style-terracotta' );
	} );

	for ( const theme of [ 'twentytwentyfive', 'ollie' ] ) {
		test( `the picker in ${ theme }`, async ( {
			admin,
			editor,
			page,
			requestUtils,
		} ) => {
			await requestUtils.activateTheme( theme );
			await page.setViewportSize( { width: 1280, height: 1100 } );
			const { toggle, group } = await openPicker( admin, editor, page );
			const panel = toggle.locator(
				'xpath=ancestor::div[contains(@class,"components-panel__body")][1]'
			);

			await expect( panel ).toHaveScreenshot(
				`style-picker-${ theme }.png`,
				{
					maxDiffPixelRatio: 0.02,
				}
			);

			await toggle.click();
			await expect(
				group.locator(
					'xpath=ancestor::div[contains(@class,"components-popover__content")][1]'
				)
			).toHaveScreenshot( `style-picker-menu-${ theme }.png`, {
				maxDiffPixelRatio: 0.02,
			} );
		} );
	}
} );
