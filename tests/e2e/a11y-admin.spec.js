/**
 * The admin screens pass axe: the Dashboard (with numbers, on a first visit,
 * paused, and its guide and Customize sheet), every Settings section and its
 * sheets. Focus moves into each guide
 * and sheet and back out to what opened it, the panel order moves with the
 * keyboard, and reduced motion stills the skeletons and the progress bar.
 */
const { AxeBuilder } = require( '@axe-core/playwright' );
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );
const {
	createModal,
	deleteAllModals,
	resetDismissals,
} = require( './utils/modals' );

const DASHBOARD = [ 'edit.php', 'post_type=mk_modal&page=modal-kit-dashboard' ];
const SETTINGS = [ 'edit.php', 'post_type=mk_modal&page=modal-kit-settings' ];
const SECTIONS = [
	'general',
	'dashboard',
	'display',
	'accessibility',
	'access',
	'styles',
	'tools',
	'updates',
	'pro',
];

// The person's saved preferences before these tests, without Modal Kit's.
let original = {};

/**
 * Runs axe on part of the page.
 *
 * @param {import('@playwright/test').Page} page     Page.
 * @param {string}                          selector What to check.
 * @return {Promise<Array>} Violations, by rule and target.
 */
async function axe( page, selector ) {
	const { violations } = await new AxeBuilder( { page } )
		.include( selector )
		.analyze();

	return violations.map( ( violation ) => ( {
		id: violation.id,
		targets: violation.nodes.map( ( node ) => node.target.join( ' ' ) ),
	} ) );
}

/**
 * Whether focus is inside an element.
 *
 * @param {import('@playwright/test').Locator} locator Element.
 * @return {Promise<boolean>} Inside.
 */
const holdsFocus = ( locator ) =>
	locator.evaluate( ( element ) =>
		element.contains( element.ownerDocument.activeElement )
	);

const resetLayout = ( requestUtils ) =>
	requestUtils.rest( {
		path: '/modal-kit/v1/dashboard/layout',
		method: 'POST',
		data: { layout: {} },
	} );

const savePreferences = ( requestUtils, preferences ) =>
	requestUtils.rest( {
		path: '/wp/v2/users/me',
		method: 'POST',
		data: {
			meta: {
				persisted_preferences: {
					...preferences,
					_modified: new Date().toISOString(),
				},
			},
		},
	} );

