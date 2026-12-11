/**
 * The Settings page keeps every setting it had: saving without a change
 * stores each option byte for byte the same, and each field, changed from
 * the same stored value, stores exactly what the classic screen (the
 * earlier layout, kept as a fallback) stores for the same choice.
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

const LIST = 'edit.php';
const QUERY = 'post_type=mk_modal&page=modal-kit-settings';

// Values a site may have saved before: none of them the default.
const FIXTURE = {
	general: {
		linkHash: false,
		linkQuery: true,
		linkPrefix: 'pop-',
		autoOpenLimit: 2,
		cooldown: 45,
		defaultWaitDays: 3,
		remember: 'browser',
		hideForRoles: [ 'subscriber' ],
	},
	display: {
		defaultLayout: 'corner',
		defaultMobile: 'sheet',
		defaultSize: 's',
		defaultStyle: 'harbor',
		defaultAccent: 'style',
		defaultAccentColor: '',
		defaultFonts: 'style',
		overlayColor: '',
		overlayCustomColor: '',
		overlayOpacity: 30,
		closeLabelVisible: false,
		animation: 'fade',
		breakpoint: 700,
		zIndex: 99999,
	},
	accessibility: {
		name: 'title',
		focus: 'close',
		closeLabel: 'Shut',
		lockScroll: false,
		inert: true,
		reducedMotion: 'fade',
		allowAutoClose: true,
	},
	tools: { debug: true, deleteOnUninstall: false },
	pro: { showProTips: false },
};

/**
 * Reads, sets or deletes an option through the e2e helper plugin.
 *
 * @param {Object} requestUtils e2e request utils.
 * @param {string} tab          Settings tab.
 * @param {Object} [value]      Value to store.
 * @return {Promise<string|null>} The option as stored (serialized).
 */
async function stored( requestUtils, tab, value ) {
	const result = await requestUtils.rest( {
		path: `/modal-kit-e2e/v1/option/modal_kit_${ tab }`,
		method: value === undefined ? 'GET' : 'POST',
		...( value !== undefined && {
			data: { value: JSON.stringify( value ) },
		} ),
	} );

	return result.raw;
}

async function open( admin, page, section, classic = false ) {
	await admin.visitAdminPage(
		LIST,
		`${ QUERY }${ classic ? '&classic=1' : '' }#${ section }`
	);
	// Phones show the sections as a select instead of links.
	const nav = page.getByRole( 'navigation', { name: 'Settings sections' } );
	await expect(
		nav
			.getByRole( 'link', { name: /./ } )
			.first()
			.or( nav.getByRole( 'combobox', { name: 'Section' } ) )
	).toBeVisible();
}

async function save( page ) {
	await page.getByRole( 'button', { name: 'Save Changes' } ).click();
	await expect(
		page
			.locator( '.modal-kit-settings__notice' )
			.getByText( 'Settings saved.' )
	).toBeVisible();
}

const both = ( act ) => ( { classic: act, modern: act } );

/**
 * Every setting the classic screen has: how to change it there and on the
 * new page.
 */
const FIELDS = [
	// General.
	{
		tab: 'general',
		name: 'auto-open limit',
		...both( ( page ) =>
			page.getByLabel( 'Auto-open limit' ).selectOption( '3' )
		),
	},
	{
		tab: 'general',
		name: 'cool-down',
		...both( ( page ) =>
			page.locator( '#modal-kit-cooldown' ).fill( '90' )
		),
	},
	{
		tab: 'general',
		name: 'remember',
		...both( ( page ) =>
			page.getByRole( 'radio', { name: /Don’t remember/ } ).check()
		),
	},
	{
		tab: 'general',
		name: 'roles',
		classic: async ( page ) => {
			await page.getByLabel( 'Roles' ).fill( 'Editor' );
			await page.keyboard.press( 'Enter' );
		},
		modern: ( page ) =>
			page.getByRole( 'button', { name: 'Editor', exact: true } ).click(),
	},
	{
		tab: 'general',
		name: 'anchor links',
		classic: ( page ) => page.getByLabel( '#slug anchors' ).check(),
		modern: ( page ) => page.getByLabel( '#anchor links' ).check(),
	},
	{
		tab: 'general',
		name: 'query links',
		classic: ( page ) => page.getByLabel( '?modal=slug query' ).uncheck(),
		modern: ( page ) =>
			page.getByLabel( '?modal= in the address' ).uncheck(),
	},
	{
		tab: 'general',
		name: 'link prefix',
		...both( ( page ) =>
			page.locator( '#modal-kit-prefix' ).fill( 'Go Now-' )
		),
	},
	// Display.
	{
		tab: 'display',
		name: 'layout',
		classic: ( page ) =>
			page.locator( '#modal-kit-layout' ).selectOption( 'drawer' ),
		modern: ( page ) =>
			page.getByRole( 'radio', { name: 'Drawer' } ).check(),
	},
	{
		tab: 'display',
		name: 'on phones',
		...both( ( page ) =>
			page.locator( '#modal-kit-mobile' ).selectOption( 'full' )
		),
	},
	{
		tab: 'display',
		name: 'size',
		classic: ( page ) =>
			page.getByRole( 'radio', { name: 'L', exact: true } ).click(),
		modern: ( page ) =>
			page.getByRole( 'radio', { name: 'Large', exact: true } ).click(),
	},
	{
		tab: 'display',
		name: 'style',
		...both( async ( page ) => {
			await page.locator( '#modal-kit-style' ).click();
			await page.getByRole( 'menuitemradio', { name: 'Night' } ).click();
		} ),
	},
	{
		tab: 'display',
		name: 'accent',
		...both( ( page ) =>
			page
				.getByRole( 'radiogroup', { name: 'Accent' } )
				.getByRole( 'radio', { name: 'Theme primary' } )
				.click()
		),
	},
	{
		tab: 'display',
		name: 'fonts',
		...both( ( page ) =>
			page
				.getByRole( 'radiogroup', { name: 'Fonts' } )
				.getByRole( 'radio', { name: 'Theme fonts' } )
				.click()
		),
	},
	{
		tab: 'display',
		name: 'overlay color',
		...both( async ( page ) => {
			await page.getByRole( 'button', { name: /Overlay color/ } ).click();
			await page
				.getByRole( 'listbox', { name: 'Custom color picker' } )
				.getByRole( 'option' )
				.first()
				.click();
			await page.keyboard.press( 'Escape' );
		} ),
	},
	{
		tab: 'display',
		name: 'overlay opacity',
		...both( ( page ) =>
			page.getByRole( 'spinbutton', { name: 'Opacity' } ).fill( '60' )
		),
	},
	{
		tab: 'display',
		name: 'close button',
		classic: ( page ) =>
			page
				.getByRole( 'radio', { name: /visible “Close” label/ } )
				.check(),
		modern: ( page ) =>
			page.getByRole( 'radio', { name: /the word “Close”/ } ).check(),
	},
	{
		tab: 'display',
		name: 'animation',
		...both( ( page ) =>
			page.locator( '#modal-kit-animation' ).selectOption( 'none' )
		),
	},
	{
		tab: 'display',
		name: 'breakpoint',
		...both( ( page ) =>
			page.locator( '#modal-kit-breakpoint' ).fill( '800' )
		),
	},
	{
		tab: 'display',
		name: 'z-index',
		...both( ( page ) => page.locator( '#modal-kit-z' ).fill( '5000' ) ),
	},
	// Accessibility.
	{
		tab: 'accessibility',
		name: 'accessible name',
		...both( ( page ) =>
			page.locator( '#modal-kit-name' ).selectOption( 'heading' )
		),
	},
	{
		tab: 'accessibility',
		name: 'focus',
		...both( ( page ) =>
			page.locator( '#modal-kit-focus' ).selectOption( 'first-button' )
		),
	},
	{
		tab: 'accessibility',
		name: 'close button label',
		...both( ( page ) =>
			page.locator( '#modal-kit-close-label' ).fill( 'Fermer' )
		),
	},
	{
		tab: 'accessibility',
		name: 'lock scrolling',
		classic: ( page ) =>
			page
				.getByLabel( 'Lock scrolling for layouts with an overlay' )
				.check(),
		modern: ( page ) =>
			page.getByLabel( 'Stop the page scrolling' ).check(),
	},
	{
		tab: 'accessibility',
		name: 'inert',
		classic: ( page ) =>
			page.getByLabel( 'Make it inert while open' ).uncheck(),
		modern: ( page ) =>
			page.getByLabel( 'Make the page inert while open' ).uncheck(),
	},
	{
		tab: 'accessibility',
		name: 'reduced motion',
		...both( ( page ) =>
			page.getByRole( 'radio', { name: 'No animation at all' } ).check()
		),
	},
	{
		tab: 'accessibility',
		name: 'auto-close',
		...both( ( page ) =>
			page.getByLabel( 'Allow modals to close on a timer' ).uncheck()
		),
	},
	// Tools.
	{
		tab: 'tools',
		name: 'debug mode',
		...both( ( page ) =>
			page.getByLabel( 'Log why each modal did or didn’t open' ).uncheck()
		),
	},
	{
		tab: 'tools',
		name: 'delete on uninstall',
		classic: ( page ) =>
			page
				.getByLabel(
					'Delete all modals and settings when the plugin is deleted'
				)
				.check(),
		modern: async ( page ) => {
			await page
				.getByLabel( 'Delete all modals and settings', { exact: true } )
				.click();
			await page
				.getByRole( 'dialog' )
				.getByRole( 'button', { name: 'Turn on' } )
				.click();
		},
	},
	// Pro.
	{
		tab: 'pro',
		name: 'Pro tips',
		...both( ( page ) =>
			page.getByLabel( 'Show Pro features in menus and pickers' ).check()
		),
	},
];