test.describe( 'Admin accessibility', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		const me = await requestUtils.rest( {
			path: '/wp/v2/users/me',
			params: { context: 'edit' },
		} );
		const {
			'modal-kit': guides,
			_modified: modified,
			...rest
		} = me.meta?.persisted_preferences ?? {};

		original = rest;
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		await deleteAllModals( requestUtils );
		await resetLayout( requestUtils );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await savePreferences( requestUtils, original );
		await requestUtils.rest( {
			path: '/modal-kit/v1/pause',
			method: 'DELETE',
		} );
		await deleteAllModals( requestUtils );
		await resetLayout( requestUtils );
		await resetDismissals( requestUtils );
	} );

	test( 'the Dashboard, first visit, with numbers and paused', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await resetDismissals( requestUtils );
		await admin.visitAdminPage( ...DASHBOARD );
		await expect(
			page.getByRole( 'heading', { name: 'Welcome to Modal Kit' } )
		).toBeVisible();
		expect( await axe( page, '#wpbody-content' ) ).toEqual( [] );

		const modal = await createModal( requestUtils, {
			slug: 'autumn-sale',
			title: 'Autumn sale',
			meta: { triggers: [ { type: 'scroll', percent: 50 } ] },
		} );
		await requestUtils.rest( {
			path: '/modal-kit/v1/events',
			method: 'POST',
			data: {
				events: [
					...Array( 4 ).fill( {
						type: 'shown',
						modal: modal.id,
						device: 'desktop',
					} ),
					{ type: 'click', modal: modal.id, device: 'desktop' },
				],
			},
		} );
		await requestUtils.rest( {
			path: '/modal-kit/v1/pause',
			method: 'POST',
			data: { reason: 'Checkout bug' },
		} );
		await admin.visitAdminPage( ...DASHBOARD );
		await expect(
			page
				.locator( '#modal-kit-panel-modals' )
				.getByRole( 'row', { name: /Autumn sale/ } )
		).toBeVisible();
		await expect(
			page.locator( '.modal-kit-tiles.is-loading' )
		).toHaveCount( 0 );
		await expect( page.locator( '.modal-kit-skeleton' ) ).toHaveCount( 0 );
		expect( await axe( page, '#wpbody-content' ) ).toEqual( [] );

		await requestUtils.rest( {
			path: '/modal-kit/v1/pause',
			method: 'DELETE',
		} );
	} );

	test( 'the Dashboard guide takes focus and keeps it', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'welcome',
			title: 'Welcome',
		} );
		await savePreferences( requestUtils, {
			...original,
			'modal-kit': { dashboardGuide: false },
		} );
		await admin.visitAdminPage( ...DASHBOARD );

		const guide = page.getByRole( 'dialog', {
			name: 'About the Modal Kit Dashboard',
		} );
		await expect( guide ).toContainText( 'Everything at a glance' );
		await expect.poll( () => holdsFocus( guide ) ).toBe( true );
		expect( await axe( page, '.components-guide' ) ).toEqual( [] );

		// Tab goes round inside the guide.
		for ( let i = 0; i < 6; i++ ) {
			await page.keyboard.press( 'Tab' );
			expect( await holdsFocus( guide ) ).toBe( true );
		}

		await page.keyboard.press( 'Escape' );
		await expect( guide ).toHaveCount( 0 );
	} );

	test( 'the panels move with the keyboard, and the sheet hands focus back', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'welcome',
			title: 'Welcome',
		} );
		await admin.visitAdminPage( ...DASHBOARD );
		await page.locator( '#show-settings-link' ).click();
		await page
			.locator( '#modal-kit-screen-options' )
			.getByRole( 'button', { name: 'Move panels on the page' } )
			.click();
		await expect(
			page.locator( '.modal-kit-dashboard__arranging' )
		).toBeVisible();
		expect( await axe( page, '#modal-kit-dashboard' ) ).toEqual( [] );

		const order = () =>
			page
				.locator(
					'.modal-kit-dashboard__column.is-main > .modal-kit-panel'
				)
				.evaluateAll( ( panels ) =>
					panels.map( ( panel ) => panel.dataset.panel )
				);
		const before = await order();
		const down = page.getByRole( 'button', {
			name: 'Move Your modals down',
		} );
		await down.focus();
		await page.keyboard.press( 'Enter' );
		await expect.poll( order ).not.toEqual( before );
		const after = await order();
		expect( after.indexOf( 'modals' ) ).toBe(
			before.indexOf( 'modals' ) + 1
		);
		await expect(
			page.getByRole( 'button', { name: 'Move Your modals up' } )
		).toBeVisible();
		await page
			.getByRole( 'button', { name: 'Move Your modals up' } )
			.focus();
		await page.keyboard.press( 'Space' );
		await expect.poll( order ).toEqual( before );
		await page.getByRole( 'button', { name: 'Done' } ).click();

		// The phone sheet.
		await page.setViewportSize( { width: 390, height: 844 } );
		const customize = page.getByRole( 'button', { name: 'Customize' } );
		await customize.focus();
		await page.keyboard.press( 'Enter' );
		const sheet = page.getByRole( 'dialog', {
			name: 'Customize Dashboard',
		} );
		await expect( sheet ).toBeVisible();
		await expect.poll( () => holdsFocus( sheet ) ).toBe( true );
		expect( await axe( page, '.modal-kit-customise' ) ).toEqual( [] );
		await page.keyboard.press( 'Escape' );
		await expect( sheet ).toHaveCount( 0 );
		await expect( customize ).toBeFocused();
	} );

	test( 'reduced motion stills the skeletons and the progress bar', async ( {
		admin,
		page,
		requestUtils,
	} ) => {
		await createModal( requestUtils, {
			slug: 'welcome',
			title: 'Welcome',
		} );
		await page.emulateMedia( { reducedMotion: 'reduce' } );

		let release;
		let held = new Promise( ( resolve ) => ( release = resolve ) );
		await page.route(
			/dashboard%2F(summary|modals)|dashboard\/(summary|modals)/,
			async ( route ) => {
				await held;
				await route.continue();
			}
		);
		await admin.visitAdminPage( ...DASHBOARD );
		const skeleton = page.locator( '.modal-kit-skeleton' ).first();
		await expect( skeleton ).toBeVisible();
		expect(
			await skeleton.evaluate(
				( element ) =>
					element.ownerDocument.defaultView.getComputedStyle(
						element
					).animationName
			)
		).toBe( 'none' );
		release();
		await expect( page.locator( '.modal-kit-skeleton' ) ).toHaveCount( 0 );

		held = new Promise( ( resolve ) => ( release = resolve ) );
		const range = page.getByRole( 'combobox', { name: 'Date range' } );
		const other = await range.evaluate(
			( select ) =>
				[ ...select.options ].find(
					( option ) => option.value !== select.value
				).value
		);
		await range.selectOption( other );
		const bar = page.locator( '.modal-kit-updating__bar' ).first();
		await expect( bar ).toBeAttached();
		expect(
			await bar.evaluate(
				( element ) =>
					element.ownerDocument.defaultView.getComputedStyle(
						element,
						'::after'
					).animationName
			)
		).toBe( 'none' );
		release();
		await expect( page.locator( '.modal-kit-updating__bar' ) ).toHaveCount(
			0
		);
	} );

	for ( const section of SECTIONS ) {
		test( `Settings › ${ section }`, async ( { admin, page } ) => {
			await admin.visitAdminPage(
				SETTINGS[ 0 ],
				`${ SETTINGS[ 1 ] }#${ section }`
			);
			await expect(
				page.locator( `.modal-kit-settings__content.is-${ section }` )
			).toBeVisible();
			await page.waitForLoadState( 'networkidle' );
			expect( await axe( page, '#modal-kit-settings' ) ).toEqual( [] );
		} );
	}

	test( 'Settings › display with a fixed default style', async ( {
		admin,
		page,
	} ) => {
		await admin.visitAdminPage(
			SETTINGS[ 0 ],
			`${ SETTINGS[ 1 ] }#display`
		);
		await page.locator( '#modal-kit-style' ).click();
		await page.getByRole( 'menuitemradio', { name: 'Harbor' } ).click();

		// Its own choices appear: accent color and fonts.
		await expect(
			page.getByRole( 'radiogroup', { name: 'Fonts' } )
		).toBeVisible();
		await page.waitForLoadState( 'networkidle' );
		expect( await axe( page, '#modal-kit-settings' ) ).toEqual( [] );
	} );

	test( 'choices in the modal editor are radios, not toggle buttons', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const modal = await createModal( requestUtils, {
			slug: 'choices',
			attributes: { modalLayout: 'video', className: 'is-style-night' },
			inner: `<!-- wp:video -->
<figure class="wp-block-video"></figure>
<!-- /wp:video -->`,
		} );
		await admin.editPost( modal.id );
		await editor.openDocumentSettingsSidebar();
		const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
		const choices = async ( name ) => {
			const group = sidebar.getByRole( 'radiogroup', { name } );
			await expect( group ).toBeVisible();
			await expect(
				group.getByRole( 'radio', { checked: true } )
			).toHaveCount( 1 );
			await expect( group.locator( '[aria-pressed]' ) ).toHaveCount( 0 );
			await expect( group.locator( '.is-pressed' ) ).toHaveCount( 1 );
		};

		// The modal's own settings: the video's shape.
		await sidebar.getByRole( 'tab', { name: 'Modal' } ).click();
		const video = sidebar.getByRole( 'button', {
			name: 'Video',
			exact: true,
		} );
		if ( ( await video.getAttribute( 'aria-expanded' ) ) === 'false' ) {
			await video.click();
		}
		await choices( 'Aspect ratio' );

		await editor.selectBlocks(
			editor.canvas.locator( '.modal-kit.is-editor-preview' )
		);
		await sidebar.getByRole( 'tab', { name: 'Settings' } ).click();
		await choices( 'Layout' );

		await sidebar.getByRole( 'tab', { name: 'Styles' } ).click();
		await choices( 'Accent' );
		await choices( 'Fonts' );
	} );

	test( 'the Settings sheets take focus and hand it back', async ( {
		admin,
		page,
	} ) => {
		await admin.visitAdminPage(
			SETTINGS[ 0 ],
			`${ SETTINGS[ 1 ] }#styles`
		);

		const sheets = [
			{
				open: page.getByRole( 'button', { name: 'Import' } ),
				name: 'Import a style',
			},
			{
				open: page
					.locator( '.modal-kit-styles' )
					.getByRole( 'button', { name: 'Duplicate' } )
					.first(),
				name: 'Duplicate style',
			},
		];

		for ( const { open, name } of sheets ) {
			await open.focus();
			await page.keyboard.press( 'Enter' );
			const sheet = page.getByRole( 'dialog', { name } );
			await expect( sheet ).toBeVisible();
			await expect.poll( () => holdsFocus( sheet ) ).toBe( true );
			expect( await axe( page, '.components-modal__frame' ) ).toEqual(
				[]
			);
			await page.keyboard.press( 'Escape' );
			await expect( sheet ).toHaveCount( 0 );
			await expect( open ).toBeFocused();
		}

		// Rolling back, on the e2e site's 0.0.9.
		await admin.visitAdminPage(
			SETTINGS[ 0 ],
			`${ SETTINGS[ 1 ] }#updates`
		);
		const panel = page.locator( '.modal-kit-updates' );
		await panel
			.getByRole( 'button', { name: 'Roll back to an earlier version…' } )
			.click();
		const roll = panel.getByRole( 'button', {
			name: 'Roll back',
			exact: true,
		} );
		await roll.click();
		const confirm = page.getByRole( 'dialog', {
			name: 'Roll back to 0.0.9?',
		} );
		await expect( confirm ).toBeVisible();
		await expect.poll( () => holdsFocus( confirm ) ).toBe( true );
		expect( await axe( page, '.components-modal__frame' ) ).toEqual( [] );
		await page.keyboard.press( 'Escape' );
		await expect( confirm ).toHaveCount( 0 );
		await expect( roll ).toBeFocused();
	} );
} );