test.describe( 'Settings page', () => {
	test.beforeEach( async ( { page } ) => {
		// Leaving with unsaved changes asks first; a failed step mustn't
		// leave the next navigation waiting.
		page.on( 'dialog', ( dialog ) => dialog.accept() );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		for ( const tab of Object.keys( FIXTURE ) ) {
			await requestUtils.rest( {
				path: `/modal-kit-e2e/v1/option/modal_kit_${ tab }`,
				method: 'DELETE',
			} );
		}
	} );

	test( 'saving without a change keeps every option byte for byte', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const before = {};

		for ( const [ tab, value ] of Object.entries( FIXTURE ) ) {
			before[ tab ] = await stored( requestUtils, tab, value );
		}

		for ( const section of Object.keys( FIXTURE ) ) {
			await open( admin, page, section );
			await expect(
				page.locator( '.modal-kit-settings__content' )
			).toBeVisible();
			await expect(
				page.getByRole( 'region', { name: 'Unsaved changes' } )
			).toHaveCount( 0 );
			await page.keyboard.press( 'Control+S' );
		}

		for ( const tab of Object.keys( FIXTURE ) ) {
			expect( await stored( requestUtils, tab ) ).toBe( before[ tab ] );
		}
	} );

	for ( const field of FIELDS ) {
		test( `${ field.tab } › ${ field.name } stores what the classic screen stores`, async ( {
			admin,
			page,
			requestUtils,
		} ) => {
			const start = await stored(
				requestUtils,
				field.tab,
				FIXTURE[ field.tab ]
			);

			await open( admin, page, field.tab, true );
			await field.classic( page );
			await save( page );
			const classic = await stored( requestUtils, field.tab );

			// The change did something, or this test proves nothing.
			expect( classic ).not.toBe( start );

			await stored( requestUtils, field.tab, FIXTURE[ field.tab ] );
			await open( admin, page, field.tab );
			await field.modern( page );
			await expect(
				page.getByRole( 'region', { name: 'Unsaved changes' } )
			).toContainText( '1 unsaved change' );
			await save( page );

			expect( await stored( requestUtils, field.tab ) ).toBe( classic );
		} );
	}

	test( 'Use recommended stores what choosing those values does', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const risky = {
			...FIXTURE.general,
			autoOpenLimit: 0,
			remember: 'none',
		};

		await stored( requestUtils, 'general', risky );
		await open( admin, page, 'general', true );
		await page.getByLabel( 'Auto-open limit' ).selectOption( '1' );
		await page.getByRole( 'radio', { name: /In the browser/ } ).check();
		await save( page );
		const classic = await stored( requestUtils, 'general' );

		await stored( requestUtils, 'general', risky );
		await open( admin, page, 'general' );
		await expect(
			page.getByText( 'Visitors may see the same modal on every page.', {
				exact: true,
			} )
		).toBeVisible();
		await page.getByRole( 'button', { name: 'Use recommended' } ).click();
		await expect(
			page.getByText( 'Visitors may see the same modal on every page.', {
				exact: true,
			} )
		).toHaveCount( 0 );
		await save( page );

		expect( await stored( requestUtils, 'general' ) ).toBe( classic );
	} );

	test( 'the save bar counts changes, discards them and saves with Ctrl+S', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		const start = await stored( requestUtils, 'general', FIXTURE.general );
		const bar = page.getByRole( 'region', { name: 'Unsaved changes' } );

		await open( admin, page, 'general' );
		await expect( page.getByText( 'All changes saved' ) ).toBeVisible();
		await page.locator( '#modal-kit-cooldown' ).fill( '90' );
		await page.getByLabel( 'Auto-open limit' ).selectOption( '3' );
		await expect( bar ).toContainText( '2 unsaved changes' );
		await expect( bar ).toContainText( 'in General' );
		const nav = page.getByRole( 'navigation', {
			name: 'Settings sections',
		} );
		await expect(
			nav
				.getByRole( 'img', { name: 'Unsaved changes' } )
				.or( nav.getByRole( 'option', { name: /\(unsaved\)$/ } ) )
		).toHaveCount( 1 );

		await bar.getByRole( 'button', { name: 'Discard' } ).click();
		await expect( bar ).toHaveCount( 0 );
		await expect( page.locator( '#modal-kit-cooldown' ) ).toHaveValue(
			'45'
		);

		await page.locator( '#modal-kit-cooldown' ).fill( '90' );
		await page.locator( '#modal-kit-cooldown' ).press( 'Control+S' );
		await expect(
			page
				.locator( '.modal-kit-settings__notice' )
				.getByText( 'Settings saved.' )
		).toBeVisible();
		await expect( bar ).toHaveCount( 0 );

		const saved = await stored( requestUtils, 'general' );
		expect( saved ).not.toBe( start );
		expect( saved ).toContain( 's:8:"cooldown";i:90;' );
	} );

	test( 'search finds a setting in another section', async ( {
		admin,
		page,
	} ) => {
		await open( admin, page, 'general' );
		await page.keyboard.press( '/' );
		await expect(
			page.getByRole( 'combobox', { name: 'Search settings' } )
		).toBeFocused();
		await page.keyboard.type( 'z-index' );
		await expect(
			page.getByRole( 'option', { name: /Stacking \(z-index\)/ } )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );

		await expect( page ).toHaveURL( /#display$/ );
		await expect( page.locator( '#modal-kit-row-z' ) ).toHaveClass(
			/is-highlight/
		);
		await expect( page.locator( '#modal-kit-z' ) ).toBeFocused();

		await page
			.getByRole( 'combobox', { name: 'Search settings' } )
			.fill( 'nothing like this' );
		await expect( page.getByText( 'No settings match' ) ).toBeVisible();
	} );

	test( 'the classic screen is still there', async ( { admin, page } ) => {
		await admin.visitAdminPage( LIST, `${ QUERY }&classic=1` );
		await expect(
			page
				.getByRole( 'navigation', { name: 'Settings sections' } )
				.getByRole( 'link', { name: 'General' } )
		).toHaveClass( /nav-tab-active/ );
		await expect(
			page.getByRole( 'heading', { name: 'Links' } )
		).toBeVisible();
	} );
} );
